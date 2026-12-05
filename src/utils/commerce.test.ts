import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildWhatsAppOrderMessage,
  buildWhatsAppUrl,
  calculateCartTotals,
  filterAndSortProducts,
  formatBranchPublicAddress,
  isAllowedBrandOrCategoryName,
} from './commerce';
import type { Product, PromoCode, StoreBranch } from '../types/store';

const sampleProducts: Product[] = [
  {
    id: 'p1',
    slug: 'veranum-peptide-serum',
    sku: 'VR-001',
    name: { ru: 'Пептидная сыворотка', kg: 'Пептиддик сыворотка' },
    brandSlug: 'veranum',
    brandName: 'VERANUM',
    categorySlugs: ['veranum', 'korean-cosmetics', 'face-care', 'luxury-cosmetics'],
    priceKgs: 4200,
    imageUrl: '/src/assets/images/test.jpg',
    description: { ru: 'Восстанавливающая сыворотка', kg: 'Калыбына келтирүүчү сыворотка' },
    howToUse: { ru: 'Нанести утром и вечером', kg: 'Эртең менен жана кечинде сүйкөңүз' },
    stock: 5,
    isLuxury: true,
    isBestseller: true,
    isNew: false,
    skinTypes: ['dry', 'normal'],
    concerns: ['anti-aging'],
    createdAt: '2026-10-01T10:00:00.000Z',
  },
  {
    id: 'p2',
    slug: 'modoobareun-mask',
    sku: 'MB-002',
    name: { ru: 'Увлажняющая маска', kg: 'Нымдандыруучу маска' },
    brandSlug: 'modoobareun',
    brandName: 'MODOOBAREUN',
    categorySlugs: ['modoobareun', 'face-masks', 'korean-cosmetics'],
    priceKgs: 950,
    imageUrl: '/src/assets/images/test2.jpg',
    description: { ru: 'Тканевая маска', kg: 'Кездеме маска' },
    howToUse: { ru: 'Держать 15 минут', kg: '15 мүнөт кармаңыз' },
    stock: 0,
    isLuxury: false,
    isBestseller: false,
    isNew: true,
    skinTypes: ['all'],
    concerns: ['hydration'],
    createdAt: '2026-11-15T10:00:00.000Z',
  },
];

const promos: PromoCode[] = [
  { code: 'NOVANTE10', discountPercent: 10, minOrderKgs: 2000, active: true },
];

test('calculateCartTotals computes subtotal, valid promo discount, and delivery fee', () => {
  const result = calculateCartTotals(
    [{ productId: 'p1', quantity: 1 }],
    sampleProducts,
    {
      promoCodeInput: 'novante10',
      promoCodes: promos,
      deliveryType: 'delivery',
      settings: { freeDeliveryThresholdKgs: 5000, deliveryFeeKgs: 250 },
    }
  );

  assert.equal(result.subtotalKgs, 4200);
  assert.equal(result.discountKgs, 420);
  assert.equal(result.deliveryFeeKgs, 250);
  assert.equal(result.totalKgs, 4030);
  assert.equal(result.appliedPromo?.code, 'NOVANTE10');
});

test('calculateCartTotals waives delivery fee for pickup or above free threshold', () => {
  const pickup = calculateCartTotals(
    [{ productId: 'p1', quantity: 1 }],
    sampleProducts,
    { deliveryType: 'pickup', settings: { freeDeliveryThresholdKgs: 5000, deliveryFeeKgs: 250 } }
  );
  assert.equal(pickup.deliveryFeeKgs, 0);
  assert.equal(pickup.totalKgs, 4200);

  const freeDelivery = calculateCartTotals(
    [{ productId: 'p1', quantity: 2 }],
    sampleProducts,
    { deliveryType: 'delivery', settings: { freeDeliveryThresholdKgs: 5000, deliveryFeeKgs: 250 } }
  );
  assert.equal(freeDelivery.deliveryFeeKgs, 0);
  assert.equal(freeDelivery.totalKgs, 8400);
});

test('filterAndSortProducts filters by category, stock, search, and sorts by price', () => {
  const inStockOnly = filterAndSortProducts(sampleProducts, { inStockOnly: true });
  assert.equal(inStockOnly.length, 1);
  assert.equal(inStockOnly[0].id, 'p1');

  const masks = filterAndSortProducts(sampleProducts, { categorySlug: 'face-masks' });
  assert.equal(masks.length, 1);
  assert.equal(masks[0].id, 'p2');

  const sortedAsc = filterAndSortProducts(sampleProducts, { sortBy: 'price-asc' });
  assert.deepEqual(
    sortedAsc.map((p) => p.id),
    ['p2', 'p1']
  );

  const withDraft: Product[] = [
    ...sampleProducts,
    { ...sampleProducts[0], id: 'p-draft', isPublished: false },
  ];
  assert.equal(filterAndSortProducts(withDraft, {}).length, 2);
});

