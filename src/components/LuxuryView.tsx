import React, { useState } from 'react';
import { Sparkles } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import { t, tr } from '../utils/i18n';
import { useProductPage } from '../utils/productsApi';
import { Pagination } from './CatalogView';
import { ProductCard } from './ProductCard';

export function LuxuryView() {
  const { lang, rememberProducts, setIsAiOpen } = useStore();
  const labels = t(lang);
  const [page, setPage] = useState(1);
  const { data } = useProductPage({ luxury: true, page, pageSize: 24 }, rememberProducts);
  const luxuryProducts = data?.items || [];

  return (
    <main className="min-h-screen bg-[#153E38] text-white">
      <section className="border-b border-[#D9C7A0]/20 bg-gradient-to-b from-[#194A43] to-[#153E38]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-24">
          <div className="max-w-3xl">
            <p className="text-xs font-semibold uppercase tracking-[0.28em] text-[#D9C7A0]">
              NOVANTÉ Skincare · High-End Selection
            </p>
            <h1 className="mt-4 font-editorial text-4xl font-medium tracking-wide text-white sm:text-6xl">
              {labels.sectionLuxuryTitle}
            </h1>
            <p className="mt-5 text-base leading-relaxed text-[#B7CBB8] sm:text-lg">
              {labels.sectionLuxurySubtitle}
            </p>
            <div className="mt-8">
              <button
                type="button"
                onClick={() => setIsAiOpen(true)}
                className="inline-flex items-center gap-2 border border-[#D9C7A0] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#D9C7A0] transition-colors hover:bg-[#D9C7A0] hover:text-[#0E2B26]"
              >
                <Sparkles className="h-4 w-4" />
                <span>{labels.heroCtaAi}</span>
              </button>
            </div>
          </div>
        </div>
      </section>

      <section className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
        {!data ? (
          <p className="text-center text-sm uppercase tracking-widest text-[#B7CBB8]">NOVANTÉ…</p>
        ) : luxuryProducts.length === 0 ? (
          <p className="text-center text-sm text-[#B7CBB8]">
            {tr(lang, {
              ru: 'В данный момент в премиальной коллекции нет доступных позиций.',
              kg: 'Азырынча премиум коллекцияга товарлар кошула элек.',
              en: 'There are no items in the premium collection at the moment.',
              ko: '현재 프리미엄 컬렉션에 등록된 상품이 없습니다.',
            })}
          </p>
        ) : (
          <div className="grid grid-cols-1 gap-8 md:grid-cols-2 lg:grid-cols-3">
            {luxuryProducts.map((product) => (
              <ProductCard key={product.id} product={product} variant="luxury" />
            ))}
          </div>
        )}
        {data && data.pages > 1 && (
          <Pagination
            page={page}
            pages={data.pages}
            lang={lang}
            onChange={(n) => {
              setPage(n);
              window.scrollTo({ top: 0, behavior: 'smooth' });
            }}
          />
        )}
      </section>
    </main>
  );
}
