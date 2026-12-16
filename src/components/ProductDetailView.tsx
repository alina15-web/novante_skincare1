import React, { useEffect, useState } from 'react';
import { ArrowLeft, Heart, MessageCircle, ShoppingBag, Star } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { formatPriceKgs } from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { photoSources } from '../utils/images';
import { fetchProduct } from '../utils/productsApi';

interface ProductDetailViewProps {
  slug: string;
}

export function ProductDetailView({ slug }: ProductDetailViewProps) {
  const {
    lang,
    navigate,
    products,
    rememberProducts,
    reviews,
    favorites,
    toggleFavorite,
    addToCart,
    triggerWhatsAppProductOrder,
  } = useStore();
  const labels = t(lang);

  const product = products.find((p) => p.slug === slug || p.id === slug);
  // Not among the products loaded so far (direct link): ask the server.
  const [lookup, setLookup] = useState<'idle' | 'loading' | 'missing'>('idle');
  useEffect(() => {
    if (product) return;
    let cancelled = false;
    setLookup('loading');
    fetchProduct(slug)
      .then((found) => {
        if (cancelled) return;
        if (found) {
          rememberProducts([found]);
          setLookup('idle');
        } else {
          setLookup('missing');
        }
      })
      .catch(() => !cancelled && setLookup('missing'));
    return () => {
      cancelled = true;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [slug, Boolean(product)]);
  const [qty, setQty] = useState(1);
  const [authorName, setAuthorName] = useState('');
  const [rating, setRating] = useState(5);
  const [comment, setComment] = useState('');
  const [reviewNotice, setReviewNotice] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [submittingReview, setSubmittingReview] = useState(false);

  if (!product && lookup !== 'missing') {
    return (
      <main className="mx-auto max-w-4xl px-4 py-24 text-center">
        <p className="text-sm uppercase tracking-widest text-[#153E38]">NOVANTÉ…</p>
      </main>
    );
  }

  if (!product) {
    return (
      <main className="mx-auto max-w-4xl px-4 py-20 text-center">
        <h1 className="font-editorial text-3xl text-[#0E2B26]">
          {tr(lang, { ru: 'Товар не найден', kg: 'Товар табылган жок', en: 'Product not found', ko: '상품을 찾을 수 없습니다' })}
        </h1>
        <button
          type="button"
          onClick={() => navigate('/catalog')}
          className="mt-6 bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white"
        >
          {labels.viewAllCatalog}
        </button>
      </main>
    );
  }

  const isFav = favorites.includes(product.id);
  const inStock = product.stock > 0;
  const productReviews = reviews.filter((r) => r.productId === product.id);

  const handleReviewSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setReviewNotice(null);
    if (!authorName.trim() || !comment.trim()) {
      setReviewError(
        tr(lang, {
          ru: 'Заполните имя и текст отзыва.',
          kg: 'Атыңызды жана пикириңизди жазыңыз.',
          en: 'Please enter your name and review.',
          ko: '이름과 리뷰 내용을 입력해 주세요.',
        })
      );
      return;
    }
    try {
      setSubmittingReview(true);
      const res = await fetch('/api/reviews', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          productId: product.id,
          authorName: authorName.trim(),
          rating,
          comment: comment.trim(),
        }),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Не удалось отправить отзыв.');
      setAuthorName('');
      setComment('');
      setReviewNotice(labels.reviewSubmitted);
    } catch (err) {
      setReviewError(err instanceof Error ? err.message : 'Ошибка отправки отзыва.');
    } finally {
      setSubmittingReview(false);
    }
  };

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <button
        type="button"
        onClick={() => navigate('/catalog')}
        className="inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:underline"
      >
        <ArrowLeft className="h-4 w-4" />
        <span>{labels.navCatalog}</span>
      </button>

      <div className="mt-8 grid grid-cols-1 gap-10 lg:grid-cols-12">
        {/* Left: Product Image */}
        <div className="lg:col-span-6">
          <div className="aspect-[4/3] w-full overflow-hidden bg-[#EEF2EF] border border-[#153E38]/10">
            <img
              {...photoSources(product.imageUrl, '(min-width: 1024px) 600px, 100vw')}
              alt={loc(product.name, lang)}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          </div>
        </div>

        {/* Right: Contiguous Purchase Module */}
        <div className="lg:col-span-6 flex flex-col justify-between">
          <div>
            <div className="flex flex-wrap items-center gap-2 text-xs font-semibold uppercase tracking-widest text-[#153E38]">
              <span>{product.brandName}</span>
              {product.volume && (
                <>
                  <span aria-hidden="true">·</span>
                  <span>{product.volume}</span>
                </>
              )}
              <span aria-hidden="true">·</span>
              <span>SKU {product.sku}</span>
            </div>

            <h1 className="mt-3 font-editorial text-3xl font-medium text-[#0E2B26] sm:text-4xl">
              {loc(product.name, lang)}
            </h1>

            <div className="mt-5 flex items-baseline gap-4">
              <span className="tabular-nums text-3xl font-semibold text-[#153E38]">
                {formatPriceKgs(product.priceKgs, lang)}
              </span>
              <span className="text-xs font-medium text-[#0E2B26]/70">
                {inStock ? `${labels.inStock}: ${product.stock}` : labels.outOfStock}
              </span>
            </div>

            <p className="mt-6 text-base leading-relaxed text-[#0E2B26]/80">
              {loc(product.description, lang)}
            </p>

            {/* Purchase Controls */}
            <div className="mt-8 flex flex-wrap items-center gap-3">
              <div className="flex items-center border border-[#153E38]/25">
                <button
                  type="button"
                  aria-label={tr(lang, { ru: "Уменьшить количество", kg: "Санын азайтуу", en: "Decrease quantity", ko: "수량 줄이기" })}
                  onClick={() => setQty((q) => Math.max(1, q - 1))}
                  className="px-4 py-3 text-sm font-semibold text-[#0E2B26] hover:bg-[#EEF2EF]"
                >
                  −
                </button>
                <span className="tabular-nums min-w-10 text-center text-sm font-semibold">
                  {qty}
                </span>
                <button
                  type="button"
                  aria-label={tr(lang, { ru: "Увеличить количество", kg: "Санын көбөйтүү", en: "Increase quantity", ko: "수량 늘리기" })}
                  onClick={() => setQty((q) => Math.min(Math.max(1, product.stock), q + 1))}
                  className="px-4 py-3 text-sm font-semibold text-[#0E2B26] hover:bg-[#EEF2EF]"
                >
                  +
                </button>
              </div>

              <button
                type="button"
                disabled={!inStock}
                onClick={() => addToCart(product.id, qty)}
                className="flex flex-1 items-center justify-center gap-2 bg-[#153E38] px-6 py-3.5 text-sm font-semibold text-white transition-colors hover:bg-[#10312C] disabled:opacity-45"
              >
                <ShoppingBag className="h-4 w-4" />
                <span>{labels.addToCart}</span>
              </button>

              <button
                type="button"
                onClick={() => toggleFavorite(product.id)}
                aria-label={labels.navFavorites}
                className={`flex h-12 w-12 items-center justify-center border transition-colors ${
                  isFav
                    ? 'border-[#153E38] bg-[#153E38] text-white'
                    : 'border-[#153E38]/25 text-[#0E2B26] hover:border-[#153E38]'
                }`}
              >
                <Heart className={`h-5 w-5 ${isFav ? 'fill-current' : ''}`} />
              </button>
            </div>

            <button
              type="button"
              onClick={() => triggerWhatsAppProductOrder(product)}
              className="mt-3 flex w-full items-center justify-center gap-2 border border-[#153E38] px-6 py-3 text-sm font-semibold text-[#153E38] transition-colors hover:bg-[#B7CBB8]/25"
            >
              <MessageCircle className="h-4 w-4" />
              <span>{labels.buyWhatsapp}</span>
            </button>

            {/* How To Use & Ingredients */}
            <div className="mt-8 space-y-6 border-t border-[#153E38]/12 pt-6">
              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-[#153E38]">
                  {labels.howToUseTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#0E2B26]/80">
                  {loc(product.howToUse, lang)}
                </p>
              </div>

              <div>
                <h2 className="text-xs font-semibold uppercase tracking-widest text-[#153E38]">
                  {labels.ingredientsTitle}
                </h2>
                <p className="mt-2 text-sm leading-relaxed text-[#0E2B26]/75">
                  {product.ingredients?.trim()
                    ? product.ingredients
                    : labels.ingredientsNotProvided}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Reviews Section */}
      <section className="mt-16 border-t border-[#153E38]/12 pt-12">
        <div className="grid grid-cols-1 gap-12 lg:grid-cols-12">
          <div className="lg:col-span-7">
            <h2 className="font-editorial text-3xl font-medium text-[#0E2B26]">
              {labels.reviewsTitle} ({productReviews.length})
            </h2>
            {productReviews.length === 0 ? (
              <p className="mt-4 text-sm text-[#0E2B26]/65">
                {tr(lang, {
                  ru: 'Пока нет опубликованных отзывов об этом средстве.',
                  kg: 'Бул товар боюнча азырынча пикирлер жок.',
                  en: 'There are no reviews of this product yet.',
                  ko: '아직 이 제품에 대한 리뷰가 없습니다.',
                })}
              </p>
            ) : (
              <div className="mt-6 space-y-5">
                {productReviews.map((rev) => (
                  <div key={rev.id} className="border border-[#153E38]/12 bg-white p-5">
                    <div className="flex items-center justify-between gap-4">
                      <span className="font-semibold text-sm text-[#0E2B26]">{rev.authorName}</span>
                      <div className="flex items-center gap-0.5 text-[#D9C7A0]">
                        {Array.from({ length: rev.rating }).map((_, idx) => (
                          <Star key={idx} className="h-4 w-4 fill-current" />
                        ))}
                      </div>
                    </div>
                    <p className="mt-2 text-sm leading-relaxed text-[#0E2B26]/80">{rev.comment}</p>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-5">
            <form
              onSubmit={(e) => void handleReviewSubmit(e)}
              className="border border-[#153E38]/15 bg-[#E9EFEA] p-6"
            >
              <h3 className="font-editorial text-2xl font-medium text-[#0E2B26]">
                {labels.writeReview}
              </h3>

              <div className="mt-4 space-y-4">
                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {labels.namePlaceholder}
                  </label>
                  <input
                    type="text"
                    value={authorName}
                    onChange={(e) => setAuthorName(e.target.value)}
                    required
                    className="mt-1 w-full border border-[#153E38]/20 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {tr(lang, { ru: 'Оценка', kg: 'Баа', en: 'Rating', ko: '평점' })}
                  </label>
                  <select
                    value={rating}
                    onChange={(e) => setRating(Number(e.target.value))}
                    className="mt-1 w-full border border-[#153E38]/20 bg-white px-3.5 py-2.5 text-sm"
                  >
                    <option value={5}>5 — {tr(lang, { ru: "Отлично", kg: "Эң жакшы", en: "Excellent", ko: "아주 좋아요" })}</option>
                    <option value={4}>4 — {tr(lang, { ru: "Хорошо", kg: "Жакшы", en: "Good", ko: "좋아요" })}</option>
                    <option value={3}>3 — {tr(lang, { ru: "Нормально", kg: "Орточо", en: "Okay", ko: "보통이에요" })}</option>
                    <option value={2}>2 — {tr(lang, { ru: "Ниже ожиданий", kg: "Күткөндөн төмөн", en: "Below expectations", ko: "기대 이하예요" })}</option>
                    <option value={1}>1 — {tr(lang, { ru: "Не подошло", kg: "Ылайык келген жок", en: "Not for me", ko: "맞지 않았어요" })}</option>
                  </select>
                </div>

                <div>
                  <label className="block text-xs font-medium text-[#0E2B26]/80">
                    {tr(lang, { ru: 'Ваш отзыв', kg: 'Пикир', en: 'Your review', ko: '리뷰 내용' })}
                  </label>
                  <textarea
                    rows={3}
                    value={comment}
                    onChange={(e) => setComment(e.target.value)}
                    required
                    className="mt-1 w-full border border-[#153E38]/20 bg-white px-3.5 py-2.5 text-sm"
                  />
                </div>

                {reviewError && <p className="text-xs text-red-700">{reviewError}</p>}
                {reviewNotice && <p className="text-xs text-[#153E38] font-medium">{reviewNotice}</p>}

                <button
                  type="submit"
                  disabled={submittingReview}
                  className="w-full bg-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C] disabled:opacity-50"
                >
                  {labels.submitReview}
                </button>
              </div>
            </form>
          </div>
        </div>
      </section>
    </main>
  );
}
