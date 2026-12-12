// Technical SEO: robots.txt, sitemaps for the whole catalog, per-page <title>/<meta> in the
// HTML that search engines receive, and X-Robots-Tag so only the main .kg domain is indexed.
//
// Configuration (optional):
//   SITE_URL  the main address, e.g. https://novante.kg. Used for canonical links and sitemap
//             URLs. Without it, any *.kg host is treated as the main domain.
import fs from 'node:fs';
import path from 'node:path';
import type { Express, NextFunction, Request, Response } from 'express';
import type { Product } from '../src/types/store';
import { categorySeo, clip, DEFAULT_DESCRIPTION, DEFAULT_TITLE, productSeo, SITE_NAME } from '../src/utils/seoText.js';
import { getDb, getProductClient, loadDb } from './db.js';
import { getProduct } from './products.js';

/** Products per sitemap file (the protocol allows up to 50 000; smaller files are fetched faster). */
export const SITEMAP_PAGE_SIZE = 5000;

const NOINDEX = 'noindex, nofollow';

function configuredSiteUrl(): URL | null {
  const raw = (process.env.SITE_URL || '').trim();
  if (!raw) return null;
  try {
    const url = new URL(/^https?:\/\//i.test(raw) ? raw : `https://${raw}`);
    return url;
  } catch {
    return null;
  }
}

const bareHost = (host: string) => host.toLowerCase().replace(/:\d+$/, '').replace(/^www\./, '');

function requestHost(req: Request): string {
  return String(req.get('x-forwarded-host') || req.get('host') || '').split(',')[0].trim();
}

/** Only the main domain may be indexed: SITE_URL's host, or any *.kg host when it is unset. */
export function isIndexableHost(host: string): boolean {
  const h = bareHost(host);
  if (!h) return false;
  const site = configuredSiteUrl();
  if (site) return h === bareHost(site.host);
  return h.endsWith('.kg');
}

/** Absolute origin for canonical links and sitemap entries. */
export function publicOrigin(req: Request): string {
  const site = configuredSiteUrl();
  if (site) return site.origin;
  const proto = String(req.get('x-forwarded-proto') || req.protocol || 'https').split(',')[0].trim();
  return `${proto}://${requestHost(req)}`;
}

export function robotsTxt(origin: string): string {
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /admin',
    'Disallow: /cart',
    'Disallow: /checkout',
    'Disallow: /api/admin/',
    // Search and filter variations of the catalog are not separate pages.
    'Disallow: /catalog?',
    'Disallow: /*?q=',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

const xmlEsc = (s: string) =>
  s.replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;' })[c]!);

const urlEntry = (loc: string, priority?: string) =>
  `<url><loc>${xmlEsc(loc)}</loc>${priority ? `<priority>${priority}</priority>` : ''}</url>`;

const urlset = (entries: string[]) =>
  `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`;

async function publishedCount(): Promise<number> {
  const client = await getProductClient();
  const res = await client.execute('SELECT count(*) AS n FROM products WHERE is_published = 1');
  return Number(res.rows[0]?.n ?? 0);
}

export async function sitemapIndexXml(origin: string): Promise<string> {
  const pages = Math.max(1, Math.ceil((await publishedCount()) / SITEMAP_PAGE_SIZE));
  const files = ['sitemap-pages.xml'];
  for (let i = 1; i <= pages; i++) files.push(`sitemap-products-${i}.xml`);
  const today = new Date().toISOString().slice(0, 10);
  return (
    `<?xml version="1.0" encoding="UTF-8"?>\n<sitemapindex xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    files.map((f) => `<sitemap><loc>${xmlEsc(`${origin}/${f}`)}</loc><lastmod>${today}</lastmod></sitemap>`).join('\n') +
    `\n</sitemapindex>\n`
  );
}

/** Home, main sections, legal pages, every category and every brand. */
export async function sitemapPagesXml(origin: string): Promise<string> {
  await loadDb();
  const db = getDb();
  const entries = [
    urlEntry(`${origin}/`, '1.0'),
    urlEntry(`${origin}/catalog`, '0.9'),
    urlEntry(`${origin}/luxury`, '0.7'),
    urlEntry(`${origin}/stores`, '0.6'),
    urlEntry(`${origin}/instagram`, '0.4'),
    urlEntry(`${origin}/legal/offer`, '0.2'),
    urlEntry(`${origin}/legal/privacy`, '0.2'),
    urlEntry(`${origin}/legal/returns`, '0.2'),
  ];
  const slugs = new Set<string>();
  for (const c of db.categories) slugs.add(c.slug);
  for (const b of db.brands) slugs.add(b.slug);
  for (const slug of slugs) entries.push(urlEntry(`${origin}/catalog/${encodeURIComponent(slug)}`, '0.8'));
  return urlset(entries);
}

/** Published products, page `page` (1-based) of SITEMAP_PAGE_SIZE; null if the page is empty. */
export async function sitemapProductsXml(origin: string, page: number): Promise<string | null> {
  const client = await getProductClient();
  const res = await client.execute({
    sql: 'SELECT slug FROM products WHERE is_published = 1 ORDER BY id LIMIT ? OFFSET ?',
    args: [SITEMAP_PAGE_SIZE, (page - 1) * SITEMAP_PAGE_SIZE],
  });
  if (res.rows.length === 0 && page > 1) return null;
  return urlset(res.rows.map((r) => urlEntry(`${origin}/product/${encodeURIComponent(String(r.slug))}`, '0.7')));
}

// ---- HTML with page-specific meta tags ----

type IndexHtmlProvider = (url: string) => Promise<string>;
let devIndexHtml: IndexHtmlProvider | null = null;

/** Local development: index.html transformed by Vite (set by server.ts). */
export function setIndexHtmlProvider(fn: IndexHtmlProvider): void {
  devIndexHtml = fn;
}

let cachedHtml: { html: string; at: number } | null = null;

/** The built index.html: from disk when bundled with the function, else from the CDN. */
async function baseIndexHtml(req: Request): Promise<string> {
  if (devIndexHtml) return devIndexHtml(req.originalUrl);
  if (cachedHtml && Date.now() - cachedHtml.at < 5 * 60_000) return cachedHtml.html;
  const candidates = [path.resolve(process.cwd(), 'dist', 'index.html'), path.resolve(process.cwd(), '..', 'dist', 'index.html')];
  for (const file of candidates) {
    if (fs.existsSync(file)) {
      cachedHtml = { html: fs.readFileSync(file, 'utf8'), at: Date.now() };
      return cachedHtml.html;
    }
  }
  const proto = String(req.get('x-forwarded-proto') || 'https').split(',')[0].trim();
  const res = await fetch(`${proto}://${requestHost(req)}/index.html`, { signal: AbortSignal.timeout(5000) });
  if (!res.ok) throw new Error(`index.html: HTTP ${res.status}`);
  cachedHtml = { html: await res.text(), at: Date.now() };
  return cachedHtml.html;
}

const attrEsc = (s: string) =>
  s.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]!);

export interface PageMeta {
  title: string;
  description: string;
  canonical?: string;
  image?: string;
  type?: 'website' | 'product';
  jsonLd?: object;
  noindex?: boolean;
}

/** Replaces the default title/description/OG tags of index.html with the page's own. */
export function injectMeta(html: string, meta: PageMeta): string {
  const t = attrEsc(meta.title);
  const d = attrEsc(meta.description);
  let out = html
    .replace(/<title>[\s\S]*?<\/title>/, `<title>${t}</title>`)
    .replace(/<meta\s+name="description"[\s\S]*?\/>/, `<meta name="description" content="${d}" />`)
    .replace(/<meta\s+property="og:title"[\s\S]*?\/>/, `<meta property="og:title" content="${t}" />`)
    .replace(/<meta\s+property="og:description"[\s\S]*?\/>/, `<meta property="og:description" content="${d}" />`)
    .replace(/<meta\s+property="og:type"[\s\S]*?\/>/, `<meta property="og:type" content="${meta.type || 'website'}" />`)
    .replace(/<meta\s+name="twitter:title"[\s\S]*?\/>/, `<meta name="twitter:title" content="${t}" />`)
    .replace(/<meta\s+name="twitter:description"[\s\S]*?\/>/, `<meta name="twitter:description" content="${d}" />`);
  if (meta.image) {
    // The page's own picture (e.g. the product photo) replaces the site-wide preview image;
    // the size/type tags describe the default image only, so they go.
    const img = attrEsc(meta.image);
    out = out
      .replace(/<meta\s+property="og:image:(?:width|height|type)"[^>]*>\s*/g, '')
      .replace(/<meta\s+property="og:image:alt"[^>]*>/, `<meta property="og:image:alt" content="${t}" />`)
      .replace(/<meta\s+property="og:image"[^>]*>/, `<meta property="og:image" content="${img}" />`)
      .replace(/<meta\s+name="twitter:image"[^>]*>/, `<meta name="twitter:image" content="${img}" />`);
  }
  const extra: string[] = [];
  if (meta.noindex) extra.push(`<meta name="robots" content="${NOINDEX}" />`);
  if (meta.canonical) {
    extra.push(`<link rel="canonical" href="${attrEsc(meta.canonical)}" />`);
    extra.push(`<meta property="og:url" content="${attrEsc(meta.canonical)}" />`);
  }
  if (meta.image && !/<meta\s+property="og:image"/.test(out)) {
    extra.push(`<meta property="og:image" content="${attrEsc(meta.image)}" />`);
  }
  if (meta.jsonLd) {
    // "<" is escaped so the JSON can never close the script tag.
    extra.push(`<script type="application/ld+json">${JSON.stringify(meta.jsonLd).replace(/</g, '\\u003c')}</script>`);
  }
  if (extra.length) out = out.replace('</head>', `    ${extra.join('\n    ')}\n  </head>`);
  return out;
}

const absolute = (origin: string, url: string) => (/^https?:\/\//i.test(url) ? url : `${origin}${url.startsWith('/') ? '' : '/'}${url}`);

function productJsonLd(p: Product, origin: string, url: string, description: string): object {
  return {
    '@context': 'https://schema.org',
    '@type': 'Product',
    name: p.name?.ru || p.sku,
    sku: p.sku,
    image: p.imageUrl ? [absolute(origin, p.imageUrl)] : undefined,
    description,
    brand: p.brandName ? { '@type': 'Brand', name: p.brandName } : undefined,
    offers: {
      '@type': 'Offer',
      url,
      priceCurrency: 'KGS',
      price: p.priceKgs,
      availability: p.stock > 0 ? 'https://schema.org/InStock' : 'https://schema.org/BackOrder',
      areaServed: { '@type': 'City', name: 'Бишкек' },
      seller: { '@type': 'Organization', name: SITE_NAME },
    },
  };
}

export async function productPageMeta(req: Request, slug: string): Promise<{ status: number; meta: PageMeta }> {
  const origin = publicOrigin(req);
  const product = await getProduct(await getProductClient(), slug, false);
  if (!product) {
    return {
      status: 404,
      meta: { title: `Товар не найден | ${SITE_NAME}`, description: DEFAULT_DESCRIPTION, noindex: true },
    };
  }
  const { title, description } = productSeo(product);
  const canonical = `${origin}/product/${encodeURIComponent(product.slug)}`;
  return {
    status: 200,
    meta: {
      title,
      description,
      canonical,
      type: 'product',
      image: product.imageUrl ? absolute(origin, product.imageUrl) : undefined,
      jsonLd: productJsonLd(product, origin, canonical, clip(product.description?.ru || description, 300)),
    },
  };
}

export async function categoryPageMeta(req: Request, slug: string): Promise<{ status: number; meta: PageMeta }> {
  await loadDb();
  const db = getDb();
  const origin = publicOrigin(req);
  const cat = db.categories.find((c) => c.slug === slug);
  const brand = db.brands.find((b) => b.slug === slug);
  const name = cat?.name.ru || brand?.name;
  if (!name) {
    return { status: 404, meta: { title: DEFAULT_TITLE, description: DEFAULT_DESCRIPTION, noindex: true } };
  }
  const seo = categorySeo(name, cat || (brand ? { description: brand.description } : undefined));
  return { status: 200, meta: { ...seo, canonical: `${origin}/catalog/${encodeURIComponent(slug)}` } };
}

// ---- Express wiring ----

/** X-Robots-Tag: noindex for every host except the main domain (e.g. *.vercel.app). */
export function robotsHeaderMiddleware(req: Request, res: Response, next: NextFunction): void {
  if (!isIndexableHost(requestHost(req))) res.setHeader('X-Robots-Tag', NOINDEX);
  next();
}

const CDN_CACHE = 'Vercel-CDN-Cache-Control';

export function registerSeoRoutes(app: Express): void {
  app.get('/robots.txt', (req: Request, res: Response) => {
    res.type('text/plain; charset=utf-8');
    res.setHeader(CDN_CACHE, 'max-age=3600');
    res.send(robotsTxt(publicOrigin(req)));
  });

  const sendXml = (res: Response, xml: string) => {
    res.type('application/xml; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
    res.setHeader(CDN_CACHE, 'max-age=3600, stale-while-revalidate=86400');
    res.send(xml);
  };

  app.get('/sitemap.xml', async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendXml(res, await sitemapIndexXml(publicOrigin(req)));
    } catch (err) {
      next(err);
    }
  });

  app.get('/sitemap-pages.xml', async (req: Request, res: Response, next: NextFunction) => {
    try {
      sendXml(res, await sitemapPagesXml(publicOrigin(req)));
    } catch (err) {
      next(err);
    }
  });

  app.get(/^\/sitemap-products-(\d{1,4})\.xml$/, async (req: Request, res: Response, next: NextFunction) => {
    try {
      const page = Number((req.params as Record<string, string>)[0]);
      const xml = page >= 1 ? await sitemapProductsXml(publicOrigin(req), page) : null;
      if (!xml) {
        res.status(404).type('text/plain').send('Not found');
        return;
      }
      sendXml(res, xml);
    } catch (err) {
      next(err);
    }
  });

  const renderPage =
    (resolve: (req: Request) => Promise<{ status: number; meta: PageMeta }>) =>
    async (req: Request, res: Response, next: NextFunction) => {
      let html: string;
      try {
        html = await baseIndexHtml(req);
      } catch (err) {
        console.error('SEO: index.html unavailable:', err);
        next();
        return;
      }
      res.type('text/html; charset=utf-8');
      res.setHeader('Cache-Control', 'no-cache');
      try {
        const { status, meta } = await resolve(req);
        res.status(status);
        res.setHeader(CDN_CACHE, 'max-age=300, stale-while-revalidate=3600');
        if (meta.noindex) res.setHeader('X-Robots-Tag', NOINDEX);
        // A relative default preview image (build without a known domain) is made absolute here.
        const origin = publicOrigin(req);
        const page = html.replace(
          /(<meta\s+(?:property="og:image"|name="twitter:image")\s+content=")(\/[^"]*)"/g,
          (_m, head: string, path: string) => `${head}${origin}${path}"`
        );
        res.send(injectMeta(page, meta));
      } catch (err) {
        // Never leave a visitor without the page: the plain app shell still works.
        console.error('SEO render failed:', err);
        res.send(html);
      }
    };

  app.get(
    '/product/:slug',
    renderPage((req) => productPageMeta(req, String(req.params.slug)))
  );
  app.get(
    '/catalog/:slug',
    renderPage((req) => categoryPageMeta(req, String(req.params.slug)))
  );
}
