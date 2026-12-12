// End-to-end check of the Finik flow on the real Express app with the LOCAL database
// (data/novante.db) and a stand-in "Finik" key pair: checkout → signed webhook → paid.
// Run: npx tsx --test server/finik.webhook.test.ts
import assert from 'node:assert/strict';
import crypto from 'node:crypto';
import type { AddressInfo } from 'node:net';
import { after, before, test } from 'node:test';

const finikKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const merchantKeys = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const pem = (k: crypto.KeyObject, type: 'pkcs8' | 'spki') => k.export({ type, format: 'pem' }).toString();

process.env.TURSO_DATABASE_URL = ' '; // never touch the production database
process.env.FINIK_API_KEY = 'test-api-key';
process.env.FINIK_ACCOUNT_ID = 'acc-novante-test';
process.env.FINIK_PRIVATE_KEY = pem(merchantKeys.privateKey, 'pkcs8');
process.env.FINIK_PUBLIC_KEY = pem(finikKeys.publicKey, 'spki');
process.env.FINIK_ENV = 'beta';
// Telegram goes to the stand-in below, never to the real bot.
process.env.TELEGRAM_BOT_TOKEN = '123456:test-token-for-unit-tests-only';
process.env.TELEGRAM_CHAT_ID = '42';

const { createApp } = await import('../server.js');
const { signRequest } = await import('./finik.js');

let base = '';
let server: import('node:http').Server;
let sentToFinik: { headers: Record<string, string>; body: any } | null = null;
const telegram: any[] = [];
const realFetch = globalThis.fetch;

