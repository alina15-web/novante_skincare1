import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, CreditCard, MessageCircle, Minus, Plus, QrCode, Trash2, X } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Order, PaymentMethod, Product } from '../types/store';
import {
  buildWhatsAppOrderMessage,
  calculateCartTotals,
  formatBranchPublicAddress,
  formatPriceKgs,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';

export function CartDrawer() {
  const {
    lang,
    isCartOpen,
    setIsCartOpen,
    cart,
    products,
    branches,
    promoCodes,
    settings,
    updateCartQty,
    removeFromCart,
    clearCart,
    refreshStore,
    navigate,
    triggerWhatsAppMessage,
  } = useStore();

  const labels = t(lang);
  const [promoInput, setPromoInput] = useState('');
  const [appliedPromoCode, setAppliedPromoCode] = useState('');
  const [promoFeedback, setPromoFeedback] = useState<string | null>(null);

  const [deliveryType, setDeliveryType] = useState<'pickup' | 'delivery'>('pickup');
  const [branchId, setBranchId] = useState<string>('branch-1');
  const [deliveryAddress, setDeliveryAddress] = useState('');
  const [customerName, setCustomerName] = useState('');
  const [customerPhone, setCustomerPhone] = useState('');
  const [comment, setComment] = useState('');

  const [submitting, setSubmitting] = useState(false);
  const [formError, setFormError] = useState<string | null>(null);
  const [completedOrder, setCompletedOrder] = useState<Order | null>(null);
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod>('cash');
  const [cardPayments, setCardPayments] = useState<{
    cardEnabled: boolean;
    testMode: boolean;
    finikEnabled: boolean;
    finikTestMode: boolean;
  }>({
    cardEnabled: false,
    testMode: false,
    finikEnabled: false,
    finikTestMode: false,
  });

  useEffect(() => {
    if (!isCartOpen) return;
    let cancelled = false;
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (
          cfg: { cardEnabled?: boolean; testMode?: boolean; finikEnabled?: boolean; finikTestMode?: boolean } | null
        ) => {
          if (!cancelled && cfg) {
            setCardPayments({
              cardEnabled: Boolean(cfg.cardEnabled),
              testMode: Boolean(cfg.testMode),
              finikEnabled: Boolean(cfg.finikEnabled),
              finikTestMode: Boolean(cfg.finikTestMode),
            });
          }
        }
      )
      .catch(() => undefined);
    return () => {
      cancelled = true;
    };
  }, [isCartOpen]);

  // Coming back from Stripe with the browser's Back button restores this page from cache.
  useEffect(() => {
    const onPageShow = (e: PageTransitionEvent) => {
      if (e.persisted) setSubmitting(false);
    };
    window.addEventListener('pageshow', onPageShow);
    return () => window.removeEventListener('pageshow', onPageShow);
  }, []);

  const productMap = useMemo(() => {
    const map: Record<string, Product> = {};
    for (const p of products) map[p.id] = p;
    return map;
  }, [products]);

  const totals = useMemo(
    () =>
      calculateCartTotals(cart, products, {
        promoCodeInput: appliedPromoCode,
        promoCodes,
        deliveryType,
        settings,
      }),
    [cart, products, appliedPromoCode, promoCodes, deliveryType, settings]
  );

  if (!isCartOpen) return null;

  const selectedBranch = branches.find((b) => b.id === branchId) || branches[0];
  const branchLabel = selectedBranch
    ? `${loc(selectedBranch.name, lang)} (${formatBranchPublicAddress(selectedBranch, lang)})`
    : '';

  const handleApplyPromo = () => {
    const clean = promoInput.trim().toUpperCase();
    const matched = promoCodes.find(
      (p) => p.active && p.code.toUpperCase() === clean && totals.subtotalKgs >= p.minOrderKgs
    );
    if (matched) {
      setAppliedPromoCode(matched.code);
      setPromoFeedback(`${labels.promoApplied}: -${matched.discountPercent}%`);
    } else {
      setAppliedPromoCode('');
      setPromoFeedback(labels.promoInvalid);
    }
  };

  const buildOrderWhatsAppText = (orderNumber?: string) => {
    const lineItems = cart
      .map((c) => {
        const p = productMap[c.productId];
        if (!p) return null;
        return {
          name: loc(p.name, lang),
          brand: p.brandName,
          quantity: c.quantity,
          priceKgs: p.priceKgs,
        };
      })
      .filter((x): x is NonNullable<typeof x> => Boolean(x));

    return buildWhatsAppOrderMessage({
      lang,
      items: lineItems,
      subtotalKgs: totals.subtotalKgs,
      discountKgs: totals.discountKgs,
      deliveryFeeKgs: totals.deliveryFeeKgs,
      totalKgs: totals.totalKgs,
      customerName: customerName.trim() || undefined,
      customerPhone: customerPhone.trim() || undefined,
      branchLabel,
      deliveryType,
      deliveryAddress: deliveryType === 'delivery' ? deliveryAddress.trim() : undefined,
      promoCode: totals.appliedPromo?.code,
      comment: comment.trim() || undefined,
      orderNumber,
    });
  };

  const validateOrderFields = (): boolean => {
    setFormError(null);
    if (customerName.trim().length < 2) {
      setFormError(
        tr(lang, {
          ru: 'Пожалуйста, введите ваше имя.',
          kg: 'Аты-жөнүңүздү жазыңыз.',
          en: 'Please enter your name.',
          ko: '이름을 입력해 주세요.',
        })
      );
      return false;
    }
    if (customerPhone.replace(/\D/g, '').length < 9) {
      setFormError(
        tr(lang, {
          ru: 'Укажите корректный номер телефона.',
          kg: 'Телефон номериңизди туура жазыңыз.',
          en: 'Please enter a valid phone number.',
          ko: '올바른 전화번호를 입력해 주세요.',
        })
      );
      return false;
    }
    if (deliveryType === 'delivery' && !deliveryAddress.trim()) {
      setFormError(
        tr(lang, {
          ru: 'Укажите адрес доставки по Бишкеку.',
          kg: 'Жеткирүү дарегин жазыңыз.',
          en: 'Please enter a delivery address in Bishkek.',
          ko: '비슈케크 내 배송 주소를 입력해 주세요.',
        })
      );
      return false;
    }
    return true;
  };

  const handleSubmitOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!validateOrderFields()) return;

    const orderPayload = JSON.stringify({
      customerName: customerName.trim(),
      customerPhone: customerPhone.trim(),
      branchId: selectedBranch?.id || 'branch-1',
      deliveryType,
      deliveryAddress: deliveryAddress.trim(),
      comment: comment.trim(),
      promoCode: totals.appliedPromo?.code || '',
      items: cart,
      lang,
    });

    try {
      setSubmitting(true);

      const onlineEndpoint =
        paymentMethod === 'card' && cardPayments.cardEnabled
          ? '/api/checkout/stripe'
          : paymentMethod === 'finik' && cardPayments.finikEnabled
            ? '/api/checkout/finik'
            : null;
      if (onlineEndpoint) {
        // Only product ids and quantities go to the server; it prices the order itself.
        const res = await fetch(onlineEndpoint, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: orderPayload,
        });
        const data = (await res.json().catch(() => ({}))) as { url?: string; error?: string };
        if (!res.ok || !data.url) {
          throw new Error(
            data.error ||
              tr(lang, {
                ru: 'Не удалось открыть страницу оплаты.',
                kg: 'Төлөм барагын ачуу мүмкүн болбоду.',
                en: 'Could not open the payment page.',
                ko: '결제 페이지를 열 수 없습니다.',
              })
          );
        }
        // The cart is cleared on the return page, once the payment is confirmed.
        window.location.assign(data.url);
        return;
      }

      const res = await fetch('/api/orders', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: orderPayload,
      });
      const data = (await res.json()) as { order?: Order; error?: string };
      if (!res.ok || !data.order) {
        throw new Error(data.error || 'Не удалось оформить заказ.');
      }
      setCompletedOrder(data.order);
      clearCart();
      await refreshStore();
    } catch (err) {
      setFormError(err instanceof Error ? err.message : 'Ошибка оформления заказа.');
      setSubmitting(false);
      return;
    }
    setSubmitting(false);
  };

  const payByCard = paymentMethod === 'card' && cardPayments.cardEnabled;
  const payByFinik = paymentMethod === 'finik' && cardPayments.finikEnabled;
  const paymentOptions: Array<[PaymentMethod, string]> = [
    ['cash', tr(lang, { ru: 'При получении', kg: 'Алганда төлөө', en: 'Pay on receipt', ko: '수령 시 결제' })],
  ];
  if (cardPayments.finikEnabled) {
    paymentOptions.push([
      'finik',
      tr(lang, { ru: 'Finik (QR / карта)', kg: 'Finik (QR / карта)', en: 'Finik (QR / card)', ko: 'Finik (QR / 카드)' }),
    ]);
  }
  if (cardPayments.cardEnabled) {
    paymentOptions.push([
      'card',
      tr(lang, { ru: 'Картой онлайн', kg: 'Карта менен онлайн', en: 'Card online', ko: '온라인 카드 결제' }),
    ]);
  }

  const handleWhatsAppCheckout = () => {
    if (!validateOrderFields()) return;
    triggerWhatsAppMessage(buildOrderWhatsAppText());
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end bg-[#0E2B26]/55 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={labels.cartTitle}
    >
      <div className="flex h-full w-full max-w-lg flex-col bg-white shadow-2xl">
        {/* Header */}
        <div className="flex items-center justify-between border-b border-[#153E38]/15 px-6 py-4">
          <h2 className="font-editorial text-2xl font-medium text-[#0E2B26]">
            {labels.cartTitle}
          </h2>
          <button
            type="button"
            onClick={() => {
              setCompletedOrder(null);
              setIsCartOpen(false);
            }}
            aria-label={tr(lang, { ru: "Закрыть корзину", kg: "Себетти жабуу", en: "Close cart", ko: "장바구니 닫기" })}
            className="p-2 text-[#0E2B26]/70 hover:text-[#0E2B26]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto px-6 py-6">
          {completedOrder ? (
            <div className="border border-[#153E38]/20 bg-[#E9EFEA] p-6">
              <div className="flex items-center gap-3 text-[#153E38]">
                <CheckCircle2 className="h-6 w-6" />
                <h3 className="font-editorial text-2xl font-semibold">
                  {labels.orderSuccessTitle} · #{completedOrder.orderNumber}
                </h3>
              </div>
              <p className="mt-3 text-sm leading-relaxed text-[#0E2B26]/80">
                {labels.orderSuccessDesc}
              </p>

              <div className="mt-5 space-y-2 border-t border-[#153E38]/12 pt-4 text-xs text-[#0E2B26]">
                <p>
                  <span className="font-semibold">{labels.namePlaceholder}:</span>{' '}
                  {completedOrder.customerName}
                </p>
                <p>
                  <span className="font-semibold">{labels.phonePlaceholder}:</span>{' '}
                  {completedOrder.customerPhone}
                </p>
                <p>
                  <span className="font-semibold">{labels.selectBranch}:</span>{' '}
                  {completedOrder.branchLabel}
                </p>
                <p className="tabular-nums text-sm font-semibold text-[#153E38]">
                  {labels.total}: {formatPriceKgs(completedOrder.totalKgs, lang)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  const msg = buildWhatsAppOrderMessage({
                    lang,
                    items: completedOrder.items.map((i) => ({
                      name: i.productName,
                      brand: i.brandName,
                      quantity: i.quantity,
                      priceKgs: i.priceKgs,
                    })),
                    subtotalKgs: completedOrder.subtotalKgs,
                    discountKgs: completedOrder.discountKgs,
                    deliveryFeeKgs: completedOrder.deliveryFeeKgs,
                    totalKgs: completedOrder.totalKgs,
                    customerName: completedOrder.customerName,
                    customerPhone: completedOrder.customerPhone,
                    branchLabel: completedOrder.branchLabel,
                    deliveryType: completedOrder.deliveryType,
                    deliveryAddress: completedOrder.deliveryAddress,
                    promoCode: completedOrder.promoCode,
                    comment: completedOrder.comment,
                    orderNumber: completedOrder.orderNumber,
                  });
                  triggerWhatsAppMessage(msg);
                }}
                className="mt-6 flex w-full items-center justify-center gap-2 bg-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{labels.orderViaWhatsapp}</span>
              </button>
            </div>
          ) : cart.length === 0 ? (
            <div className="py-16 text-center">
              <p className="text-sm text-[#0E2B26]/70">{labels.cartEmpty}</p>
              <button
                type="button"
                onClick={() => {
                  setIsCartOpen(false);
                  navigate('/catalog');
                }}
                className="mt-5 bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                {labels.cartContinue}
              </button>
            </div>
          ) : (
            <div className="space-y-6">
              {/* Items */}
              <div className="divide-y divide-[#153E38]/10">
                {cart.map((item) => {
                  const p = productMap[item.productId];
                  if (!p) return null;
                  return (
                    <div key={item.productId} className="flex gap-4 py-4">
                      <img
                        src={p.imageUrl}
                        alt={loc(p.name, lang)}
                        referrerPolicy="no-referrer"
                        className="h-20 w-20 shrink-0 bg-[#EEF2EF] object-cover"
                      />
                      <div className="flex flex-1 flex-col justify-between">
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <p className="text-[11px] font-semibold uppercase text-[#153E38]">
                              {p.brandName}
                            </p>
                            <p className="text-sm font-medium text-[#0E2B26]">{loc(p.name, lang)}</p>
                          </div>
                          <button
                            type="button"
                            onClick={() => removeFromCart(p.id)}
                            aria-label={`${tr(lang, { ru: 'Удалить', kg: 'Өчүрүү', en: 'Remove', ko: '삭제' })} ${loc(p.name, lang)}`}
                            className="p-1 text-[#0E2B26]/45 hover:text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>

                        <div className="mt-3 flex items-center justify-between">
                          <div className="flex items-center border border-[#153E38]/20">
                            <button
                              type="button"
                              aria-label={`${tr(lang, { ru: 'Уменьшить количество', kg: 'Санын азайтуу', en: 'Decrease quantity', ko: '수량 줄이기' })} ${loc(p.name, lang)}`}
                              onClick={() => updateCartQty(p.id, item.quantity - 1)}
                              className="p-1.5 hover:bg-[#EEF2EF]"
                            >
                              <Minus className="h-3.5 w-3.5" />
                            </button>
                            <span className="tabular-nums px-3 text-xs font-semibold">
                              {item.quantity}
                            </span>
                            <button
                              type="button"
                              aria-label={`${tr(lang, { ru: 'Увеличить количество', kg: 'Санын көбөйтүү', en: 'Increase quantity', ko: '수량 늘리기' })} ${loc(p.name, lang)}`}
                              onClick={() => updateCartQty(p.id, item.quantity + 1)}
                              className="p-1.5 hover:bg-[#EEF2EF]"
                            >
                              <Plus className="h-3.5 w-3.5" />
                            </button>
                          </div>
                          <span className="tabular-nums text-sm font-semibold text-[#153E38]">
                            {formatPriceKgs(p.priceKgs * item.quantity, lang)}
                          </span>
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>

              {/* Promo Code */}
              <div className="border-t border-[#153E38]/10 pt-4">
                <div className="flex gap-2">
                  <input
                    type="text"
                    value={promoInput}
                    onChange={(e) => setPromoInput(e.target.value)}
                    placeholder={labels.promoPlaceholder}
                    aria-label={labels.promoPlaceholder}
                    className="flex-1 border border-[#153E38]/20 px-3 py-2 text-xs uppercase text-[#0E2B26]"
                  />
                  <button
                    type="button"
                    onClick={handleApplyPromo}
                    className="border border-[#153E38] px-4 py-2 text-xs font-semibold text-[#153E38] hover:bg-[#153E38] hover:text-white"
                  >
                    {labels.applyPromo}
                  </button>
                </div>
                {promoFeedback && (
                  <p className="mt-1.5 text-xs text-[#153E38]">{promoFeedback}</p>
                )}
              </div>

              {/* Order Form */}
              <form
                id="checkout-form"
                onSubmit={(e) => void handleSubmitOrder(e)}
                className="space-y-4 border-t border-[#153E38]/10 pt-5"
              >
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setDeliveryType('pickup')}
                    className={`border px-3 py-2.5 text-xs font-medium ${
                      deliveryType === 'pickup'
                        ? 'border-[#153E38] bg-[#153E38] text-white'
                        : 'border-[#153E38]/20 text-[#0E2B26]'
                    }`}
                  >
                    {labels.pickupLabel}
                  </button>
                  <button
                    type="button"
                    onClick={() => setDeliveryType('delivery')}
                    className={`border px-3 py-2.5 text-xs font-medium ${
                      deliveryType === 'delivery'
                        ? 'border-[#153E38] bg-[#153E38] text-white'
                        : 'border-[#153E38]/20 text-[#0E2B26]'
                    }`}
                  >
                    {labels.deliveryLabel}
                  </button>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {deliveryType === 'pickup' ? labels.selectBranch : labels.selectBranchForDelivery}
                  </label>
                  <select
                    value={branchId}
                    onChange={(e) => setBranchId(e.target.value)}
                    className="mt-1 w-full border border-[#153E38]/20 bg-white px-3 py-2.5 text-xs text-[#0E2B26]"
                  >
                    {branches.map((b) => (
                      <option key={b.id} value={b.id}>
                        {loc(b.name, lang)} — {formatBranchPublicAddress(b, lang)}
                      </option>
                    ))}
                  </select>
                </div>

                {deliveryType === 'delivery' && (
                  <div>
                    <label className="block text-xs font-medium text-[#0E2B26]/80">
                      {labels.deliveryAddressPlaceholder}
                    </label>
                    <input
                      type="text"
                      value={deliveryAddress}
                      onChange={(e) => setDeliveryAddress(e.target.value)}
                      placeholder={labels.deliveryAddressPlaceholder}
                      className="mt-1 w-full border border-[#153E38]/20 px-3 py-2.5 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {labels.namePlaceholder}
                  </label>
                  <input
                    type="text"
                    required
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    placeholder={labels.namePlaceholder}
                    className="mt-1 w-full border border-[#153E38]/20 px-3 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {labels.phonePlaceholder}
                  </label>
                  <input
                    type="tel"
                    required
                    value={customerPhone}
                    onChange={(e) => setCustomerPhone(e.target.value)}
                    placeholder="+996 700 000 000"
                    className="mt-1 w-full border border-[#153E38]/20 px-3 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {labels.commentPlaceholder}
                  </label>
                  <textarea
                    rows={2}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    placeholder={labels.commentPlaceholder}
                    className="mt-1 w-full border border-[#153E38]/20 px-3 py-2 text-xs"
                  />
                </div>

                {paymentOptions.length > 1 && (
                  <fieldset>
                    <legend className="block text-xs font-medium text-[#0E2B26]/80">
                      {tr(lang, {
                        ru: 'Способ оплаты',
                        kg: 'Төлөө ыкмасы',
                        en: 'Payment method',
                        ko: '결제 방법',
                      })}
                    </legend>
                    <div className={`mt-1 grid gap-2 ${paymentOptions.length > 2 ? 'grid-cols-1 sm:grid-cols-3' : 'grid-cols-2'}`}>
                      {paymentOptions.map(([value, label]) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={paymentMethod === value}
                          onClick={() => setPaymentMethod(value)}
                          className={`inline-flex items-center justify-center gap-1.5 border px-3 py-2.5 text-xs font-medium ${
                            paymentMethod === value
                              ? 'border-[#153E38] bg-[#153E38] text-white'
                              : 'border-[#153E38]/20 text-[#0E2B26]'
                          }`}
                        >
                          {value === 'card' && <CreditCard className="h-3.5 w-3.5 shrink-0" />}
                          {value === 'finik' && <QrCode className="h-3.5 w-3.5 shrink-0" />}
                          <span>{label}</span>
                        </button>
                      ))}
                    </div>
                    {paymentMethod === 'card' && (
                      <p className="mt-2 text-[11px] leading-relaxed text-[#0E2B26]/70">
                        {tr(lang, {
                          ru: 'Оплата проходит на защищённой странице Stripe.',
                          kg: 'Төлөм Stripe коопсуз барагында жүрөт.',
                          en: 'Payment happens on a secure Stripe page.',
                          ko: '결제는 안전한 Stripe 페이지에서 진행됩니다.',
                        })}
                        {cardPayments.testMode && (
                          <>
                            {' '}
                            <span className="font-semibold text-amber-800">
                              {tr(lang, {
                                ru: 'Тестовый режим: деньги не списываются. Карта 4242 4242 4242 4242, любой будущий срок и CVC.',
                                kg: 'Тест режими: акча чегерилбейт. Карта 4242 4242 4242 4242, каалаган келечек мөөнөт жана CVC.',
                                en: 'Test mode: no real charge. Card 4242 4242 4242 4242, any future date and CVC.',
                                ko: '테스트 모드: 실제 결제되지 않습니다. 카드 4242 4242 4242 4242, 임의의 미래 날짜와 CVC.',
                              })}
                            </span>
                          </>
                        )}
                      </p>
                    )}
                    {paymentMethod === 'finik' && (
                      <p className="mt-2 text-[11px] leading-relaxed text-[#0E2B26]/70">
                        {tr(lang, {
                          ru: 'Откроется страница Finik: оплатите по QR в приложении банка или картой. Сумму считает наш сервер.',
                          kg: 'Finik барагы ачылат: банк тиркемесинде QR же карта менен төлөңүз. Сумманы биздин сервер эсептейт.',
                          en: 'A Finik page opens: pay by QR in your banking app or by card. Our server calculates the amount.',
                          ko: 'Finik 페이지가 열립니다. 은행 앱의 QR 또는 카드로 결제하세요. 금액은 서버에서 계산됩니다.',
                        })}
                        {cardPayments.finikTestMode && (
                          <>
                            {' '}
                            <span className="font-semibold text-amber-800">
                              {tr(lang, {
                                ru: 'Тестовый режим Finik (beta): деньги не списываются.',
                                kg: 'Finik тест режими (beta): акча чегерилбейт.',
                                en: 'Finik test mode (beta): no real charge.',
                                ko: 'Finik 테스트 모드(beta): 실제 결제되지 않습니다.',
                              })}
                            </span>
                          </>
                        )}
                      </p>
                    )}
                  </fieldset>
                )}

                {formError && <p className="text-xs font-medium text-red-700">{formError}</p>}
              </form>
            </div>
          )}
        </div>

        {/* Footer Totals & Submit */}
        {!completedOrder && cart.length > 0 && (
          <div className="border-t border-[#153E38]/15 bg-[#E9EFEA] px-6 py-5">
            <div className="space-y-1.5 text-xs text-[#0E2B26]/80">
              <div className="flex justify-between">
                <span>{labels.subtotal}</span>
                <span className="tabular-nums font-medium">
                  {formatPriceKgs(totals.subtotalKgs, lang)}
                </span>
              </div>
              {totals.discountKgs > 0 && (
                <div className="flex justify-between text-[#153E38]">
                  <span>
                    {labels.discount} ({totals.appliedPromo?.code})
                  </span>
                  <span className="tabular-nums font-medium">
                    −{formatPriceKgs(totals.discountKgs, lang)}
                  </span>
                </div>
              )}
              {deliveryType === 'delivery' && (
                <div className="flex justify-between">
                  <span>{labels.deliveryFee}</span>
                  <span className="tabular-nums font-medium">
                    {totals.deliveryFeeKgs === 0
                      ? labels.freeLabel
                      : formatPriceKgs(totals.deliveryFeeKgs, lang)}
                  </span>
                </div>
              )}
              <div className="flex justify-between border-t border-[#153E38]/15 pt-2 text-base font-semibold text-[#0E2B26]">
                <span>{labels.total}</span>
                <span className="tabular-nums text-[#153E38]">
                  {formatPriceKgs(totals.totalKgs, lang)}
                </span>
              </div>
            </div>

            <div className="mt-4 grid grid-cols-1 gap-2 sm:grid-cols-2">
              <button
                type="submit"
                form="checkout-form"
                disabled={submitting}
                className="bg-[#153E38] px-4 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C] disabled:opacity-50"
              >
                {payByCard
                  ? tr(lang, {
                      ru: 'Оплатить картой',
                      kg: 'Карта менен төлөө',
                      en: 'Pay by card',
                      ko: '카드로 결제',
                    })
                  : payByFinik
                    ? tr(lang, {
                        ru: 'Оплатить через Finik',
                        kg: 'Finik аркылуу төлөө',
                        en: 'Pay with Finik',
                        ko: 'Finik으로 결제',
                      })
                    : labels.placeOrder}
              </button>
              <button
                type="button"
                onClick={handleWhatsAppCheckout}
                className="inline-flex items-center justify-center gap-1.5 border border-[#153E38] bg-white px-4 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#B7CBB8]/25"
              >
                <MessageCircle className="h-4 w-4 shrink-0" />
                <span>{labels.orderViaWhatsapp}</span>
              </button>
            </div>
            <p className="mt-2.5 text-center text-[11px] text-[#0E2B26]/65">
              WhatsApp: {settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER}
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
