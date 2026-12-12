import React, { useMemo, useState } from 'react';
import {
  ChevronDown,
  Copy,
  Heart,
  Instagram,
  Menu,
  MessageCircle,
  Search,
  ShoppingBag,
  X,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import {
  buildWhatsAppUrl,
  formatBranchPublicAddress,
  formatPriceKgs,
  OFFICIAL_WHATSAPP_NUMBER,
} from '../utils/commerce';
import { t, loc, tr, LANGUAGES } from '../utils/i18n';
import { useProductPage } from '../utils/productsApi';
import type { Language } from '../types/store';

export function Header() {
  const {
    lang,
    setLang,
    route,
    navigate,
    categories,
    cart,
    favorites,
    setIsCartOpen,
    setIsSearchOpen,
  } = useStore();
  const labels = t(lang);
  const [catalogDropdownOpen, setCatalogDropdownOpen] = useState(false);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const totalCartItems = useMemo(
    () => cart.reduce((sum, item) => sum + item.quantity, 0),
    [cart]
  );

  const go = (path: string) => {
    setCatalogDropdownOpen(false);
    setMobileMenuOpen(false);
    navigate(path);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-[#153E38]/12 bg-white/95 backdrop-blur-md">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-2 px-3 py-3 sm:gap-4 sm:px-6 lg:gap-8 lg:px-8 lg:py-3.5">
        {/* Zone 1: Brand Wordmark (single line, no clutter) */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            go('/');
          }}
          className="font-editorial text-xl font-semibold tracking-[0.12em] text-[#153E38] whitespace-nowrap shrink-0 sm:text-2xl sm:tracking-[0.14em]"
        >
          NOVANTÉ
        </a>

        {/* Zone 2: Concise single-line navigation links */}
        <nav
          aria-label={tr(lang, { ru: "Основная навигация", kg: "Негизги навигация", en: "Main navigation", ko: "주 메뉴" })}
          className="hidden lg:flex items-center gap-7 text-sm font-medium text-[#0E2B26]/80"
        >
          <a
            href="/"
            onClick={(e) => {
              e.preventDefault();
              go('/');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#153E38] ${
              route === '/' ? 'text-[#153E38] underline underline-offset-8' : ''
            }`}
          >
            {labels.navHome}
          </a>

          <div
            className="relative"
            onMouseEnter={() => setCatalogDropdownOpen(true)}
            onMouseLeave={() => setCatalogDropdownOpen(false)}
          >
            <button
              type="button"
              aria-expanded={catalogDropdownOpen}
              onClick={() => {
                if (route.startsWith('/catalog')) {
                  setCatalogDropdownOpen((v) => !v);
                } else {
                  go('/catalog');
                }
              }}
              className={`flex items-center gap-1 whitespace-nowrap shrink-0 transition-colors hover:text-[#153E38] ${
                route.startsWith('/catalog') ? 'text-[#153E38] underline underline-offset-8' : ''
              }`}
            >
              <span>{labels.navCatalog}</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>

            {catalogDropdownOpen && (
              <div className="absolute left-0 top-full w-[540px] pt-2">
                <div className="grid grid-cols-2 gap-1 border border-[#153E38]/15 bg-white p-4 shadow-xl">
                  {categories.map((cat) => (
                    <a
                      key={cat.id}
                      href={`/catalog/${cat.slug}`}
                      onClick={(e) => {
                        e.preventDefault();
                        go(`/catalog/${cat.slug}`);
                      }}
                      className="px-3 py-2 text-sm text-[#0E2B26] transition-colors hover:bg-[#B7CBB8]/25 hover:text-[#153E38]"
                    >
                      {loc(cat.name, lang)}
                    </a>
                  ))}
                  <a
                    href="/catalog"
                    onClick={(e) => {
                      e.preventDefault();
                      go('/catalog');
                    }}
                    className="col-span-2 mt-2 border-t border-[#153E38]/10 pt-2.5 text-center text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:underline"
                  >
                    {labels.viewAllCatalog}
                  </a>
                </div>
              </div>
            )}
          </div>

          <a
            href="/luxury"
            onClick={(e) => {
              e.preventDefault();
              go('/luxury');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#153E38] ${
              route === '/luxury' ? 'text-[#153E38] underline underline-offset-8' : ''
            }`}
          >
            {labels.navLuxury}
          </a>

          <a
            href="/stores"
            onClick={(e) => {
              e.preventDefault();
              go('/stores');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#153E38] ${
              route === '/stores' ? 'text-[#153E38] underline underline-offset-8' : ''
            }`}
          >
            {labels.navStores}
          </a>

          <a
            href="/instagram"
            onClick={(e) => {
              e.preventDefault();
              go('/instagram');
            }}
            className={`whitespace-nowrap shrink-0 transition-colors hover:text-[#153E38] ${
              route === '/instagram' ? 'text-[#153E38] underline underline-offset-8' : ''
            }`}
          >
            {labels.navInstagram}
          </a>
        </nav>

        {/* Zone 3: Utility cluster (Language RU/KG/EN/KO, Search, Favorites, Cart) */}
        <div className="flex items-center gap-1 sm:gap-2 shrink-0">
          {/* Narrow screens: a compact select keeps the header from overflowing */}
          <select
            value={lang}
            onChange={(e) => setLang(e.target.value as Language)}
            aria-label={tr(lang, { ru: 'Выбор языка', kg: 'Тилди тандоо', en: 'Language', ko: '언어 선택' })}
            className="border border-[#153E38]/20 bg-transparent px-1.5 py-1.5 text-[11px] font-semibold text-[#0E2B26] sm:hidden"
          >
            {LANGUAGES.map((l) => (
              <option key={l.code} value={l.code}>
                {l.label}
              </option>
            ))}
          </select>
          <div
            role="group"
            aria-label={tr(lang, { ru: 'Выбор языка', kg: 'Тилди тандоо', en: 'Language', ko: '언어 선택' })}
            className="hidden items-center border border-[#153E38]/20 text-xs font-semibold sm:flex"
          >
            {LANGUAGES.map((l) => (
              <button
                key={l.code}
                type="button"
                onClick={() => setLang(l.code)}
                aria-pressed={lang === l.code}
                className={`px-2.5 py-1.5 transition-colors whitespace-nowrap ${
                  lang === l.code
                    ? 'bg-[#153E38] text-white'
                    : 'text-[#0E2B26] hover:bg-[#B7CBB8]/25'
                }`}
              >
                {l.label}
              </button>
            ))}
          </div>

          <button
            type="button"
            onClick={() => setIsSearchOpen(true)}
            aria-label={labels.searchPlaceholder}
            className="flex h-9 w-9 items-center justify-center text-[#0E2B26] transition-colors hover:bg-[#B7CBB8]/25 sm:h-10 sm:w-10"
          >
            <Search className="h-4 w-4" />
          </button>

          <button
            type="button"
            onClick={() => go('/favorites')}
            aria-label={`${labels.navFavorites} (${favorites.length})`}
            className="relative flex h-9 w-9 items-center justify-center text-[#0E2B26] transition-colors hover:bg-[#B7CBB8]/25 sm:h-10 sm:w-10"
          >
            <Heart className="h-4 w-4" />
            {favorites.length > 0 && (
              <span className="tabular-nums absolute top-1 right-1 flex h-4 min-w-4 items-center justify-center rounded-full bg-[#D9C7A0] px-1 text-[10px] font-bold text-[#0E2B26] sm:top-1.5 sm:right-1.5">
                {favorites.length}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => setIsCartOpen(true)}
            aria-label={`${labels.cartTitle} (${totalCartItems})`}
            className="relative flex h-9 items-center gap-1.5 bg-[#153E38] px-2.5 text-xs font-medium text-white transition-colors hover:bg-[#10312C] whitespace-nowrap shrink-0 sm:h-10 sm:gap-2 sm:px-3.5"
          >
            <ShoppingBag className="h-4 w-4" />
            <span className="tabular-nums">{totalCartItems}</span>
          </button>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label={tr(lang, { ru: "Открыть меню", kg: "Менюну ачуу", en: "Open menu", ko: "메뉴 열기" })}
            className="flex h-9 w-9 items-center justify-center text-[#0E2B26] sm:h-10 sm:w-10 lg:hidden"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Navigation Drawer */}
      {mobileMenuOpen && (
        <div className="border-t border-[#153E38]/10 bg-white px-4 py-5 lg:hidden">
          <div className="flex flex-col gap-3 text-sm font-medium">
            <button type="button" onClick={() => go('/')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navHome}
            </button>
            <button type="button" onClick={() => go('/catalog')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navCatalog}
            </button>
            <button type="button" onClick={() => go('/catalog/korean-cosmetics')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navKorean}
            </button>
            <button type="button" onClick={() => go('/catalog/korean-vitamins')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navVitamins}
            </button>
            <button type="button" onClick={() => go('/catalog/face-masks')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navMasks}
            </button>
            <button type="button" onClick={() => go('/luxury')} className="py-1.5 text-left font-semibold text-[#153E38]">
              {labels.navLuxury}
            </button>
            <button type="button" onClick={() => go('/stores')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navStores}
            </button>
            <button type="button" onClick={() => go('/instagram')} className="py-1.5 text-left text-[#0E2B26]">
              {labels.navInstagram}
            </button>
            <button type="button" onClick={() => go('/admin')} className="border-t border-[#153E38]/10 pt-3 text-left text-xs text-[#153E38]">
              {labels.navAdmin}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}

const LEGAL_LINKS = [
  {
    path: '/legal/offer',
    title: { ru: 'Публичная оферта', kg: 'Коомдук оферта', en: 'Public offer', ko: '공개 청약' },
  },
  {
    path: '/legal/privacy',
    title: {
      ru: 'Политика конфиденциальности',
      kg: 'Купуялык саясаты',
      en: 'Privacy policy',
      ko: '개인정보 처리방침',
    },
  },
  {
    path: '/legal/returns',
    title: {
      ru: 'Условия возврата и доставки',
      kg: 'Кайтаруу жана жеткирүү шарттары',
      en: 'Returns and delivery',
      ko: '반품 및 배송 조건',
    },
  },
];

export function Footer() {
  const { lang, navigate, categories, branches, settings } = useStore();
  const labels = t(lang);

  return (
    <footer className="bg-[#153E38] text-white">
      <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-12 md:grid-cols-2 lg:grid-cols-4">
          <div>
            <p className="font-editorial text-2xl font-semibold tracking-[0.14em] text-[#D9C7A0]">
              NOVANTÉ
            </p>
            <p className="mt-3 text-sm text-[#B7CBB8]">{labels.brandTagline}</p>
            <p className="mt-4 text-xs leading-relaxed text-white/70">
              {tr(lang, {
                ru: 'Бутик профессиональной и корейской косметики, витаминов и осознанного ухода за кожей в Бишкеке.',
                kg: 'Бишкектеги профессионалдык жана корей косметикасынын, витаминдердин жана премиум кам көрүү каражаттарынын дүкөнү.',
                en: 'A Bishkek boutique of professional and Korean cosmetics, vitamins and mindful skincare.',
                ko: '비슈케크의 전문 화장품·한국 화장품·비타민 및 스킨케어 부티크.',
              })}
            </p>
            <div className="mt-5 flex flex-wrap items-center gap-4">
              <a
                href={settings.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-medium text-[#D9C7A0] hover:underline"
              >
                <Instagram className="h-4 w-4" />
                <span>{settings.instagramHandle}</span>
              </a>
              <a
                href={
                  buildWhatsAppUrl(
                    settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER,
                    tr(lang, {
                      ru: 'Здравствуйте, NOVANTÉ Skincare! Нужна консультация.',
                      kg: 'Саламатсызбы, NOVANTÉ Skincare! Кеңеш алгым келет.',
                      en: "Hello, NOVANTÉ Skincare! I'd like a consultation.",
                      ko: '안녕하세요, NOVANTÉ Skincare! 상담을 받고 싶습니다.',
                    })
                  ) || 'https://wa.me/996777660601'
                }
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 text-xs font-medium text-[#B7CBB8] hover:text-[#D9C7A0] hover:underline"
              >
                <MessageCircle className="h-4 w-4" />
                <span>{settings.whatsappNumber || OFFICIAL_WHATSAPP_NUMBER}</span>
              </a>
            </div>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-[#D9C7A0]">
              {labels.navCatalog}
            </h4>
            <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-white/80">
              {categories.slice(0, 6).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/catalog/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/catalog/${cat.slug}`);
                    }}
                    className="hover:text-[#D9C7A0]"
                  >
                    {loc(cat.name, lang)}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-[#D9C7A0]">
              {labels.sectionDirections}
            </h4>
            <ul className="mt-4 grid grid-cols-1 gap-2 text-sm text-white/80">
              {categories.slice(6, 12).map((cat) => (
                <li key={cat.id}>
                  <a
                    href={`/catalog/${cat.slug}`}
                    onClick={(e) => {
                      e.preventDefault();
                      navigate(`/catalog/${cat.slug}`);
                    }}
                    className="hover:text-[#D9C7A0]"
                  >
                    {loc(cat.name, lang)}
                  </a>
                </li>
              ))}
            </ul>
          </div>

          <div>
            <h4 className="text-xs font-semibold uppercase tracking-widest text-[#D9C7A0]">
              {labels.navStores}
            </h4>
            <div className="mt-4 space-y-4 text-sm text-white/80">
              {branches.map((branch) => (
                <div key={branch.id}>
                  <p className="font-medium text-white">{loc(branch.name, lang)}</p>
                  <p className="text-xs text-white/70">{formatBranchPublicAddress(branch, lang)}</p>
                  <p className="text-xs text-[#B7CBB8]">{loc(branch.hours, lang)}</p>
                </div>
              ))}
              <a
                href="/admin"
                onClick={(e) => {
                  e.preventDefault();
                  navigate('/admin');
                }}
                className="inline-block pt-2 text-xs text-white/55 hover:text-[#D9C7A0]"
              >
                {labels.navAdmin}
              </a>
            </div>
          </div>
        </div>

        <div className="mt-12 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-8 text-xs text-white/60 sm:flex-row sm:items-center">
          <p>© {new Date().getFullYear()} NOVANTÉ Skincare. {labels.allRightsReserved}</p>
          <div className="flex items-center gap-6">
            <a
              href="/stores"
              onClick={(e) => {
                e.preventDefault();
                navigate('/stores');
              }}
              className="hover:text-white"
            >
              {labels.navStores}
            </a>
            <a
              href="/luxury"
              onClick={(e) => {
                e.preventDefault();
                navigate('/luxury');
              }}
              className="hover:text-white"
            >
              {labels.navLuxury}
            </a>
          </div>
        </div>

        <nav
          aria-label={tr(lang, { ru: 'Документы', kg: 'Документтер', en: 'Legal', ko: '법적 고지' })}
          className="mt-6 flex flex-wrap gap-x-6 gap-y-2 text-xs text-white/60"
        >
          {LEGAL_LINKS.map(({ path, title }) => (
            <a
              key={path}
              href={path}
              onClick={(e) => {
                e.preventDefault();
                navigate(path);
              }}
              className="hover:text-white hover:underline"
            >
              {tr(lang, title)}
            </a>
          ))}
        </nav>
      </div>
    </footer>
  );
}

