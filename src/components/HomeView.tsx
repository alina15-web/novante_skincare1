import React, { useState } from 'react';
import { ArrowRight, Instagram, MapPin, MessageCircle } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildWhatsAppUrl,
  formatBranchPublicAddress,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../utils/commerce';
import { t, loc, tr } from '../utils/i18n';
import { photoSources } from '../utils/images';
import { ProductCard } from './ProductCard';

// 1344×756 (16:9). Brand name and slogan are part of the picture itself.
const HERO_IMAGE = '/hero-banner.webp';

export function HomeView() {
  const {
    lang,
    navigate,
    products,
    brands,
    categories,
    branches,
    banners,
    instagramPosts,
    settings,
  } = useStore();
  const labels = t(lang);
  const [showcaseTab, setShowcaseTab] = useState<'popular' | 'new' | 'bestsellers'>('popular');

  const activeBanner = banners[0];
  const heroLink = activeBanner?.ctaLink || '/catalog';
  const heroCta = tr(lang, {
    ru: 'Перейти в каталог',
    kg: 'Каталогго өтүү',
    en: 'Go to catalog',
    ko: '카탈로그 보기',
  });

  const publishedProducts = products.filter((p) => p.isPublished !== false);
  const showcaseProducts = (() => {
    if (showcaseTab === 'new') return publishedProducts.filter((p) => p.isNew).slice(0, 8);
    if (showcaseTab === 'bestsellers')
      return publishedProducts.filter((p) => p.isBestseller).slice(0, 8);
    return publishedProducts.slice(0, 8);
  })();

  const luxuryProducts = publishedProducts.filter((p) => p.isLuxury).slice(0, 3);

  const editorialDirections = categories.filter((c) =>
    ['korean-cosmetics', 'korean-vitamins', 'face-masks', 'face-care', 'body-care', 'hair-care'].includes(
      c.slug
    )
  );

  return (
    <main>
      {/* 1. Editorial Hero Banner */}
      <section className="bg-[#2A3F3A] text-white">
        {/* The banner image already carries the brand name and slogan; the h1 repeats them for
            search engines and screen readers only. */}
        <h1 className="sr-only">
          NOVANTÉ —{' '}
          {tr(lang, {
            ru: 'Осознанный уход за вашей кожей. Коллекция оригинальной косметики мировых брендов',
            kg: 'Териңизге аң-сезимдүү кам көрүү. Дүйнөлүк бренддердин оригиналдуу косметикасы',
            en: 'Mindful care for your skin. A collection of original cosmetics from world brands',
            ko: '당신의 피부를 위한 섬세한 케어. 세계 브랜드 정품 화장품 컬렉션',
          })}
        </h1>
        <div className="relative mx-auto aspect-video w-full max-w-[1920px]">
          <img
            src={HERO_IMAGE}
            alt=""
            width={1344}
            height={756}
            fetchPriority="high"
            className="absolute inset-0 h-full w-full object-cover"
          />
          {/* On tablets and desktops the button sits on the image, centred under the slogan. */}
          <button
            type="button"
            onClick={() => navigate(heroLink)}
            className="absolute top-[69%] left-[25.2%] hidden -translate-x-1/2 items-center gap-2.5 bg-[#E8DCC4] px-6 py-3 text-xs font-semibold uppercase tracking-[0.16em] text-[#0E2B26] shadow-[0_8px_24px_rgba(0,0,0,0.18)] transition-colors hover:bg-[#F3EBDB] md:inline-flex lg:px-8 lg:py-4 lg:text-[13px] xl:top-[70%]"
          >
            <span>{heroCta}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
        {/* On phones the image is small, so the button goes under it instead of covering it. */}
        <div className="px-5 pt-1 pb-6 md:hidden">
          <button
            type="button"
            onClick={() => navigate(heroLink)}
            className="flex w-full items-center justify-center gap-2.5 bg-[#E8DCC4] px-6 py-3.5 text-xs font-semibold uppercase tracking-[0.16em] text-[#0E2B26] transition-colors hover:bg-[#F3EBDB]"
          >
            <span>{heroCta}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>

        {/* 4-column Brand Pillars Strip directly under Hero */}
        <div className="border-t border-white/15 bg-[#10312C]">
          <div className="mx-auto grid max-w-7xl grid-cols-2 divide-x divide-y divide-white/10 lg:grid-cols-4 lg:divide-y-0">
            {brands.slice(0, 3).map((brand) => (
              <button
                key={brand.id}
                type="button"
                onClick={() => navigate(`/catalog/${brand.slug}`)}
                className="px-6 py-5 text-left transition-colors hover:bg-[#194A43]"
              >
                <span className="block font-editorial text-lg font-semibold tracking-wider text-[#D9C7A0]">
                  {brand.name}
                </span>
                <span className="mt-1 block text-xs text-[#B7CBB8]">{brand.origin}</span>
              </button>
            ))}
            <button
              type="button"
              onClick={() => navigate('/stores')}
              className="px-6 py-5 text-left transition-colors hover:bg-[#194A43]"
            >
              <span className="block font-editorial text-lg font-semibold tracking-wider text-white">
                {tr(lang, {
                  ru: 'Бишкек · 2 бутика',
                  kg: 'Бишкек · 2 бутик',
                  en: 'Bishkek · 2 boutiques',
                  ko: '비슈케크 · 매장 2곳',
                })}
              </span>
              <span className="mt-1 block text-xs text-[#B7CBB8]">10:00 — 21:00</span>
            </button>
          </div>
        </div>
      </section>

      {/* 2. Curated Showcase: Popular / New / Bestsellers */}
      <section className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8 lg:py-14">
        <div className="flex flex-col items-start justify-between gap-6 border-b border-[#153E38]/12 pb-6 sm:flex-row sm:items-end">
          <div>
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#153E38]">
              NOVANTÉ Selection
            </p>
            <h2 className="mt-2 font-editorial text-3xl font-medium text-[#0E2B26] sm:text-4xl">
              {showcaseTab === 'popular'
                ? labels.sectionPopular
                : showcaseTab === 'new'
                  ? labels.sectionNew
                  : labels.sectionBestsellers}
            </h2>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setShowcaseTab('popular')}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                showcaseTab === 'popular'
                  ? 'bg-[#153E38] text-white'
                  : 'bg-[#E9EFEA] text-[#0E2B26] hover:bg-[#B7CBB8]/45'
              }`}
            >
              {labels.sectionPopular}
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab('new')}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                showcaseTab === 'new'
                  ? 'bg-[#153E38] text-white'
                  : 'bg-[#E9EFEA] text-[#0E2B26] hover:bg-[#B7CBB8]/45'
              }`}
            >
              {labels.sectionNew}
            </button>
            <button
              type="button"
              onClick={() => setShowcaseTab('bestsellers')}
              className={`px-4 py-2 text-xs font-medium transition-colors whitespace-nowrap ${
                showcaseTab === 'bestsellers'
                  ? 'bg-[#153E38] text-white'
                  : 'bg-[#E9EFEA] text-[#0E2B26] hover:bg-[#B7CBB8]/45'
              }`}
            >
              {labels.sectionBestsellers}
            </button>
          </div>
        </div>

        {showcaseProducts.length === 0 ? (
          <div className="mt-10 border border-[#153E38]/12 bg-white px-6 py-12 text-center">
            <p className="text-sm text-[#0E2B26]/75">{labels.noProductsFound}</p>
          </div>
        ) : (
          <div className="mt-6 grid grid-cols-2 gap-2.5 md:mt-10 md:gap-6 lg:grid-cols-4">
            {showcaseProducts.map((product) => (
              <ProductCard key={product.id} product={product} />
            ))}
          </div>
        )}

        <div className="mt-10 flex justify-center">
          <button
            type="button"
            onClick={() => navigate('/catalog')}
            className="inline-flex items-center gap-2 border border-[#153E38] px-7 py-3 text-sm font-medium text-[#153E38] transition-colors hover:bg-[#153E38] hover:text-white"
          >
            <span>{labels.viewAllCatalog}</span>
            <ArrowRight className="h-4 w-4" />
          </button>
        </div>
      </section>

      {/* 3. Directions & Brands Section */}
      <section className="bg-[#E9EFEA] py-16 lg:py-20">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="max-w-2xl">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#153E38]">
              {labels.sectionBrands}
            </p>
            <h2 className="mt-2 font-editorial text-3xl font-medium text-[#0E2B26] sm:text-4xl">
              {labels.sectionDirections}
            </h2>
          </div>

          <div className="mt-10 grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-3">
            {editorialDirections.map((cat, idx) => (
              <a
                key={cat.id}
                href={`/catalog/${cat.slug}`}
                onClick={(e) => {
                  e.preventDefault();
                  navigate(`/catalog/${cat.slug}`);
                }}
                className="group flex flex-col justify-between border border-[#153E38]/12 bg-white p-7 transition-colors hover:border-[#153E38]"
              >
                <div>
                  <span className="tabular-nums text-xs font-semibold text-[#153E38]/70">
                    0{idx + 1}.
                  </span>
                  <h3 className="mt-3 font-editorial text-2xl font-medium text-[#0E2B26] group-hover:text-[#153E38]">
                    {loc(cat.name, lang)}
                  </h3>
                  <p className="mt-2 text-sm leading-relaxed text-[#0E2B26]/70">
                    {loc(cat.description, lang)}
                  </p>
                </div>
                <div className="mt-6 inline-flex items-center gap-2 text-xs font-semibold uppercase tracking-wider text-[#153E38]">
                  <span>{labels.viewCategory}</span>
                  <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover:translate-x-1" />
                </div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* 4. LUXURY BEAUTY COLLECTION Spotlight */}
      <section className="bg-[#153E38] py-16 text-white lg:py-24">
        <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8">
          <div className="flex flex-col items-start justify-between gap-6 border-b border-[#D9C7A0]/25 pb-8 sm:flex-row sm:items-end">
            <div>
              <p className="text-xs font-semibold uppercase tracking-[0.25em] text-[#D9C7A0]">
                NOVANTÉ Exclusive
              </p>
              <h2 className="mt-2 font-editorial text-3xl font-medium tracking-wide text-white sm:text-5xl">
                {labels.sectionLuxuryTitle}
              </h2>
              <p className="mt-3 max-w-2xl text-sm text-[#B7CBB8] sm:text-base">
                {labels.sectionLuxurySubtitle}
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/luxury')}
              className="inline-flex items-center gap-2 border border-[#D9C7A0] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-[#D9C7A0] transition-colors hover:bg-[#D9C7A0] hover:text-[#0E2B26] whitespace-nowrap shrink-0"
            >
              <span>{labels.viewCategory}</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          {luxuryProducts.length > 0 && (
            <div className="mt-6 grid grid-cols-2 gap-2.5 md:mt-10 md:grid-cols-3 md:gap-6">
              {luxuryProducts.map((product) => (
                <ProductCard key={product.id} product={product} variant="luxury" />
              ))}
            </div>
          )}
        </div>
      </section>

      {/* 5. Stores & Instagram Band */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8 lg:py-20">
        <div className="grid grid-cols-1 gap-10 lg:grid-cols-2">
          {/* Stores Preview */}
          <div className="border border-[#153E38]/15 bg-white p-8">
            <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#153E38]">
              {tr(lang, { ru: "Бишкек · Кыргызстан", kg: "Бишкек · Кыргызстан", en: "Bishkek · Kyrgyzstan", ko: "비슈케크 · 키르기스스탄" })}
            </p>
            <h2 className="mt-2 font-editorial text-3xl font-medium text-[#0E2B26]">
              {labels.sectionStores}
            </h2>
            <div className="mt-6 space-y-5">
              {branches.map((branch) => (
                <div key={branch.id} className="border-t border-[#153E38]/10 pt-4">
                  <div className="flex items-start gap-4">
                    {branch.imageUrl ? (
                      <img
                        {...photoSources(branch.imageUrl, '80px')}
                        alt={loc(branch.name, lang)}
                        referrerPolicy="no-referrer"
                        className="h-16 w-20 shrink-0 object-cover bg-[#EEF2EF]"
                      />
                    ) : (
                      <div className="flex h-16 w-20 shrink-0 items-center justify-center bg-[#EEF2EF] text-[#153E38]/60">
                        <MapPin className="h-5 w-5" />
                      </div>
                    )}
                    <div className="min-w-0">
                      <p className="font-medium text-[#0E2B26]">{loc(branch.name, lang)}</p>
                      <p className="mt-1 text-sm text-[#0E2B26]/75">
                        {formatBranchPublicAddress(branch, lang)}
                      </p>
                      <p className="mt-1 text-xs text-[#153E38]">{loc(branch.hours, lang)}</p>
                    </div>
                  </div>
                </div>
              ))}
            </div>
            <div className="mt-6 border-t border-[#153E38]/10 pt-4">
              <p className="text-xs font-semibold uppercase tracking-wider text-[#153E38]">
                WhatsApp
              </p>
              <p className="mt-1 text-sm font-medium text-[#0E2B26]">
                {settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER}
              </p>
            </div>
            <div className="mt-6 flex flex-wrap items-center gap-3">
              <button
                type="button"
                onClick={() => navigate('/stores')}
                className="inline-flex items-center gap-2 bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                <span>{labels.buildRoute}</span>
                <ArrowRight className="h-4 w-4" />
              </button>
              <a
                href={
                  buildWhatsAppUrl(
                    settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER,
                    tr(lang, {
                      ru: 'Здравствуйте, NOVANTÉ Skincare! Помогите подобрать уход.',
                      kg: 'Саламатсызбы, NOVANTÉ Skincare! Косметика тандоого жардам бересизби?',
                      en: 'Hello, NOVANTÉ Skincare! Could you help me choose a skincare routine?',
                      ko: '안녕하세요, NOVANTÉ Skincare! 스킨케어 추천을 부탁드립니다.',
                    })
                  ) || 'https://wa.me/996777660601'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 border border-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] transition-colors hover:bg-[#B7CBB8]/25"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{labels.writeWhatsapp}</span>
              </a>
            </div>
          </div>

          {/* Instagram NOVANTÉ Preview (no fake posts!) */}
          <div className="flex flex-col justify-between border border-[#153E38]/12 bg-[#E4ECE6] p-8">
            <div>
              <div className="flex items-center justify-between gap-4">
                <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#153E38]">
                  {settings.instagramHandle}
                </p>
                <Instagram className="h-5 w-5 text-[#153E38]" />
              </div>
              <h2 className="mt-2 font-editorial text-3xl font-medium text-[#0E2B26]">
                {labels.sectionInstagram}
              </h2>

              {instagramPosts.length > 0 ? (
                <div className="mt-6 grid grid-cols-3 gap-3">
                  {instagramPosts.slice(0, 3).map((post) => (
                    <a
                      key={post.id}
                      href={post.permalink}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="group relative aspect-square overflow-hidden bg-white"
                    >
                      <img
                        src={post.mediaUrl}
                        alt={post.caption || 'NOVANTÉ Instagram'}
                        referrerPolicy="no-referrer"
                        className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                      />
                    </a>
                  ))}
                </div>
              ) : (
                <p className="mt-5 text-sm leading-relaxed text-[#0E2B26]/80">
                  {labels.instagramEmptyHint}
                </p>
              )}
            </div>

            <div className="mt-8 flex flex-wrap items-center gap-3">
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 bg-[#153E38] px-6 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
              >
                <Instagram className="h-4 w-4" />
                <span>{labels.followInstagram}</span>
              </a>
              <button
                type="button"
                onClick={() => navigate('/instagram')}
                className="border border-[#153E38]/35 px-5 py-3 text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-white"
              >
                {labels.openInstagramProfile}
              </button>
            </div>
          </div>
        </div>
      </section>
    </main>
  );
}
