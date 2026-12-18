import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  CheckCircle2,
  HandCoins,
  MapPin,
  MessageCircle,
  Minus,
  Plus,
  QrCode,
  Smartphone,
  Store,
  Trash2,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Order, PaymentMethod, Product } from '../types/store';
import {
  calculateCartTotals,
  formatBranchShortLabel,
  formatPriceKgs,
} from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { photoSources } from '../utils/images';
import {
  OFFLINE_PAYMENT_METHODS,
  isOfflinePaymentMethod,
  paymentMethodAllowed,
  paymentMethodHint,
  paymentMethodLabel,
} from '../utils/payments';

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
  // Once the buyer picks a payment method themselves, loading the config no longer changes it.
  const paymentChosen = useRef(false);
  const choosePayment = (method: PaymentMethod) => {
    paymentChosen.current = true;
    setPaymentMethod(method);
  };
  const [cardPayments, setCardPayments] = useState<{
    finikEnabled: boolean;
    finikTestMode: boolean;
  }>({
    finikEnabled: false,
    finikTestMode: false,
  });

  useEffect(() => {
    if (!isCartOpen) return;
    let cancelled = false;
    fetch('/api/payments/config')
      .then((r) => (r.ok ? r.json() : null))
      .then(
        (cfg: { finikEnabled?: boolean; finikTestMode?: boolean } | null) => {
          if (!cancelled && cfg) {
            const finikEnabled = Boolean(cfg.finikEnabled);
            setCardPayments({ finikEnabled, finikTestMode: Boolean(cfg.finikTestMode) });
            // QR payment is the default whenever Finik is available.
            if (!paymentChosen.current) setPaymentMethod(finikEnabled ? 'finik' : 'cash');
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
  const payByFinik = paymentMethod === 'finik' && cardPayments.finikEnabled;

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

      if (payByFinik) {
        // Only product ids and quantities go to the server; it prices the order itself.
        const res = await fetch('/api/checkout/finik', {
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
        body: JSON.stringify({
          ...JSON.parse(orderPayload),
          paymentMethod: isOfflinePaymentMethod(paymentMethod) ? paymentMethod : 'cash',
        }),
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

  // QR via Finik (online, default when it is connected), then the ways to pay outside the site.
  // Paying in the boutique is offered only for pickup.
  const paymentOptions: Array<{ value: PaymentMethod; label: string; hint: string }> = [];
  if (cardPayments.finikEnabled) {
    paymentOptions.push({
      value: 'finik',
      label: paymentMethodLabel('finik', lang),
      hint: tr(lang, { ru: 'все банки КР', kg: 'КРдин бардык банктары', en: 'all banks of Kyrgyzstan', ko: '키르기스스탄 모든 은행' }),
    });
  }
  for (const value of OFFLINE_PAYMENT_METHODS) {
    if (!paymentMethodAllowed(value, deliveryType)) continue;
    paymentOptions.push({ value, label: paymentMethodLabel(value, lang), hint: paymentMethodHint(value, lang) });
  }
  const paymentIcon = (value: PaymentMethod) => {
    const cls = 'mt-0.5 h-4 w-4 shrink-0';
    if (value === 'finik') return <QrCode className={cls} />;
    if (value === 'mbank') return <Smartphone className={cls} />;
    if (value === 'boutique') return <Store className={cls} />;
    if (value === 'branch') return <MapPin className={cls} />;
    return <HandCoins className={cls} />;
  };

  const handleWhatsAppHelp = () => {
    triggerWhatsAppMessage(
      tr(lang, {
        ru: 'Здравствуйте! Нужна помощь с оформлением заказа на сайте Novante.',
        kg: 'Саламатсызбы! Novante сайтында буйрутма берүүгө жардам керек.',
        en: 'Hello! I need help placing an order on the Novante website.',
        ko: '안녕하세요! Novante 웹사이트에서 주문하는 데 도움이 필요합니다.',
      })
    );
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
            <div className="border border-[#153E38]/20 bg-[#E9EFEA] p-5 sm:p-6" role="status">
              <div className="flex items-start gap-3 text-[#153E38]">
                <CheckCircle2 className="mt-1 h-6 w-6 shrink-0" />
                <h3 className="font-editorial text-2xl font-semibold leading-tight">
                  {labels.orderSuccessTitle}{' '}
                  <span className="whitespace-nowrap">• #{completedOrder.orderNumber}</span>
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
                <p>
                  <span className="font-semibold">
                    {tr(lang, { ru: 'Способ оплаты', kg: 'Төлөө ыкмасы', en: 'Payment method', ko: '결제 방법' })}:
                  </span>{' '}
                  {paymentMethodLabel(completedOrder.paymentMethod, lang)}
                </p>
                <p className="tabular-nums text-sm font-semibold text-[#153E38]">
                  {labels.total}: {formatPriceKgs(completedOrder.totalKgs, lang)}
                </p>
              </div>

              <button
                type="button"
                onClick={() => {
                  setCompletedOrder(null);
                  setIsCartOpen(false);
                  navigate('/catalog');
                }}
                className="mt-6 flex min-h-12 w-full items-center justify-center bg-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                {tr(lang, {
                  ru: 'Вернуться в каталог',
                  kg: 'Каталогго кайтуу',
                  en: 'Back to catalog',
                  ko: '카탈로그로 돌아가기',
                })}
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
                        {...photoSources(p.imageUrl, '80px')}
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
                    onClick={() => {
                      setDeliveryType('delivery');
                      // Paying in the boutique needs pickup.
                      if (paymentMethod === 'boutique') setPaymentMethod('cash');
                    }}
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
                        {formatBranchShortLabel(b, lang)}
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
                    <div className="mt-1 grid grid-cols-2 gap-2">
                      {paymentOptions.map(({ value, label, hint }) => (
                        <button
                          key={value}
                          type="button"
                          aria-pressed={paymentMethod === value}
                          onClick={() => choosePayment(value)}
                          className={`flex items-start gap-2 border px-3 py-2.5 text-left ${
                            paymentMethod === value
                              ? 'border-[#153E38] bg-[#153E38] text-white'
                              : 'border-[#153E38]/20 text-[#0E2B26] hover:border-[#153E38]/50'
                          }`}
                        >
                          {paymentIcon(value)}
                          <span className="min-w-0">
                            <span className="block text-xs font-semibold">{label}</span>
                            <span
                              className={`mt-0.5 block text-[11px] ${
                                paymentMethod === value ? 'text-white/75' : 'text-[#0E2B26]/60'
                              }`}
                            >
                              {hint}
                            </span>
                          </span>
                        </button>
                      ))}
                    </div>
                    {paymentMethod === 'finik' && (
                      <p className="mt-2 text-[11px] leading-relaxed text-[#0E2B26]/70">
                        {tr(lang, {
                          ru: 'Откроется страница Finik с QR-кодом: отсканируйте его в приложении любого банка КР (Мбанк, О!Деньги, Optima, Бакай и др.).',
                          kg: 'QR-коду бар Finik барагы ачылат: аны КРдин каалаган банкынын тиркемесинде скандаңыз (Мбанк, О!Деньги, Optima, Бакай ж.б.).',
                          en: 'A Finik page with a QR code opens: scan it in any Kyrgyz banking app (Mbank, O!Dengi, Optima, Bakai, etc.).',
                          ko: 'QR 코드가 있는 Finik 페이지가 열립니다. 키르기스스탄 은행 앱(Mbank, O!Dengi, Optima, Bakai 등)으로 스캔하세요.',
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
                    {paymentMethod === 'mbank' && (
                      <p className="mt-2 text-[11px] leading-relaxed text-[#0E2B26]/70">
                        {tr(lang, {
                          ru: 'После подтверждения заказа консультант пришлёт реквизиты MBank или QR-код для перевода.',
                          kg: 'Буйрутма ырасталгандан кийин консультант MBank реквизиттерин же которуу үчүн QR-кодду жөнөтөт.',
                          en: 'Once the order is confirmed, our consultant will send MBank details or a QR code for the transfer.',
                          ko: '주문이 확인되면 상담원이 송금용 MBank 계좌 정보 또는 QR 코드를 보내 드립니다.',
                        })}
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

            <button
              type="submit"
              form="checkout-form"
              disabled={submitting}
              className="mt-4 inline-flex w-full items-center justify-center gap-2 bg-[#153E38] px-4 py-3.5 text-sm font-semibold text-white hover:bg-[#10312C] disabled:opacity-50"
            >
              {payByFinik && <QrCode className="h-4 w-4 shrink-0" />}
              <span className="tabular-nums">
                {submitting
                  ? tr(lang, { ru: 'Подождите…', kg: 'Күтө туруңуз…', en: 'Please wait…', ko: '잠시만요…' })
                  : payByFinik
                    ? `${tr(lang, {
                        ru: 'Перейти к оплате QR',
                        kg: 'QR менен төлөөгө өтүү',
                        en: 'Go to QR payment',
                        ko: 'QR 결제로 이동',
                      })} • ${formatPriceKgs(totals.totalKgs, lang)}`
                    : tr(lang, {
                        ru: 'Подтвердить заказ',
                        kg: 'Буйрутманы ырастоо',
                        en: 'Confirm order',
                        ko: '주문 확인',
                      })}
              </span>
            </button>
            <p className="mt-3 text-center text-[11px] text-[#0E2B26]/65">
              {tr(lang, { ru: 'Нужна помощь?', kg: 'Жардам керекпи?', en: 'Need help?', ko: '도움이 필요하신가요?' })}{' '}
              <button
                type="button"
                onClick={handleWhatsAppHelp}
                className="inline-flex items-center gap-1 font-medium text-[#153E38] underline underline-offset-2 hover:text-[#10312C]"
              >
                <MessageCircle className="h-3 w-3" />
                {tr(lang, {
                  ru: 'Написать в WhatsApp',
                  kg: 'WhatsApp аркылуу жазуу',
                  en: 'Message us on WhatsApp',
                  ko: 'WhatsApp으로 문의',
                })}
              </button>
            </p>
          </div>
        )}
      </div>
    </div>
  );
}