test('formatBranchPublicAddress formats confirmed Bishkek branches and withholds unverified numbers', () => {
  const branch1: StoreBranch = {
    id: 'branch-1',
    name: { ru: 'Филиал №1 — ТЦ «Евразия»', kg: '№1 филиал — «Евразия» СБ' },
    mallOrLandmark: { ru: '', kg: '' },
    streetAddress: { ru: 'ТЦ «Евразия», 1 этаж', kg: '«Евразия» СБ, 1-кабат' },
    houseNumber: 'бутик 103',
    houseNumberVerified: true,
    city: { ru: 'Бишкек, Кыргызстан', kg: 'Бишкек, Кыргызстан' },
    hours: { ru: 'Ежедневно с 10:00 до 21:00', kg: 'Күн сайын 10:00–21:00' },
    mapSearchQuery: 'ТЦ Евразия, Бишкек, Кыргызстан',
    imageUrl: '/src/assets/images/boutique.jpg',
  };
  assert.equal(
    formatBranchPublicAddress(branch1, 'ru'),
    'ТЦ «Евразия», 1 этаж, бутик 103, Бишкек, Кыргызстан'
  );

  const unverifiedBranch: StoreBranch = {
    id: 'branch-2',
    name: { ru: 'Филиал №2', kg: '№2 филиал' },
    mallOrLandmark: { ru: 'Рядом с Beta 2', kg: 'Beta 2 жанында' },
    streetAddress: { ru: 'Улица Юнусалиева', kg: 'Юнусалиев көчөсү' },
    houseNumber: '171/2',
    houseNumberVerified: false,
    city: { ru: 'Бишкек, Кыргызстан', kg: 'Бишкек, Кыргызстан' },
    hours: { ru: 'Ежедневно с 10:00 до 21:00', kg: 'Күн сайын 10:00–21:00' },
    mapSearchQuery: 'Улица Юнусалиева, 171/2, Бишкек, Кыргызстан',
    imageUrl: '/src/assets/images/boutique.jpg',
  };

  const publicAddr = formatBranchPublicAddress(unverifiedBranch, 'ru');
  assert.equal(publicAddr.includes('171/2'), false);
  assert.equal(publicAddr.includes('Юнусалиева'), true);

  const verifiedBranch = {
    ...unverifiedBranch,
    mallOrLandmark: { ru: '', kg: '' },
    houseNumberVerified: true,
  };
  assert.equal(
    formatBranchPublicAddress(verifiedBranch, 'ru'),
    'Улица Юнусалиева, 171/2, Бишкек, Кыргызстан'
  );
});

test('buildWhatsAppOrderMessage and buildWhatsAppUrl format clean order payloads for +996777660601', () => {
  const message = buildWhatsAppOrderMessage({
    lang: 'ru',
    items: [{ name: 'Пептидная сыворотка', brand: 'VERANUM', quantity: 2, priceKgs: 4200 }],
    subtotalKgs: 8400,
    totalKgs: 8400,
    customerName: 'Алина',
    customerPhone: '+996700123456',
    branchLabel: 'Филиал №1 — ТЦ «Евразия»',
    comment: 'После 18:00',
  });

  assert.equal(message.includes('VERANUM — Пептидная сыворотка × 2'), true);
  assert.equal(message.includes('Количество товаров: 2'), true);
  assert.equal(message.includes('8\u00a0400 сом') || message.includes('8 400 сом'), true);
  assert.equal(message.includes('Комментарий: После 18:00'), true);

  assert.equal(buildWhatsAppUrl('', message), null);
  assert.equal(buildWhatsAppUrl('+996777660601'), 'https://wa.me/996777660601');
  const url = buildWhatsAppUrl('+996777660601', message);
  assert.ok(url?.startsWith('https://wa.me/996777660601?text='));
});

test('isAllowedBrandOrCategoryName rejects children cosmetics and Long', () => {
  assert.equal(isAllowedBrandOrCategoryName('VERANUM'), true);
  assert.equal(isAllowedBrandOrCategoryName('Детская косметика'), false);
  assert.equal(isAllowedBrandOrCategoryName('Лонг'), false);
});
