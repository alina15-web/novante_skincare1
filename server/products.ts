// Products live in their own table and are queried page by page — never loaded whole into
// memory — so the catalog scales to tens of thousands of items.
//
// Single source of truth: products.data_json (the Product object). Everything used for
// filtering is DERIVED from it inside the database:
//   - virtual generated columns (sku, brand_slug, stock, flags) with indexes,
//   - product_categories (product ↔ category slug), kept in sync by triggers,
//   - products_fts (FTS5 full-text index: names in 4 languages, brand, SKU, volume, descriptions),
//     kept in sync by triggers.
// Because the database maintains them, any writer (including an older deployment of this
// site that still rewrites the products table) keeps the indexes correct.
import crypto from 'node:crypto';
import type { Client, InStatement, Row } from '@libsql/client';
import type { Product, SortOption } from '../src/types/store';

const GENERATED_COLUMNS: Array<[string, string]> = [
  ['sku', "TEXT GENERATED ALWAYS AS (json_extract(data_json, '$.sku')) VIRTUAL"],
  ['brand_slug', "TEXT GENERATED ALWAYS AS (json_extract(data_json, '$.brandSlug')) VIRTUAL"],
  ['stock', "INTEGER GENERATED ALWAYS AS (CAST(coalesce(json_extract(data_json, '$.stock'), 0) AS INTEGER)) VIRTUAL"],
  ['is_bestseller', "INTEGER GENERATED ALWAYS AS (coalesce(json_extract(data_json, '$.isBestseller'), 0)) VIRTUAL"],
  ['is_new', "INTEGER GENERATED ALWAYS AS (coalesce(json_extract(data_json, '$.isNew'), 0)) VIRTUAL"],
  ['is_luxury', "INTEGER GENERATED ALWAYS AS (coalesce(json_extract(data_json, '$.isLuxury'), 0)) VIRTUAL"],
  ['is_sample', "INTEGER GENERATED ALWAYS AS (coalesce(json_extract(data_json, '$.isSample'), 0)) VIRTUAL"],
];

const j = (path: string) => `coalesce(json_extract(NEW.data_json, '${path}'), '')`;
const FTS_TITLE = [
  '$.name.ru', '$.name.kg', '$.name.en', '$.name.ko', '$.brandName', '$.sku', '$.volume',
].map(j).join(" || ' ' || ");
const FTS_BODY = ['$.description.ru', '$.description.kg', '$.description.en', '$.description.ko']
  .map(j)
  .join(" || ' ' || ");

const INDEX_NEW_ROW = `
  INSERT OR IGNORE INTO product_categories (product_id, category_slug)
    SELECT NEW.id, value FROM json_each(NEW.data_json, '$.categorySlugs') WHERE value IS NOT NULL AND value <> '';
  INSERT INTO products_fts (product_id, title, body) VALUES (NEW.id, ${FTS_TITLE}, ${FTS_BODY});`;

const PRODUCT_SCHEMA: string[] = [
  `CREATE TABLE IF NOT EXISTS product_categories (
    product_id TEXT NOT NULL,
    category_slug TEXT NOT NULL,
    PRIMARY KEY (category_slug, product_id)
  ) WITHOUT ROWID`,
  'CREATE INDEX IF NOT EXISTS product_categories_product ON product_categories (product_id)',
  `CREATE VIRTUAL TABLE IF NOT EXISTS products_fts USING fts5(
    product_id UNINDEXED, title, body,
    tokenize = 'unicode61 remove_diacritics 2', prefix = '2 3'
  )`,
  'CREATE INDEX IF NOT EXISTS products_sku ON products (sku)',
  'CREATE INDEX IF NOT EXISTS products_brand ON products (brand_slug)',
  'CREATE INDEX IF NOT EXISTS products_published_price ON products (is_published, price_kgs)',
  'CREATE INDEX IF NOT EXISTS products_created ON products (created_at)',
  `CREATE TRIGGER IF NOT EXISTS products_index_insert AFTER INSERT ON products BEGIN${INDEX_NEW_ROW}
  END`,
  `CREATE TRIGGER IF NOT EXISTS products_index_update AFTER UPDATE OF data_json ON products BEGIN
    DELETE FROM product_categories WHERE product_id = OLD.id;
    DELETE FROM products_fts WHERE product_id = OLD.id;${INDEX_NEW_ROW}
  END`,
  `CREATE TRIGGER IF NOT EXISTS products_index_delete AFTER DELETE ON products BEGIN
    DELETE FROM product_categories WHERE product_id = OLD.id;
    DELETE FROM products_fts WHERE product_id = OLD.id;
  END`,
];

