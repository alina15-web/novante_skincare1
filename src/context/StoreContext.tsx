import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import type {
  Banner,
  Brand,
  CartItem,
  Category,
  InstagramPost,
  Language,
  Product,
  PromoCode,
  Review,
  SiteSettings,
  StoreBootstrapPayload,
  StoreBranch,
} from '../types/store';
import { buildWhatsAppOrderMessage, buildWhatsAppUrl } from '../utils/commerce';
import { isLanguage, LANGUAGES, loc } from '../utils/i18n';

interface WhatsAppFallbackState {
  message: string;
}

interface StoreContextValue {
  lang: Language;
  setLang: (lang: Language) => void;
  route: string;
  navigate: (path: string) => void;
  loading: boolean;
  error: string | null;
  refreshStore: () => Promise<void>;
  brands: Brand[];
  categories: Category[];
  products: Product[];
  branches: StoreBranch[];
  banners: Banner[];
  reviews: Review[];
  instagramPosts: InstagramPost[];
  instagramGraphConnected: boolean;
  promoCodes: PromoCode[];
  settings: SiteSettings;
  cart: CartItem[];
  addToCart: (productId: string, quantity?: number) => void;
  updateCartQty: (productId: string, quantity: number) => void;
  removeFromCart: (productId: string) => void;
  clearCart: () => void;
  favorites: string[];
  toggleFavorite: (productId: string) => void;
  isCartOpen: boolean;
  setIsCartOpen: (open: boolean) => void;
  isAiOpen: boolean;
  setIsAiOpen: (open: boolean) => void;
  isSearchOpen: boolean;
  setIsSearchOpen: (open: boolean) => void;
  adminToken: string | null;
  setAdminToken: (token: string | null) => void;
  gmpQuotaExceeded: boolean;
  whatsappFallback: WhatsAppFallbackState | null;
  setWhatsappFallback: (val: WhatsAppFallbackState | null) => void;
  triggerWhatsAppProductOrder: (product: Product) => void;
  triggerWhatsAppMessage: (message: string) => void;
}

const DEFAULT_SETTINGS: SiteSettings = {
  whatsappNumber: '+996777660601',
  instagramHandle: '@novante.skincare',
  instagramUrl: 'https://www.instagram.com/novante.skincare/',
  freeDeliveryThresholdKgs: 5000,
  deliveryFeeKgs: 250,
};

const StoreContext = createContext<StoreContextValue | null>(null);

