import React, { useEffect, useRef, useState } from 'react';
import { CheckCircle2, Clock, XCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Order } from '../types/store';
import { formatPriceKgs } from '../utils/commerce';
import { t, tr } from '../utils/i18n';

type State =
  | { kind: 'loading' }
  | { kind: 'paid'; order: Order }
  | { kind: 'pending'; order: Order }
  | { kind: 'cancelled'; order?: Order }
  | { kind: 'error'; message: string };

/**
 * Return pages:
 *  - Stripe: /checkout/success?session_id=… or /checkout/cancel?order=…&token=…
 *  - Finik:  /checkout/finik?order=…&token=… — only reads the status; the order becomes
 *            "paid" solely through Finik's signed webhook on the server.
 */
export function CheckoutResultView({ outcome }: { outcome: 'success' | 'cancel' | 'finik' }) {
  const { lang, clearCart, navigate, setIsCartOpen } = useStore();
  const labels = t(lang);
  const [state, setState] = useState<State>({ kind: 'loading' });
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    const params = new URLSearchParams(window.location.search);

    const run = async () => {
      try {
        if (outcome === 'finik') {
          // The webhook can arrive a few seconds after the buyer returns: poll for ~2 minutes.
          const url = `/api/checkout/finik/status?order=${encodeURIComponent(params.get('order') || '')}&token=${encodeURIComponent(params.get('token') || '')}`;
          for (let attempt = 0; attempt < 40; attempt++) {
            const res = await fetch(url);
            const data = (await res.json().catch(() => ({}))) as { order?: Order; error?: string };
            if (!res.ok || !data.order) throw new Error(data.error || 'Order not found.');
            const status = data.order.paymentStatus;
            if (status === 'paid') {
              clearCart();
              setState({ kind: 'paid', order: data.order });
              return;
            }
            if (status === 'cancelled') {
              setState({ kind: 'cancelled', order: data.order });
              return;
            }
            setState({ kind: 'pending', order: data.order });
            await new Promise((r) => setTimeout(r, 3000));
          }
          return;
        }
        if (outcome === 'success') {
          const sessionId = params.get('session_id') || '';
          const res = await fetch(`/api/checkout/stripe/session?session_id=${encodeURIComponent(sessionId)}`);
          const data = (await res.json()) as { paid?: boolean; order?: Order; error?: string };
          if (!res.ok || !data.order) throw new Error(data.error || 'Payment not found.');
          if (data.paid) {
            clearCart();
            setState({ kind: 'paid', order: data.order });
          } else {
            setState({ kind: 'pending', order: data.order });
          }
        } else {
          const res = await fetch('/api/checkout/stripe/cancel', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ orderId: params.get('order'), token: params.get('token') }),
          });
          const data = (await res.json().catch(() => ({}))) as { order?: Order };
          if (data.order?.paymentStatus === 'paid') {
            clearCart();
            setState({ kind: 'paid', order: data.order });
          } else {
            setState({ kind: 'cancelled', order: data.order });
          }
        }
        // No refreshStore() here: it shows the app-wide loading screen, which unmounts
        // this view and would run the check again. Stock is refetched on the next page load.
      } catch (err) {
        setState({ kind: 'error', message: err instanceof Error ? err.message : String(err) });
      }
    };
    void run();
    // Runs once per visit; clearCart is called from inside, not a trigger.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [outcome]);

  const box = 'mx-auto max-w-xl border border-[#153E38]/20 bg-white p-8 text-center';
  const button =
    'mt-6 inline-block bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]';

  return (
    <section className="px-4 py-20">
      {state.kind === 'loading' && (
        <p className="text-center text-sm tracking-widest uppercase text-[#153E38]">
          {tr(lang, {
            ru: 'Проверяем оплату…',
            kg: 'Төлөм текшерилүүдө…',
            en: 'Checking your payment…',
            ko: '결제를 확인하는 중…',
          })}
        </p>
      )}

      {state.kind === 'paid' && (
        <div className={box}>
          <CheckCircle2 className="mx-auto h-10 w-10 text-[#153E38]" />
          <h1 className="mt-4 font-editorial text-3xl font-medium text-[#0E2B26]">
            {tr(lang, {
              ru: 'Оплата прошла',
              kg: 'Төлөм ийгиликтүү өттү',
              en: 'Payment successful',
              ko: '결제가 완료되었습니다',
            })}{' '}
            · #{state.order.orderNumber}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#0E2B26]/80">{labels.orderSuccessDesc}</p>
          <p className="tabular-nums mt-4 text-base font-semibold text-[#153E38]">
            {labels.total}: {formatPriceKgs(state.order.totalKgs, lang)}
          </p>
          <p className="mt-1 text-xs text-[#0E2B26]/70">{state.order.branchLabel}</p>
          <button type="button" onClick={() => navigate('/catalog')} className={button}>
            {labels.cartContinue}
          </button>
        </div>
      )}

      {state.kind === 'pending' && (
        <div className={box}>
          <Clock className="mx-auto h-10 w-10 text-amber-700" />
          <h1 className="mt-4 font-editorial text-3xl font-medium text-[#0E2B26]">
            {tr(lang, {
              ru: 'Ожидаем подтверждение оплаты',
              kg: 'Төлөмдүн ырасталышын күтүүдөбүз',
              en: 'Waiting for payment confirmation',
              ko: '결제 확인을 기다리는 중입니다',
            })}
          </h1>
          <p className="mt-3 text-sm text-[#0E2B26]/80">
            #{state.order.orderNumber} ·{' '}
            {tr(lang, {
              ru: 'Обновите страницу через минуту.',
              kg: 'Бир мүнөттөн кийин баракты жаңылаңыз.',
              en: 'Refresh this page in a minute.',
              ko: '잠시 후 페이지를 새로고침해 주세요.',
            })}
          </p>
        </div>
      )}

      {(state.kind === 'cancelled' || state.kind === 'error') && (
        <div className={box}>
          <XCircle className="mx-auto h-10 w-10 text-red-700" />
          <h1 className="mt-4 font-editorial text-3xl font-medium text-[#0E2B26]">
            {tr(lang, {
              ru: 'Оплата не завершена',
              kg: 'Төлөм аяктаган жок',
              en: 'Payment not completed',
              ko: '결제가 완료되지 않았습니다',
            })}
          </h1>
          <p className="mt-3 text-sm leading-relaxed text-[#0E2B26]/80">
            {tr(lang, {
              ru: 'Деньги не списаны. Товары остались в корзине — можно попробовать ещё раз или выбрать оплату при получении.',
              kg: 'Акча чегерилген жок. Товарлар себетте калды — кайра аракет кылсаңыз же алганда төлөөнү тандасаңыз болот.',
              en: 'You were not charged. Your items are still in the cart — try again or choose payment on receipt.',
              ko: '결제되지 않았습니다. 상품은 장바구니에 그대로 있습니다. 다시 시도하거나 수령 시 결제를 선택해 주세요.',
            })}
          </p>
          {state.kind === 'error' && <p className="mt-2 text-xs text-red-700">{state.message}</p>}
          <button
            type="button"
            onClick={() => {
              navigate('/catalog');
              setIsCartOpen(true);
            }}
            className={button}
          >
            {labels.cartTitle}
          </button>
        </div>
      )}
    </section>
  );
}
