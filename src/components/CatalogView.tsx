import React, { useMemo, useState } from 'react';
import { Search, SlidersHorizontal } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { SortOption } from '../types/store';
import { filterAndSortProducts } from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { ProductCard } from './ProductCard';

interface CatalogViewProps {
  initialCategorySlug?: string;
  favoritesOnly?: boolean;
}

export function CatalogView({ initialCategorySlug, favoritesOnly = false }: CatalogViewProps) {
  const { lang, navigate, products, categories, brands, favorites } = useStore();
  const labels = t(lang);

  const urlQuery = new URLSearchParams(window.location.search).get('q') || '';
  const [searchQuery, setSearchQuery] = useState(urlQuery);
  const [brandFilter, setBrandFilter] = useState<string>('all');
  const [inStockOnly, setInStockOnly] = useState(false);
  const [sortBy, setSortBy] = useState<SortOption>('popular');

  const activeCategorySlug = initialCategorySlug || 'all';
  const activeCategory = categories.find((c) => c.slug === activeCategorySlug);

  const visibleProducts = useMemo(() => {
    const base = favoritesOnly
      ? products.filter((p) => favorites.includes(p.id))
      : products;

    return filterAndSortProducts(
      base,
      {
        categorySlug: activeCategorySlug,
        brandSlug: brandFilter,
        searchQuery,
        inStockOnly,
        sortBy,
      },
      lang
    );
  }, [
    favoritesOnly,
    products,
    favorites,
    activeCategorySlug,
    brandFilter,
    searchQuery,
    inStockOnly,
    sortBy,
    lang,
  ]);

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

      {/* Product Grid */}
      {visibleProducts.length === 0 ? (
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
        <div className="mt-8 grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
          {visibleProducts.map((product) => (
            <ProductCard key={product.id} product={product} />
          ))}
        </div>
      )}
    </main>
  );
}