const INDEX_VERSION = '1';

/** Adds the derived columns, indexes and triggers; rebuilds the indexes once for existing rows. */
export async function ensureProductSchema(client: Client): Promise<void> {
  const info = await client.execute('PRAGMA table_xinfo(products)');
  const existing = new Set(info.rows.map((r) => String(r.name)));
  for (const [name, def] of GENERATED_COLUMNS) {
    if (!existing.has(name)) {
      try {
        await client.execute(`ALTER TABLE products ADD COLUMN ${name} ${def}`);
      } catch (err) {
        // Another instance may have added it at the same moment.
        if (!/duplicate column/i.test(String(err))) throw err;
      }
    }
  }
  await client.batch(PRODUCT_SCHEMA, 'write');

  const version = await client.execute("SELECT value_json FROM app_config WHERE key = 'productIndexVersion'");
  if (String(version.rows[0]?.value_json ?? '') !== JSON.stringify(INDEX_VERSION)) {
    await client.batch(
      [
        'DELETE FROM product_categories',
        'DELETE FROM products_fts',
        `INSERT OR IGNORE INTO product_categories (product_id, category_slug)
           SELECT p.id, c.value FROM products p, json_each(p.data_json, '$.categorySlugs') c
           WHERE c.value IS NOT NULL AND c.value <> ''`,
        `INSERT INTO products_fts (product_id, title, body)
           SELECT id, ${FTS_TITLE.replaceAll('NEW.', '')}, ${FTS_BODY.replaceAll('NEW.', '')} FROM products`,
        {
          sql: `INSERT INTO app_config (key, value_json) VALUES ('productIndexVersion', ?)
                ON CONFLICT(key) DO UPDATE SET value_json = excluded.value_json`,
          args: [JSON.stringify(INDEX_VERSION)],
        },
      ],
      'write'
    );
  }
}

// ---- Reading ----

function rowToProduct(row: Row): Product {
  const p = JSON.parse(String(row.data_json)) as Product;
  return {
    ...p,
    priceKgs: Number(row.price_kgs),
    stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
    isPublished: Number(row.is_published) === 1,
  };
}

