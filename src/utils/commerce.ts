import { loc, tr } from './i18n.js';
import type {
  CartItem,
  Language,
  Product,
  ProductFilterOptions,
  PromoCode,
  SiteSettings,
  StoreBranch,
} from '../types/store';

export interface CartTotalsResult {
  subtotalKgs: number;
  discountKgs: number;
  deliveryFeeKgs: number;
  totalKgs: number;
  appliedPromo: PromoCode | null;
  itemCount: number;
}

export function formatPriceKgs(amount: number, lang: Language = 'ru'): string {
  const safe = Number.isFinite(amount) ? Math.max(0, Math.round(amount)) : 0;
  const formatted = new Intl.NumberFormat(lang === 'en' ? 'en-US' : 'ru-RU').format(safe);
  return `${formatted} ${tr(lang, { ru: 'сом', kg: 'сом', en: 'som', ko: '솜' })}`;
}

export function calculateCartTotals(
  cartItems: CartItem[],
  products: Product[],
  options: {
    promoCodeInput?: string;
    promoCodes?: PromoCode[];
    deliveryType?: 'pickup' | 'delivery';
    settings?: Pick<SiteSettings, 'freeDeliveryThresholdKgs' | 'deliveryFeeKgs'>;
  } = {}
): CartTotalsResult {
  const productMap: Record<string, Product> = {};
  for (const p of products) {
    productMap[p.id] = p;
  }

  let subtotalKgs = 0;
  let itemCount = 0;

  for (const item of cartItems) {
    const product = productMap[item.productId];
    if (!product || item.quantity <= 0) continue;
    const qty = Math.floor(item.quantity);
    subtotalKgs += product.priceKgs * qty;
    itemCount += qty;
  }

  const normalizedPromo = (options.promoCodeInput || '').trim().toUpperCase();
  const matchedPromo =
    normalizedPromo && options.promoCodes
      ? options.promoCodes.find(
          (p) =>
            p.active &&
            p.code.toUpperCase() === normalizedPromo &&
            subtotalKgs >= p.minOrderKgs
        ) || null
      : null;

  const discountKgs = matchedPromo
    ? Math.round((subtotalKgs * matchedPromo.discountPercent) / 100)
    : 0;

  const afterDiscount = Math.max(0, subtotalKgs - discountKgs);
  const freeThreshold = options.settings?.freeDeliveryThresholdKgs ?? 5000;
  const baseDeliveryFee = options.settings?.deliveryFeeKgs ?? 250;

  const deliveryFeeKgs =
    options.deliveryType === 'delivery' && afterDiscount > 0 && afterDiscount < freeThreshold
      ? baseDeliveryFee
      : 0;

  return {
    subtotalKgs,
    discountKgs,
    deliveryFeeKgs,
    totalKgs: afterDiscount + deliveryFeeKgs,
    appliedPromo: matchedPromo,
    itemCount,
  };
}

