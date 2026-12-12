import React, { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Language, SortOption } from '../types/store';
import { filterAndSortProducts } from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { useProductPage } from '../utils/productsApi';
import { ProductCard } from './ProductCard';

const PAGE_SIZE = 24;

/** Page numbers to show: first, last, and a window around the current page. */
function pageList(page: number, pages: number): Array<number | '…'> {
  const set = new Set([1, pages, page - 2, page - 1, page, page + 1, page + 2]);
  const nums = [...set].filter((n) => n >= 1 && n <= pages).sort((a, b) => a - b);
  const out: Array<number | '…'> = [];
  nums.forEach((n, i) => {
    if (i > 0 && n - nums[i - 1] > 1) out.push('…');
    out.push(n);
  });
  return out;
}

export function Pagination({
  page,
  pages,
  onChange,
  lang,
}: {
  page: number;
  pages: number;
  onChange: (page: number) => void;
  lang: Language;
}) {
  const btn = 'inline-flex h-9 min-w-9 items-center justify-center border px-2 text-xs font-medium';
  return (
    <nav
      aria-label={tr(lang, { ru: 'Страницы', kg: 'Барактар', en: 'Pages', ko: '페이지' })}
      className="mt-10 flex flex-wrap items-center justify-center gap-1.5"
    >
      <button
        type="button"
        disabled={page <= 1}
        onClick={() => onChange(page - 1)}
        aria-label={tr(lang, { ru: 'Назад', kg: 'Артка', en: 'Previous', ko: '이전' })}
        className={`${btn} border-[#153E38]/20 text-[#0E2B26] disabled:opacity-30`}
      >
        <ChevronLeft className="h-4 w-4" />
      </button>
      {pageList(page, pages).map((n, i) =>
        n === '…' ? (
          <span key={`gap-${i}`} className="px-1 text-xs text-[#0E2B26]/50">
            …
          </span>
        ) : (
          <button
            key={n}
            type="button"
            aria-current={n === page ? 'page' : undefined}
            onClick={() => onChange(n)}
            className={`${btn} ${
              n === page
                ? 'border-[#153E38] bg-[#153E38] text-white'
                : 'border-[#153E38]/20 text-[#0E2B26] hover:bg-[#E9EFEA]'
            }`}
          >
            {n}
          </button>
        )
      )}
      <button
        type="button"
        disabled={page >= pages}
        onClick={() => onChange(page + 1)}
        aria-label={tr(lang, { ru: 'Вперёд', kg: 'Алга', en: 'Next', ko: '다음' })}
        className={`${btn} border-[#153E38]/20 text-[#0E2B26] disabled:opacity-30`}
      >
        <ChevronRight className="h-4 w-4" />
      </button>
    </nav>
  );
}

interface CatalogViewProps {
  initialCategorySlug?: string;
  favoritesOnly?: boolean;
}

