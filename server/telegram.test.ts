// Run: node --import tsx --test server/telegram.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { formatOrderMessage, formatPaidMessage, formatPhone, notifyOrder, telegramConfig } from './telegram';
import type { Order } from '../src/types/store';

const baseOrder = {
  id: 'ord-1a2b3c4d',
  orderNumber: 'NV-1001',
  items: [
    { productId: 'p-internal-77', productName: 'Сыворотка <b>', brandName: 'VERANUM', priceKgs: 2450, quantity: 2 },
    { productId: 'p-internal-78', productName: 'Крем', brandName: 'ORDICOSY', priceKgs: 1200, quantity: 1 },
  ],
  subtotalKgs: 6100,
  discountKgs: 0,
  deliveryFeeKgs: 250,
  totalKgs: 6350,
  customerName: 'Айгерим',
  customerPhone: '0555 12-34-56',
  deliveryType: 'delivery',
  deliveryAddress: 'Бишкек, Чуй 1',
  branchLabel: 'ТЦ «Евразия», 1 этаж, бутик 103',
  paymentMethod: 'cash',
  paymentStatus: 'unpaid',
  status: 'new',
  createdAt: new Date().toISOString(),
} as unknown as Order;

const withOrder = (patch: Partial<Order>) => ({ ...baseOrder, ...patch }) as Order;