before(async () => {
  // Stand-in for Finik's create-payment endpoint: 302 to a payment page.
  globalThis.fetch = (async (input: any, init?: any) => {
    const url = String(input);
    if (url.startsWith('https://beta.api.acquiring.averspay.kg/')) {
      sentToFinik = { headers: init.headers, body: JSON.parse(init.body) };
      return new Response(null, { status: 302, headers: { location: 'https://qr.finik/test-page' } });
    }
    if (url.startsWith('https://api.telegram.org/')) {
      telegram.push(JSON.parse(init.body));
      return new Response(JSON.stringify({ ok: true, result: { message_id: 9000 + telegram.length } }), { status: 200 });
    }
    return realFetch(input, init);
  }) as typeof fetch;
  server = createApp().listen(0);
  await new Promise((r) => server.once('listening', r));
  base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`;
});

after(async () => {
  globalThis.fetch = realFetch;
  server.closeAllConnections();
  server.close();
  const { flushWrites } = await import('./db.js');
  await flushWrites();
  // The app keeps a dev-mode Vite watcher and the DB client open: end the run explicitly.
  setTimeout(() => process.exit(process.exitCode ?? 0), 200).unref?.();
});

async function json(path: string, init?: RequestInit) {
  const res = await realFetch(base + path, init);
  return { status: res.status, body: (await res.json().catch(() => ({}))) as any };
}

async function product() {
  const { body } = await json('/api/bootstrap');
  const p = body.products.find((x: any) => x.stock >= 2 && x.isPublished !== false);
  assert.ok(p, 'needs a product in stock');
  return p as { id: string; priceKgs: number; stock: number };
}

function finikWebhook(order: { id: string; finikPaymentId: string }, amount: number, accountId = 'acc-novante-test') {
  const host = new URL(base).host;
  const body = {
    fields: { amount, paymentId: order.finikPaymentId },
    amount,
    transactionDate: Date.now(),
    id: `1_${crypto.randomUUID()}_DEBIT`,
    status: 'SUCCEEDED',
    transactionId: crypto.randomUUID(),
    data: { accountId, description: 'test', webhookUrl: `${base}/api/payment/webhook`, name_en: 'NOVANTE' },
  };
  const headers = { Host: host, 'x-api-timestamp': String(Date.now()) };
  const signature = signRequest(
    { httpMethod: 'POST', path: '/api/payment/webhook', headers, body },
    pem(finikKeys.privateKey, 'pkcs8')
  );
  return { body, headers: { 'content-type': 'application/json', 'x-api-timestamp': headers['x-api-timestamp'], signature } };
}

async function checkout(p: { id: string }, extra: Record<string, unknown> = {}) {
  const res = await json('/api/checkout/finik', {
    method: 'POST',
    // A fresh address and phone per checkout, so the anti-spam order limit never applies here.
    headers: {
      'content-type': 'application/json',
      origin: base,
      'x-forwarded-for': `10.66.${crypto.randomInt(250)}.${crypto.randomInt(250)}`,
    },
    body: JSON.stringify({
      customerName: 'Test Buyer',
      customerPhone: `+996 700 ${crypto.randomInt(100000, 999999)}`,
      branchId: 'branch-1',
      deliveryType: 'pickup',
      items: [{ productId: p.id, quantity: 2 }],
      lang: 'ru',
      ...extra,
    }),
  });
  assert.equal(res.status, 201, JSON.stringify(res.body));
  return res.body as { url: string; orderId: string };
}

async function orderFromDb(orderId: string) {
  const { getDb, loadDb } = await import('./db.js');
  await loadDb();
  return getDb().orders.find((o) => o.id === orderId)!;
}

test('server prices the order and signs the Finik request; client prices are ignored', async () => {
  const p = await product();
  const { url, orderId } = await checkout(p, { items: [{ productId: p.id, quantity: 2, priceKgs: 1 }], totalKgs: 1 });
  assert.equal(url, 'https://qr.finik/test-page');
  const order = await orderFromDb(orderId);
  assert.equal(order.items[0].priceKgs, p.priceKgs);
  assert.equal(sentToFinik!.body.Amount, order.totalKgs);
  assert.ok(order.totalKgs >= p.priceKgs * 2 - 1e-9 - order.discountKgs);
  assert.equal(sentToFinik!.body.Data.accountId, 'acc-novante-test');
  assert.equal(sentToFinik!.body.PaymentId, order.finikPaymentId);
  assert.ok(sentToFinik!.headers.signature, 'request is signed');
  assert.equal(order.paymentStatus, 'pending');
});

test('webhook: bad signature, foreign account and wrong amount are rejected; valid one marks paid once', async () => {
  const p = await product();
  telegram.length = 0;
  const { orderId } = await checkout(p);
  const order = await orderFromDb(orderId);
  // The managers get the order card right away, marked as waiting for payment.
  assert.equal(telegram.length, 1);
  assert.match(telegram[0].text, /НОВЫЙ ЗАКАЗ #[\s\S]*Оплата по QR \(Finik\) — <b>Ожидает оплаты<\/b>/);
  const cardId = 9001; // the stand-in's message id for the first message
  const post = (wh: ReturnType<typeof finikWebhook>, tamper?: (b: any) => void) => {
    const body = JSON.parse(JSON.stringify(wh.body));
    tamper?.(body);
    return json('/api/payment/webhook', { method: 'POST', headers: wh.headers, body: JSON.stringify(body) });
  };

  const good = finikWebhook(order as any, order.totalKgs);
  assert.equal((await post(good, (b) => (b.amount = 1))).status, 401, 'tampered body → bad signature');
  assert.equal((await post({ ...good, headers: { ...good.headers, signature: 'AAAA' } })).status, 401);
  assert.equal((await post(finikWebhook(order as any, order.totalKgs, 'someone-else'))).status, 403);
  assert.equal((await post(finikWebhook(order as any, order.totalKgs - 1))).status, 400, 'underpaid');
  assert.equal((await orderFromDb(orderId)).paymentStatus, 'pending');

  assert.equal((await post(good)).status, 200);
  const paid = await orderFromDb(orderId);
  assert.equal(paid.paymentStatus, 'paid');
  assert.equal(paid.status, 'confirmed');
  assert.equal(paid.finikTransactionId, good.body.transactionId);

  // …and a short «paid» reply to that card, once.
  assert.equal(telegram.length, 2);
  assert.match(telegram[1].text, /^✅ <b>Заказ #NV-\d+ успешно оплачен через Finik!<\/b>/);
  assert.equal(telegram[1].reply_parameters.message_id, cardId);

  assert.equal((await post(good)).status, 200, 'retry is accepted');
  assert.equal(telegram.length, 2, 'no second paid message on a retry');
  assert.equal((await orderFromDb(orderId)).paidAt, paid.paidAt, 'retry changes nothing');
});

test('the browser cannot mark an order paid', async () => {
  const p = await product();
  const { orderId } = await checkout(p);
  const st = await json(`/api/checkout/finik/status?order=${orderId}&token=wrong`);
  assert.equal(st.status, 404);
  const unsigned = await json('/api/payment/webhook', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ status: 'succeeded', fields: { paymentId: (await orderFromDb(orderId)).finikPaymentId } }),
  });
  assert.equal(unsigned.status, 401);
  assert.equal((await orderFromDb(orderId)).paymentStatus, 'pending');
});