export function StoreProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Language>(() => {
    const saved = localStorage.getItem('novante_lang');
    return isLanguage(saved) ? saved : 'ru';
  });

  useEffect(() => {
    document.documentElement.lang = LANGUAGES.find((l) => l.code === lang)?.htmlLang || 'ru';
  }, [lang]);

  const [route, setRoute] = useState<string>(() => window.location.pathname || '/');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [brands, setBrands] = useState<Brand[]>([]);
  const [categories, setCategories] = useState<Category[]>([]);
  const [products, setProducts] = useState<Product[]>([]);
  const [branches, setBranches] = useState<StoreBranch[]>([]);
  const [banners, setBanners] = useState<Banner[]>([]);
  const [reviews, setReviews] = useState<Review[]>([]);
  const [instagramPosts, setInstagramPosts] = useState<InstagramPost[]>([]);
  const [instagramGraphConnected, setInstagramGraphConnected] = useState(false);
  const [promoCodes, setPromoCodes] = useState<PromoCode[]>([]);
  const [settings, setSettings] = useState<SiteSettings>(DEFAULT_SETTINGS);

  const [cart, setCart] = useState<CartItem[]>(() => {
    try {
      const raw = localStorage.getItem('novante_cart');
      return raw ? (JSON.parse(raw) as CartItem[]) : [];
    } catch {
      return [];
    }
  });

  const [favorites, setFavorites] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('novante_favorites');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const [isCartOpen, setIsCartOpen] = useState(false);
  const [isAiOpen, setIsAiOpen] = useState(false);
  const [isSearchOpen, setIsSearchOpen] = useState(false);
  const [adminToken, setAdminToken] = useState<string | null>(null);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [whatsappFallback, setWhatsappFallback] = useState<WhatsAppFallbackState | null>(null);

  const setLang = useCallback((nextLang: Language) => {
    setLangState(nextLang);
    localStorage.setItem('novante_lang', nextLang);
  }, []);

  const navigate = useCallback((path: string) => {
    if (path !== window.location.pathname) {
      window.history.pushState({}, '', path);
    }
    setRoute(path);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  }, []);

  useEffect(() => {
    const onPopState = () => setRoute(window.location.pathname || '/');
    const onQuota = () => setGmpQuotaExceeded(true);
    window.addEventListener('popstate', onPopState);
    window.addEventListener('gmp-quota-exceeded', onQuota);
    return () => {
      window.removeEventListener('popstate', onPopState);
      window.removeEventListener('gmp-quota-exceeded', onQuota);
    };
  }, []);

  useEffect(() => {
    localStorage.setItem('novante_cart', JSON.stringify(cart));
  }, [cart]);

  useEffect(() => {
    localStorage.setItem('novante_favorites', JSON.stringify(favorites));
  }, [favorites]);

  const refreshStore = useCallback(async () => {
    try {
      setLoading(true);
      setError(null);
      const res = await fetch('/api/bootstrap');
      if (!res.ok) throw new Error('Не удалось загрузить каталог магазина.');
      const data = (await res.json()) as StoreBootstrapPayload;
      setBrands(data.brands);
      setCategories(data.categories);
      setProducts(data.products);
      setBranches(data.branches);
      setBanners(data.banners);
      setReviews(data.reviews);
      setInstagramPosts(data.instagramPosts);
      setInstagramGraphConnected(data.instagramGraphConnected);
      setPromoCodes(data.promoCodes);
      setSettings(data.settings);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Ошибка загрузки данных.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refreshStore();
  }, [refreshStore]);

  const addToCart = useCallback((productId: string, quantity = 1) => {
    setCart((prev) => {
      const existing = prev.find((i) => i.productId === productId);
      if (existing) {
        return prev.map((i) =>
          i.productId === productId ? { ...i, quantity: i.quantity + quantity } : i
        );
      }
      return [...prev, { productId, quantity }];
    });
    setIsCartOpen(true);
  }, []);

  const updateCartQty = useCallback((productId: string, quantity: number) => {
    if (quantity <= 0) {
      setCart((prev) => prev.filter((i) => i.productId !== productId));
      return;
    }
    setCart((prev) =>
      prev.map((i) => (i.productId === productId ? { ...i, quantity } : i))
    );
  }, []);

  const removeFromCart = useCallback((productId: string) => {
    setCart((prev) => prev.filter((i) => i.productId !== productId));
  }, []);

  const clearCart = useCallback(() => {
    setCart([]);
  }, []);

  const toggleFavorite = useCallback((productId: string) => {
    setFavorites((prev) =>
      prev.includes(productId)
        ? prev.filter((id) => id !== productId)
        : [...prev, productId]
    );
  }, []);

  const triggerWhatsAppMessage = useCallback(
    (message: string) => {
      const waUrl = buildWhatsAppUrl(settings.whatsappNumber, message);
      if (waUrl) {
        const link = document.createElement('a');
        link.href = waUrl;
        link.target = '_blank';
        link.rel = 'noopener noreferrer';
        document.body.appendChild(link);
        link.click();
        link.remove();
      } else {
        setWhatsappFallback({ message });
      }
    },
    [settings.whatsappNumber]
  );

  const triggerWhatsAppProductOrder = useCallback(
    (product: Product) => {
      const message = buildWhatsAppOrderMessage({
        lang,
        items: [
          {
            name: loc(product.name, lang),
            brand: product.brandName,
            quantity: 1,
            priceKgs: product.priceKgs,
          },
        ],
        subtotalKgs: product.priceKgs,
        totalKgs: product.priceKgs,
      });
      triggerWhatsAppMessage(message);
    },
    [lang, triggerWhatsAppMessage]
  );

  return (
    <StoreContext.Provider
      value={{
        lang,
        setLang,
        route,
        navigate,
        loading,
        error,
        refreshStore,
        brands,
        categories,
        products,
        branches,
        banners,
        reviews,
        instagramPosts,
        instagramGraphConnected,
        promoCodes,
        settings,
        cart,
        addToCart,
        updateCartQty,
        removeFromCart,
        clearCart,
        favorites,
        toggleFavorite,
        isCartOpen,
        setIsCartOpen,
        isAiOpen,
        setIsAiOpen,
        isSearchOpen,
        setIsSearchOpen,
        adminToken,
        setAdminToken,
        gmpQuotaExceeded,
        whatsappFallback,
        setWhatsappFallback,
        triggerWhatsAppProductOrder,
        triggerWhatsAppMessage,
      }}
    >
      {children}
    </StoreContext.Provider>
  );
}

export function useStore(): StoreContextValue {
  const ctx = useContext(StoreContext);
  if (!ctx) throw new Error('useStore must be used inside StoreProvider');
  return ctx;
}
