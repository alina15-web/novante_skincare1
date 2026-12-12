// Catalog at scale: imports 15 000 products into a throwaway SQLite file and checks
// paging, filters, full-text search, partial updates and stock changes.
// Run: npx tsx --test server/products.test.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { after, before, test } from 'node:test';
import type { Client } from '@libsql/client';
import { createDbClient, ensureSchema, readDatabase, writeSeed, type StoreDatabase } from './db.js';
import { importProducts, type ImportRow } from './productImport.js';
import { adjustStock, getProductsBySkus, productStats, queryProducts } from './products.js';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novante-products-'));
let client: Client;
let store: StoreDatabase;
const N = 15_000;

const brands = ['VERANUM', 'ORDICOSY', 'Medi-Peel', 'Some By Mi', 'COSRX'];
const kinds = ['Сыворотка', 'Крем', 'Тонер', 'Маска', 'Пенка'];
const row = (i: number): ImportRow => ({
  row: i + 2,
  fields: {
    sku: `SKU-${String(i).padStart(5, '0')}`,
    name_ru: `${kinds[i % 5]} увлажняющая №${i}`,
    name_en: `${['Serum', 'Cream', 'Toner', 'Mask', 'Foam'][i % 5]} hydrating #${i}`,
    brand: brands[i % brands.length],
    categories: i % 2 ? 'Уход за лицом' : 'Маски, Уход за лицом',
    price: String(500 + (i % 300) * 10),
    stock: String(i % 7),
    is_bestseller: i % 50 === 0 ? 'да' : '',
  },
});

before(async () => {
  const rel = path.relative(process.cwd(), path.join(dir, 'test.db')).split(path.sep).join('/');
  client = await createDbClient(`file:${rel}`);
  await ensureSchema(client);
  const base = (await readDatabase(client)) ?? null;
  assert.equal(base, null);
  store = await writeSeed(client, {
    brands: [],
    categories: [],
    products: [],
    branches: [],
    banners: [],
    instagramPosts: [],
    reviews: [],
    promoCodes: [],
    orders: [],
    settings: { whatsappNumber: '', instagramHandle: '', instagramUrl: '', freeDeliveryThresholdKgs: 5000, deliveryFeeKgs: 250 },
    adminAuth: { passwordHash: null },
  } as never);
});

after(() => {
  client.close();
  try {
    fs.rmSync(dir, { recursive: true, force: true });
  } catch {
    // Windows may still hold the SQLite file for a moment; the OS temp folder is cleaned later.
  }
});

test(`imports ${N} products in chunks of 1000`, async () => {
  const t0 = Date.now();
  let created = 0;
  for (let start = 0; start < N; start += 1000) {
    const rows = Array.from({ length: Math.min(1000, N - start) }, (_, k) => row(start + k));
    const r = await importProducts(client, store, rows);
    assert.deepEqual(r.errors, []);
    created += r.created;
  }
  console.log(`  import: ${Date.now() - t0} ms`);
  assert.equal(created, N);
  assert.equal(store.brands.length, brands.length, 'brands created once');
  assert.deepEqual(store.categories.map((c) => c.name.ru).sort(), ['Маски', 'Уход за лицом']);
  assert.equal((await productStats(client)).total, N);
});

test('paging and filters', async () => {
  const t0 = Date.now();
  const p1 = await queryProducts(client, { page: 1, pageSize: 24 });
  const p2 = await queryProducts(client, { page: 2, pageSize: 24 });
  console.log(`  page query: ${Date.now() - t0} ms for 2 pages`);
  assert.equal(p1.total, N);
  assert.equal(p1.pages, Math.ceil(N / 24));
  assert.equal(p1.items.length, 24);
  assert.equal(new Set([...p1.items, ...p2.items].map((p) => p.id)).size, 48, 'pages do not overlap');
  assert.ok(p1.items[0].isBestseller, 'popular: bestsellers first');

  const cheap = await queryProducts(client, { sort: 'price-asc', pageSize: 5 });
  assert.equal(cheap.items[0].priceKgs, 500);
  const masks = await queryProducts(client, { category: 'maski', pageSize: 1 });
  assert.equal(masks.total, N / 2);
  const inStock = await queryProducts(client, { inStock: true, brand: 'cosrx', pageSize: 1 });
  assert.ok(inStock.total > 0 && inStock.total < N / 5);
});

test('full-text search: prefixes, several words, Russian and English, SKU', async () => {
  const t0 = Date.now();
  const r1 = await queryProducts(client, { q: 'сыв увлаж', pageSize: 10 });
  console.log(`  search: ${Date.now() - t0} ms`);
  assert.equal(r1.total, N / 5);
  assert.ok(r1.items.every((p) => p.name.ru.startsWith('Сыворотка')));
  assert.equal((await queryProducts(client, { q: 'hydrating mask' })).total, N / 5);
  const bySku = await queryProducts(client, { q: 'SKU-00042' });
  assert.equal(bySku.items[0]?.sku, 'SKU-00042');
  assert.equal((await queryProducts(client, { q: 'несуществующееслово' })).total, 0);
  assert.equal((await queryProducts(client, { q: '"; DROP TABLE products; --' })).total, 0, 'quotes are harmless');
});

test('re-import updates only the filled-in columns', async () => {
  const r = await importProducts(client, store, [
    { row: 2, fields: { sku: 'SKU-00001', price: '999', stock: '' } },
    { row: 3, fields: { sku: 'NEW-1' } },
    { row: 4, fields: { sku: 'SKU-00002', price: 'abc' } },
  ]);
  assert.equal(r.updated, 1);
  assert.equal(r.created, 0);
  assert.equal(r.errors.length, 2);
  const p = (await getProductsBySkus(client, ['SKU-00001'])).get('SKU-00001')!;
  assert.equal(p.priceKgs, 999);
  assert.equal(p.stock, 1, 'empty stock cell keeps the old value');
  assert.equal(p.name.ru, 'Крем увлажняющая №1');
  assert.equal((await queryProducts(client, { q: 'SKU-00001' })).items[0].priceKgs, 999, 'search index follows updates');
});

test('stock changes are atomic and never negative', async () => {
  const before = (await getProductsBySkus(client, ['SKU-00003'])).get('SKU-00003')!;
  await adjustStock(client, [{ productId: before.id, delta: -100 }]);
  assert.equal((await getProductsBySkus(client, ['SKU-00003'])).get('SKU-00003')!.stock, 0);
  await adjustStock(client, [{ productId: before.id, delta: 4 }]);
  const after = (await getProductsBySkus(client, ['SKU-00003'])).get('SKU-00003')!;
  assert.equal(after.stock, 4);
  assert.equal((await queryProducts(client, { q: 'SKU-00003', inStock: true })).total, 1);
});
