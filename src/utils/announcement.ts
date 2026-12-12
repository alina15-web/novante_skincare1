// Announcement bar (ticker) texts. Edited in /admin → «WhatsApp и промокоды»;
// these defaults apply until the admin saves their own.
import type { SiteSettings } from '../types/store';

export const DEFAULT_ANNOUNCEMENT_ITEMS = [
  'Бесплатная доставка по Бишкеку при заказе от 3 000 сом',
  'Только 100% оригинальная косметика с сертификатами',
  'Подарок к каждому заказу',
  'Оплата через QR / Finik',
  'Доставка по всему Кыргызстану',
];

export const MAX_ANNOUNCEMENT_ITEMS = 10;
export const MAX_ANNOUNCEMENT_LENGTH = 120;

/** Trims, drops empty lines and leading "✦", limits count and length. */
export function cleanAnnouncementItems(input: unknown): string[] {
  if (!Array.isArray(input)) return [];
  return input
    .map((s) => String(s ?? '').replace(/\s+/g, ' ').replace(/^[✦•\-–—*\s]+/, '').trim())
    .filter(Boolean)
    .slice(0, MAX_ANNOUNCEMENT_ITEMS)
    .map((s) => s.slice(0, MAX_ANNOUNCEMENT_LENGTH));
}

export function announcementOf(settings?: Partial<SiteSettings> | null): { enabled: boolean; items: string[] } {
  const items = settings?.announcementItems ? cleanAnnouncementItems(settings.announcementItems) : DEFAULT_ANNOUNCEMENT_ITEMS;
  return { enabled: settings?.announcementEnabled !== false && items.length > 0, items };
}
