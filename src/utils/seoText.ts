// SEO title / description texts. Shared by the server (HTML for search engines) and the
// browser (document.title while navigating), so both always say the same thing.
import type { Category, Product } from '../types/store';

export const SITE_NAME = 'NOVANTÉ Skincare';
export const DEFAULT_TITLE = 'NOVANTÉ Skincare — Осознанный уход за кожей | Бишкек';
export const DEFAULT_DESCRIPTION =
  'Премиальный интернет-магазин профессиональной и корейской косметики NOVANTÉ Skincare в Кыргызстане: VERANUM, ORDICOSY, MODOOBAREUN, витамины, маски и AI-подбор ухода.';

const som = (n: number) => `${new Intl.NumberFormat('ru-RU').format(Math.round(n)).replace(/ /g, ' ')} сом`;

/** Collapses whitespace and cuts at a word boundary, adding "…" when shortened. */
export function clip(text: string, max: number): string {
  const clean = String(text || '').replace(/\s+/g, ' ').trim();
  if (clean.length <= max) return clean;
  const cut = clean.slice(0, max - 1);
  const space = cut.lastIndexOf(' ');
  return `${(space > max * 0.6 ? cut.slice(0, space) : cut).replace(/[\s,.;:–—-]+$/, '')}…`;
}

/** Ends a sentence with a period unless it already ends with punctuation or "…". */
const sentence = (s: string) => (s && !/[.!?…]$/.test(s) ? `${s}.` : s);

function productName(p: Product): string {
  const name = (p.name?.ru || p.name?.kg || p.name?.en || p.sku || '').trim();
  // Do not repeat the brand when the name already starts with it.
  return p.brandName && !name.toLowerCase().startsWith(p.brandName.toLowerCase())
    ? `${p.brandName} ${name}`
    : name;
}

export function productSeo(p: Product): { title: string; description: string } {
  const name = productName(p);
  const title = clip(`${name}${p.volume ? `, ${p.volume}` : ''} — купить в Бишкеке | NOVANTÉ`, 90);
  const lead = [
    `${name}${p.volume ? ` (${p.volume})` : ''} — цена ${som(p.priceKgs)}`,
    p.stock > 0 ? 'в наличии в Бишкеке' : 'под заказ в Бишкеке',
  ].join(', ');
  const tail = 'Доставка по Бишкеку и Кыргызстану.';
  // The product text gets whatever room is left, so the delivery note is never cut off.
  const room = 200 - lead.length - tail.length - 3;
  const about = room >= 30 ? sentence(clip(p.description?.ru || '', room)) : '';
  const description = clip(`${lead}.${about ? ` ${about}` : ''} ${tail}`, 220);
  return { title, description };
}

export function categorySeo(name: string, cat?: Pick<Category, 'description'>): { title: string; description: string } {
  const about = sentence(clip(cat?.description?.ru || '', 80));
  return {
    title: clip(`${name} — купить в Бишкеке | NOVANTÉ Skincare`, 90),
    description: clip(
      `${name} в интернет-магазине NOVANTÉ Skincare: цены в сомах, наличие в Бишкеке.${about ? ` ${about}` : ''} Доставка по Кыргызстану и самовывоз.`,
      200
    ),
  };
}
