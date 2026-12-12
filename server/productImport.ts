// Bulk import / update of products from a spreadsheet (Excel or CSV).
// The browser parses the file and sends rows in chunks (≤ 1000 per request) with the
// canonical column names below; the SKU (артикул) is the key: an existing SKU is updated
// (only the columns that are filled in), a new SKU creates a product.
import crypto from 'node:crypto';
import type { Client } from '@libsql/client';
import type { Brand, Category, Product } from '../src/types/store';
import { isAllowedBrandOrCategoryName } from '../src/utils/commerce.js';
import type { StoreDatabase } from './db.js';
import { existingSlugs, getProductsBySkus, slugForSku, slugify, upsertProducts } from './products.js';

export const IMPORT_FIELDS = [
  'sku',
  'name_ru',
  'name_kg',
  'name_en',
  'name_ko',
  'brand',
  'categories',
  'price',
  'old_price',
  'stock',
  'volume',
  'image_url',
  'description_ru',
  'description_kg',
  'description_en',
  'description_ko',
  'how_to_use_ru',
  'how_to_use_kg',
  'ingredients',
  'published',
  'is_new',
  'is_bestseller',
  'is_luxury',
  'skin_types',
] as const;
export type ImportField = (typeof IMPORT_FIELDS)[number];

export interface ImportRow {
  /** Row number in the user's file (for error messages). */
  row: number;
  fields: Partial<Record<ImportField, string>>;
}

export interface ImportResult {
  created: number;
  updated: number;
  skipped: number;
  errors: Array<{ row: number; message: string }>;
  createdBrands: string[];
  createdCategories: string[];
  /** True when brands/categories changed and the store must be saved. */
  storeChanged: boolean;
}

export const MAX_IMPORT_ROWS = 1000;
const PLACEHOLDER_IMAGE = '/src/assets/images/product_veranum_serum_1796293318243.jpg';

export function parseNumber(raw: string | undefined): number | null {
  if (raw === undefined) return null;
  const s = String(raw).replace(/[\s ]/g, '').replace(/(сом|som|kgs|с)$/i, '').replace(',', '.');
  if (s === '') return null;
  const n = Number(s);
  return Number.isFinite(n) ? n : NaN;
}

export function parseBool(raw: string | undefined): boolean | null {
  if (raw === undefined) return null;
  const s = String(raw).trim().toLowerCase();
  if (s === '') return null;
  if (['1', 'да', 'yes', 'y', 'true', '+', 'ооба', 'вкл', 'on'].includes(s)) return true;
  if (['0', 'нет', 'no', 'n', 'false', '-', 'жок', 'выкл', 'off'].includes(s)) return false;
  return null;
}

const splitList = (raw: string) =>
  raw
    .split(/[,;|/]+/)
    .map((s) => s.trim())
    .filter(Boolean);

const text = (raw: string | undefined) => (raw === undefined ? undefined : String(raw).trim());

function findBrand(store: StoreDatabase, name: string): Brand | undefined {
  const key = name.trim().toLowerCase();
  return store.brands.find((b) => b.slug === key || b.name.trim().toLowerCase() === key || b.slug === slugify(name));
}

function findCategory(store: StoreDatabase, name: string): Category | undefined {
  const key = name.trim().toLowerCase();
  return store.categories.find(
    (c) =>
      c.slug === key ||
      c.slug === slugify(name) ||
      [c.name.ru, c.name.kg, c.name.en, c.name.ko].some((n) => n && n.trim().toLowerCase() === key)
  );
}

export function productIdForSku(sku: string): string {
  return `prod-${crypto.createHash('sha1').update(`sku:${sku}`).digest('hex').slice(0, 12)}`;
}

/**
 * Validates and stores one chunk of rows. Brands and categories that don't exist yet are
 * created in `store` (the caller saves the store when `storeChanged`).
 */