test('order card follows the template, escapes HTML and shows no internal ids', () => {
  const text = formatOrderMessage(baseOrder);
  assert.match(text, /^🛍 <b>НОВЫЙ ЗАКАЗ #NV-1001<\/b>\n\n/);
  assert.match(text, /👤 <b>Клиент:<\/b> Айгерим/);
  assert.match(text, /📞 <b>Телефон:<\/b> \+996 555 123 456 · <a href="https:\/\/wa\.me\/996555123456">WhatsApp<\/a>/);
  assert.match(text, /🚚 <b>Способ получения:<\/b> Доставка: Бишкек, Чуй 1/);
  assert.match(text, /💳 <b>Способ оплаты:<\/b> <b>Оплата при получении<\/b>\n/);
  assert.doesNotMatch(text, /При получении —/);
  assert.match(text, /📦 <b>Состав заказа:<\/b>\n1\. Сыворотка &lt;b&gt; \(VERANUM\) — 2 шт\. × 2\s450 сом\n2\. Крем \(ORDICOSY\) — 1 шт\. × 1\s200 сом/);
  assert.match(text, /🚚 Доставка: 250 сом/);
  assert.match(text, /💰 <b>ИТОГО К ОПЛАТЕ: 6\s350 сом<\/b>$/);
  assert.doesNotMatch(text, /Комментарий/);
  for (const id of ['ord-1a2b3c4d', 'p-internal-77', 'p-internal-78', '/admin']) assert.ok(!text.includes(id), id);
});

test('pickup, QR payment states and comment', () => {
  const pickup = withOrder({
    deliveryType: 'pickup',
    deliveryFeeKgs: 0,
    paymentMethod: 'finik',
    paymentStatus: 'pending',
    comment: '  Позвоните после 18:00 ',
  });
  const text = formatOrderMessage(pickup);
  assert.match(text, /Способ получения:<\/b> Самовывоз: ТЦ «Евразия», 1 этаж, бутик 103/);
  assert.match(text, /Оплата по QR \(Finik\) — <b>Ожидает оплаты<\/b>/);
  assert.match(text, /💬 <b>Комментарий:<\/b> Позвоните после 18:00\n/);
  assert.doesNotMatch(text, /🚚 Доставка: /);
  assert.match(formatOrderMessage(withOrder({ paymentMethod: 'finik', paymentStatus: 'paid' })), /— <b>Оплачено ✅<\/b>/);
  assert.match(
    formatPaidMessage(withOrder({ paymentMethod: 'finik' })),
    /^✅ <b>Заказ #NV-1001 успешно оплачен через Finik!<\/b>\nСумма: 6\s350 сом$/
  );
});

test('each payment method the buyer can choose is named once, with a status only where useful', () => {
  const line = (patch: Partial<Order>) =>
    formatOrderMessage(withOrder(patch)).split('\n').find((l) => l.startsWith('💳'));
  assert.equal(line({ paymentMethod: 'mbank' }), '💳 <b>Способ оплаты:</b> <b>Перевод на MBank / QR-код</b> — ожидает перевода');
  assert.equal(
    line({ paymentMethod: 'boutique', deliveryType: 'pickup' }),
    '💳 <b>Способ оплаты:</b> <b>Оплата в бутике (самовывоз)</b>'
  );
  assert.equal(
    line({ paymentMethod: 'branch' }),
    '💳 <b>Способ оплаты:</b> <b>Оплата через филиал (ТЦ «Евразия», 1 этаж, бутик 103)</b>'
  );
  assert.equal(line({ paymentMethod: undefined }), '💳 <b>Способ оплаты:</b> <b>Оплата при получении</b>');
  assert.equal(
    line({ paymentMethod: 'mbank', paymentStatus: 'paid' }),
    '💳 <b>Способ оплаты:</b> Перевод на MBank / QR-код — <b>Оплачено ✅</b>'
  );
});

test('phone numbers are normalised to +996 … and linked to WhatsApp', () => {
  assert.deepEqual(formatPhone('+996 (700) 11-22-33'), { display: '+996 700 112 233', digits: '996700112233' });
  assert.deepEqual(formatPhone('700112233'), { display: '+996 700 112 233', digits: '996700112233' });
  assert.deepEqual(formatPhone('+7 701 123 45 67'), { display: '+7 701 123 45 67', digits: '77011234567' });
  assert.deepEqual(formatPhone('abc'), { display: 'abc', digits: null });
});

test('new card stores message ids; paid sends a short reply to it; no card → full card', async () => {
  const calls: Array<{ url: string; body: any }> = [];
  const realFetch = globalThis.fetch;
  let nextId = 500;
  globalThis.fetch = (async (url: string, init: RequestInit) => {
    calls.push({ url, body: JSON.parse(String(init.body)) });
    return new Response(JSON.stringify({ ok: true, result: { message_id: nextId++ } }), { status: 200 });
  }) as typeof fetch;
  try {
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
    assert.equal(telegramConfig(), null);
    await notifyOrder(withOrder({}), 'new');
    assert.equal(calls.length, 0);

    process.env.TELEGRAM_BOT_TOKEN = '123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123';
    process.env.TELEGRAM_CHAT_ID = '111, -100222';
    const order = withOrder({ paymentMethod: 'finik', paymentStatus: 'pending' });
    await notifyOrder(order, 'new');
    assert.equal(calls.length, 2);
    assert.ok(calls[0].url.endsWith('/bot123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123/sendMessage'));
    assert.deepEqual(calls.map((c) => c.body.chat_id).sort(), ['-100222', '111']);
    assert.equal(calls[0].body.parse_mode, 'HTML');
    assert.match(calls[0].body.text, /Ожидает оплаты/);
    const ids = order.telegramMessageIds!;
    assert.deepEqual(Object.keys(ids).sort(), ['-100222', '111']);

    calls.length = 0;
    order.paymentStatus = 'paid';
    await notifyOrder(order, 'paid');
    assert.equal(calls.length, 2);
    for (const c of calls) {
      assert.match(c.body.text, /^✅ <b>Заказ #NV-1001 успешно оплачен через Finik!<\/b>/);
      assert.equal(c.body.reply_parameters.message_id, ids[c.body.chat_id]);
      assert.equal(c.body.reply_parameters.allow_sending_without_reply, true);
    }

    calls.length = 0;
    await notifyOrder(withOrder({ paymentMethod: 'finik', paymentStatus: 'paid' }), 'paid');
    assert.equal(calls.length, 2);
    assert.match(calls[0].body.text, /НОВЫЙ ЗАКАЗ #NV-1001[\s\S]*Оплачено ✅/);
    assert.equal(calls[0].body.reply_parameters, undefined);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  }
});

test('a Telegram failure never throws and stores no ids', async () => {
  const realFetch = globalThis.fetch;
  globalThis.fetch = (async () => {
    throw new Error('network down');
  }) as typeof fetch;
  process.env.TELEGRAM_BOT_TOKEN = '123456:ABCdefGhIJKlmnOPQrstUVwxyz_0123';
  process.env.TELEGRAM_CHAT_ID = '111';
  try {
    const order = withOrder({});
    await notifyOrder(order, 'new');
    assert.equal(order.telegramMessageIds, undefined);
  } finally {
    globalThis.fetch = realFetch;
    delete process.env.TELEGRAM_BOT_TOKEN;
    delete process.env.TELEGRAM_CHAT_ID;
  }
});