export function CatalogView({ initialCategorySlug, favoritesOnly = false }: CatalogViewProps) {
  const { lang, navigate, products, rememberProducts, categories, brands, favorites } = useStore();
  const labels = t(lang);

  const urlQuery = new URLSearchParams(window.location.search).get('q') || '';
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('popular');
  const [page, setPage] = useState(1);

  const activeCategorySlug = initialCategorySlug || 'all';
  const activeCategory = categories.find((c) => c.slug === activeCategorySlug);

  // Any filter change starts again from page 1.
  useEffect(() => {
    setPage(1);
  }, [activeCategorySlug, brandFilter, searchQuery, inStockOnly, sortBy]);

  // Catalog: one page at a time from the server (search, filters and sorting run there).
  const { data, loading } = useProductPage(
    favoritesOnly
      ? null
      : {
          q: searchQuery.trim() || undefined,
          category: activeCategorySlug,
          brand: brandFilter,
          inStock: inStockOnly,
          sort: sortBy,
          page,
          pageSize: PAGE_SIZE,
        },
    rememberProducts
  );

  // Favorites: a handful of ids, loaded into the shared product cache by the store.
  const favoriteProducts = useMemo(
    () =>
      favoritesOnly
        ? filterAndSortProducts(
            products.filter((p) => favorites.includes(p.id)),
            { categorySlug: 'all', brandSlug: brandFilter, searchQuery, inStockOnly, sortBy },
            lang
          )
        : [],
    [favoritesOnly, products, favorites, brandFilter, searchQuery, inStockOnly, sortBy, lang]
  );

  const visibleProducts = favoritesOnly ? favoriteProducts : data?.items || [];
  const totalPages = favoritesOnly ? 1 : data?.pages || 1;
  const firstLoad = !favoritesOnly && !data;

  const goToPage = (next: number) => {
    setPage(next);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const pageTitle = favoritesOnly
    ? labels.navFavorites
    : activeCategory
      ? loc(activeCategory.name, lang)
      : labels.navCatalog;

  const pageDesc = favoritesOnly
    ? ''
    : loc(activeCategory?.description, lang) ||
      tr(lang, {
        ru: 'VERANUM, ORDICOSY, MODOOBAREUN — оригинальная корейская косметика, витамины и уход.',
        kg: 'VERANUM, ORDICOSY, MODOOBAREUN — оригиналдуу корей косметикасы жана витаминдер.',
        en: 'VERANUM, ORDICOSY, MODOOBAREUN — authentic Korean cosmetics, vitamins and skincare.',
        ko: 'VERANUM, ORDICOSY, MODOOBAREUN — 정품 한국 화장품, 비타민 및 스킨케어.',
      });

  return (
    <main className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
      <div className="border-b border-[#153E38]/12 pb-8">
        <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#153E38]">
          NOVANTÉ Skincare
        </p>
        <h1 className="mt-2 font-editorial text-4xl font-medium text-[#0E2B26] sm:text-5xl">
          {pageTitle}
        </h1>
        {pageDesc && (
          <p className="mt-3 max-w-2xl text-sm leading-relaxed text-[#0E2B26]/75 sm:text-base">
            {pageDesc}
          </p>
        )}

        {/* Category Tabs */}
        {!favoritesOnly && (
          <div className="mt-7 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => navigate('/catalog')}
              className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                activeCategorySlug === 'all'
                  ? 'bg-[#153E38] text-white'
                  : 'bg-[#E9EFEA] text-[#0E2B26] hover:bg-[#B7CBB8]/35'
              }`}
            >
              {labels.filterAllCategories}
            </button>
            {categories.map((cat) => (
              <button
                key={cat.id}
                type="button"
                onClick={() => navigate(`/catalog/${cat.slug}`)}
                className={`px-3.5 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                  activeCategorySlug === cat.slug
                    ? 'bg-[#153E38] text-white'
                    : 'bg-[#E9EFEA] text-[#0E2B26] hover:bg-[#B7CBB8]/35'
                }`}
              >
                {loc(cat.name, lang)}
              </button>
            ))}
          </div>
        )}
      </div>

      {/* Filter & Sort Controls */}
      <div className="mt-6 flex flex-col gap-4 border-b border-[#153E38]/10 pb-6 lg:flex-row lg:items-center lg:justify-between">
        <div className="relative flex-1 max-w-md">
          <Search className="pointer-events-none absolute left-3.5 top-1/2 h-4 w-4 -translate-y-1/2 text-[#153E38]/60" />
          <input
            type="search"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={labels.searchPlaceholder}
            aria-label={labels.searchPlaceholder}
            className="w-full border border-[#153E38]/20 bg-white py-2.5 pl-10 pr-4 text-sm text-[#0E2B26] focus:border-[#153E38] focus:outline-none"
          />
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 text-xs text-[#0E2B26]/70">
            <SlidersHorizontal className="h-4 w-4 text-[#153E38]" />
          </div>

          <select
            aria-label={labels.filterAllBrands}
            value={brandFilter}
            onChange={(e) => setBrandFilter(e.target.value)}
            className="border border-[#153E38]/20 bg-white px-3 py-2.5 text-xs font-medium text-[#0E2B26]"
          >
            <option value="all">{labels.filterAllBrands}</option>
            {brands.map((b) => (
              <option key={b.id} value={b.slug}>
                {b.name}
              </option>
            ))}
          </select>

          <select
            aria-label={tr(lang, { ru: "Сортировка", kg: "Иреттөө", en: "Sort", ko: "정렬" })}
            value={sortBy}
            onChange={(e) => setSortBy(e.target.value as SortOption)}
            className="border border-[#153E38]/20 bg-white px-3 py-2.5 text-xs font-medium text-[#0E2B26]"
          >
            <option value="popular">{labels.sortPopular}</option>
            <option value="price-asc">{labels.sortPriceAsc}</option>
            <option value="price-desc">{labels.sortPriceDesc}</option>
            <option value="newest">{labels.sortNewest}</option>
          </select>

          <label className="flex cursor-pointer items-center gap-2 border border-[#153E38]/20 px-3 py-2.5 text-xs font-medium text-[#0E2B26]">
            <input
              type="checkbox"
              checked={inStockOnly}
              onChange={(e) => setInStockOnly(e.target.checked)}
              className="accent-[#153E38]"
            />
            <span>{labels.filterInStock}</span>
          </label>
        </div>
      </div>

      {!favoritesOnly && data && (
        <p className="mt-5 text-xs text-[#0E2B26]/60" aria-live="polite">
          {tr(lang, {
            ru: `Найдено товаров: ${data.total.toLocaleString('ru-RU')}`,
            kg: `Табылган товарлар: ${data.total.toLocaleString('ru-RU')}`,
            en: `${data.total.toLocaleString('en-US')} products`,
            ko: `상품 ${data.total.toLocaleString('ko-KR')}개`,
          })}
          {loading && ' …'}
        </p>
      )}

      {/* Product Grid */}
      {firstLoad ? (
        <p className="py-20 text-center text-sm uppercase tracking-widest text-[#153E38]">NOVANTÉ…</p>
      ) : visibleProducts.length === 0 ? (
        <div className="py-20 text-center">
          <p className="text-base text-[#0E2B26]/70">
            {favoritesOnly ? labels.favoritesEmpty : labels.noProductsFound}
          </p>
          <button
            type="button"
            onClick={() => {
              setSearchQuery('');
              setBrandFilter('all');
              setInStockOnly(false);
              if (favoritesOnly) navigate('/catalog');
            }}
            className="mt-5 border border-[#153E38] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#153E38] hover:text-white"
          >
            {favoritesOnly ? labels.viewAllCatalog : labels.resetFilters}
          </button>
        </div>
      ) : (
        <div
          className={`mt-6 grid grid-cols-1 gap-6 transition-opacity sm:grid-cols-2 lg:grid-cols-3 ${
            loading ? 'opacity-60' : ''
          }`}
        >
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}

      {totalPages > 1 && (
        <Pagination page={page} pages={totalPages} onChange={goToPage} lang={lang} />
      )}
    </main>
  );
}
