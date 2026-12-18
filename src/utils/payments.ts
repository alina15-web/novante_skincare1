// Payment methods: one set of names for checkout, the order screen, the admin panel and Telegram.
import type { Language, PaymentMethod } from '../types/store';

/** Methods the buyer picks at checkout and pays outside the site (the order is just saved). */
export const OFFLINE_PAYMENT_METHODS = ['cash', 'mbank', 'boutique', 'branch'] as const;
export type OfflinePaymentMethod = (typeof OFFLINE_PAYMENT_METHODS)[number];

export function isOfflinePaymentMethod(value: unknown): value is OfflinePaymentMethod {
  return typeof value === 'string' && (OFFLINE_PAYMENT_METHODS as readonly string[]).includes(value);
}

/** Paying in the boutique only makes sense when the buyer collects the order there. */
export function paymentMethodAllowed(method: OfflinePaymentMethod, deliveryType: 'pickup' | 'delivery'): boolean {
  return method !== 'boutique' || deliveryType === 'pickup';
}

type Texts = Record<Language, string>;

const LABELS: Record<PaymentMethod, Texts> = {
  cash: { ru: 'Оплата при получении', kg: 'Алганда төлөө', en: 'Pay on receipt', ko: '수령 시 결제' },
  mbank: { ru: 'Перевод на MBank / QR-код', kg: 'MBank / QR-код аркылуу которуу', en: 'MBank transfer / QR code', ko: 'MBank 송금 / QR 코드' },
  boutique: { ru: 'Оплата в бутике (самовывоз)', kg: 'Бутикте төлөө (өзү алып кетүү)', en: 'Pay in the boutique (pickup)', ko: '매장 결제 (픽업)' },
  branch: { ru: 'Оплата через филиал', kg: 'Филиал аркылуу төлөө', en: 'Pay at a branch', ko: '지점 결제' },
  finik: { ru: 'Оплата по QR (Finik)', kg: 'QR менен төлөө (Finik)', en: 'Pay by QR (Finik)', ko: 'QR 결제 (Finik)' },
  card: { ru: 'Картой онлайн (Stripe)', kg: 'Карта менен онлайн (Stripe)', en: 'Card online (Stripe)', ko: '온라인 카드 결제 (Stripe)' },
};

const HINTS: Record<OfflinePaymentMethod, Texts> = {
  cash: { ru: 'наличными или картой при получении товара', kg: 'товарды алганда накталай же карта менен', en: 'cash or card when you receive the order', ko: '상품 수령 시 현금 또는 카드' },
  mbank: { ru: 'заранее, реквизиты пришлёт консультант', kg: 'алдын ала, реквизиттерди консультант жөнөтөт', en: 'in advance, our consultant sends the details', ko: '선결제, 상담원이 계좌 정보를 보내 드립니다' },
  boutique: { ru: 'при получении заказа в магазине', kg: 'буйрутманы дүкөндөн алганда', en: 'when you collect the order in the store', ko: '매장에서 주문 수령 시' },
  branch: { ru: 'в выбранном филиале', kg: 'тандалган филиалда', en: 'at the selected branch', ko: '선택한 지점에서' },
};

export function paymentMethodLabel(method: PaymentMethod | undefined, lang: Language): string {
  const texts = LABELS[method || 'cash'] || LABELS.cash;
  return texts[lang] || texts.ru;
}

export function paymentMethodHint(method: OfflinePaymentMethod, lang: Language): string {
  return HINTS[method][lang] || HINTS[method].ru;
}