export async function importProducts(
  client: Client,
  store: StoreDatabase,
  rows: ImportRow[],
  opts: { createMissing?: boolean } = {}
): Promise<ImportResult> {
  const createMissing = opts.createMissing !== false;
  const result: ImportResult = {
    created: 0,
    updated: 0,
    skipped: 0,
    errors: [],
    createdBrands: [],
    createdCategories: [],
    storeChanged: false,
  };
  const fail = (row: number, message: string) => {
    result.errors.push({ row, message });
    result.skipped++;
  };

  // SKU is required and must be unique within the upload.
  const seen = new Map<string, number>();
  const valid: ImportRow[] = [];
  for (const r of rows) {
    const sku = text(r.fields.sku) || '';
    if (!sku) {
      fail(r.row, 'Нет артикула (SKU).');
      continue;
    }
    if (sku.length > 64) {
      fail(r.row, 'Артикул длиннее 64 символов.');
      continue;
    }
    if (seen.has(sku)) {
      fail(r.row, `Артикул ${sku} повторяется (уже в строке ${seen.get(sku)}).`);
      continue;
    }
    seen.set(sku, r.row);
    valid.push({ ...r, fields: { ...r.fields, sku } });
  }

  const existing = await getProductsBySkus(client, [...seen.keys()]);
  const now = new Date().toISOString();
  const toSave: Product[] = [];

  for (const { row, fields } of valid) {
    const sku = fields.sku!;
    const before = existing.get(sku);

    const price = parseNumber(fields.price);
    const oldPrice = parseNumber(fields.old_price);
    const stock = parseNumber(fields.stock);
    if (Number.isNaN(price) || (price !== null && price < 0)) {
      fail(row, `Неверная цена «${fields.price}».`);
      continue;
    }
    if (Number.isNaN(oldPrice) || (oldPrice !== null && oldPrice < 0)) {
      fail(row, `Неверная старая цена «${fields.old_price}».`);
      continue;
    }
    if (Number.isNaN(stock) || (stock !== null && stock < 0)) {
      fail(row, `Неверный остаток «${fields.stock}».`);
      continue;
    }

    const names = {
      ru: text(fields.name_ru),
      kg: text(fields.name_kg),
      en: text(fields.name_en),
      ko: text(fields.name_ko),
    };
    const anyName = names.ru || names.kg || names.en || names.ko;
    if (anyName && !isAllowedBrandOrCategoryName(anyName)) {
      fail(row, 'Название не соответствует политике ассортимента NOVANTÉ.');
      continue;
    }

    // Brand
    let brand: Brand | undefined;
    const brandName = text(fields.brand);
    if (brandName) {
      if (!isAllowedBrandOrCategoryName(brandName)) {
        fail(row, `Бренд «${brandName}» не соответствует политике ассортимента.`);
        continue;
      }
      brand = findBrand(store, brandName);
      if (!brand) {
        const slug = slugify(brandName);
        if (!createMissing || !slug) {
          fail(row, `Бренд «${brandName}» не найден.`);
          continue;
        }
        brand = {
          id: `brand-${slug}`,
          slug,
          name: brandName.slice(0, 60),
          origin: '',
          description: { ru: '', kg: '' },
          isFeatured: false,
        };
        store.brands.push(brand);
        result.createdBrands.push(brand.name);
        result.storeChanged = true;
      }
    }

    // Categories
    let categorySlugs: string[] | undefined;
    if (fields.categories !== undefined && text(fields.categories)) {
      categorySlugs = [];
      let bad = '';
      for (const catName of splitList(fields.categories)) {
        if (!isAllowedBrandOrCategoryName(catName)) {
          bad = `Категория «${catName}» не соответствует политике ассортимента.`;
          break;
        }
        let cat = findCategory(store, catName);
        if (!cat) {
          const slug = slugify(catName);
          if (!createMissing || !slug) {
            bad = `Категория «${catName}» не найдена.`;
            break;
          }
          cat = {
            id: `cat-${slug}`,
            slug,
            name: { ru: catName.slice(0, 60), kg: catName.slice(0, 60) },
            description: { ru: '', kg: '' },
            sortOrder: Math.max(0, ...store.categories.map((c) => c.sortOrder)) + 1,
          };
          store.categories.push(cat);
          result.createdCategories.push(catName);
          result.storeChanged = true;
        }
        categorySlugs.push(cat.slug);
      }
      if (bad) {
        fail(row, bad);
        continue;
      }
    }

    const bool = (f: ImportField) => parseBool(fields[f]);
    const localized = (base: Product['description'] | undefined, ru?: string, kg?: string, en?: string, ko?: string) => {
      const out = { ...(base || { ru: '', kg: '' }) };
      if (ru !== undefined && ru !== '') out.ru = ru;
      if (kg !== undefined && kg !== '') out.kg = kg;
      if (en !== undefined && en !== '') out.en = en;
      if (ko !== undefined && ko !== '') out.ko = ko;
      if (!out.kg) out.kg = out.ru;
      if (!out.ru) out.ru = out.kg;
      return out;
    };

    if (before) {
      const brandSlug = brand?.slug ?? before.brandSlug;
      const updated: Product = {
        ...before,
        name: localized(before.name, names.ru, names.kg, names.en, names.ko),
        brandSlug,
        brandName: brand?.name ?? before.brandName,
        categorySlugs: Array.from(
          new Set([
            ...(categorySlugs ?? before.categorySlugs.filter((c) => c !== before.brandSlug)),
            brandSlug,
          ])
        ),
        priceKgs: price !== null ? Math.round(price) : before.priceKgs,
        oldPriceKgs: oldPrice !== null ? (oldPrice > 0 ? Math.round(oldPrice) : undefined) : before.oldPriceKgs,
        stock: stock !== null ? Math.floor(stock) : before.stock,
        volume: text(fields.volume) || before.volume,
        imageUrl: text(fields.image_url) || before.imageUrl,
        description: localized(before.description, text(fields.description_ru), text(fields.description_kg), text(fields.description_en), text(fields.description_ko)),
        howToUse: localized(before.howToUse, text(fields.how_to_use_ru), text(fields.how_to_use_kg)),
        ingredients: text(fields.ingredients) || before.ingredients,
        isPublished: bool('published') ?? before.isPublished !== false,
        isNew: bool('is_new') ?? before.isNew,
        isBestseller: bool('is_bestseller') ?? before.isBestseller,
        isLuxury: bool('is_luxury') ?? before.isLuxury,
        skinTypes: fields.skin_types && text(fields.skin_types) ? splitList(fields.skin_types) : before.skinTypes,
        isSample: false,
      };
      toSave.push(updated);
      result.updated++;
      continue;
    }

    // New product: name and price are required.
    if (!anyName) {
      fail(row, `Новый товар ${sku}: укажите название.`);
      continue;
    }
    if (price === null || price <= 0) {
      fail(row, `Новый товар ${sku}: укажите цену больше 0.`);
      continue;
    }
    const finalBrand = brand || store.brands[0];
    if (!finalBrand) {
      fail(row, `Новый товар ${sku}: укажите бренд.`);
      continue;
    }
    const name = localized(undefined, names.ru, names.kg, names.en, names.ko);
    toSave.push({
      id: productIdForSku(sku),
      slug: slugForSku(`${finalBrand.name} ${name.ru}`, sku),
      sku,
      name,
      brandSlug: finalBrand.slug,
      brandName: finalBrand.name,
      categorySlugs: Array.from(new Set([...(categorySlugs || []), finalBrand.slug])),
      priceKgs: Math.round(price),
      oldPriceKgs: oldPrice && oldPrice > 0 ? Math.round(oldPrice) : undefined,
      volume: text(fields.volume) || '',
      imageUrl: text(fields.image_url) || PLACEHOLDER_IMAGE,
      description: localized(undefined, text(fields.description_ru), text(fields.description_kg), text(fields.description_en), text(fields.description_ko)),
      ingredients: text(fields.ingredients) || '',
      howToUse: localized(undefined, text(fields.how_to_use_ru), text(fields.how_to_use_kg)),
      stock: stock !== null ? Math.floor(stock) : 0,
      isLuxury: bool('is_luxury') ?? false,
      isBestseller: bool('is_bestseller') ?? false,
      isNew: bool('is_new') ?? false,
      isPublished: bool('published') ?? true,
      isSample: false,
      skinTypes: fields.skin_types && text(fields.skin_types) ? splitList(fields.skin_types) : ['all'],
      concerns: [],
      createdAt: now,
    });
    result.created++;
  }

  // A new product's slug must not collide with a different product's slug.
  const newOnes = toSave.filter((p) => !existing.has(p.sku));
  if (newOnes.length) {
    const taken = await existingSlugs(client, newOnes.map((p) => p.slug));
    for (const p of newOnes) {
      const owner = taken.get(p.slug);
      if (owner && owner !== p.id) p.slug = `${p.slug}-${p.id.slice(-4)}`;
    }
  }

  await upsertProducts(client, toSave);
  return result;
}

/** One product as a spreadsheet row (same columns as the import), for export. */
export function productToRow(p: Product): Record<ImportField, string> {
  const yn = (b: boolean | undefined) => (b ? '1' : '0');
  return {
    sku: p.sku,
    name_ru: p.name.ru || '',
    name_kg: p.name.kg || '',
    name_en: p.name.en || '',
    name_ko: p.name.ko || '',
    brand: p.brandName,
    categories: p.categorySlugs.filter((c) => c !== p.brandSlug).join(', '),
    price: String(p.priceKgs),
    old_price: p.oldPriceKgs ? String(p.oldPriceKgs) : '',
    stock: String(p.stock),
    volume: p.volume || '',
    image_url: p.imageUrl,
    description_ru: p.description.ru || '',
    description_kg: p.description.kg || '',
    description_en: p.description.en || '',
    description_ko: p.description.ko || '',
    how_to_use_ru: p.howToUse.ru || '',
    how_to_use_kg: p.howToUse.kg || '',
    ingredients: p.ingredients || '',
    published: yn(p.isPublished !== false),
    is_new: yn(p.isNew),
    is_bestseller: yn(p.isBestseller),
    is_luxury: yn(p.isLuxury),
    skin_types: (p.skinTypes || []).join(', '),
  };
}
