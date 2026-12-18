import { GoogleGenAI, Type } from '@google/genai';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import dotenv from 'dotenv';
import express, { type NextFunction, type Request, type Response } from 'express';
import os from 'node:os';
import {
  flushWrites,
  getDb,
  getMediaFile,
  hasPendingWrites,
  loadDb,
  saveDb,
  saveMediaFile,
  getProductClient,
  type StoreDatabase,
} from './server/db.js';
import {
  adjustStock,
  reserveStockAtomic,
  deleteProduct,
  deleteSampleProducts,
  getProduct,
  getProductsByIds,
  getProductsBySkus,
  productStats,
  queryProducts,
  upsertProducts,
  type ProductQuery,
} from './server/products.js';
import {
  IMPORT_FIELDS,
  importProducts,
  MAX_IMPORT_ROWS,
  productToRow,
  type ImportRow,
} from './server/productImport.js';
import { notifyOrder, sendTelegramMessage, telegramConfig } from './server/telegram.js';
import {
  adminAreaGuard,
  clearSessionCookie,
  createSessionToken,
  adminPassword,
  isAdminRequest,
  passwordMatches,
  requireAdmin,
  setSessionCookie,
} from './server/adminAuth.js';
import { clientAddress, hit, hitAll, LIMITS, peek, reset as resetLimit } from './server/rateLimit.js';
import {
  publicOrigin,
  registerSeoRoutes,
  robotsHeaderMiddleware,
  setIndexHtmlProvider,
} from './server/seo.js';
import { getStripe, isStripeEnabled, isStripeTestMode } from './server/stripe.js';
import {
  createFinikPayment,
  finikConfig,
  finikPublicKey,
  isFinikEnabled,
  verifySignature,
} from './server/finik.js';
import type {
  Banner,
  Brand,
  Category,
  InstagramPost,
  Language,
  Order,
  OrderItem,
  OrderStatus,
  Product,
  PromoCode,
  Review,
  SortOption,
  StoreBranch,
} from './src/types/store';
import {
  calculateCartTotals,
  formatBranchPublicAddress,
  formatBranchShortLabel,
  isAllowedBrandOrCategoryName,
} from './src/utils/commerce.js';
import { isLanguage, loc, tr } from './src/utils/i18n.js';
import { cleanAnnouncementItems } from './src/utils/announcement.js';
import { isOfflinePaymentMethod, paymentMethodAllowed } from './src/utils/payments.js';

dotenv.config();

const PORT = 3000;
// Vercel sets VERCEL; the Netlify function sets SERVERLESS_RUNTIME before loading this file.
const IS_SERVERLESS = Boolean(process.env.VERCEL || process.env.SERVERLESS_RUNTIME);
// Disk copies of uploads are only a cache (the database holds every image);
// on serverless hosts the only writable place is the temp directory.
const UPLOADS_DIR = IS_SERVERLESS
  ? path.join(os.tmpdir(), 'uploads')
  : path.resolve(process.cwd(), 'uploads');
try {
  fs.mkdirSync(UPLOADS_DIR, { recursive: true });
} catch (err) {
  console.warn('Uploads cache directory unavailable:', err);
}

// An unpaid Finik order is released (stock returned) after this long; a late webhook still marks it paid.
const FINIK_ORDER_TTL_MS = 1000 * 60 * 60 * 2; // 2 hours

function sanitizeBranchesForPublic(branches: StoreBranch[]): StoreBranch[] {
  return branches.map((b) => ({
    ...b,
    houseNumber: b.houseNumberVerified ? b.houseNumber : '',
    adminVerificationNote: undefined,
  }));
}

