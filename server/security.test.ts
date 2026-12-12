// Security checks on the real Express app with a fresh throw-away database file.
// Run: node --import tsx --test server/security.test.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'novante-sec-'));
process.env.TURSO_DATABASE_URL = `file:${path.join(dir, 'test.db').split(path.sep).join('/')}`;
process.env.SERVERLESS_RUNTIME = '1';
process.env.ADMIN_PASSWORD = `test-${crypto.randomBytes(8).toString('hex')}`;
process.env.TELEGRAM_BOT_TOKEN = '123456:test-token-for-unit-tests-only';
process.env.TELEGRAM_CHAT_ID = '42';
delete process.env.SITE_URL;

const { createApp } = await import('../server.js');
const { getProductClient, loadDb } = await import('./db.js');
const { getProduct, upsertProducts } = await import('./products.js');

let base = '';
let server: import('node:http').Server;
const realFetch = globalThis.fetch;
const telegramTexts: string[] = [];

before(async () => {
  // Telegram stand-in: record the messages instead of sending them.
  globalThis.fetch = (async (input: any, init?: any) => {
    if (String(input).startsWith('https://api.telegram.org/')) {
      telegramTexts.push(JSON.parse(init.body).text);
      return new Response(JSON.stringify({ ok: true, result: { message_id: telegramTexts.length } }), { status: 200 });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
  await loadDb();
});

after(() => {
  globalThis.fetch = realFetch;
  server.closeAllConnections();
  server.close();
  setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref?.();
});

let ipCounter = 0;
const freshIp = () => `10.77.${Math.floor(++ipCounter / 250)}.${ipCounter % 250}`;
let phoneCounter = 0;
const freshPhone = () => `+996 700 ${String(100000 + ++phoneCounter).slice(-6)}`;

const call = (p: string, init: RequestInit & { ip?: string } = {}) => {
  const { ip, headers, ...rest } = init;
  return realFetch(base + p, {
    ...rest,
    headers: { 'Content-Type': 'application/json', 'X-Forwarded-For': ip || freshIp(), ...(headers as object) },
  });
};

async function makeProduct(stock: number, priceKgs = 1500) {
  const id = `sec-${crypto.randomBytes(4).toString('hex')}`;
  await upsertProducts(await getProductClient(), [
    {
      id,
      slug: id,
      sku: id.toUpperCase(),
      name: { ru: 'Тест', kg: 'Тест', en: 'Test', ko: 'Test' },
      description: { ru: '', kg: '', en: '', ko: '' },
      brandName: 'TEST',
      brandSlug: 'test',
      categorySlugs: [],
      priceKgs,
      stock,
      imageUrl: '',
      isPublished: true,
      createdAt: new Date().toISOString(),
    } as any,
  ]);
  return id;
}

const stockOf = async (id: string) => (await getProduct(await getProductClient(), id, true))!.stock;

const order = (items: unknown, extra: Record<string, unknown> = {}) =>
  JSON.stringify({ customerName: 'Тест Покупатель', customerPhone: freshPhone(), items, ...extra });

// ---- 1. Admin API ----

test('every admin route answers 401 without the admin session', async () => {
  const app = createApp() as any;
  const routes: Array<{ method: string; path: string }> = [];
  for (const layer of app._router.stack) {
    if (!layer.route || typeof layer.route.path !== 'string') continue;
    for (const method of Object.keys(layer.route.methods)) routes.push({ method, path: layer.route.path });
  }
  const adminRoutes = routes.filter(
    (r) =>
      (r.path.startsWith('/api/admin/') || r.path === '/api/upload') &&
      !['/api/admin/auth-status', '/api/admin/login', '/api/admin/logout'].includes(r.path)
  );
  assert.ok(adminRoutes.length >= 25, `found only ${adminRoutes.length} admin routes`);
  for (const r of adminRoutes) {
    const url = r.path.replace(/:(\w+)/g, 'x');
    const res = await call(url, {
      method: r.method.toUpperCase(),
      body: r.method === 'get' ? undefined : '{}',
    });
    assert.equal(res.status, 401, `${r.method.toUpperCase()} ${r.path}`);
  }
  // A path that has no route at all is closed too (protects routes added later).
  assert.equal((await call('/api/admin/some-future-route')).status, 401);
});

test('admin import does not even read a big body without the session', async () => {
  const big = JSON.stringify({ rows: [{ sku: 'x'.repeat(2_000_000) }] });
  const res = await call('/api/admin/products/import', { method: 'POST', body: big });
  assert.ok([401, 413].includes(res.status), String(res.status));
});

// ---- 2. Prices come from the database ----

test('order total is computed from database prices, not from the browser', async () => {
  const id = await makeProduct(10, 2400);
  const res = await call('/api/orders', {
    method: 'POST',
    body: order([{ productId: id, quantity: 2, priceKgs: 1 }], {
      totalKgs: 1,
      subtotalKgs: 1,
      discountKgs: 99999,
      deliveryFeeKgs: 0,
    }),
  });
  assert.equal(res.status, 201);
  const { order: o } = (await res.json()) as any;
  assert.equal(o.items[0].priceKgs, 2400);
  assert.equal(o.subtotalKgs, 4800);
  assert.equal(o.discountKgs, 0);
  assert.equal(o.totalKgs, 4800);
  assert.equal(await stockOf(id), 8);
});

test('splitting one product into several lines cannot beat the stock check', async () => {
  const id = await makeProduct(3);
  const res = await call('/api/orders', {
    method: 'POST',
    body: order([
      { productId: id, quantity: 2 },
      { productId: id, quantity: 2 },
    ]),
  });
  assert.equal(res.status, 400);
  assert.equal(await stockOf(id), 3);
});

test('bad quantities and smuggled objects are refused', async () => {
  const id = await makeProduct(5);
  for (const items of [
    [{ productId: id, quantity: -1 }],
    [{ productId: id, quantity: 'NaN' }],
    [{ productId: id, quantity: 1e9 }],
    [{ productId: { $ne: '' }, quantity: 1 }],
  ]) {
    assert.equal((await call('/api/orders', { method: 'POST', body: order(items) })).status, 400);
  }
  const res = await call('/api/orders', {
    method: 'POST',
    body: JSON.stringify({ customerName: { a: 1 }, customerPhone: freshPhone(), items: [{ productId: id, quantity: 1 }] }),
  });
  assert.equal(res.status, 400);
  assert.equal(await stockOf(id), 5);
});

test('simultaneous orders never sell more than is in stock', async () => {
  const id = await makeProduct(3);
  const results = await Promise.all(
    Array.from({ length: 8 }, () =>
      call('/api/orders', { method: 'POST', body: order([{ productId: id, quantity: 1 }]) }).then((r) => r.status)
    )
  );
  assert.equal(results.filter((s) => s === 201).length, 3, results.join(','));
  assert.ok(results.every((s) => s === 201 || s === 400 || s === 409), results.join(','));
  assert.equal(await stockOf(id), 0);
});

// ---- 3. Spam ----

test('one address can place at most 5 orders in 10 minutes', async () => {
  const id = await makeProduct(100, 100);
  const ip = freshIp();
  const statuses: number[] = [];
  for (let i = 0; i < 7; i++) {
    statuses.push((await call('/api/orders', { method: 'POST', ip, body: order([{ productId: id, quantity: 1 }]) })).status);
  }
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429, 429]);
  assert.equal(await stockOf(id), 95);
});

test('one phone number can place at most 3 orders an hour', async () => {
  const id = await makeProduct(100, 100);
  const phone = freshPhone();
  const statuses: number[] = [];
  for (let i = 0; i < 4; i++) {
    statuses.push(
      (
        await call('/api/orders', {
          method: 'POST',
          body: order([{ productId: id, quantity: 1 }], { customerPhone: phone }),
        })
      ).status
    );
  }
  assert.deepEqual(statuses, [201, 201, 201, 429]);
});

test('the Telegram message carries no site link a forged Origin could change', async () => {
  const id = await makeProduct(5, 100);
  telegramTexts.length = 0;
  const res = await call('/api/orders', {
    method: 'POST',
    headers: { Origin: 'https://evil.example' },
    body: order([{ productId: id, quantity: 1 }]),
  });
  assert.equal(res.status, 201);
  const text = telegramTexts.join('\n');
  assert.ok(text.includes('НОВЫЙ ЗАКАЗ'), text);
  assert.ok(!text.includes('evil.example'), text);
  // The only link is the buyer's WhatsApp, built from the digits of the phone number.
  const links = [...text.matchAll(/href="([^"]+)"/g)].map((m) => m[1]);
  assert.ok(links.length > 0 && links.every((l) => /^https:\/\/wa\.me\/\d+$/.test(l)), links.join(' '));
});

test('reviews are limited per address', async () => {
  const id = await makeProduct(1);
  const ip = freshIp();
  const statuses: number[] = [];
  for (let i = 0; i < 6; i++) {
    statuses.push(
      (
        await call('/api/reviews', {
          method: 'POST',
          ip,
          body: JSON.stringify({ productId: id, authorName: 'Аня', rating: 5, comment: 'Отлично' }),
        })
      ).status
    );
  }
  assert.deepEqual(statuses, [201, 201, 201, 201, 201, 429]);
});

test('public requests cannot send huge bodies', async () => {
  const res = await call('/api/orders', { method: 'POST', body: order([], { comment: 'x'.repeat(200_000) }) });
  assert.equal(res.status, 413);
});

// ---- SQL injection ----

test('SQL injection attempts in search and filters are treated as plain text', async () => {
  const before = (await (await call('/api/products?pageSize=1')).json()) as any;
  for (const qs of [
    `q=${encodeURIComponent("' OR 1=1 --")}`,
    `q=${encodeURIComponent('"; DROP TABLE products; --')}`,
    `brand=${encodeURIComponent("x' OR '1'='1")}`,
    `category=${encodeURIComponent("x') OR 1=1 --")}`,
    `sort=${encodeURIComponent('price_kgs; DROP TABLE products')}`,
    `q=${encodeURIComponent('NEAR(a b) OR * AND')}`,
  ]) {
    const res = await call(`/api/products?${qs}`);
    assert.equal(res.status, 200, qs);
    const body = (await res.json()) as any;
    assert.ok(body.total < before.total || qs.startsWith('sort'), `${qs} → ${body.total}`);
  }
  assert.equal(((await (await call('/api/products/x%27%20OR%20%271%27%3D%271')).status)), 404);
  const afterAll = (await (await call('/api/products?pageSize=1')).json()) as any;
  assert.equal(afterAll.total, before.total);
});

test('responses carry basic security headers', async () => {
  const res = await call('/api/payments/config');
  assert.equal(res.headers.get('x-content-type-options'), 'nosniff');
  assert.equal(res.headers.get('x-frame-options'), 'SAMEORIGIN');
  assert.equal(res.headers.get('x-powered-by'), null);
});
