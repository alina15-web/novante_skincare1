// New-order notifications to Telegram (Bot API sendMessage).
// Server-only configuration:
//   TELEGRAM_BOT_TOKEN  token from @BotFather
//   TELEGRAM_CHAT_ID    chat that receives the messages: a person, a group (-100…) or a channel;
//                       several ids may be separated by commas
// A failed notification never breaks the order: it is logged and skipped.
import type { Order } from '../src/types/store';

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

const PAYMENT_LABEL: Record<string, string> = {
  cash: 'при получении',
  card: 'картой (Stripe)',
  finik: 'Finik (QR / карта)',
};

/** Message text (Telegram HTML). `kind`: 'new' — order placed, 'paid' — online payment received. */
export function formatOrderMessage(order: Order, kind: 'new' | 'paid', siteUrl?: string): string {
  const title =
    kind === 'paid'
      ? `✅ <b>Оплачен заказ ${esc(order.orderNumber)}</b>`
      : `🛍 <b>Новый заказ ${esc(order.orderNumber)}</b>`;
  const lines: string[] = [title, ''];
  order.items.slice(0, 30).forEach((item, i) => {
    lines.push(
      `${i + 1}. ${esc(item.brandName)} — ${esc(item.productName)} × ${item.quantity} = ${som(item.priceKgs * item.quantity)}`
    );
  });
  if (order.items.length > 30) lines.push(`… и ещё ${order.items.length - 30} поз.`);
  lines.push('');
  if (order.discountKgs > 0) {
    lines.push(`Скидка${order.promoCode ? ` (${esc(order.promoCode)})` : ''}: −${som(order.discountKgs)}`);
  }
  if (order.deliveryFeeKgs > 0) lines.push(`Доставка: ${som(order.deliveryFeeKgs)}`);
  lines.push(`<b>Итого: ${som(order.totalKgs)}</b>`);
  lines.push(
    `Оплата: ${PAYMENT_LABEL[order.paymentMethod || 'cash'] || esc(order.paymentMethod)}` +
      (order.paymentStatus === 'paid' ? ' — оплачено' : '')
  );
  lines.push('');
  lines.push(`👤 ${esc(order.customerName)}`);
  lines.push(`📞 ${esc(order.customerPhone)}`);
  lines.push(
    order.deliveryType === 'delivery'
      ? `🚚 Доставка: ${esc(order.deliveryAddress || '')}`
      : `🏬 Самовывоз: ${esc(order.branchLabel)}`
  );
  if (order.comment) lines.push(`💬 ${esc(order.comment)}`);
  if (siteUrl) lines.push('', `<a href="${esc(siteUrl)}/admin">Открыть админку</a>`);
  return lines.join('\n');
}

export async function sendTelegramMessage(cfg: TelegramConfig, text: string): Promise<boolean> {
  let allOk = true;
  await Promise.all(
    cfg.chatIds.map(async (chatId) => {
      try {
        const res = await fetch(`https://api.telegram.org/bot${cfg.token}/sendMessage`, {
          method: 'POST',
          headers: { 'content-type': 'application/json' },
          body: JSON.stringify({ chat_id: chatId, text, parse_mode: 'HTML', disable_web_page_preview: true }),
          signal: AbortSignal.timeout(5000),
        });
        if (!res.ok) {
          allOk = false;
          const data = (await res.json().catch(() => ({}))) as { description?: string };
          console.warn(`Telegram notification failed (${res.status}): ${data.description || ''}`);
        }
      } catch (err) {
        allOk = false;
        console.warn('Telegram notification failed:', err instanceof Error ? err.message : err);
      }
    })
  );
  return allOk;
}

/**
 * Notifies the shop about an order. Awaited by the route (serverless functions may be
 * frozen right after the response), but bounded by a 5 s timeout and never throws.
 */
export async function notifyOrder(order: Order, kind: 'new' | 'paid', siteUrl?: string): Promise<void> {
  const cfg = telegramConfig();
  if (!cfg) return;
  await sendTelegramMessage(cfg, formatOrderMessage(order, kind, siteUrl));
}