export function SearchModal() {
  const { isSearchOpen } = useStore();
  return isSearchOpen ? <SearchDialog /> : null;
}

function SearchDialog() {
  const { lang, setIsSearchOpen, rememberProducts, navigate } = useStore();
  const labels = t(lang);
  const [query, setQuery] = useState('');

  // Server-side full-text search (debounced), first 6 matches.
  const { data, loading } = useProductPage(
    query.trim() ? { q: query.trim(), pageSize: 6 } : null,
    rememberProducts
  );
  const matches = query.trim() ? data?.items || [] : [];

  return (
    <div
      className="fixed inset-0 z-50 flex items-start justify-center bg-[#0E2B26]/60 p-4 pt-20 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={tr(lang, { ru: "Поиск по каталогу", kg: "Каталогдон издөө", en: "Search the catalog", ko: "카탈로그 검색" })}
    >
      <div className="max-h-[calc(100dvh-6rem)] w-full max-w-2xl overflow-y-auto bg-white p-6 shadow-2xl">
        <div className="flex items-center justify-between gap-4 border-b border-[#153E38]/15 pb-3">
          <div className="flex flex-1 items-center gap-3">
            <Search className="h-5 w-5 text-[#153E38]" />
            <input
              type="search"
              autoFocus
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && query.trim()) {
                  setIsSearchOpen(false);
                  navigate(`/catalog?q=${encodeURIComponent(query.trim())}`);
                }
              }}
              placeholder={labels.searchPlaceholder}
              className="w-full text-base text-[#0E2B26] placeholder:text-[#0E2B26]/45 focus:outline-none"
            />
          </div>
          <button
            type="button"
            onClick={() => setIsSearchOpen(false)}
            aria-label={tr(lang, { ru: "Закрыть поиск", kg: "Издөөнү жабуу", en: "Close search", ko: "검색 닫기" })}
            className="p-2 text-[#0E2B26]/70 hover:text-[#0E2B26]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {query.trim() && (
          <div className="mt-4 divide-y divide-[#153E38]/10">
            {matches.length === 0 ? (
              <p className="py-6 text-center text-sm text-[#0E2B26]/65">
                {loading || !data ? '…' : labels.noProductsFound}
              </p>
            ) : (
              matches.map((p) => (
                <button
                  key={p.id}
                  type="button"
                  onClick={() => {
                    setIsSearchOpen(false);
                    navigate(`/product/${p.slug}`);
                  }}
                  className="flex w-full items-center justify-between gap-4 py-3 text-left hover:bg-[#B7CBB8]/15 px-2"
                >
                  <div>
                    <p className="text-xs font-semibold uppercase text-[#153E38]">{p.brandName}</p>
                    <p className="text-sm font-medium text-[#0E2B26]">{loc(p.name, lang)}</p>
                  </div>
                  <span className="tabular-nums text-sm font-semibold text-[#153E38]">
                    {formatPriceKgs(p.priceKgs, lang)}
                  </span>
                </button>
              ))
            )}
            {data && data.total > matches.length && (
              <button
                type="button"
                onClick={() => {
                  setIsSearchOpen(false);
                  navigate(`/catalog?q=${encodeURIComponent(query.trim())}`);
                }}
                className="w-full px-2 py-3 text-center text-xs font-semibold uppercase tracking-wider text-[#153E38] hover:bg-[#B7CBB8]/15"
              >
                {tr(lang, {
                  ru: `Все результаты (${data.total})`,
                  kg: `Бардык натыйжалар (${data.total})`,
                  en: `All results (${data.total})`,
                  ko: `전체 결과 (${data.total})`,
                })}
              </button>
            )}
          </div>
        )}
      </div>
    </div>
  );
}

