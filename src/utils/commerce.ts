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
  const formatted = new Intl.NumberFormat('ru-RU').format(safe);
  return `${formatted} ${lang === 'kg' ? 'сом' : 'сом'}`;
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
        product.name[lang],
        product.name.ru,
        product.name.kg,
        product.brandName,
        product.description[lang],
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
  const street = branch.streetAddress[lang] || branch.streetAddress.ru;
  const landmark = branch.mallOrLandmark[lang] || branch.mallOrLandmark.ru;
  const city = branch.city[lang] || branch.city.ru;
  const verifiedHouse = branch.houseNumberVerified && branch.houseNumber.trim()
    ? `, ${branch.houseNumber.trim()}`
    : '';

  const parts = [`${street}${verifiedHouse}`, landmark, city].filter(Boolean);
  return parts.join(', ');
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
  const isKg = params.lang === 'kg';
  const lines: string[] = [];

  lines.push(
    isKg
      ? `Саламатсызбы, NOVANTÉ Skincare! Жаңы буйрутма${params.orderNumber ? ` (${params.orderNumber})` : ''}:`
      : `Здравствуйте, NOVANTÉ Skincare! Новый заказ${params.orderNumber ? ` (${params.orderNumber})` : ''}:`
  );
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
    lines.push(`${isKg ? 'Товарлардын саны' : 'Количество товаров'}: ${totalQty}`);
  }
  if (params.discountKgs && params.discountKgs > 0) {
    lines.push(
      `${isKg ? 'Арзандатуу' : 'Скидка'}${params.promoCode ? ` (${params.promoCode})` : ''}: -${formatPriceKgs(params.discountKgs, params.lang)}`
    );
  }
  if (params.deliveryFeeKgs && params.deliveryFeeKgs > 0) {
    lines.push(`${isKg ? 'Жеткирүү' : 'Доставка'}: ${formatPriceKgs(params.deliveryFeeKgs, params.lang)}`);
  }
  lines.push(`${isKg ? 'Жалпы баасы' : 'Общая стоимость'}: ${formatPriceKgs(params.totalKgs, params.lang)}`);

  if (params.branchLabel) {
    lines.push(
      `${isKg ? 'Тандалган филиал' : 'Выбранный филиал'}: ${params.branchLabel}${params.deliveryAddress ? ` (${params.deliveryAddress})` : ''}`
    );
  }
  if (params.customerName) {
    lines.push(`${isKg ? 'Аты' : 'Имя'}: ${params.customerName}`);
  }
  if (params.customerPhone) {
    lines.push(`${isKg ? 'Телефон' : 'Телефон'}: ${params.customerPhone}`);
  }
  if (params.comment) {
    lines.push(`${isKg ? 'Комментарий' : 'Комментарий'}: ${params.comment}`);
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