export function filterAndSortProducts(
  products: Product[],
  filters: ProductFilterOptions & { includeUnpublished?: boolean },
  lang: Language = 'ru'
): Product[] {
  const query = (filters.searchQuery || '').trim().toLowerCase();

  const filtered = products.filter((product) => {
    if (!filters.includeUnpublished && product.isPublished === false) {
      return false;
    }
    if (filters.categorySlug && filters.categorySlug !== 'all') {
      if (filters.categorySlug === 'bestsellers') {
        if (!product.isBestseller && !product.categorySlugs.includes('bestsellers')) return false;
      } else if (filters.categorySlug === 'new-arrivals') {
        if (!product.isNew && !product.categorySlugs.includes('new-arrivals')) return false;
      } else if (filters.categorySlug === 'luxury-cosmetics') {
        if (!product.isLuxury && !product.categorySlugs.includes('luxury-cosmetics')) return false;
      } else if (
        !product.categorySlugs.includes(filters.categorySlug) &&
        product.brandSlug !== filters.categorySlug
      ) {
        return false;
      }
    }

    if (filters.brandSlug && filters.brandSlug !== 'all' && product.brandSlug !== filters.brandSlug) {
      return false;
    }

    if (filters.inStockOnly && product.stock <= 0) {
      return false;
    }

    if (filters.luxuryOnly && !product.isLuxury) {
      return false;
    }

    if (typeof filters.maxPriceKgs === 'number' && filters.maxPriceKgs > 0) {
      if (product.priceKgs > filters.maxPriceKgs) return false;
    }

    if (query) {
      const haystack = [
        loc(product.name, lang),
        product.name.ru,
        product.name.kg,
        product.brandName,
        loc(product.description, lang),
        product.sku,
      ]
        .join(' ')
        .toLowerCase();
      if (!haystack.includes(query)) return false;
    }

    return true;
  });

  const sorted = [...filtered];
  switch (filters.sortBy) {
    case 'price-asc':
      sorted.sort((a, b) => a.priceKgs - b.priceKgs);
      break;
    case 'price-desc':
      sorted.sort((a, b) => b.priceKgs - a.priceKgs);
      break;
    case 'newest':
      sorted.sort((a, b) => {
        if (a.isNew !== b.isNew) return a.isNew ? -1 : 1;
        return new Date(b.createdAt).getTime() - new Date(a.createdAt).getTime();
      });
      break;
    case 'popular':
    default:
      sorted.sort((a, b) => {
        if (a.isBestseller !== b.isBestseller) return a.isBestseller ? -1 : 1;
        if (a.isLuxury !== b.isLuxury) return a.isLuxury ? -1 : 1;
        return a.priceKgs - b.priceKgs;
      });
      break;
  }

  return sorted;
}

export const OFFICIAL_WHATSAPP_NUMBER = '+996777660601';

/**
 * Formats a store branch address safely for public display.
 * Unverified house numbers are withheld from public UI until confirmed by store admins.
 */
export function formatBranchPublicAddress(branch: StoreBranch, lang: Language = 'ru'): string {
  const street = loc(branch.streetAddress, lang);
  const landmark = loc(branch.mallOrLandmark, lang);
  const city = loc(branch.city, lang);
  const verifiedHouse = branch.houseNumberVerified && branch.houseNumber.trim()
    ? `, ${branch.houseNumber.trim()}`
    : '';

  const parts = [`${street}${verifiedHouse}`, landmark, city].filter(Boolean);
  return parts.join(', ');
}

/**
 * Short branch label for checkout, orders and Telegram: just where to come, e.g.
 * «ТЦ «Евразия», 1 этаж, бутик 103» (no "Филиал №1 — …" prefix that repeats it, no city).
 */
export function formatBranchShortLabel(branch: StoreBranch, lang: Language = 'ru'): string {
  const street = loc(branch.streetAddress, lang).trim();
  const house = branch.houseNumberVerified ? branch.houseNumber.trim() : '';
  const landmark = loc(branch.mallOrLandmark, lang).trim();
  const parts = [street, house, landmark && !street.includes(landmark) ? landmark : ''].filter(Boolean);
  return parts.length ? parts.join(', ') : loc(branch.name, lang);
}

export function normalizeWhatsAppDigits(rawPhone: string): string {
  return rawPhone.replace(/\D/g, '');
}