export function WhatsAppPreviewModal() {
  const { lang, whatsappFallback, setWhatsappFallback, navigate } = useStore();
  const [copied, setCopied] = useState(false);

  if (!whatsappFallback) return null;

  const handleCopy = async () => {
    try {
      await navigator.clipboard.writeText(whatsappFallback.message);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch {
      setCopied(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-[#0E2B26]/60 p-4 backdrop-blur-sm"
      role="dialog"
      aria-modal="true"
      aria-label={tr(lang, { ru: "Оформление через WhatsApp", kg: "WhatsApp аркылуу буйрутма", en: "Order via WhatsApp", ko: "WhatsApp 주문" })}
    >
      <div className="w-full max-w-lg bg-white p-6 shadow-2xl">
        <div className="flex items-start justify-between gap-4">
          <h3 className="font-editorial text-2xl font-semibold text-[#0E2B26]">
            {tr(lang, {
              ru: 'Сообщение для заказа в WhatsApp',
              kg: 'WhatsApp буйрутма билдирүүсү',
              en: 'WhatsApp order message',
              ko: 'WhatsApp 주문 메시지',
            })}
          </h3>
          <button
            type="button"
            onClick={() => setWhatsappFallback(null)}
            aria-label={tr(lang, { ru: "Закрыть", kg: "Жабуу", en: "Close", ko: "닫기" })}
            className="p-1 text-[#0E2B26]/60 hover:text-[#0E2B26]"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        <p className="mt-2 text-xs leading-relaxed text-[#0E2B26]/70">
          {tr(lang, {
            ru: 'Номер WhatsApp магазина ещё не указан в настройках. Вы можете скопировать готовый текст заказа или задать реальный номер в админ-панели.',
            kg: 'Дүкөндүн WhatsApp номери админ-панелде көрсөтүлө элек. Текстти көчүрүп алыңыз же админ-панелден номерди кошуңуз.',
            en: "The store's WhatsApp number isn't set yet. You can copy the ready order text or set the number in the admin panel.",
            ko: '매장 WhatsApp 번호가 아직 설정되지 않았습니다. 주문 내용을 복사하거나 관리자 페이지에서 번호를 등록해 주세요.',
          })}
        </p>

        <pre className="mt-4 max-h-60 overflow-y-auto whitespace-pre-wrap bg-[#EEF2EF] p-4 font-sans text-xs leading-relaxed text-[#0E2B26]">
          {whatsappFallback.message}
        </pre>

        <div className="mt-5 flex flex-wrap items-center justify-between gap-3">
          <button
            type="button"
            onClick={() => void handleCopy()}
            className="inline-flex items-center gap-2 bg-[#153E38] px-4 py-2.5 text-xs font-medium text-white hover:bg-[#10312C]"
          >
            <Copy className="h-4 w-4" />
            <span>
              {copied
                ? tr(lang, { ru: 'Скопировано', kg: 'Көчүрүлдү', en: 'Copied', ko: '복사됨' })
                : tr(lang, { ru: 'Скопировать текст', kg: 'Текстти көчүрүү', en: 'Copy text', ko: '텍스트 복사' })}
            </span>
          </button>

          <button
            type="button"
            onClick={() => {
              setWhatsappFallback(null);
              navigate('/admin');
            }}
            className="text-xs font-medium text-[#153E38] underline underline-offset-4"
          >
            {tr(lang, {
              ru: 'Указать номер в админ-панели',
              kg: 'Админ-панелде номер кошуу',
              en: 'Set the number in the admin panel',
              ko: '관리자 페이지에서 번호 등록',
            })}
          </button>
        </div>
      </div>
    </div>
  );
}
