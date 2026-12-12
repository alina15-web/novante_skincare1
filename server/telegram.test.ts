// Run: node --import tsx --test server/telegram.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatOrderMessage, notifyOrder, telegramConfig } from './telegram';
import type { Order } from '../src/types/store';

const order = {
  id: 'ord-1',
  orderNumber: 'NV-1001',
  items: [
    { productId: 'p1', productName: 'Сыворотка <b>', brandName: 'VERANUM', priceKgs: 2450, quantity: 2 },
  ],
  subtotalKgs: 4900,
  discountKgs: 0,
  deliveryFeeKgs: 250,
  totalKgs: 5150,
  customerName: 'Айгерим',
  customerPhone: '+996 555 000 000',
  deliveryType: 'delivery',
  deliveryAddress: 'Бишкек, Чуй 1',
  branchLabel: 'Доставка',
  paymentMethod: 'cash',
  status: 'new',
  createdAt: new Date().toISOString(),
} as unknown as Order;

test('message lists items, total, contacts and escapes HTML', () => {
  const text = formatOrderMessage(order, 'new', 'https://shop.example');
  assert.match(text, /Новый заказ NV-1001/);
  assert.match(text, /Сыворотка &lt;b&gt; × 2 = 4\s900 сом/);
  assert.match(text, /Итого: 5\s150 сом/);
  assert.match(text, /\+996 555 000 000/);
  assert.match(text, /Доставка: Бишкек, Чуй 1/);
  assert.match(text, /href="https:\/\/shop.example\/admin"/);
});

test('not configured → nothing is sent; configured → one request per chat', async () => {
  const calls: Array<{ url: string; body: { chat_id: string; parse_mode: string } }> = [];
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response('{"ok":true}', { status: 200 });
  }) as typeof fetch;
  try {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    assert.equal(telegramConfig(), null);
    await notifyOrder(order, 'new');
    assert.equal(calls.length, 0);

    process.env.TELEGRAM_BOT_TOKEN = '123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123';
    process.env.TELEGRAM_CHAT_ID = '111, -100222';
    await notifyOrder(order, 'paid');
    assert.equal(calls.length, 2);
    assert.ok(calls[0].url.endsWith('/bot123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123/sendMessage'));
    assert.deepEqual(calls.map((c) => c.body.chat_id).sort(), ['-100222', '111']);
    assert.equal(calls[0].body.parse_mode, 'HTML');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  }
});

test('a Telegram failure never throws', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('network down');
  }) as typeof fetch;
  process.env.TELEGRAM_BOT_TOKEN = '123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123';
  process.env.TELEGRAM_CHAT_ID = '111';
  try {
    await notifyOrder(order, 'new');
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  }
});