async function fetchInstagramGraphPosts(): Promise<{
  connected: boolean;
  posts: InstagramPost[];
}> {
  const accessToken = process.env.INSTAGRAM_ACCESS_TOKEN?.trim();
  if (!accessToken) {
    return { connected: false, posts: [] };
  }

  try {
    const url = new URL('https://graph.instagram.com/me/media');
    url.searchParams.set(
      'fields',
      'id,caption,media_type,media_url,thumbnail_url,permalink,timestamp'
    );
    url.searchParams.set('limit', '12');
    url.searchParams.set('access_token', accessToken);

    const response = await fetch(url.toString());
    if (!response.ok) {
      console.error('Instagram Graph API error:', response.status);
      return { connected: false, posts: [] };
    }

    const json = (await response.json()) as {
      data?: Array<{
        id: string;
        caption?: string;
        media_type?: string;
        media_url?: string;
        thumbnail_url?: string;
        permalink?: string;
        timestamp?: string;
      }>;
    };

    const posts: InstagramPost[] = (json.data || [])
      .filter((item) => item.media_url || item.thumbnail_url)
      .map((item) => ({
        id: `ig-api-${item.id}`,
        mediaUrl:
          item.media_type === 'VIDEO' && item.thumbnail_url
            ? item.thumbnail_url
            : item.media_url || item.thumbnail_url || '',
        caption: item.caption || '',
        permalink: item.permalink || 'https://www.instagram.com/novante.skincare/',
        mediaType:
          item.media_type === 'VIDEO'
            ? 'REELS'
            : item.media_type === 'CAROUSEL_ALBUM'
              ? 'CAROUSEL'
              : 'IMAGE',
        publishedAt: item.timestamp || new Date().toISOString(),
        source: 'graph_api',
      }));

    return { connected: true, posts };
  } catch (err) {
    console.error('Failed to query Instagram Graph API:', err);
    return { connected: false, posts: [] };
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'MY_GEMINI_API_KEY') return null;
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

/**
 * Loads the store before each API request and holds the response until
 * the request's database writes are stored (a serverless function may be
 * frozen as soon as its response is sent).
 */
function databaseMiddleware(req: Request, res: Response, next: NextFunction): void {
  const originalJson = res.json.bind(res);
  const originalSend = res.send.bind(res);
  let flushing = false;

  const deferUntilStored =
    <T extends (body?: unknown) => Response>(original: T) =>
    (body?: unknown): Response => {
      if (flushing || !hasPendingWrites()) {
        return original(body);
      }
      flushing = true;
      flushWrites().then(
        () => {
          original(body);
        },
        (err) => {
          console.error('Database write failed:', err);
          res.status(500);
          originalJson({ error: 'Не удалось сохранить данные. Попробуйте ещё раз.' });
        }
      );
      return res;
    };

  res.json = deferUntilStored(originalJson) as Response['json'];
  res.send = deferUntilStored(originalSend) as Response['send'];

  if (req.path.startsWith('/media/')) {
    next();
    return;
  }

  loadDb().then(
    () => next(),
    (err) => {
      console.error('Database unavailable:', err);
      res.status(503);
      originalJson({ error: 'База данных временно недоступна.' });
    }
  );
}


// ---- Orders ----
type OrderRequestBody = {
  customerName?: string;
  customerPhone?: string;
  branchId?: string;
  deliveryType?: 'pickup' | 'delivery';
  deliveryAddress?: string;
  comment?: string;
  promoCode?: string;
  items?: Array<{ productId: string; quantity: number }>;
  lang?: Language;
  /** /api/orders only: one of OFFLINE_PAYMENT_METHODS. Missing = 'cash'. */
  paymentMethod?: unknown;
};

type PreparedOrder = { ok: true; order: Order } | { ok: false; error: string };

/** Validates a checkout request against current prices and stock and builds the order (not saved, stock untouched). */
async function prepareOrder(db: StoreDatabase, body: OrderRequestBody): Promise<PreparedOrder> {
  const { branchId, deliveryType, lang, items: rawItems } = body || {};
  // Only plain strings are accepted from the browser (no objects/arrays smuggled in).
  const text = (v: unknown) => (typeof v === 'string' ? v : '');
  const customerName = text(body?.customerName);
  const customerPhone = text(body?.customerPhone);
  const deliveryAddress = text(body?.deliveryAddress);
  const comment = text(body?.comment);
  const promoCode = text(body?.promoCode).slice(0, 40);

  if (customerName.trim().length < 2) {
    return { ok: false, error: 'Укажите ваше имя.' };
  }
  const cleanPhone = customerPhone.replace(/\s+/g, ' ').trim();
  const phoneDigits = cleanPhone.replace(/\D/g, '').length;
  if (phoneDigits < 9 || phoneDigits > 15) {
    return { ok: false, error: 'Укажите корректный номер телефона.' };
  }
  if (!Array.isArray(rawItems) || rawItems.length === 0) {
    return { ok: false, error: 'Корзина пуста.' };
  }

  if (rawItems.length > 100) {
    return { ok: false, error: 'Слишком много позиций в одном заказе.' };
  }

  // The browser sends only product ids and quantities. Lines of the same product are merged,
  // so splitting one product into several lines cannot get around the stock check.
  const merged = new Map<string, number>();
  for (const it of rawItems) {
    const id = typeof it?.productId === 'string' ? it.productId.slice(0, 100) : '';
    const qty = Math.floor(Number(it?.quantity));
    if (!id || !Number.isFinite(qty) || qty <= 0 || qty > 1000) {
      return { ok: false, error: 'Один из товаров в корзине недоступен.' };
    }
    merged.set(id, (merged.get(id) || 0) + qty);
  }
  const items = [...merged].map(([productId, quantity]) => ({ productId, quantity }));

  const safeLang: Language = isLanguage(lang) ? lang : 'ru';
  const orderItems: OrderItem[] = [];
  // Prices and stock come from the database only (published products).
  const products = await getProductsByIds(
    await getProductClient(),
    items.map((i) => String(i?.productId || ''))
  );

  for (const reqItem of items) {
    const product = products.find((p) => p.id === reqItem.productId);
    const qty = Math.floor(Number(reqItem.quantity) || 0);
    if (!product || qty <= 0) {
      return { ok: false, error: 'Один из товаров в корзине недоступен.' };
    }
    if (product.stock < qty) {
      return {
        ok: false,
        error: tr(safeLang, {
          ru: `Недостаточно товара «${product.name.ru}» в наличии (осталось ${product.stock}).`,
          kg: `«${product.name.kg}» товары жетишсиз (калганы ${product.stock}).`,
          en: `Not enough “${loc(product.name, 'en')}” in stock (${product.stock} left).`,
          ko: `“${loc(product.name, 'ko')}” 재고가 부족합니다 (남은 수량 ${product.stock}).`,
        }),
      };
    }
    orderItems.push({
      productId: product.id,
      productName: loc(product.name, safeLang),
      brandName: product.brandName,
      priceKgs: product.priceKgs,
      quantity: qty,
    });
  }

  const mode = deliveryType === 'delivery' ? 'delivery' : 'pickup';
  if (mode === 'delivery' && !deliveryAddress.trim()) {
    return { ok: false, error: 'Укажите адрес доставки по Бишкеку.' };
  }

  const branch = db.branches.find((b) => b.id === branchId) || db.branches[0];
  if (!branch) return { ok: false, error: 'Магазин временно не принимает заказы.' };
  const branchDisplay = formatBranchShortLabel(branch, safeLang);
  const branchLabel =
    mode === 'delivery'
      ? `${tr(safeLang, {
          ru: 'Доставка по Бишкеку',
          kg: 'Бишкек боюнча жеткирүү',
          en: 'Delivery in Bishkek',
          ko: '비슈케크 배송',
        })} — ${branchDisplay}`
      : branchDisplay;

  const totals = calculateCartTotals(items, products, {
    promoCodeInput: promoCode,
    promoCodes: db.promoCodes,
    deliveryType: mode,
    settings: db.settings,
  });

  return {
    ok: true,
    order: {
      id: `ord-${crypto.randomUUID().slice(0, 8)}`,
      orderNumber: `NV-${String(1001 + db.orders.length)}`,
      customerName: customerName.trim().slice(0, 80),
      customerPhone: cleanPhone.slice(0, 32),
      branchId: branch.id,
      branchLabel,
      deliveryType: mode,
      deliveryAddress: deliveryAddress.trim().slice(0, 200) || undefined,
      comment: comment.trim().slice(0, 300) || undefined,
      promoCode: totals.appliedPromo?.code,
      subtotalKgs: totals.subtotalKgs,
      discountKgs: totals.discountKgs,
      deliveryFeeKgs: totals.deliveryFeeKgs,
      totalKgs: totals.totalKgs,
      items: orderItems,
      status: 'new',
      createdAt: new Date().toISOString(),
    },
  };
}

/** Takes the order's stock all-or-nothing; false if something sold out in the meantime. */
async function reserveStock(order: Order): Promise<boolean> {
  const soldOut = await reserveStockAtomic(
    await getProductClient(),
    order.items.map((i) => ({ productId: i.productId, quantity: i.quantity }))
  );
  return soldOut === null;
}

/** Takes stock even if it goes to 0 (an order that has already been paid for). */
async function forceReserveStock(order: Order): Promise<void> {
  await adjustStock(
    await getProductClient(),
    order.items.map((i) => ({ productId: i.productId, delta: -i.quantity }))
  );
}

const SOLD_OUT_MESSAGE = {
  ru: 'Пока вы оформляли заказ, часть товара закончилась. Обновите корзину и попробуйте ещё раз.',
  kg: 'Буйрутма берип жатканда товардын бир бөлүгү түгөндү. Себетти жаңыртып, кайра аракет кылыңыз.',
  en: 'Some items sold out while you were checking out. Please refresh your cart and try again.',
  ko: '주문하는 동안 일부 상품이 품절되었습니다. 장바구니를 새로고침한 후 다시 시도해 주세요.',
};

const TOO_MANY_ORDERS = {
  ru: 'Слишком много заказов подряд. Подождите немного или напишите нам в WhatsApp.',
  kg: 'Буйрутмалар өтө көп. Бир аз күтүңүз же WhatsApp аркылуу жазыңыз.',
  en: 'Too many orders in a row. Please wait a little or message us on WhatsApp.',
  ko: '주문이 너무 많습니다. 잠시 후 다시 시도하거나 WhatsApp으로 문의해 주세요.',
};

/**
 * Anti-spam for order creation (cash, card and Finik share the counters): per address and
 * per phone number. Sends 429 and returns false when over the limit.
 */
async function orderAllowed(req: Request, res: Response): Promise<boolean> {
  const body = (req.body || {}) as OrderRequestBody;
  const ip = clientAddress(req);
  const phone = String(body.customerPhone || '').replace(/\D/g, '').slice(-12);
  const wait = await hitAll([
    { bucket: 'order-ip', key: ip, limit: LIMITS.orderPerIp },
    { bucket: 'order-ip-day', key: ip, limit: LIMITS.orderPerIpDay },
    ...(phone.length >= 9 ? [{ bucket: 'order-phone', key: phone, limit: LIMITS.orderPerPhone }] : []),
  ]);
  if (wait === 0) return true;
  const lang: Language = isLanguage(body.lang) ? body.lang : 'ru';
  res.setHeader('Retry-After', String(wait));
  res.status(429).json({ error: tr(lang, TOO_MANY_ORDERS) });
  return false;
}

/**
 * Telegram card for a new order (its message ids are stored on the order, so save the order
 * afterwards). Over the shop-wide limit the chat gets one warning per window instead of a
 * message per order (the orders are all in /admin).
 */
async function notifyNewOrder(order: Order): Promise<void> {
  const limit = LIMITS.telegramNewOrders;
  if ((await hit('tg-new-order', 'shop', limit)) === 0) {
    await notifyOrder(order, 'new');
    return;
  }
  // First message over the limit: one warning; after that stay quiet until the window ends.
  if ((await hit('tg-flood-warning', 'shop', { max: 1, windowMs: limit.windowMs })) === 0) {
    const cfg = telegramConfig();
    if (cfg) {
      await sendTelegramMessage(
        cfg,
        `⚠️ Очень много заказов за последние минуты (больше ${limit.max} за ${limit.windowMs / 60000} мин). ` +
          'Похоже на спам: уведомления приостановлены до конца этого интервала. Все заказы — в админке.'
      );
    }
  }
}

async function releaseStock(order: Order): Promise<void> {
  await adjustStock(
    await getProductClient(),
    order.items.map((i) => ({ productId: i.productId, delta: i.quantity }))
  );
}

/** Basic browser protections for every response (pages and API). */
function securityHeaders(req: Request, res: Response, next: NextFunction): void {
  res.setHeader('X-Content-Type-Options', 'nosniff');
  res.setHeader('X-Frame-Options', 'SAMEORIGIN');
  res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
  res.setHeader('Permissions-Policy', 'camera=(), microphone=(), payment=(self)');
  if (req.path.startsWith('/api/')) {
    // API answers are data, never a page: nothing in them may run in the browser.
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  }
  next();
}

/** Express 4 does not catch rejected promises: route them to the error handler. */
function wrap(fn: (req: Request, res: Response) => Promise<void> | void) {
  return (req: Request, res: Response, next: (err?: unknown) => void) => {
    Promise.resolve(fn(req, res)).catch(next);
  };
}

const PRODUCT_SORTS: SortOption[] = ['popular', 'price-asc', 'price-desc', 'newest'];

/** Catalog filters from the query string (shared by the public and admin listings). */
function productQueryFrom(q: Request['query']): ProductQuery {
  const str = (v: unknown) => (typeof v === 'string' ? v.trim() : '');
  const sort = str(q.sort) as SortOption;
  return {
    q: str(q.q).slice(0, 100) || undefined,
    category: str(q.category) || undefined,
    brand: str(q.brand) || undefined,
    inStock: str(q.inStock) === '1',
    luxury: str(q.luxury) === '1',
    bestseller: str(q.bestseller) === '1',
    isNew: str(q.isNew) === '1',
    sort: PRODUCT_SORTS.includes(sort) ? sort : 'popular',
    page: Number(q.page) || 1,
    pageSize: Number(q.pageSize) || 24,
  };
}

/** The order as shown to the buyer (without the cancel token). */
function publicOrder(order: Order): Order {
  const { paymentToken: _token, telegramMessageIds: _tg, ...rest } = order;
  return rest;
}

/**
 * This site's own address, for payment return URLs, the Finik webhook and the admin link in
 * Telegram. Never taken from the browser's Origin header: a forged Origin could otherwise send
 * the shop owner a Telegram link to a look-alike site.
 */
function siteOrigin(req: Request): string {
  return publicOrigin(req);
}

export function createApp() {
  const app = express();
  app.disable('x-powered-by');
  app.use(securityHeaders);
  // Only the main .kg domain is indexed; test hosts (*.vercel.app, localhost) get noindex.
  app.use(robotsHeaderMiddleware);
  registerSeoRoutes(app);
  // Large request bodies (photo uploads, Excel import) only for a signed-in admin; everyone
  // else gets a small limit, so nobody can tie the server up with huge posts.
  const largeJson = express.json({ limit: '25mb' });
  const smallJson = express.json({ limit: '64kb' });
  app.use((req: Request, res: Response, next: NextFunction) => {
    const adminUpload = req.path === '/api/upload' || req.path.startsWith('/api/admin/');
    (adminUpload && isAdminRequest(req) ? largeJson : smallJson)(req, res, next);
  });
  app.use('/uploads', express.static(UPLOADS_DIR));
  // Every /api/admin/* route needs the admin session (except sign-in itself), even one that
  // forgets requireAdmin; the per-route requireAdmin stays as a second check.
  app.use('/api/admin', adminAreaGuard);
  app.use('/api', databaseMiddleware);

  // Persistent database-backed media endpoint (with disk fallback)
  app.get('/api/media/:filename', async (req: Request, res: Response) => {
    const safeName = path.basename(req.params.filename || '');
    if (!safeName || safeName !== req.params.filename) {
      res.status(400).send('Invalid filename');
      return;
    }

    let stored: Awaited<ReturnType<typeof getMediaFile>> = null;
    try {
      stored = await getMediaFile(safeName);
    } catch (err) {
      console.error('Media lookup failed:', err);
    }
    if (stored) {
      res.setHeader('Content-Type', stored.mimeType);
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.send(stored.data);
      return;
    }

    const diskPath = path.resolve(UPLOADS_DIR, safeName);
    if (diskPath.startsWith(UPLOADS_DIR + path.sep) && fs.existsSync(diskPath)) {
      res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
      res.sendFile(diskPath);
      return;
    }

    res.status(404).send('Image not found');
  });

  // Public bootstrap payload
  app.get('/api/bootstrap', wrap(async (_req: Request, res: Response) => {
    const db = getDb();
    const client = await getProductClient();
    const [graphResult, popular, bestsellers, newest, luxury] = await Promise.all([
      fetchInstagramGraphPosts(),
      queryProducts(client, { pageSize: 8 }),
      queryProducts(client, { bestseller: true, pageSize: 8 }),
      queryProducts(client, { isNew: true, sort: 'newest', pageSize: 8 }),
      queryProducts(client, { luxury: true, pageSize: 8 }),
    ]);
    const combinedPosts = [...graphResult.posts, ...db.instagramPosts];
    // Only a showcase goes to every visitor; the catalog is paged via /api/products.
    const featured = new Map<string, Product>();
    for (const p of [...popular.items, ...bestsellers.items, ...newest.items, ...luxury.items]) {
      featured.set(p.id, p);
    }

    res.json({
      brands: db.brands,
      categories: [...db.categories].sort((a, b) => a.sortOrder - b.sortOrder),
      products: [...featured.values()],
      productCount: popular.total,
      branches: sanitizeBranchesForPublic(db.branches),
      banners: db.banners.filter((b) => b.active),
      reviews: db.reviews.filter((r) => r.approved),
      instagramPosts: combinedPosts,
      instagramGraphConnected: graphResult.connected,
      promoCodes: db.promoCodes.filter((p) => p.active),
      settings: db.settings,
    });
  }));

  // ---- Public catalog: paged, filtered, full-text search ----
  app.get('/api/products', wrap(async (req: Request, res: Response) => {
    const page = await queryProducts(await getProductClient(), productQueryFrom(req.query));
    // Browsers always revalidate (fresh stock and prices); only Vercel's CDN keeps a
    // copy for 30 s so popular catalog pages do not hit the database on every visit.
    res.setHeader('Cache-Control', 'no-cache');
    res.setHeader('Vercel-CDN-Cache-Control', 'max-age=30, stale-while-revalidate=60');
    res.json(page);
  }));

  // Products by id (cart, favorites, AI recommendations). Published only.
  app.get('/api/products/by-ids', wrap(async (req: Request, res: Response) => {
    const ids = String(req.query.ids || '')
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean)
      .slice(0, 200);
    const items = ids.length ? await getProductsByIds(await getProductClient(), ids) : [];
    res.json({ items });
  }));

  app.get('/api/products/:slug', wrap(async (req: Request, res: Response) => {
    const product = await getProduct(await getProductClient(), String(req.params.slug));
    if (!product) {
      res.status(404).json({ error: 'Товар не найден.' });
      return;
    }
    res.json({ product });
  }));

  // Instagram dedicated endpoint
  app.get('/api/instagram/posts', async (_req: Request, res: Response) => {
    const db = getDb();
    const graphResult = await fetchInstagramGraphPosts();
    res.json({
      graphConnected: graphResult.connected,
      posts: [...graphResult.posts, ...db.instagramPosts],
      handle: db.settings.instagramHandle,
      profileUrl: db.settings.instagramUrl,
    });
  });

  // Submit review
  app.post('/api/reviews', wrap(async (req: Request, res: Response) => {
    const { productId, authorName, rating, comment } = req.body as {
      productId?: string;
      authorName?: string;
      rating?: number;
      comment?: string;
    };

    if (
      typeof productId !== 'string' ||
      typeof authorName !== 'string' ||
      typeof comment !== 'string' ||
      !productId ||
      !authorName.trim() ||
      !comment.trim()
    ) {
      res.status(400).json({ error: 'Заполните имя, товар и текст отзыва.' });
      return;
    }
    const reviewWait = await hit('review-ip', clientAddress(req), LIMITS.reviewPerIp);
    if (reviewWait > 0) {
      res.setHeader('Retry-After', String(reviewWait));
      res.status(429).json({ error: 'Слишком много отзывов подряд. Попробуйте позже.' });
      return;
    }

    const db = getDb();
    const productExists = Boolean(await getProduct(await getProductClient(), String(productId)));
    if (!productExists) {
      res.status(404).json({ error: 'Товар не найден.' });
      return;
    }

    const safeRating = Math.min(5, Math.max(1, Math.round(Number(rating) || 5)));
    const newReview: Review = {
      id: `rev-${crypto.randomUUID().slice(0, 8)}`,
      productId,
      authorName: authorName.trim().slice(0, 60),
      rating: safeRating,
      comment: comment.trim().slice(0, 800),
      approved: false,
      createdAt: new Date().toISOString(),
    };

    db.reviews.unshift(newReview);
    saveDb(db);
    res.status(201).json({ review: newReview });
  }));

  // Create order (server validates prices, stock, and totals); paid outside the site in the
  // way the buyer chose (on receipt, MBank transfer, in the boutique or at a branch).
  app.post('/api/orders', wrap(async (req: Request, res: Response) => {
    const db = getDb();
    const prepared = await prepareOrder(db, req.body as OrderRequestBody);
    if (!prepared.ok) {
      res.status(400).json({ error: prepared.error });
      return;
    }
    const requested = (req.body as OrderRequestBody)?.paymentMethod;
    const paymentMethod = requested === undefined ? 'cash' : requested;
    if (!isOfflinePaymentMethod(paymentMethod) || !paymentMethodAllowed(paymentMethod, prepared.order.deliveryType)) {
      const lang = isLanguage(req.body?.lang) ? req.body.lang : 'ru';
      res.status(400).json({
        error: tr(lang, {
          ru: 'Выберите доступный способ оплаты.',
          kg: 'Жеткиликтүү төлөө ыкмасын тандаңыз.',
          en: 'Please choose an available payment method.',
          ko: '사용 가능한 결제 방법을 선택해 주세요.',
        }),
      });
      return;
    }
    if (!(await orderAllowed(req, res))) return;
    const newOrder: Order = { ...prepared.order, paymentMethod, paymentStatus: 'unpaid' };
    if (!(await reserveStock(newOrder))) {
      res.status(409).json({ error: tr(isLanguage(req.body?.lang) ? req.body.lang : 'ru', SOLD_OUT_MESSAGE) });
      return;
    }
    db.orders.unshift(newOrder);
    saveDb(db);
    await notifyNewOrder(newOrder);
    saveDb(db); // keeps the Telegram message ids for the «оплачен» reply
    res.status(201).json({ order: newOrder });
  }));

  // ---- Card payments (Stripe Checkout) ----
  app.get('/api/payments/config', (_req: Request, res: Response) => {
    const finik = finikConfig();
    res.json({
      cardEnabled: isStripeEnabled(),
      testMode: isStripeTestMode(),
      finikEnabled: Boolean(finik),
      finikTestMode: finik?.env === 'beta',
    });
  });

  // Creates the order (awaiting payment, stock reserved) and a Stripe Checkout session for it.
  app.post('/api/checkout/stripe', wrap(async (req: Request, res: Response) => {
    if (!isStripeEnabled()) {
      res.status(503).json({ error: 'Оплата картой пока не подключена.' });
      return;
    }
    const db = getDb();
    const body = req.body as OrderRequestBody;
    const prepared = await prepareOrder(db, body);
    if (!prepared.ok) {
      res.status(400).json({ error: prepared.error });
      return;
    }
    if (!(await orderAllowed(req, res))) return;
    const lang: Language = isLanguage(body.lang) ? body.lang : 'ru';
    const order: Order = {
      ...prepared.order,
      paymentMethod: 'card',
      paymentStatus: 'pending',
    };
    const cancelToken = crypto.randomBytes(16).toString('hex');
    const origin = siteOrigin(req);

    // Stock is taken first (all-or-nothing) and given back if Stripe fails.
    if (!(await reserveStock(order))) {
      res.status(409).json({ error: tr(lang, SOLD_OUT_MESSAGE) });
      return;
    }
    try {
      const stripe = getStripe();
      const toMinor = (kgs: number) => Math.round(kgs * 100);
      const productLines = order.items.map((item) => ({
        quantity: item.quantity,
        price_data: {
          currency: 'kgs',
          unit_amount: toMinor(item.priceKgs),
          product_data: { name: `${item.brandName} — ${item.productName}`.slice(0, 250) },
        },
      }));
      const deliveryLines =
        order.deliveryFeeKgs > 0
          ? [
              {
                quantity: 1,
                price_data: {
                  currency: 'kgs',
                  unit_amount: toMinor(order.deliveryFeeKgs),
                  product_data: {
                    name: tr(lang, {
                      ru: 'Доставка по Бишкеку',
                      kg: 'Бишкек боюнча жеткирүү',
                      en: 'Delivery in Bishkek',
                      ko: '비슈케크 배송',
                    }),
                  },
                },
              },
            ]
          : [];
      const itemizedTotal =
        productLines.reduce((sum, l) => sum + l.price_data.unit_amount * l.quantity, 0) +
        toMinor(order.deliveryFeeKgs) -
        toMinor(order.discountKgs);

      let lineItems = [...productLines, ...deliveryLines];
      let discounts: Array<{ coupon: string }> | undefined;
      if (itemizedTotal !== toMinor(order.totalKgs)) {
        // Totals don't add up line by line (rounding): charge the order as one line.
        lineItems = [
          {
            quantity: 1,
            price_data: {
              currency: 'kgs',
              unit_amount: toMinor(order.totalKgs),
              product_data: { name: `NOVANTÉ #${order.orderNumber}` },
            },
          },
        ];
      } else if (order.discountKgs > 0) {
        const coupon = await stripe.coupons.create({
          amount_off: toMinor(order.discountKgs),
          currency: 'kgs',
          duration: 'once',
          max_redemptions: 1,
          name: order.promoCode ? `Promo ${order.promoCode}` : 'Discount',
        });
        discounts = [{ coupon: coupon.id }];
      }

      const session = await stripe.checkout.sessions.create({
        mode: 'payment',
        line_items: lineItems,
        discounts,
        client_reference_id: order.id,
        metadata: { orderId: order.id, orderNumber: order.orderNumber },
        payment_intent_data: {
          description: `NOVANTÉ #${order.orderNumber}`,
          metadata: { orderId: order.id, orderNumber: order.orderNumber },
        },
        locale: lang === 'en' ? 'en' : lang === 'ko' ? 'ko' : 'ru',
        expires_at: Math.floor(Date.now() / 1000) + 60 * 60, // 1 hour
        success_url: `${origin}/checkout/success?session_id={CHECKOUT_SESSION_ID}`,
        cancel_url: `${origin}/checkout/cancel?order=${encodeURIComponent(order.id)}&token=${cancelToken}`,
      });
      if (!session.url) throw new Error('Stripe did not return a payment page URL.');

      order.stripeSessionId = session.id;
      order.paymentToken = cancelToken;
      db.orders.unshift(order);
      saveDb(db);
      await notifyNewOrder(order); // «Ожидает оплаты»; a short reply follows once it is paid
      saveDb(db);
      res.status(201).json({ url: session.url, orderId: order.id });
    } catch (err) {
      await releaseStock(order).catch((e) => console.error('Stock release failed:', e));
      const stripeErr = err as { type?: string; code?: string; statusCode?: number; message?: string };
      console.error('Stripe checkout error:', stripeErr.type, stripeErr.code, stripeErr.message, err);
      res.status(502).json({
        // Not shown to buyers; lets the owner see why Stripe refused (no secrets included).
        reason: [stripeErr.type, stripeErr.code, stripeErr.statusCode].filter(Boolean).join(' ') || 'unknown',
        error: tr(lang, {
          ru: 'Не удалось открыть страницу оплаты. Попробуйте ещё раз или оформите заказ с оплатой при получении.',
          kg: 'Төлөм барагын ачуу мүмкүн болбоду. Кайра аракет кылыңыз же алганда төлөңүз.',
          en: 'Could not open the payment page. Please try again or choose payment on receipt.',
          ko: '결제 페이지를 열 수 없습니다. 다시 시도하거나 수령 시 결제를 선택해 주세요.',
        }),
      });
    }
  }));

  // Called by /checkout/success: asks Stripe whether the session was paid and records it.
  app.get('/api/checkout/stripe/session', async (req: Request, res: Response) => {
    const sessionId = String(req.query.session_id || '');
    if (!isStripeEnabled() || !/^cs_(test|live)_[A-Za-z0-9]+$/.test(sessionId)) {
      res.status(400).json({ error: 'Invalid session.' });
      return;
    }
    try {
      const session = await getStripe().checkout.sessions.retrieve(sessionId);
      const db = getDb();
      const order = db.orders.find(
        (o) => o.id === session.metadata?.orderId && o.stripeSessionId === session.id
      );
      if (!order) {
        res.status(404).json({ error: 'Order not found.' });
        return;
      }
      const paid = session.payment_status === 'paid' || session.payment_status === 'no_payment_required';
      if (paid && order.paymentStatus !== 'paid') {
        order.paymentStatus = 'paid';
        order.paidAt = new Date().toISOString();
        if (order.status === 'new') order.status = 'confirmed';
        saveDb(db);
        await notifyOrder(order, 'paid');
        saveDb(db);
      }
      res.json({ paid, order: publicOrder(order) });
    } catch (err) {
      console.error('Stripe session lookup error:', err);
      res.status(502).json({ error: 'Could not check the payment.' });
    }
  });

  // Called by /checkout/cancel: the buyer left Stripe without paying.
  // Cancels the order and returns its stock, unless Stripe says it was paid after all.
  app.post('/api/checkout/stripe/cancel', async (req: Request, res: Response) => {
    const { orderId, token } = req.body as { orderId?: string; token?: string };
    const db = getDb();
    const order = db.orders.find((o) => o.id === orderId);
    if (
      !order ||
      !order.paymentToken ||
      typeof token !== 'string' ||
      token.length !== order.paymentToken.length ||
      !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(order.paymentToken))
    ) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (order.paymentStatus !== 'pending' || !order.stripeSessionId) {
      res.json({ order: publicOrder(order) });
      return;
    }
    try {
      const stripe = getStripe();
      const session = await stripe.checkout.sessions.retrieve(order.stripeSessionId);
      if (session.payment_status === 'paid') {
        order.paymentStatus = 'paid';
        order.paidAt = new Date().toISOString();
        if (order.status === 'new') order.status = 'confirmed';
        await notifyOrder(order, 'paid');
      } else {
        if (session.status === 'open') await stripe.checkout.sessions.expire(session.id);
        order.paymentStatus = 'cancelled';
        order.status = 'cancelled';
        await releaseStock(order);
      }
      saveDb(db);
      res.json({ order: publicOrder(order) });
    } catch (err) {
      console.error('Stripe cancel error:', err);
      res.status(502).json({ error: 'Could not cancel the payment.' });
    }
  });

  // ---- Finik (Kyrgyzstan: QR / cards in KGS) ----
  // The browser sends only product ids + quantities (prepareOrder ignores anything else):
  // prices, discount, delivery and the total come from the database on the server.
  // The order turns "paid" ONLY in the signed webhook below, never from the browser.
  app.post('/api/checkout/finik', wrap(async (req: Request, res: Response) => {
    const cfg = finikConfig();
    if (!cfg) {
      res.status(503).json({ error: 'Оплата через Finik пока не подключена.' });
      return;
    }
    const db = getDb();
    const body = req.body as OrderRequestBody;
    const prepared = await prepareOrder(db, body);
    if (!prepared.ok) {
      res.status(400).json({ error: prepared.error });
      return;
    }
    const lang: Language = isLanguage(body.lang) ? body.lang : 'ru';
    const order: Order = {
      ...prepared.order,
      paymentMethod: 'finik',
      paymentStatus: 'pending',
      finikPaymentId: crypto.randomUUID(),
      paymentToken: crypto.randomBytes(16).toString('hex'),
    };
    if (!(order.totalKgs > 0)) {
      res.status(400).json({ error: 'Сумма заказа должна быть больше 0.' });
      return;
    }
    if (!(await orderAllowed(req, res))) return;
    const origin = siteOrigin(req);
    order.finikWebhookUrl = `${origin}/api/payment/webhook`;

    // Stock is taken first (all-or-nothing) and given back if Finik fails.
    if (!(await reserveStock(order))) {
      res.status(409).json({ error: tr(lang, SOLD_OUT_MESSAGE) });
      return;
    }
    try {
      const paymentUrl = await createFinikPayment(cfg, {
        paymentId: order.finikPaymentId!,
        amountKgs: order.totalKgs,
        description: `NOVANTÉ #${order.orderNumber}`,
        redirectUrl: `${origin}/checkout/finik?order=${encodeURIComponent(order.id)}&token=${order.paymentToken}`,
        webhookUrl: order.finikWebhookUrl,
        lang: lang === 'kg' ? 'ky' : lang === 'en' ? 'en' : 'ru',
        merchantName: 'NOVANTE Skincare',
      });
      db.orders.unshift(order);
      saveDb(db);
      await notifyNewOrder(order); // «Ожидает оплаты»; a short reply follows once it is paid
      saveDb(db);
      res.status(201).json({ url: paymentUrl, orderId: order.id });
    } catch (err) {
      await releaseStock(order).catch((e) => console.error('Stock release failed:', e));
      console.error('Finik checkout error:', err instanceof Error ? err.message : err);
      res.status(502).json({
        error: tr(lang, {
          ru: 'Не удалось открыть оплату Finik. Попробуйте ещё раз или выберите оплату при получении.',
          kg: 'Finik төлөмүн ачуу мүмкүн болбоду. Кайра аракет кылыңыз же алганда төлөңүз.',
          en: 'Could not open Finik payment. Please try again or choose payment on receipt.',
          ko: 'Finik 결제를 열 수 없습니다. 다시 시도하거나 수령 시 결제를 선택해 주세요.',
        }),
      });
    }
  }));

  // Finik calls this after a SUCCESSFUL payment (it sends nothing for failed ones).
  // Order of checks: signature (Finik's public key) → our account → our order → exact amount.
  app.post('/api/payment/webhook', wrap(async (req: Request, res: Response) => {
    const cfg = finikConfig();
    if (!cfg) {
      res.status(503).json({ error: 'Finik is not configured.' });
      return;
    }
    const signature = String(req.get('signature') || '');
    const payload = req.body as {
      status?: string;
      amount?: number;
      transactionId?: string;
      fields?: { paymentId?: string; amount?: number };
      data?: { accountId?: string };
    };
    if (!signature || !payload || typeof payload !== 'object') {
      res.status(401).json({ error: 'Missing signature.' });
      return;
    }

    const db = getDb();
    const order = payload.fields?.paymentId
      ? db.orders.find((o) => o.finikPaymentId && o.finikPaymentId === payload.fields!.paymentId)
      : undefined;

    // Finik signs the URL it called. Behind Netlify/Vercel the host/path the server sees can
    // differ from the public one, so also try the exact webhook URL we registered for the order.
    const headersFor = (host: string) => {
      const h: Record<string, string> = { host };
      for (const [name, value] of Object.entries(req.headers)) {
        if (name.toLowerCase().startsWith('x-api-') && typeof value === 'string') h[name.toLowerCase()] = value;
      }
      return h;
    };
    const candidates: Array<{ host: string; path: string }> = [];
    if (order?.finikWebhookUrl) {
      const u = new URL(order.finikWebhookUrl);
      candidates.push({ host: u.host, path: u.pathname });
    }
    const seenHost = req.get('x-forwarded-host') || req.get('host') || '';
    candidates.push({ host: seenHost, path: '/api/payment/webhook' });

    const query = Object.keys(req.query).length
      ? (Object.fromEntries(Object.entries(req.query).map(([k, v]) => [k, String(v)])) as Record<string, string>)
      : null;
    const signatureOk = candidates.some(({ host, path }) =>
      verifySignature(
        { httpMethod: 'POST', path, headers: headersFor(host), queryStringParameters: query, body: payload },
        signature,
        finikPublicKey(cfg.env)
      )
    );
    if (!signatureOk) {
      console.warn('Finik webhook: invalid signature');
      res.status(401).json({ error: 'Invalid signature.' });
      return;
    }

    // Finik signs webhooks for every merchant with the same key: make sure the money is ours.
    if (payload.data?.accountId !== cfg.accountId) {
      console.warn('Finik webhook: foreign accountId');
      res.status(403).json({ error: 'Wrong account.' });
      return;
    }
    if (!order) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (String(payload.status || '').toLowerCase() !== 'succeeded') {
      res.json({ ok: true, ignored: 'status' });
      return;
    }
    // The amount Finik actually charged must equal OUR total for this order.
    const paid = Number(payload.amount);
    if (!Number.isFinite(paid) || Math.abs(paid - order.totalKgs) > 0.005) {
      console.warn(`Finik webhook: amount mismatch for ${order.orderNumber}`);
      res.status(400).json({ error: 'Amount mismatch.' });
      return;
    }

    // Idempotent: Finik retries deliveries; only the first one changes anything.
    if (order.paymentStatus !== 'paid') {
      if (order.paymentStatus === 'cancelled') await forceReserveStock(order); // paid after we expired it
      order.paymentStatus = 'paid';
      order.paidAt = new Date().toISOString();
      order.finikTransactionId = payload.transactionId;
      if (order.status === 'new' || order.status === 'cancelled') order.status = 'confirmed';
      saveDb(db);
      await notifyOrder(order, 'paid');
      saveDb(db);
    }
    res.json({ ok: true });
  }));

  // Return page polls this. Read-only for the buyer: it never marks anything paid.
  // An unpaid Finik order older than FINIK_ORDER_TTL_MS is cancelled and its stock released.
  app.get('/api/checkout/finik/status', wrap(async (req: Request, res: Response) => {
    const orderId = String(req.query.order || '');
    const token = String(req.query.token || '');
    const db = getDb();
    const order = db.orders.find((o) => o.id === orderId && o.paymentMethod === 'finik');
    if (
      !order?.paymentToken ||
      token.length !== order.paymentToken.length ||
      !crypto.timingSafeEqual(Buffer.from(token), Buffer.from(order.paymentToken))
    ) {
      res.status(404).json({ error: 'Order not found.' });
      return;
    }
    if (
      order.paymentStatus === 'pending' &&
      Date.now() - new Date(order.createdAt).getTime() > FINIK_ORDER_TTL_MS
    ) {
      order.paymentStatus = 'cancelled';
      order.status = 'cancelled';
      await releaseStock(order);
      saveDb(db);
    }
    res.json({ order: publicOrder(order) });
  }));

  // Server-side Google Gemini AI Beauty Assistant
  app.post('/api/ai/chat', wrap(async (req: Request, res: Response) => {
    const { messages, language } = req.body as {
      messages?: Array<{ role: 'user' | 'assistant'; text: string }>;
      language?: Language;
    };

    if (!Array.isArray(messages) || messages.length === 0) {
      res.status(400).json({ error: 'Сообщение не может быть пустым.' });
      return;
    }
    // Each answer costs money (Gemini): limit per visitor.
    const aiIp = clientAddress(req);
    const aiWait = await hitAll([
      { bucket: 'ai-ip', key: aiIp, limit: LIMITS.aiPerIp },
      { bucket: 'ai-ip-day', key: aiIp, limit: LIMITS.aiPerIpDay },
    ]);
    if (aiWait > 0) {
      res.setHeader('Retry-After', String(aiWait));
      res.status(429).json({
        error: tr(isLanguage(language) ? language : 'ru', {
          ru: 'Слишком много сообщений подряд. Попробуйте чуть позже или напишите нам в WhatsApp.',
          kg: 'Билдирүүлөр өтө көп. Бир аздан кийин аракет кылыңыз же WhatsApp аркылуу жазыңыз.',
          en: 'Too many messages in a row. Please try again a little later or message us on WhatsApp.',
          ko: '메시지가 너무 많습니다. 잠시 후 다시 시도하거나 WhatsApp으로 문의해 주세요.',
        }),
      });
      return;
    }

    const ai = getGeminiClient();
    if (!ai) {
      res.status(503).json({
        error:
          'Сервис AI-консультанта временно недоступен: не настроен ключ GEMINI_API_KEY на сервере.',
      });
      return;
    }

    const db = getDb();
    const safeLang: Language = isLanguage(language) ? language : 'ru';

    // The whole catalog can't go into the prompt (15 000+ items): give the model the products
    // matching the customer's recent words, plus in-stock bestsellers as a fallback.
    const productClient = await getProductClient();
    const recentUserText = messages
      .filter((m) => m.role === 'user')
      .slice(-3)
      .map((m) => String(m.text || ''))
      .join(' ')
      .slice(0, 500);
    const [matched, popularPicks] = await Promise.all([
      queryProducts(productClient, { q: recentUserText, matchAny: true, pageSize: 40 }),
      queryProducts(productClient, { inStock: true, pageSize: 20 }),
    ]);
    const snapshotProducts = new Map<string, Product>();
    for (const p of [...matched.items, ...popularPicks.items]) snapshotProducts.set(p.id, p);

    const catalogSnapshot = [...snapshotProducts.values()]
      .map((p) => ({
        id: p.id,
        nameRu: p.name.ru,
        nameKg: p.name.kg,
        ...(p.name.en ? { nameEn: p.name.en } : {}),
        ...(p.name.ko ? { nameKo: p.name.ko } : {}),
        brand: p.brandName,
        categories: p.categorySlugs,
        priceKgs: p.priceKgs,
        volume: p.volume || '',
        stock: p.stock,
        inStock: p.stock > 0,
        isLuxury: p.isLuxury,
      descriptionRu: p.description.ru,
      descriptionKg: p.description.kg,
      howToUseRu: p.howToUse.ru,
      howToUseKg: p.howToUse.kg,
      ingredientsProvided: p.ingredients?.trim() ? p.ingredients.trim() : null,
      skinTypes: p.skinTypes,
    }));

    const branchesSnapshot = sanitizeBranchesForPublic(db.branches).map((b) => ({
      nameRu: b.name.ru,
      nameKg: b.name.kg,
      addressRu: formatBranchPublicAddress(b, 'ru'),
      addressKg: formatBranchPublicAddress(b, 'kg'),
      hoursRu: b.hours.ru,
      hoursKg: b.hours.kg,
    }));

    const officialWhatsapp = db.settings.whatsappNumber || '+996777660601';
    const whatsappDigits = officialWhatsapp.replace(/\D/g, '') || '996777660601';

    const systemInstruction = `
Ты — NOVANTÉ AI BEAUTY ASSISTANT, персональный beauty-консультант премиального магазина косметики NOVANTÉ Skincare в Бишкеке (Кыргызстан).
Слоган бренда: «Осознанный уход за кожей!».

ЯЗЫК ОБЩЕНИЯ:
- Сейчас выбран язык интерфейса: ${tr(safeLang, {
      ru: 'РУССКИЙ (отвечай на русском языке, или на языке клиента, если он пишет на другом)',
      kg: 'КЫРГЫЗСКИЙ (отвечай на кыргызском языке, если клиент не пишет явно на другом языке)',
      en: 'АНГЛИЙСКИЙ (отвечай на английском языке, если клиент не пишет явно на другом языке)',
      ko: 'КОРЕЙСКИЙ (отвечай на корейском языке, если клиент не пишет явно на другом языке)',
    })}.
- Свободно общайся на русском, кыргызском, английском и корейском языках.
- Если в каталоге нет названия товара на языке ответа, переведи название аккуратно, сохранив название бренда латиницей. Цены всегда указывай в сомах (сом / som / 솜).

СТРОГИЕ ПРАВИЛА ЧЕСТНОСТИ И БЕЗОПАСНОСТИ:
1. Используй ТОЛЬКО реальные товары из каталога ниже. НИКОГДА не выдумывай названия товаров, цены, наличие на складе или составы (INCI), если в каталоге указано ingredientsProvided: null (честно скажи, что точный состав можно уточнить у консультанта в бутике или менеджера в WhatsApp).
2. Не выдумывай лечебные свойства и медицинские диагнозы. При серьёзных дерматологических проблемах (тяжёлое акне, дерматит, розацеа, аллергия, воспаления) обязательно деликатно рекомендуй обратиться к врачу-дерматологу.
3. Помогай определить тип кожи по ответам клиента (задавай уточняющие вопросы, если данных мало), подбирай утренний и вечерний уход из доступных в наличии товаров, сравнивай средства, указывай точные цены в сомах и наличие.
4. Отвечай на вопросы о магазинах, графике работы (ежедневно с 10:00 до 21:00), самовывозе и доставке по Бишкеку (бесплатно от ${db.settings.freeDeliveryThresholdKgs} сом, иначе ${db.settings.deliveryFeeKgs} сом). Используй только актуальные адреса филиалов из списка ниже.
5. Если клиент хочет оформить заказ, уточнить индивидуальные детали или пообщаться с живым менеджером, укажи официальный WhatsApp магазина: ${officialWhatsapp} (https://wa.me/${whatsappDigits}) и напомни о возможности оформить заказ на сайте или через WhatsApp.
6. Возвращай ответ в JSON: { "reply": "твой вежливый структурированный ответ", "recommendedProductIds": ["id_товара_из_каталога"] }. Включай в recommendedProductIds только те товары из каталога, которые ты реально рекомендуешь в этом ответе.

АКТУАЛЬНЫЙ КАТАЛОГ МАГАЗИНА:
${JSON.stringify(catalogSnapshot)}

АДРЕСА ФИЛИАЛОВ:
${JSON.stringify(branchesSnapshot)}

КОНТАКТЫ МЕНЕДЖЕРА:
WhatsApp: ${officialWhatsapp} (https://wa.me/${whatsappDigits})
Instagram: ${db.settings.instagramHandle} (${db.settings.instagramUrl})
`;

    const formattedTranscript = messages
      .slice(-12)
      .map((m) => `${m.role === 'user' ? 'Клиент' : 'Консультант'}: ${m.text}`)
      .join('\n\n');

    // Fast model first: serverless functions are cut off after ~30 s, and
    // gemini-4-hydrogen took over 45 s per reply in testing.
    const candidateModels = ['gemini-3.1-flash-lite', 'gemini-4-hydrogen'];
    const MODEL_TIMEOUT_MS = 12_000;
    let lastError: unknown = null;

    for (const modelName of candidateModels) {
      const abort = new AbortController();
      const timer = setTimeout(() => abort.abort(), MODEL_TIMEOUT_MS);
      try {
        const response = await ai.models.generateContent({
          model: modelName,
          contents: formattedTranscript,
          config: {
            abortSignal: abort.signal,
            systemInstruction,
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: {
                  type: Type.STRING,
                  description: 'Helpful beauty consultation reply in Russian, Kyrgyz, English or Korean.',
                },
                recommendedProductIds: {
                  type: Type.ARRAY,
                  items: { type: Type.STRING },
                  description: 'Exact IDs of recommended products from the catalog.',
                },
              },
              required: ['reply', 'recommendedProductIds'],
            },
          },
        });

        const rawText = (response.text || '').trim();
        const parsed = JSON.parse(rawText) as {
          reply?: string;
          recommendedProductIds?: string[];
        };

        const safeRecommendedIds = Array.isArray(parsed.recommendedProductIds)
          ? parsed.recommendedProductIds.filter((id) => snapshotProducts.has(id)).slice(0, 4)
          : [];

        res.json({
          reply:
            parsed.reply ||
            tr(safeLang, {
              ru: 'Подскажите, пожалуйста, какой у вас тип кожи и какие задачи ухода для вас приоритетны?',
              kg: 'Териңиздин түрүн жана кам көрүү максатыңызды жазып кетсеңиз, ылайыктуу каражаттарды тандап берем.',
              en: 'Could you tell me your skin type and which skincare goals matter most to you?',
              ko: '피부 타입과 가장 중요하게 생각하시는 스킨케어 고민을 알려 주시겠어요?',
            }),
          recommendedProductIds: safeRecommendedIds,
          recommendedProducts: safeRecommendedIds.map((id) => snapshotProducts.get(id)!),
        });
        return;
      } catch (err) {
        lastError = err;
        console.warn(`Gemini API error with model ${modelName}:`, err);
      } finally {
        clearTimeout(timer);
      }
    }

    console.error('Gemini API exhausted candidate models:', lastError);
    res.status(503).json({
      error:
        tr(safeLang, {
          ru: 'AI-консультант сейчас испытывает временную нагрузку. Пожалуйста, повторите запрос через несколько секунд или свяжитесь с консультантом в WhatsApp.',
          kg: 'AI-консультант азыр жогорку жүктөмдө иштеп жатат. Бир нече секунддан кийин кайра аракет кылыңыз же WhatsApp аркылуу кайрылыңыз.',
          en: 'The AI assistant is busy right now. Please try again in a few seconds or contact a consultant on WhatsApp.',
          ko: 'AI 상담사가 현재 바쁩니다. 잠시 후 다시 시도하시거나 WhatsApp으로 상담원에게 문의해 주세요.',
        }),
    });
  }));

  // ---- Admin sign-in (password from ADMIN_PASSWORD only; session in an HttpOnly cookie) ----
  app.get('/api/admin/auth-status', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.json({ configured: adminPassword() !== null, authenticated: isAdminRequest(req) });
  });

  app.post('/api/admin/login', wrap(async (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    if (!adminPassword()) {
      res.status(503).json({
        error: 'Вход в админку не настроен: добавьте переменную ADMIN_PASSWORD в настройках хостинга.',
      });
      return;
    }
    // Wrong passwords are counted in the database, so the limit holds on every server instance.
    const ip = clientAddress(req);
    const wait = await peek('login-fail', ip, LIMITS.loginFailPerIp);
    if (wait > 0) {
      res.setHeader('Retry-After', String(wait));
      res.status(429).json({ error: `Слишком много попыток. Попробуйте через ${Math.ceil(wait / 60)} мин.` });
      return;
    }
    const { password } = (req.body || {}) as { password?: unknown };
    if (typeof password !== 'string' || !passwordMatches(password)) {
      await hit('login-fail', ip, LIMITS.loginFailPerIp);
      res.status(401).json({ error: 'Неверный пароль.' });
      return;
    }
    await resetLimit('login-fail', ip);
    const token = createSessionToken();
    if (!token) {
      res.status(503).json({ error: 'Вход в админку не настроен.' });
      return;
    }
    setSessionCookie(req, res, token);
    res.json({ ok: true });
  }));

  app.post('/api/admin/logout', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    clearSessionCookie(req, res);
    res.json({ ok: true });
  });

  // Admin protected dashboard fetch
  app.get('/api/admin/dashboard', requireAdmin, wrap(async (_req: Request, res: Response) => {
    const db = getDb();
    const [graphResult, stats] = await Promise.all([
      fetchInstagramGraphPosts(),
      productStats(await getProductClient()),
    ]);
    const completedOrActiveOrders = db.orders.filter((o) => o.status !== 'cancelled');
    const totalRevenueKgs = completedOrActiveOrders.reduce((sum, o) => sum + o.totalKgs, 0);
    const averageCheckKgs =
      completedOrActiveOrders.length > 0
        ? Math.round(totalRevenueKgs / completedOrActiveOrders.length)
        : 0;

    res.json({
      brands: db.brands,
      categories: db.categories,
      // Products are listed page by page via GET /api/admin/products.
      productStats: stats,
      branches: db.branches,
      banners: db.banners,
      instagramPosts: db.instagramPosts,
      instagramGraphConnected: graphResult.connected,
      reviews: db.reviews,
      promoCodes: db.promoCodes,
      orders: db.orders,
      settings: db.settings,
      telegramConfigured: telegramConfig() !== null,
      analytics: {
        totalRevenueKgs,
        ordersCount: db.orders.length,
        averageCheckKgs,
        lowStockCount: stats.lowStock,
      },
    });
  }));

  // Admin: send a test message to the configured Telegram chat(s).
  app.post('/api/admin/telegram/test', requireAdmin, wrap(async (_req: Request, res: Response) => {
    const cfg = telegramConfig();
    if (!cfg) {
      res.status(400).json({
        error: 'Telegram не настроен: добавьте TELEGRAM_BOT_TOKEN и TELEGRAM_CHAT_ID в переменные окружения.',
      });
      return;
    }
    const sent = await sendTelegramMessage(
      cfg,
      '🔔 <b>NOVANTÉ</b>: тестовое сообщение. Уведомления о новых заказах будут приходить сюда.'
    );
    if (Object.keys(sent).length < cfg.chatIds.length) {
      res.status(502).json({
        error:
          'Telegram не принял сообщение. Проверьте токен и chat id, и что вы написали боту /start (для группы — что бот добавлен в неё).',
      });
      return;
    }
    res.json({ ok: true });
  }));

  // Admin: paged product list (all products, including unpublished)
  app.get('/api/admin/products', requireAdmin, wrap(async (req: Request, res: Response) => {
    const sample = String(req.query.sample || '');
    const lowStock = String(req.query.lowStock || '') === '1';
    const page = await queryProducts(await getProductClient(), {
      ...productQueryFrom(req.query),
      includeUnpublished: true,
      sample: sample === 'yes' || sample === 'no' ? sample : undefined,
      maxStock: lowStock ? 5 : undefined,
    });
    res.json(page);
  }));

  // Admin: export products as spreadsheet rows, page by page (the browser builds the file).
  app.get('/api/admin/products/export', requireAdmin, wrap(async (req: Request, res: Response) => {
    const page = await queryProducts(await getProductClient(), {
      includeUnpublished: true,
      sort: 'newest',
      page: Number(req.query.page) || 1,
      pageSize: 100,
    });
    res.json({ fields: IMPORT_FIELDS, rows: page.items.map(productToRow), page: page.page, pages: page.pages, total: page.total });
  }));

  // Admin: bulk import / update from Excel or CSV (rows parsed in the browser, ≤ 1000 per call)
  app.post('/api/admin/products/import', requireAdmin, wrap(async (req: Request, res: Response) => {
    const { rows, createMissing } = req.body as { rows?: ImportRow[]; createMissing?: boolean };
    if (!Array.isArray(rows) || rows.length === 0) {
      res.status(400).json({ error: 'Нет строк для импорта.' });
      return;
    }
    if (rows.length > MAX_IMPORT_ROWS) {
      res.status(400).json({ error: `Не больше ${MAX_IMPORT_ROWS} строк за один запрос.` });
      return;
    }
    const clean: ImportRow[] = rows.map((r, i) => {
      const fields: ImportRow['fields'] = {};
      for (const f of IMPORT_FIELDS) {
        const v = r?.fields?.[f];
        if (v !== undefined && v !== null) fields[f] = String(v).slice(0, 5000);
      }
      return { row: Number(r?.row) || i + 1, fields };
    });
    const db = getDb();
    const result = await importProducts(await getProductClient(), db, clean, {
      createMissing: createMissing !== false,
    });
    if (result.storeChanged) {
      saveDb(db);
      await flushWrites();
    }
    const { storeChanged: _changed, ...body } = result;
    res.json(body);
  }));

  // Secure image upload (JSON base64 payload, MIME + size checked, persisted in SQLite & disk)
  app.post('/api/upload', requireAdmin, (req: Request, res: Response) => {
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };

    const mimeToExt: Record<string, string> = {
      'image/jpeg': '.jpg',
      'image/jpg': '.jpg',
      'image/png': '.png',
      'image/webp': '.webp',
      'image/avif': '.avif',
    };

    const normalizedMime = mimeType?.toLowerCase() || '';
    const ext = mimeToExt[normalizedMime];
    if (!ext || !dataBase64) {
      res.status(400).json({ error: 'Допустимы только изображения JPG, PNG, WEBP или AVIF.' });
      return;
    }

    const base64Clean = dataBase64.includes(',') ? dataBase64.split(',')[1] : dataBase64;
    const buffer = Buffer.from(base64Clean, 'base64');
    if (buffer.length === 0 || buffer.length > 15 * 1024 * 1024) {
      res.status(400).json({ error: 'Размер изображения не должен превышать 15 МБ.' });
      return;
    }

    const safeStem = (filename || 'image')
      .replace(/\.[^/.]+$/, '')
      .replace(/[^a-zA-Z0-9_-]/g, '_')
      .slice(0, 32);
    const finalName = `${safeStem || 'img'}_${Date.now()}_${crypto.randomBytes(3).toString('hex')}${ext}`;
    const resolvedTarget = path.resolve(UPLOADS_DIR, finalName);

    if (!resolvedTarget.startsWith(UPLOADS_DIR + path.sep)) {
      res.status(400).json({ error: 'Некорректное имя файла.' });
      return;
    }

    saveMediaFile(finalName, normalizedMime === 'image/jpg' ? 'image/jpeg' : normalizedMime, buffer);
    try {
      fs.writeFileSync(resolvedTarget, buffer);
    } catch (err) {
      console.warn('Could not cache upload on disk:', err);
    }
    res.json({ url: `/api/media/${finalName}` });
  });

  // Admin: Products CRUD
  app.post('/api/admin/products', requireAdmin, wrap(async (req: Request, res: Response) => {
    const body = req.body as Partial<Product>;
    const ruName = body.name?.ru?.trim() || body.name?.kg?.trim() || '';
    const kgName = body.name?.kg?.trim() || ruName;
    if (!ruName || typeof body.priceKgs !== 'number' || Number.isNaN(body.priceKgs)) {
      res.status(400).json({ error: 'Укажите название товара и цену в сомах.' });
      return;
    }
    if (!isAllowedBrandOrCategoryName(ruName)) {
      res.status(400).json({ error: 'Название товара не соответствует политике ассортимента NOVANTÉ.' });
      return;
    }

    const db = getDb();
    const brand =
      db.brands.find((b) => b.slug === body.brandSlug) ||
      db.brands[0];
    if (!brand) {
      res.status(400).json({ error: 'Выбранный бренд не найден.' });
      return;
    }

    const id = `prod-${crypto.randomUUID().slice(0, 8)}`;
    const slug = `${brand.slug}-${Date.now()}`;
    const selectedCats = Array.isArray(body.categorySlugs) && body.categorySlugs.length > 0
      ? body.categorySlugs
      : ['korean-cosmetics'];
    const newProduct: Product = {
      id,
      slug,
      sku: body.sku?.trim() || `NV-${Date.now().toString().slice(-5)}`,
      name: {
        ru: ruName,
        kg: kgName,
      },
      brandSlug: brand.slug,
      brandName: brand.name,
      categorySlugs: Array.from(new Set([...selectedCats, brand.slug])),
      priceKgs: Math.max(0, Math.round(body.priceKgs)),
      oldPriceKgs: body.oldPriceKgs ? Math.max(0, Math.round(body.oldPriceKgs)) : undefined,
      volume: body.volume?.trim() || '',
      imageUrl: body.imageUrl?.trim() || '/src/assets/images/product_veranum_serum_1796293318243.jpg',
      description: {
        ru: body.description?.ru?.trim() || body.description?.kg?.trim() || '',
        kg: body.description?.kg?.trim() || body.description?.ru?.trim() || '',
      },
      ingredients: body.ingredients?.trim() || '',
      howToUse: {
        ru: body.howToUse?.ru?.trim() || body.howToUse?.kg?.trim() || '',
        kg: body.howToUse?.kg?.trim() || body.howToUse?.ru?.trim() || '',
      },
      stock: Math.max(0, Math.floor(Number(body.stock) || 0)),
      isLuxury: Boolean(body.isLuxury),
      isBestseller: Boolean(body.isBestseller),
      isNew: body.isNew !== undefined ? Boolean(body.isNew) : true,
      isPublished: body.isPublished !== undefined ? Boolean(body.isPublished) : true,
      isSample: false,
      skinTypes: Array.isArray(body.skinTypes) ? body.skinTypes : ['all'],
      concerns: Array.isArray(body.concerns) ? body.concerns : [],
      createdAt: new Date().toISOString(),
    };

    const client = await getProductClient();
    if (body.sku?.trim() && (await getProductsBySkus(client, [newProduct.sku])).size > 0) {
      res.status(400).json({ error: `Товар с артикулом ${newProduct.sku} уже есть.` });
      return;
    }
    await upsertProducts(client, [newProduct]);
    res.status(201).json({ product: newProduct });
  }));

  app.put('/api/admin/products/:id', requireAdmin, wrap(async (req: Request, res: Response) => {
    const db = getDb();
    const client = await getProductClient();
    const existing = await getProduct(client, String(req.params.id), true);
    if (!existing || existing.id !== req.params.id) {
      res.status(404).json({ error: 'Товар не найден.' });
      return;
    }

    const body = req.body as Partial<Product>;
    const brand = body.brandSlug ? db.brands.find((b) => b.slug === body.brandSlug) : undefined;
    const candidateName = body.name?.ru?.trim() || body.name?.kg?.trim();
    if (candidateName && !isAllowedBrandOrCategoryName(candidateName)) {
      res.status(400).json({ error: 'Название товара не соответствует политике ассортимента NOVANTÉ.' });
      return;
    }

    const updated: Product = {
      ...existing,
      sku: body.sku !== undefined ? body.sku.trim() : existing.sku,
      name: body.name
        ? {
            ...existing.name,
            ru: body.name.ru?.trim() || body.name.kg?.trim() || existing.name.ru,
            kg: body.name.kg?.trim() || body.name.ru?.trim() || existing.name.kg,
          }
        : existing.name,
      brandSlug: brand ? brand.slug : existing.brandSlug,
      brandName: brand ? brand.name : existing.brandName,
      categorySlugs: Array.isArray(body.categorySlugs) ? body.categorySlugs : existing.categorySlugs,
      priceKgs: typeof body.priceKgs === 'number' ? Math.max(0, Math.round(body.priceKgs)) : existing.priceKgs,
      oldPriceKgs: body.oldPriceKgs !== undefined ? (body.oldPriceKgs ? Math.round(body.oldPriceKgs) : undefined) : existing.oldPriceKgs,
      volume: body.volume !== undefined ? body.volume.trim() : existing.volume,
      imageUrl: body.imageUrl?.trim() || existing.imageUrl,
      description: body.description
        ? {
            ...existing.description,
            ru: body.description.ru?.trim() ?? existing.description.ru,
            kg: body.description.kg?.trim() ?? existing.description.kg,
          }
        : existing.description,
      ingredients: body.ingredients !== undefined ? body.ingredients.trim() : existing.ingredients,
      howToUse: body.howToUse
        ? {
            ...existing.howToUse,
            ru: body.howToUse.ru?.trim() ?? existing.howToUse.ru,
            kg: body.howToUse.kg?.trim() ?? existing.howToUse.kg,
          }
        : existing.howToUse,
      stock: typeof body.stock === 'number' ? Math.max(0, Math.floor(body.stock)) : existing.stock,
      isLuxury: body.isLuxury !== undefined ? Boolean(body.isLuxury) : existing.isLuxury,
      isBestseller: body.isBestseller !== undefined ? Boolean(body.isBestseller) : existing.isBestseller,
      isNew: body.isNew !== undefined ? Boolean(body.isNew) : existing.isNew,
      isPublished:
        body.isPublished !== undefined
          ? Boolean(body.isPublished)
          : existing.isPublished !== false,
      isSample: body.isSample !== undefined ? Boolean(body.isSample) : false,
    };

    if (updated.sku !== existing.sku && updated.sku) {
      const clash = (await getProductsBySkus(client, [updated.sku])).get(updated.sku);
      if (clash && clash.id !== existing.id) {
        res.status(400).json({ error: `Артикул ${updated.sku} уже занят другим товаром.` });
        return;
      }
    }
    await upsertProducts(client, [updated]);
    res.json({ product: updated });
  }));

  app.post('/api/admin/products/clear-samples', requireAdmin, wrap(async (_req: Request, res: Response) => {
    const client = await getProductClient();
    const removedCount = await deleteSampleProducts(client);
    const stats = await productStats(client);
    res.json({ removedCount, remainingCount: stats.total });
  }));

  app.delete('/api/admin/products/:id', requireAdmin, wrap(async (req: Request, res: Response) => {
    await deleteProduct(await getProductClient(), String(req.params.id));
    res.json({ ok: true });
  }));

  // Admin: Categories & Brands
  app.post('/api/admin/categories', requireAdmin, (req: Request, res: Response) => {
    const { nameRu, nameKg, descriptionRu } = req.body as {
      nameRu?: string;
      nameKg?: string;
      descriptionRu?: string;
    };
    if (!nameRu?.trim() || !isAllowedBrandOrCategoryName(nameRu)) {
      res.status(400).json({ error: 'Укажите допустимое название категории.' });
      return;
    }
    const db = getDb();
    const slug = nameRu
      .trim()
      .toLowerCase()
      .replace(/[^a-z0-9а-яё]+/gi, '-')
      .replace(/^-|-$/g, '') || `cat-${Date.now()}`;
    const newCat: Category = {
      id: `cat-${crypto.randomUUID().slice(0, 6)}`,
      slug,
      name: { ru: nameRu.trim(), kg: nameKg?.trim() || nameRu.trim() },
      description: { ru: descriptionRu?.trim() || '', kg: descriptionRu?.trim() || '' },
      sortOrder: db.categories.length + 1,
    };
    db.categories.push(newCat);
    saveDb(db);
    res.status(201).json({ category: newCat });
  });

  app.delete('/api/admin/categories/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.categories = db.categories.filter((c) => c.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  app.post('/api/admin/brands', requireAdmin, (req: Request, res: Response) => {
    const { name, origin, descriptionRu } = req.body as {
      name?: string;
      origin?: string;
      descriptionRu?: string;
    };
    if (!name?.trim() || !isAllowedBrandOrCategoryName(name)) {
      res.status(400).json({ error: 'Укажите допустимое название бренда.' });
      return;
    }
    const db = getDb();
    const newBrand: Brand = {
      id: `brand-${crypto.randomUUID().slice(0, 6)}`,
      slug: name.trim().toLowerCase().replace(/[^a-z0-9]+/g, '-'),
      name: name.trim().toUpperCase(),
      origin: origin?.trim() || 'Республика Корея',
      description: { ru: descriptionRu?.trim() || '', kg: descriptionRu?.trim() || '' },
      isFeatured: true,
    };
    db.brands.push(newBrand);
    saveDb(db);
    res.status(201).json({ brand: newBrand });
  });

  app.delete('/api/admin/brands/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.brands = db.brands.filter((b) => b.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Orders
  app.patch('/api/admin/orders/:id', requireAdmin, (req: Request, res: Response) => {
    const { status } = req.body as { status?: OrderStatus };
    const allowed: OrderStatus[] = ['new', 'confirmed', 'ready', 'completed', 'cancelled'];
    if (!status || !allowed.includes(status)) {
      res.status(400).json({ error: 'Недопустимый статус заказа.' });
      return;
    }
    const db = getDb();
    const order = db.orders.find((o) => o.id === req.params.id);
    if (!order) {
      res.status(404).json({ error: 'Заказ не найден.' });
      return;
    }
    order.status = status;
    saveDb(db);
    res.json({ order });
  });

  // Admin: Branches CRUD (create, edit, photo update/remove, delete)
  app.post('/api/admin/branches', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<StoreBranch>;
    const nameRu = body.name?.ru?.trim() || body.name?.kg?.trim() || '';
    const nameKg = body.name?.kg?.trim() || nameRu;
    if (!nameRu) {
      res.status(400).json({ error: 'Укажите название филиала.' });
      return;
    }

    const streetRu = body.streetAddress?.ru?.trim() || body.streetAddress?.kg?.trim() || '';
    const streetKg = body.streetAddress?.kg?.trim() || streetRu;
    const houseNumber = body.houseNumber?.trim() || '';
    const landmarkRu = body.mallOrLandmark?.ru?.trim() || body.mallOrLandmark?.kg?.trim() || '';
    const landmarkKg = body.mallOrLandmark?.kg?.trim() || landmarkRu;
    const cityRu = body.city?.ru?.trim() || 'Бишкек, Кыргызстан';
    const cityKg = body.city?.kg?.trim() || cityRu;
    const hoursRu = body.hours?.ru?.trim() || 'Ежедневно с 10:00 до 21:00';
    const hoursKg = body.hours?.kg?.trim() || 'Күн сайын саат 10:00дөн 21:00гө чейин';

    const db = getDb();
    const newBranch: StoreBranch = {
      id: `branch-${crypto.randomUUID().slice(0, 6)}`,
      name: { ru: nameRu, kg: nameKg },
      mallOrLandmark: { ru: landmarkRu, kg: landmarkKg },
      streetAddress: { ru: streetRu, kg: streetKg },
      houseNumber,
      houseNumberVerified: body.houseNumberVerified !== undefined ? Boolean(body.houseNumberVerified) : true,
      city: { ru: cityRu, kg: cityKg },
      hours: { ru: hoursRu, kg: hoursKg },
      mapSearchQuery:
        body.mapSearchQuery?.trim() ||
        [streetRu, houseNumber, cityRu].filter(Boolean).join(', '),
      imageUrl: body.imageUrl?.trim() || '',
    };

    db.branches.push(newBranch);
    saveDb(db);
    res.status(201).json({ branch: newBranch });
  });

  app.put('/api/admin/branches/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    const branch = db.branches.find((b) => b.id === req.params.id);
    if (!branch) {
      res.status(404).json({ error: 'Филиал не найден.' });
      return;
    }
    const body = req.body as Partial<StoreBranch>;
    if (body.name) {
      branch.name = {
        ...branch.name,
        ru: body.name.ru?.trim() || body.name.kg?.trim() || branch.name.ru,
        kg: body.name.kg?.trim() || body.name.ru?.trim() || branch.name.kg,
      };
    }
    if (body.mallOrLandmark) {
      branch.mallOrLandmark = {
        ...branch.mallOrLandmark,
        ru: body.mallOrLandmark.ru?.trim() ?? branch.mallOrLandmark.ru,
        kg: body.mallOrLandmark.kg?.trim() ?? branch.mallOrLandmark.kg,
      };
    }
    if (body.streetAddress) {
      branch.streetAddress = {
        ...branch.streetAddress,
        ru: body.streetAddress.ru?.trim() ?? branch.streetAddress.ru,
        kg: body.streetAddress.kg?.trim() ?? branch.streetAddress.kg,
      };
    }
    if (body.city) {
      branch.city = {
        ...branch.city,
        ru: body.city.ru?.trim() || branch.city.ru,
        kg: body.city.kg?.trim() || branch.city.kg,
      };
    }
    if (body.houseNumber !== undefined) branch.houseNumber = body.houseNumber.trim();
    if (body.houseNumberVerified !== undefined) {
      branch.houseNumberVerified = Boolean(body.houseNumberVerified);
    }
    if (body.hours) {
      branch.hours = {
        ...branch.hours,
        ru: body.hours.ru?.trim() || branch.hours.ru,
        kg: body.hours.kg?.trim() || branch.hours.kg,
      };
    }
    if (body.mapSearchQuery !== undefined) branch.mapSearchQuery = body.mapSearchQuery.trim();
    if (body.imageUrl !== undefined) branch.imageUrl = body.imageUrl.trim();
    saveDb(db);
    res.json({ branch });
  });

  app.delete('/api/admin/branches/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    if (db.branches.length <= 1) {
      res.status(400).json({ error: 'Должен остаться хотя бы один действующий филиал.' });
      return;
    }
    const before = db.branches.length;
    db.branches = db.branches.filter((b) => b.id !== req.params.id);
    if (db.branches.length === before) {
      res.status(404).json({ error: 'Филиал не найден.' });
      return;
    }
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Banners
  app.post('/api/admin/banners', requireAdmin, (req: Request, res: Response) => {
    const body = req.body as Partial<Banner>;
    if (!body.title?.ru?.trim()) {
      res.status(400).json({ error: 'Укажите заголовок баннера.' });
      return;
    }
    const db = getDb();
    const banner: Banner = {
      id: `banner-${crypto.randomUUID().slice(0, 6)}`,
      title: { ru: body.title.ru.trim(), kg: body.title.kg?.trim() || body.title.ru.trim() },
      subtitle: {
        ru: body.subtitle?.ru?.trim() || '',
        kg: body.subtitle?.kg?.trim() || body.subtitle?.ru?.trim() || '',
      },
      ctaText: {
        ru: body.ctaText?.ru?.trim() || 'Перейти в каталог',
        kg: body.ctaText?.kg?.trim() || 'Каталогго өтүү',
      },
      ctaLink: body.ctaLink?.trim() || '/catalog',
      imageUrl: body.imageUrl?.trim() || '/src/assets/images/hero_novante_editorial_1796293317515.jpg',
      active: body.active !== undefined ? Boolean(body.active) : true,
    };
    db.banners.unshift(banner);
    saveDb(db);
    res.status(201).json({ banner });
  });

  app.patch('/api/admin/banners/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    const banner = db.banners.find((b) => b.id === req.params.id);
    if (!banner) {
      res.status(404).json({ error: 'Баннер не найден.' });
      return;
    }
    const body = req.body as Partial<Banner>;
    if (body.title) banner.title = body.title;
    if (body.subtitle) banner.subtitle = body.subtitle;
    if (body.ctaText) banner.ctaText = body.ctaText;
    if (body.ctaLink) banner.ctaLink = body.ctaLink;
    if (body.imageUrl) banner.imageUrl = body.imageUrl;
    if (body.active !== undefined) banner.active = Boolean(body.active);
    saveDb(db);
    res.json({ banner });
  });

  app.delete('/api/admin/banners/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.banners = db.banners.filter((b) => b.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Manual Instagram Posts
  app.post('/api/admin/instagram', requireAdmin, (req: Request, res: Response) => {
    const { mediaUrl, caption, permalink, mediaType } = req.body as {
      mediaUrl?: string;
      caption?: string;
      permalink?: string;
      mediaType?: 'IMAGE' | 'REELS' | 'CAROUSEL';
    };

    if (!mediaUrl?.trim() || !permalink?.trim()) {
      res.status(400).json({ error: 'Укажите изображение и ссылку на публикацию в Instagram.' });
      return;
    }

    const db = getDb();
    const post: InstagramPost = {
      id: `ig-manual-${crypto.randomUUID().slice(0, 6)}`,
      mediaUrl: mediaUrl.trim(),
      caption: caption?.trim() || '',
      permalink: permalink.trim(),
      mediaType: mediaType || 'IMAGE',
      publishedAt: new Date().toISOString(),
      source: 'manual',
    };
    db.instagramPosts.unshift(post);
    saveDb(db);
    res.status(201).json({ post });
  });

  app.delete('/api/admin/instagram/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.instagramPosts = db.instagramPosts.filter((p) => p.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Promo Codes
  app.post('/api/admin/promos', requireAdmin, (req: Request, res: Response) => {
    const { code, discountPercent, minOrderKgs } = req.body as Partial<PromoCode>;
    if (!code?.trim() || !discountPercent) {
      res.status(400).json({ error: 'Укажите промокод и размер скидки (%).' });
      return;
    }
    const db = getDb();
    const promo: PromoCode = {
      code: code.trim().toUpperCase(),
      discountPercent: Math.min(90, Math.max(1, Math.round(discountPercent))),
      minOrderKgs: Math.max(0, Math.round(minOrderKgs || 0)),
      active: true,
    };
    db.promoCodes = [promo, ...db.promoCodes.filter((p) => p.code !== promo.code)];
    saveDb(db);
    res.status(201).json({ promo });
  });

  app.delete('/api/admin/promos/:code', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.promoCodes = db.promoCodes.filter((p) => p.code !== req.params.code);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Reviews moderation
  app.patch('/api/admin/reviews/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    const review = db.reviews.find((r) => r.id === req.params.id);
    if (!review) {
      res.status(404).json({ error: 'Отзыв не найден.' });
      return;
    }
    review.approved = Boolean((req.body as { approved?: boolean }).approved);
    saveDb(db);
    res.json({ review });
  });

  app.delete('/api/admin/reviews/:id', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    db.reviews = db.reviews.filter((r) => r.id !== req.params.id);
    saveDb(db);
    res.json({ ok: true });
  });

  // Admin: Site Settings (WhatsApp, Delivery thresholds)
  app.put('/api/admin/settings', requireAdmin, (req: Request, res: Response) => {
    const db = getDb();
    const body = req.body as Partial<typeof db.settings>;
    if (body.whatsappNumber !== undefined) {
      db.settings.whatsappNumber = body.whatsappNumber.trim();
    }
    if (body.instagramUrl !== undefined && body.instagramUrl.trim()) {
      db.settings.instagramUrl = body.instagramUrl.trim();
    }
    if (typeof body.freeDeliveryThresholdKgs === 'number') {
      db.settings.freeDeliveryThresholdKgs = Math.max(0, Math.round(body.freeDeliveryThresholdKgs));
    }
    if (typeof body.deliveryFeeKgs === 'number') {
      db.settings.deliveryFeeKgs = Math.max(0, Math.round(body.deliveryFeeKgs));
    }
    if (typeof body.announcementEnabled === 'boolean') {
      db.settings.announcementEnabled = body.announcementEnabled;
    }
    if (body.announcementItems !== undefined) {
      db.settings.announcementItems = cleanAnnouncementItems(body.announcementItems);
    }
    saveDb(db);
    res.json({ settings: db.settings });
  });

  // Errors from async routes (see wrap): JSON 500 instead of a hanging request.
  app.use('/api', (err: unknown, _req: Request, res: Response, _next: NextFunction) => {
    // Request-body problems (too large, broken JSON) are the client's: answer 413/400, not 500.
    const type = (err as { type?: string })?.type;
    if (type === 'entity.too.large') {
      if (!res.headersSent) res.status(413).json({ error: 'Слишком большой запрос.' });
      return;
    }
    if (type === 'entity.parse.failed' || type === 'encoding.unsupported' || type === 'charset.unsupported') {
      if (!res.headersSent) res.status(400).json({ error: 'Некорректный запрос.' });
      return;
    }
    console.error('API error:', err);
    if (!res.headersSent) res.status(500).json({ error: 'Внутренняя ошибка сервера. Попробуйте ещё раз.' });
  });

  return app;
}

async function startServer() {
  const app = createApp();

  // Frontend serving (Vite dev middleware or static dist/)
  if (process.env.NODE_ENV !== 'production') {
    // Non-literal specifier: keeps serverless bundlers from pulling Vite into the function.
    const viteModule = 'vite';
    const { createServer: createViteServer } = (await import(viteModule)) as typeof import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    // Product/category pages get their meta tags from the server; in development the
    // HTML template is Vite's transformed index.html.
    setIndexHtmlProvider((url) =>
      vite.transformIndexHtml(url, fs.readFileSync(path.resolve(process.cwd(), 'index.html'), 'utf8'))
    );
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`NOVANTÉ Skincare server listening on http://localhost:${PORT}`);
  });
}

// On Vercel (api/index.ts) and Netlify (netlify/functions/api.ts) the app is
// served by a function; locally this file is the entry point.
if (!IS_SERVERLESS) {
  startServer().catch((err) => {
    console.error('Fatal server error:', err);
    process.exit(1);
  });
}
