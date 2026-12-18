// New-order notifications to Telegram (Bot API sendMessage).
// Server-only configuration:
//   TELEGRAM_BOT_TOKEN  token from @BotFather
//   TELEGRAM_CHAT_ID    chat that receives the messages: a person, a group (-100…) or a channel;
//                       several ids may be separated by commas
// A failed notification never breaks the order: it is logged and skipped.
import type { Order } from '../src/types/store';
import { paymentMethodLabel } from '../src/utils/payments.js';

export interface TelegramConfig {
  token: string;
  chatIds: string[];
}

export function telegramConfig(): TelegramConfig | null {
  const token = (process.env.TELEGRAM_BOT_TOKEN || '').replace(/[\s'"`]/g, '');
  const chatIds = (process.env.TELEGRAM_CHAT_ID || '')
    .split(/[,;\s]+/)
    .map((s) => s.replace(/['"`]/g, '').trim())
    .filter(Boolean);
  if (!/^\d+:[\w-]{20,}$/.test(token) || chatIds.length === 0) return null;
  return { token, chatIds };
}

const esc = (s: unknown) =>
  String(s ?? '').replace(/[&<>]/g, (c) => (c === '&' ? '&amp;' : c === '<' ? '&lt;' : '&gt;'));

const som = (n: number) => `${new Intl.NumberFormat('ru-RU').format(Math.round(n))} сом`;

/** How the paid message names the payment: «оплачен через Finik!». */
const PAID_VIA: Record<string, string> = {
  card: 'картой онлайн (Stripe)',
  finik: 'через Finik',
};

/**
 * «Способ оплаты» line: the method the buyer chose, plus a status only where it tells the manager
 * something (online payments, an MBank transfer still to arrive), so nothing is said twice.
 */
function paymentLine(order: Order): string {
  const method = order.paymentMethod || 'cash';
  let label = esc(paymentMethodLabel(method, 'ru'));
  if (method === 'branch' && order.branchLabel) label += ` (${esc(order.branchLabel)})`;
  if (order.paymentStatus === 'paid') return `${label} — <b>Оплачено ✅</b>`;
  if (method === 'card' || method === 'finik') {
    return `${label} — <b>${order.paymentStatus === 'cancelled' ? 'Оплата не прошла' : 'Ожидает оплаты'}</b>`;
  }
  if (method === 'mbank') return `<b>${label}</b> — ожидает перевода`;
  return `<b>${label}</b>`;
}

/** Kyrgyz numbers in one shape: +996 555 123 456. Anything else is left as the buyer typed it. */
export function formatPhone(raw: string): { display: string; digits: string | null } {
  let d = raw.replace(/\D/g, '');
  if (d.length === 10 && d.startsWith('0')) d = `996${d.slice(1)}`;
  else if (d.length === 9) d = `996${d}`;
  if (d.length === 12 && d.startsWith('996')) {
    return { display: `+996 ${d.slice(3, 6)} ${d.slice(6, 9)} ${d.slice(9)}`, digits: d };
  }
  return { display: raw.trim(), digits: d.length >= 9 && d.length <= 15 ? d : null };
}

/**
 * Full order card for the managers' chat (Telegram HTML), readable on a phone: no internal ids.
 * The phone number is tappable (Telegram links international numbers itself) and has a
 * WhatsApp link next to it.
 */
export function formatOrderMessage(order: Order): string {
  const phone = formatPhone(order.customerPhone || '');
  const phoneLine = phone.digits
    ? `${esc(phone.display)} · <a href="https://wa.me/${phone.digits}">WhatsApp</a>`
    : esc(phone.display);
  const receiving =
    order.deliveryType === 'delivery'
      ? `Доставка: ${esc(order.deliveryAddress || '')}`
      : `Самовывоз: ${esc(order.branchLabel)}`;

  const lines: string[] = [
    `🛍 <b>НОВЫЙ ЗАКАЗ #${esc(order.orderNumber)}</b>`,
    '',
    `👤 <b>Клиент:</b> ${esc(order.customerName)}`,
    `📞 <b>Телефон:</b> ${phoneLine}`,
    `🚚 <b>Способ получения:</b> ${receiving}`,
    `💳 <b>Способ оплаты:</b> ${paymentLine(order)}`,
    '',
    '📦 <b>Состав заказа:</b>',
  ];
  order.items.slice(0, 30).forEach((item, i) => {
    const brand = item.brandName ? ` (${esc(item.brandName)})` : '';
    lines.push(`${i + 1}. ${esc(item.productName)}${brand} — ${item.quantity} шт. × ${som(item.priceKgs)}`);
  });
  if (order.items.length > 30) lines.push(`… и ещё ${order.items.length - 30} поз.`);
  if (order.comment?.trim()) lines.push('', `💬 <b>Комментарий:</b> ${esc(order.comment.trim())}`);
  lines.push('');
  // Only when they change the sum, so the total always adds up for the manager.
  if (order.discountKgs > 0) {
    lines.push(`🏷 Скидка${order.promoCode ? ` (${esc(order.promoCode)})` : ''}: −${som(order.discountKgs)}`);
  }
  if (order.deliveryFeeKgs > 0) lines.push(`🚚 Доставка: ${som(order.deliveryFeeKgs)}`);
  lines.push(`💰 <b>ИТОГО К ОПЛАТЕ: ${som(order.totalKgs)}</b>`);
  return lines.join('\n');
}

/** Short follow-up when an online payment arrives: «✅ Заказ #NV-1001 успешно оплачен через Finik!». */
export function formatPaidMessage(order: Order): string {
  const via = PAID_VIA[order.paymentMethod || ''] || 'онлайн';
  return `✅ <b>Заказ #${esc(order.orderNumber)} успешно оплачен ${via}!</b>\nСумма: ${som(order.totalKgs)}`;
}

/** Message ids per chat, so a later message can be sent as a reply to the order card. */
export type TelegramMessageIds = Record<string, number>;

/**
 * Sends to every configured chat. `replyTo` makes it a reply to that chat's earlier message
 * (sent normally if that message is gone). Returns the new message ids of the chats that got it.
 */
export async function sendTelegramMessage(
  cfg: TelegramConfig,
  text: string,
  replyTo?: TelegramMessageIds
): Promise<TelegramMessageIds> {
  const sent: TelegramMessageIds = {};
  await Promise.all(
    cfg.chatIds.map(async (chatId) => {
      try {
        const replyId = replyTo?.[chatId];
        const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({
            chat_id: chatId,
            text,
            parse_mode: 'HTML',
            disable_web_page_preview: true,
            ...(replyId ? { reply_parameters: { message_id: replyId, allow_sending_without_reply: true } } : {}),
          }),
          signal: AbortSignal.timeout(5000),
        });
        const data = (await res.json().catch(() => ({}))) as {
          description?: string;
          result?: { message_id?: number };
        };
        if (!res.ok) {
          console.warn(`Telegram notification failed (${res.status}): ${data.description || ''}`);
          return;
        }
        sent[chatId] = typeof data.result?.message_id === 'number' ? data.result.message_id : 0;
      } catch (err) {
        console.warn('Telegram notification failed:', err instanceof Error ? err.message : err);
      }
    })
  );
  return sent;
}

/**
 * Notifies the shop about an order. Awaited by the route (serverless functions may be
 * frozen right after the response), but bounded by a 5 s timeout and never throws.
 *
 * 'new'  — the full order card; its message ids are kept on the order (the caller saves it).
 * 'paid' — a short «оплачен» reply to that card. If the card never went out (Telegram was down,
 *          the anti-spam limit, an order from before this change), the full card is sent
 *          instead, now marked «Оплачено ✅», so the manager never misses a paid order.
 */
export async function notifyOrder(order: Order, kind: 'new' | 'paid'): Promise<void> {
  const cfg = telegramConfig();
  if (!cfg) return;
  const card = order.telegramMessageIds;
  if (kind === 'paid' && card && Object.keys(card).length > 0) {
    await sendTelegramMessage(cfg, formatPaidMessage(order), card);
    return;
  }
  const sent = await sendTelegramMessage(cfg, formatOrderMessage(order));
  if (Object.keys(sent).length > 0) order.telegramMessageIds = sent;
}