export function buildWhatsAppOrderMessage(params: {
  lang: Language;
  items: Array<{ name: string; brand: string; quantity: number; priceKgs: number }>;
  subtotalKgs: number;
  discountKgs?: number;
  deliveryFeeKgs?: number;
  totalKgs: number;
  customerName?: string;
  customerPhone?: string;
  branchLabel?: string;
  deliveryType?: 'pickup' | 'delivery';
  deliveryAddress?: string;
  promoCode?: string;
  comment?: string;
  orderNumber?: string;
}): string {
  const L = tr(params.lang, {
    ru: {
      greeting: 'Здравствуйте, NOVANTÉ Skincare! Новый заказ',
      qty: 'Количество товаров',
      discount: 'Скидка',
      delivery: 'Доставка',
      total: 'Общая стоимость',
      branch: 'Выбранный филиал',
      name: 'Имя',
      phone: 'Телефон',
      comment: 'Комментарий',
    },
    kg: {
      greeting: 'Саламатсызбы, NOVANTÉ Skincare! Жаңы буйрутма',
      qty: 'Товарлардын саны',
      discount: 'Арзандатуу',
      delivery: 'Жеткирүү',
      total: 'Жалпы баасы',
      branch: 'Тандалган филиал',
      name: 'Аты',
      phone: 'Телефон',
      comment: 'Комментарий',
    },
    en: {
      greeting: 'Hello, NOVANTÉ Skincare! New order',
      qty: 'Number of items',
      discount: 'Discount',
      delivery: 'Delivery',
      total: 'Total',
      branch: 'Selected boutique',
      name: 'Name',
      phone: 'Phone',
      comment: 'Comment',
    },
    ko: {
      greeting: '안녕하세요, NOVANTÉ Skincare! 새 주문',
      qty: '상품 수량',
      discount: '할인',
      delivery: '배송비',
      total: '총 금액',
      branch: '선택한 매장',
      name: '이름',
      phone: '전화번호',
      comment: '요청사항',
    },
  });
  const lines: string[] = [];

  lines.push(`${L.greeting}${params.orderNumber ? ` (${params.orderNumber})` : ''}:`);
  lines.push('');

  let totalQty = 0;
  params.items.forEach((item, index) => {
    totalQty += item.quantity;
    const lineTotal = item.priceKgs * item.quantity;
    lines.push(
      `${index + 1}. ${item.brand} — ${item.name} × ${item.quantity} = ${formatPriceKgs(lineTotal, params.lang)}`
    );
  });

  lines.push('');
  if (totalQty > 0) {
    lines.push(`${L.qty}: ${totalQty}`);
  }
  if (params.discountKgs && params.discountKgs > 0) {
    lines.push(
      `${L.discount}${params.promoCode ? ` (${params.promoCode})` : ''}: -${formatPriceKgs(params.discountKgs, params.lang)}`
    );
  }
  if (params.deliveryFeeKgs && params.deliveryFeeKgs > 0) {
    lines.push(`${L.delivery}: ${formatPriceKgs(params.deliveryFeeKgs, params.lang)}`);
  }
  lines.push(`${L.total}: ${formatPriceKgs(params.totalKgs, params.lang)}`);

  if (params.branchLabel) {
    lines.push(
      `${L.branch}: ${params.branchLabel}${params.deliveryAddress ? ` (${params.deliveryAddress})` : ''}`
    );
  }
  if (params.customerName) {
    lines.push(`${L.name}: ${params.customerName}`);
  }
  if (params.customerPhone) {
    lines.push(`${L.phone}: ${params.customerPhone}`);
  }
  if (params.comment) {
    lines.push(`${L.comment}: ${params.comment}`);
  }

  return lines.join('\n');
}

export function buildWhatsAppUrl(whatsappNumber: string, message?: string): string | null {
  const digits = normalizeWhatsAppDigits(whatsappNumber);
  if (digits.length < 9) return null;
  if (!message?.trim()) return `https://wa.me/${digits}`;
  return `https://wa.me/${digits}?text=${encodeURIComponent(message)}`;
}

const DISALLOWED_BRAND_OR_CATEGORY_PATTERNS = [
  /детск/i,
  /балдар/i,
  /kids/i,
  /children/i,
  /baby/i,
  /(?:^|[\s\-_/"'«»])лонг(?:$|[\s\-_/"'«»])/i,
  /(?:^|[\s\-_/"'«»])long(?:$|[\s\-_/"'«»])/i,
];

export function isAllowedBrandOrCategoryName(name: string): boolean {
  const trimmed = name.trim();
  if (!trimmed) return false;
  return !DISALLOWED_BRAND_OR_CATEGORY_PATTERNS.some((pattern) => pattern.test(trimmed));
}