export interface ProductQuery {
  q?: string;
  /** Search: any word may match (ranked), instead of all words. */
  matchAny?: boolean;
  category?: string;
  brand?: string;
  inStock?: boolean;
  luxury?: boolean;
  bestseller?: boolean;
  isNew?: boolean;
  /** Admin only: also unpublished products. */
  includeUnpublished?: boolean;
  /** Admin only: 'yes' = only demo products, 'no' = without them. */
  sample?: 'yes' | 'no';
  /** Admin only: stock <= this. */
  maxStock?: number;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

/** User text → FTS5 query: every word must match, as a prefix ("сыв" finds "сыворотка"). */
export function toFtsQuery(input: string, matchAny = false): string | null {
  const tokens = (input.toLowerCase().match(/[\p{L}\p{N}]+/gu) || [])
    .filter((t) => !matchAny || t.length >= 3)
    .slice(0, matchAny ? 24 : 8);
  if (tokens.length === 0) return null;
  return tokens.map((t) => `"${t}"*`).join(matchAny ? ' OR ' : ' ');
}

export async function queryProducts(client: Client, query: ProductQuery): Promise<ProductPage> {
  const pageSize = Math.min(100, Math.max(1, Math.floor(query.pageSize || 24)));
  const page = Math.max(1, Math.floor(query.page || 1));
  const where: string[] = [];
  const args: Array<string | number> = [];

  if (!query.includeUnpublished) where.push('p.is_published = 1');
  if (query.inStock) where.push('p.stock > 0');
  if (query.luxury) where.push('p.is_luxury = 1');
  if (query.bestseller) where.push('p.is_bestseller = 1');
  if (query.isNew) where.push('p.is_new = 1');
  if (query.sample === 'yes') where.push('p.is_sample = 1');
  if (query.sample === 'no') where.push('p.is_sample = 0');
  if (typeof query.maxStock === 'number') {
    where.push('p.stock <= ?');
    args.push(query.maxStock);
  }
  if (query.brand && query.brand !== 'all') {
    where.push('p.brand_slug = ?');
    args.push(query.brand);
  }
  const inCategory = 'p.id IN (SELECT product_id FROM product_categories WHERE category_slug = ?)';
  const cat = query.category && query.category !== 'all' ? query.category : '';
  if (cat === 'bestsellers') {
    where.push(`(p.is_bestseller = 1 OR ${inCategory})`);
    args.push(cat);
  } else if (cat === 'new-arrivals') {
    where.push(`(p.is_new = 1 OR ${inCategory})`);
    args.push(cat);
  } else if (cat === 'luxury-cosmetics') {
    where.push(`(p.is_luxury = 1 OR ${inCategory})`);
    args.push(cat);
  } else if (cat) {
    where.push(`(${inCategory} OR p.brand_slug = ?)`);
    args.push(cat, cat);
  }

  const fts = query.q ? toFtsQuery(query.q, query.matchAny) : null;
  if (query.q && !fts) {
    return { items: [], total: 0, page, pageSize, pages: 1 };
  }
  const from = fts
    ? `products p JOIN (SELECT product_id, bm25(products_fts, 0, 10, 1) AS rank
         FROM products_fts WHERE products_fts MATCH ?) f ON f.product_id = p.id`
    : 'products p';
  const fromArgs = fts ? [fts] : [];
  const whereSql = where.length ? `WHERE ${where.join(' AND ')}` : '';

  let order: string;
  switch (query.sort) {
    case 'price-asc':
      order = 'p.price_kgs ASC, p.id';
      break;
    case 'price-desc':
      order = 'p.price_kgs DESC, p.id';
      break;
    case 'newest':
      order = 'p.is_new DESC, p.created_at DESC, p.id';
      break;
    default:
      order = fts
        ? 'f.rank ASC, p.is_bestseller DESC, p.id'
        : 'p.is_bestseller DESC, p.is_luxury DESC, p.price_kgs ASC, p.id';
  }

  const [rows, count] = await client.batch(
    [
      {
        sql: `SELECT p.data_json, p.price_kgs, p.is_published FROM ${from} ${whereSql}
              ORDER BY ${order} LIMIT ? OFFSET ?`,
        args: [...fromArgs, ...args, pageSize, (page - 1) * pageSize],
      },
      { sql: `SELECT count(*) AS n FROM ${from} ${whereSql}`, args: [...fromArgs, ...args] },
    ],
    'read'
  );
  const total = Number(count.rows[0]?.n ?? 0);
  return {
    items: rows.rows.map(rowToProduct),
    total,
    page,
    pageSize,
    pages: Math.max(1, Math.ceil(total / pageSize)),
  };
}

const chunk = <T>(list: T[], size: number): T[][] => {
  const out: T[][] = [];
  for (let i = 0; i < list.length; i += size) out.push(list.slice(i, i + size));
  return out;
};

export async function getProductsByIds(
  client: Client,
  ids: string[],
  opts: { includeUnpublished?: boolean } = {}
): Promise<Product[]> {
  const unique = Array.from(new Set(ids.filter(Boolean)));
  const found: Product[] = [];
  for (const part of chunk(unique, 400)) {
    const res = await client.execute({
      sql: `SELECT data_json, price_kgs, is_published FROM products
            WHERE id IN (${part.map(() => '?').join(',')})${opts.includeUnpublished ? '' : ' AND is_published = 1'}`,
      args: part,
    });
    found.push(...res.rows.map(rowToProduct));
  }
  return found;
}

/** Every product (for maintenance scripts only — never in request handlers). */
export async function readAllProducts(client: Client): Promise<Product[]> {
  const res = await client.execute('SELECT data_json, price_kgs, is_published FROM products ORDER BY sort_idx, id');
  return res.rows.map(rowToProduct);
}

export async function getProductsBySkus(client: Client, skus: string[]): Promise<Map<string, Product>> {
  const map = new Map<string, Product>();
  const unique = Array.from(new Set(skus.filter(Boolean)));
  for (const part of chunk(unique, 400)) {
    const res = await client.execute({
      sql: `SELECT data_json, price_kgs, is_published FROM products WHERE sku IN (${part.map(() => '?').join(',')})`,
      args: part,
    });
    for (const row of res.rows) {
      const p = rowToProduct(row);
      map.set(p.sku, p);
    }
  }
  return map;
}

export async function getProduct(client: Client, slugOrId: string, includeUnpublished = false): Promise<Product | null> {
  const res = await client.execute({
    sql: `SELECT data_json, price_kgs, is_published FROM products WHERE (slug = ? OR id = ?)
          ${includeUnpublished ? '' : 'AND is_published = 1'} LIMIT 1`,
    args: [slugOrId, slugOrId],
  });
  return res.rows[0] ? rowToProduct(res.rows[0]) : null;
}

export async function existingSlugs(client: Client, slugs: string[]): Promise<Map<string, string>> {
  const map = new Map<string, string>(); // slug → product id
  for (const part of chunk(Array.from(new Set(slugs)), 400)) {
    const res = await client.execute({
      sql: `SELECT slug, id FROM products WHERE slug IN (${part.map(() => '?').join(',')})`,
      args: part,
    });
    for (const r of res.rows) map.set(String(r.slug), String(r.id));
  }
  return map;
}

export async function productStats(client: Client): Promise<{ total: number; published: number; lowStock: number; samples: number }> {
  const res = await client.execute(
    `SELECT count(*) AS total, coalesce(sum(is_published), 0) AS published,
            coalesce(sum(CASE WHEN stock <= 5 THEN 1 ELSE 0 END), 0) AS low,
            coalesce(sum(CASE WHEN is_sample = 1 THEN 1 ELSE 0 END), 0) AS samples
     FROM products`
  );
  const r = res.rows[0];
  return {
    total: Number(r?.total ?? 0),
    published: Number(r?.published ?? 0),
    lowStock: Number(r?.low ?? 0),
    samples: Number(r?.samples ?? 0),
  };
}

// ---- Writing ----

function normalizeForStorage(p: Product): Product {
  return {
    ...p,
    priceKgs: Math.max(0, Math.round(Number(p.priceKgs) || 0)),
    stock: Math.max(0, Math.floor(Number(p.stock) || 0)),
    isPublished: p.isPublished !== false,
  };
}

function upsertStatement(p: Product): InStatement {
  const n = normalizeForStorage(p);
  return {
    sql: `INSERT INTO products (sort_idx, id, slug, is_published, price_kgs, data_json, created_at)
          VALUES (0, ?, ?, ?, ?, ?, ?)
          ON CONFLICT(id) DO UPDATE SET slug = excluded.slug, is_published = excluded.is_published,
            price_kgs = excluded.price_kgs, data_json = excluded.data_json`,
    args: [n.id, n.slug, n.isPublished ? 1 : 0, n.priceKgs, JSON.stringify(n), n.createdAt],
  };
}

/** Inserts or replaces products, in transactions of `batchSize` rows. */
export async function upsertProducts(client: Client, products: Product[], batchSize = 200): Promise<void> {
  for (const part of chunk(products, batchSize)) {
    await client.batch(part.map(upsertStatement), 'write');
  }
}

export async function deleteProduct(client: Client, id: string): Promise<boolean> {
  const res = await client.execute({ sql: 'DELETE FROM products WHERE id = ?', args: [id] });
  return res.rowsAffected > 0;
}

export async function deleteSampleProducts(client: Client): Promise<number> {
  const res = await client.execute('DELETE FROM products WHERE is_sample = 1');
  return res.rowsAffected;
}

/** Atomically changes stock (negative delta = reserve, positive = release); never below 0. */
export async function adjustStock(client: Client, changes: Array<{ productId: string; delta: number }>): Promise<void> {
  const stmts: InStatement[] = changes
    .filter((c) => c.delta !== 0)
    .map((c) => ({
      sql: `UPDATE products SET data_json = json_set(data_json, '$.stock',
              max(CAST(coalesce(json_extract(data_json, '$.stock'), 0) AS INTEGER) + ?, 0))
            WHERE id = ?`,
      args: [Math.trunc(c.delta), c.productId],
    }));
  if (stmts.length) await client.batch(stmts, 'write');
}

/**
 * Takes stock for an order all-or-nothing, in one write transaction: each line succeeds only
 * if that much is still in stock at this moment, so two simultaneous orders can never sell
 * more than there is. Returns the id of the first product that ran out (nothing is changed
 * then), or null on success.
 */
export async function reserveStockAtomic(
  client: Client,
  items: Array<{ productId: string; quantity: number }>
): Promise<string | null> {
  const tx = await client.transaction('write');
  try {
    for (const item of items) {
      const qty = Math.trunc(item.quantity);
      if (qty <= 0) continue;
      const res = await tx.execute({
        sql: `UPDATE products SET data_json = json_set(data_json, '$.stock',
                CAST(coalesce(json_extract(data_json, '$.stock'), 0) AS INTEGER) - ?)
              WHERE id = ? AND CAST(coalesce(json_extract(data_json, '$.stock'), 0) AS INTEGER) >= ?`,
        args: [qty, item.productId, qty],
      });
      if (res.rowsAffected === 0) {
        await tx.rollback();
        return item.productId;
      }
    }
    await tx.commit();
    return null;
  } finally {
    tx.close();
  }
}

// ---- Helpers for building products ----

const TRANSLIT: Record<string, string> = {
  а: 'a', б: 'b', в: 'v', г: 'g', д: 'd', е: 'e', ё: 'e', ж: 'zh', з: 'z', и: 'i', й: 'y', к: 'k',
  л: 'l', м: 'm', н: 'n', ң: 'n', о: 'o', ө: 'o', п: 'p', р: 'r', с: 's', т: 't', у: 'u', ү: 'u',
  ф: 'f', х: 'h', ц: 'ts', ч: 'ch', ш: 'sh', щ: 'sch', ъ: '', ы: 'y', ь: '', э: 'e', ю: 'yu', я: 'ya',
};

export function slugify(text: string): string {
  return text
    .toLowerCase()
    .split('')
    .map((ch) => TRANSLIT[ch] ?? ch)
    .join('')
    .normalize('NFKD')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 60);
}

/** Stable, unique slug for an imported product: readable part + short hash of the SKU. */
export function slugForSku(name: string, sku: string): string {
  const hash = crypto.createHash('sha1').update(sku).digest('hex').slice(0, 6);
  return `${slugify(name) || 'product'}-${hash}`;
}
