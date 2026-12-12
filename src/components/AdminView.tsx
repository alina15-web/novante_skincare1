import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  Check,
  Eye,
  EyeOff,
  ImagePlus,
  Lock,
  LogOut,
  Plus,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type {
  Banner,
  Brand,
  Category,
  InstagramPost,
  Order,
  OrderStatus,
  Product,
  PromoCode,
  Review,
  SiteSettings,
  StoreBranch,
} from '../types/store';
import { formatPriceKgs } from '../utils/commerce';
import { catalogQueryString, type ProductPage } from '../utils/productsApi';
import { Pagination } from './CatalogView';
import { ProductImportPanel } from './ProductImportPanel';
import {
  DEFAULT_ANNOUNCEMENT_ITEMS,
  MAX_ANNOUNCEMENT_ITEMS,
  MAX_ANNOUNCEMENT_LENGTH,
  announcementOf,
  cleanAnnouncementItems,
} from '../utils/announcement';

interface AdminDashboardData {
  brands: Brand[];
  categories: Category[];
  productStats: { total: number; published: number; lowStock: number; samples: number };
  branches: StoreBranch[];
  banners: Banner[];
  instagramPosts: InstagramPost[];
  instagramGraphConnected: boolean;
  reviews: Review[];
  promoCodes: PromoCode[];
  orders: Order[];
  settings: SiteSettings;
  telegramConfigured?: boolean;
  analytics: {
    totalRevenueKgs: number;
    ordersCount: number;
    averageCheckKgs: number;
    lowStockCount: number;
  };
}

type AdminTab =
  | 'overview'
  | 'products'
  | 'orders'
  | 'taxonomy'
  | 'branches'
  | 'banners'
  | 'social'
  | 'settings';

export function AdminView() {
  const { lang, adminToken, setAdminToken, refreshStore } = useStore();
  const isKg = lang === 'kg';
  const [authStatus, setAuthStatus] = useState<{
    configured: boolean;
    mode: 'env' | 'claimed' | 'unclaimed';
  } | null>(null);
  const [password, setPassword] = useState('');
  const [authError, setAuthError] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(false);

  const [tab, setTab] = useState<AdminTab>('products');
  const [dashboard, setDashboard] = useState<AdminDashboardData | null>(null);
  const [actionNotice, setActionNotice] = useState<string | null>(null);
  const [actionError, setActionError] = useState<string | null>(null);

  const productFormRef = useRef<HTMLFormElement | null>(null);

  // Product editor state
  const [editingProductId, setEditingProductId] = useState<string | null>(null);
  const [prodNameRu, setProdNameRu] = useState('');
  const [prodNameKg, setProdNameKg] = useState('');
  const [prodSku, setProdSku] = useState('');
  const [prodBrand, setProdBrand] = useState('veranum');
  const [prodPrice, setProdPrice] = useState('');
  const [prodStock, setProdStock] = useState('10');
  const [prodVolume, setProdVolume] = useState('');
  const [prodImageUrl, setProdImageUrl] = useState('');
  const [prodDescRu, setProdDescRu] = useState('');
  const [prodHowToRu, setProdHowToRu] = useState('');
  const [prodIngredients, setProdIngredients] = useState('');
  const [prodCategories, setProdCategories] = useState<string[]>(['korean-cosmetics', 'face-care']);
  const [prodLuxury, setProdLuxury] = useState(false);
  const [prodBestseller, setProdBestseller] = useState(false);
  const [prodNew, setProdNew] = useState(true);
  const [prodPublished, setProdPublished] = useState(true);
  const [uploadingImage, setUploadingImage] = useState(false);
  const [dragOver, setDragOver] = useState(false);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);
  const [confirmClearSamples, setConfirmClearSamples] = useState(false);

  // Category / Brand forms
  const [newCatRu, setNewCatRu] = useState('');
  const [newCatKg, setNewCatKg] = useState('');
  const [newBrandName, setNewBrandName] = useState('');

  // Instagram & Banner forms
  const [igMediaUrl, setIgMediaUrl] = useState('');
  const [igPermalink, setIgPermalink] = useState('https://www.instagram.com/novante.skincare/');
  const [igCaption, setIgCaption] = useState('');
  const [igType, setIgType] = useState<'IMAGE' | 'REELS' | 'CAROUSEL'>('IMAGE');

  const [bannerTitleRu, setBannerTitleRu] = useState('');
  const [bannerSubtitleRu, setBannerSubtitleRu] = useState('');
  const [bannerImageUrl, setBannerImageUrl] = useState('/src/assets/images/hero_novante_editorial_1796293317515.jpg');

  // Promo & Settings forms
  const [promoCode, setPromoCode] = useState('');
  const [promoPercent, setPromoPercent] = useState('10');
  const [promoMinOrder, setPromoMinOrder] = useState('2000');

  const [whatsappInput, setWhatsappInput] = useState('');
  const [deliveryFeeInput, setDeliveryFeeInput] = useState('250');
  const [freeThresholdInput, setFreeThresholdInput] = useState('5000');
  const [newAdminPassword, setNewAdminPassword] = useState('');
  // Announcement bar (one message per line)
  const [annEnabled, setAnnEnabled] = useState(true);
  const [annText, setAnnText] = useState('');
  const [annSaving, setAnnSaving] = useState(false);

  const handleSaveAnnouncement = async () => {
    if (!adminToken) return;
    const items = cleanAnnouncementItems(annText.split('\n'));
    if (annEnabled && items.length === 0) {
      setActionError('Добавьте хотя бы одну строку или выключите бегущую строку.');
      return;
    }
    setAnnSaving(true);
    try {
      const res = await fetch('/api/admin/settings', {
        method: 'PUT',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${adminToken}` },
        body: JSON.stringify({ announcementEnabled: annEnabled, announcementItems: items }),
      });
      if (!res.ok) throw new Error('Не удалось сохранить бегущую строку.');
      await loadDashboard();
      await refreshStore();
      notify('Бегущая строка сохранена.');
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка сохранения.');
    } finally {
      setAnnSaving(false);
    }
  };

  const notify = (msg: string) => {
    setActionError(null);
    setActionNotice(msg);
    setTimeout(() => setActionNotice(null), 3500);
  };

  useEffect(() => {
    fetch('/api/admin/auth-status')
      .then((r) => r.json())
      .then((d) => setAuthStatus(d))
      .catch(() => setAuthStatus({ configured: false, mode: 'unclaimed' }));
  }, []);

  // Products: one page at a time (the catalog can hold tens of thousands of items).
  const [productList, setProductList] = useState<ProductPage | null>(null);
  const [productSearch, setProductSearch] = useState('');
  const [productPage, setProductPage] = useState(1);
  const [productFilter, setProductFilter] = useState<'all' | 'lowStock' | 'samples'>('all');

  const loadProducts = useCallback(async () => {
    if (!adminToken) return;
    const qs = catalogQueryString({
      q: productSearch.trim() || undefined,
      page: productPage,
      pageSize: 30,
      sort: 'newest',
      lowStock: productFilter === 'lowStock',
      sample: productFilter === 'samples' ? 'yes' : undefined,
    });
    const res = await fetch(`/api/admin/products?${qs}`, {
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) setProductList((await res.json()) as ProductPage);
  }, [adminToken, productSearch, productPage, productFilter]);

  useEffect(() => {
    const timer = setTimeout(() => void loadProducts(), productSearch ? 300 : 0);
    return () => clearTimeout(timer);
  }, [loadProducts, productSearch]);

  useEffect(() => {
    setProductPage(1);
  }, [productSearch, productFilter]);

  const loadProductsRef = useRef(loadProducts);
  loadProductsRef.current = loadProducts;

  const loadDashboard = useCallback(async () => {
    if (!adminToken) return;
    void loadProductsRef.current();
    try {
      const res = await fetch('/api/admin/dashboard', {
        headers: { Authorization: `Bearer ${adminToken}` },
      });
      if (res.status === 401) {
        setAdminToken(null);
        return;
      }
      if (!res.ok) throw new Error('Не удалось загрузить панель администратора.');
      const data = (await res.json()) as AdminDashboardData;
      setDashboard(data);
      setWhatsappInput(data.settings.whatsappNumber);
      setDeliveryFeeInput(String(data.settings.deliveryFeeKgs));
      setFreeThresholdInput(String(data.settings.freeDeliveryThresholdKgs));
      const ann = announcementOf(data.settings);
      setAnnEnabled(data.settings.announcementEnabled !== false);
      setAnnText(ann.items.join('\n'));
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка загрузки.');
    }
  }, [adminToken, setAdminToken]);

  useEffect(() => {
    void loadDashboard();
  }, [loadDashboard]);

  const handleAuthSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setAuthError(null);
    setAuthLoading(true);

    let activeMode = authStatus?.mode;
    if (!activeMode) {
      try {
        const statusRes = await fetch('/api/admin/auth-status');
        const statusData = (await statusRes.json()) as {
          configured: boolean;
          mode: 'env' | 'claimed' | 'unclaimed';
        };
        setAuthStatus(statusData);
        activeMode = statusData.mode;
      } catch {
        activeMode = 'login' as unknown as 'claimed';
      }
    }

    const endpoint =
      activeMode === 'unclaimed' ? '/api/admin/setup' : '/api/admin/login';

    try {
      const res = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { token?: string; error?: string };
      if (!res.ok || !data.token) {
        throw new Error(data.error || 'Ошибка авторизации.');
      }
      if (activeMode === 'unclaimed') {
        setAuthStatus({ configured: true, mode: 'claimed' });
      }
      setAdminToken(data.token);
      setPassword('');
    } catch (err) {
      setAuthError(err instanceof Error ? err.message : 'Ошибка входа.');
    } finally {
      setAuthLoading(false);
    }
  };

  const handleFileUpload = async (file: File, onUrl: (url: string) => void | Promise<void>) => {
    if (!adminToken) return;
    setUploadingImage(true);
    setActionError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () =>
          reject(new Error(isKg ? 'Файлды окуу мүмкүн болгон жок.' : 'Не удалось прочитать файл.'));
        reader.readAsDataURL(file);
      });

      const res = await fetch('/api/upload', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      const data = (await res.json()) as { url?: string; error?: string };
      if (!res.ok || !data.url) {
        throw new Error(
          data.error || (isKg ? 'Сүрөттү жүктөөдө ката кетти.' : 'Ошибка загрузки файла.')
        );
      }
      await onUrl(data.url);
      notify(isKg ? 'Сүрөт базага ийгиликтүү сакталды.' : 'Фотография загружена и сохранена.');
    } catch (err) {
      setActionError(
        err instanceof Error
          ? err.message
          : isKg
            ? 'Сүрөт жүктөөдө ката кетти.'
            : 'Ошибка загрузки изображения.'
      );
    } finally {
      setUploadingImage(false);
    }
  };

  const resetProductForm = () => {
    setEditingProductId(null);
    setProdNameRu('');
    setProdNameKg('');
    setProdSku('');
    setProdBrand(dashboard?.brands[0]?.slug || 'veranum');
    setProdPrice('');
    setProdStock('10');
    setProdVolume('');
    setProdImageUrl('');
    setProdDescRu('');
    setProdHowToRu('');
    setProdIngredients('');
    setProdCategories(['korean-cosmetics', 'face-care']);
    setProdLuxury(false);
    setProdBestseller(false);
    setProdNew(true);
    setProdPublished(true);
  };

  const startEditProduct = (p: Product) => {
    setEditingProductId(p.id);
    setProdNameRu(p.name.ru);
    setProdNameKg(p.name.kg);
    setProdSku(p.sku);
    setProdBrand(p.brandSlug);
    setProdPrice(String(p.priceKgs));
    setProdStock(String(p.stock));
    setProdVolume(p.volume || '');
    setProdImageUrl(p.imageUrl);
    setProdDescRu(p.description.ru || p.description.kg);
    setProdHowToRu(p.howToUse.ru || p.howToUse.kg);
    setProdIngredients(p.ingredients || '');
    setProdCategories(p.categorySlugs);
    setProdLuxury(p.isLuxury);
    setProdBestseller(p.isBestseller);
    setProdNew(p.isNew);
    setProdPublished(p.isPublished !== false);
    setTab('products');
    productFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleSaveProduct = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    setActionError(null);

    const primaryName = isKg ? prodNameKg.trim() || prodNameRu.trim() : prodNameRu.trim() || prodNameKg.trim();
    const ruFinal = prodNameRu.trim() || primaryName;
    const kgFinal = prodNameKg.trim() || primaryName;

    if (!primaryName) {
      setActionError(isKg ? 'Товардын аталышын жазыңыз.' : 'Укажите название товара.');
      return;
    }

    const payload = {
      sku: prodSku,
      name: { ru: ruFinal, kg: kgFinal },
      brandSlug: prodBrand,
      priceKgs: Number(prodPrice),
      stock: Number(prodStock),
      volume: prodVolume,
      imageUrl: prodImageUrl || '/src/assets/images/product_veranum_serum_1796293318243.jpg',
      description: { ru: prodDescRu, kg: prodDescRu },
      howToUse: { ru: prodHowToRu, kg: prodHowToRu },
      ingredients: prodIngredients,
      categorySlugs: prodCategories,
      isLuxury: prodLuxury,
      isBestseller: prodBestseller,
      isNew: prodNew,
      isPublished: prodPublished,
      isSample: false,
    };

    try {
      const url = editingProductId
        ? `/api/admin/products/${editingProductId}`
        : '/api/admin/products';
      const method = editingProductId ? 'PUT' : 'POST';
      const res = await fetch(url, {
        method,
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${adminToken}`,
        },
        body: JSON.stringify(payload),
      });
      const data = (await res.json()) as { error?: string };
      if (!res.ok) throw new Error(data.error || 'Не удалось сохранить товар.');
      resetProductForm();
      await loadDashboard();
      await refreshStore();
      notify(
        editingProductId
          ? isKg
            ? 'Товар жаңыртылды.'
            : 'Товар обновлён.'
          : prodPublished
            ? isKg
              ? 'Товар сайтка жарыяланды!'
              : 'Товар добавлен и опубликован на сайте!'
            : isKg
              ? 'Товар каралама катары сакталды.'
              : 'Товар сохранён как черновик.'
      );
    } catch (err) {
      setActionError(err instanceof Error ? err.message : 'Ошибка сохранения товара.');
    }
  };

  const handleToggleProductPublish = async (p: Product) => {
    if (!adminToken) return;
    const nextPublished = p.isPublished === false;
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ isPublished: nextPublished, isSample: p.isSample }),
    });
    if (res.ok) {
      await loadDashboard();
      await refreshStore();
      notify(
        nextPublished
          ? isKg
            ? 'Товар сайтка жарыяланды.'
            : 'Товар опубликован на сайте.'
          : isKg
            ? 'Товар сайттан убактылуу жашырылды.'
            : 'Товар скрыт с сайта (черновик).'
      );
    }
  };

  const handleQuickReplacePhoto = async (p: Product, url: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/products/${p.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ imageUrl: url, isSample: false }),
    });
    if (res.ok) {
      await loadDashboard();
      await refreshStore();
    }
  };

  const handleDeleteProduct = async (id: string) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/products/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      setConfirmDeleteId(null);
      if (editingProductId === id) resetProductForm();
      await loadDashboard();
      await refreshStore();
      notify(isKg ? 'Товар өчүрүлдү.' : 'Товар удалён.');
    }
  };

  const handleClearSampleProducts = async () => {
    if (!adminToken) return;
    const res = await fetch('/api/admin/products/clear-samples', {
      method: 'POST',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    if (res.ok) {
      setConfirmClearSamples(false);
      await loadDashboard();
      await refreshStore();
      notify(isKg ? 'Үлгү товарлар өчүрүлдү.' : 'Образцовые товары удалены.');
    }
  };

  const handleOrderStatusChange = async (orderId: string, status: OrderStatus) => {
    if (!adminToken) return;
    const res = await fetch(`/api/admin/orders/${orderId}`, {
      method: 'PATCH',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({ status }),
    });
    if (res.ok) {
      await loadDashboard();
      notify('Статус заказа обновлён.');
    }
  };

  const handleSaveBranch = async (branch: StoreBranch, customMsg?: string) => {
    if (!adminToken) return;
    setActionError(null);
    const res = await fetch(`/api/admin/branches/${branch.id}`, {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(branch),
    });
    const data = (await res.json()) as { branch?: StoreBranch; error?: string };
    if (!res.ok) {
      setActionError(data.error || 'Не удалось сохранить филиал.');
      return;
    }
    await loadDashboard();
    await refreshStore();
    notify(customMsg || (isKg ? 'Филиалдын маалыматы сакталды.' : 'Данные филиала обновлены.'));
  };

  const handleCreateBranch = async (payload: Partial<StoreBranch>): Promise<boolean> => {
    if (!adminToken) return false;
    setActionError(null);
    const res = await fetch('/api/admin/branches', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify(payload),
    });
    const data = (await res.json()) as { branch?: StoreBranch; error?: string };
    if (!res.ok) {
      setActionError(data.error || 'Не удалось добавить филиал.');
      return false;
    }
    await loadDashboard();
    await refreshStore();
    notify(isKg ? 'Жаңы филиал кошулду!' : 'Новый филиал добавлен и сохранён!');
    return true;
  };

  const handleDeleteBranch = async (id: string) => {
    if (!adminToken) return;
    setActionError(null);
    const res = await fetch(`/api/admin/branches/${id}`, {
      method: 'DELETE',
      headers: { Authorization: `Bearer ${adminToken}` },
    });
    const data = (await res.json()) as { ok?: boolean; error?: string };
    if (!res.ok) {
      setActionError(data.error || 'Не удалось удалить филиал.');
      return;
    }
    await loadDashboard();
    await refreshStore();
    notify(isKg ? 'Филиал өчүрүлдү.' : 'Филиал удалён.');
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminToken) return;
    const res = await fetch('/api/admin/settings', {
      method: 'PUT',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${adminToken}`,
      },
      body: JSON.stringify({
        whatsappNumber: whatsappInput,
        deliveryFeeKgs: Number(deliveryFeeInput),
        freeDeliveryThresholdKgs: Number(freeThresholdInput),
      }),
    });
    if (res.ok) {
      await loadDashboard();
      await refreshStore();
      notify('Настройки магазина сохранены.');
    }
  };

  // Unauthenticated gate
  if (!adminToken) {
    return (
      <main className="mx-auto flex max-w-md flex-col justify-center px-4 py-20">
        <div className="border border-[#153E38]/15 bg-white p-8 shadow-sm">
          <div className="flex items-center gap-2.5 text-[#153E38]">
            <Lock className="h-5 w-5" />
            <h1 className="font-editorial text-3xl font-medium text-[#0E2B26]">
              {isKg ? 'Админ-панель' : 'Панель администратора'}
            </h1>
          </div>

          <p className="mt-3 text-sm text-[#0E2B26]/75">
            {authStatus?.mode === 'unclaimed'
              ? isKg
                ? 'Биринчи кирүү: каталогду, сүрөттөрдү жана буйрутмаларды коргоо үчүн администратор сырсөзүн (кеминде 6 белги) түзүңүз.'
                : 'Первый запуск: создайте пароль администратора (минимум 6 символов) для защиты каталога и заказов.'
              : isKg
                ? 'NOVANTÉ товарларын, сүрөттөрүн жана буйрутмаларын башкаруу үчүн сырсөздү киргизиңиз.'
                : 'Введите пароль администратора для управления товарами, заказами и филиалами NOVANTÉ.'}
          </p>

          {authStatus?.mode === 'env' && (
            <div className="mt-4 border border-[#153E38]/20 bg-[#E9EFEA] px-3.5 py-2.5 text-xs leading-relaxed text-[#0E2B26]">
              {isKg
                ? 'Сырсөз азыр сервердин ADMIN_PASSWORD жөндөөсү (Settings → Secrets) аркылуу берилген. Сырсөздү өзгөртүү же маалымат базасындагы сырсөздү колдонуу үчүн Settings → Secrets бөлүмүнөн ADMIN_PASSWORD маанисин жаңыртыңыз же өчүрүңүз.'
                : 'Сейчас используется пароль из настройки сервера ADMIN_PASSWORD (Settings → Secrets), который имеет приоритет над базой данных. Чтобы поменять его или использовать пароль из базы данных, обновите или удалите ADMIN_PASSWORD в Settings → Secrets.'}
            </div>
          )}

          <form onSubmit={(e) => void handleAuthSubmit(e)} className="mt-6 space-y-4">
            <div>
              <label className="block text-xs font-medium text-[#0E2B26]/80">
                {isKg ? 'Администратор сырсөзү' : 'Пароль администратора'}
              </label>
              <input
                type="password"
                required
                minLength={authStatus?.mode === 'unclaimed' ? 6 : 1}
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="••••••••"
                className="mt-1 w-full border border-[#153E38]/25 px-3.5 py-2.5 text-sm"
              />
            </div>

            {authError && <p className="text-xs font-medium text-red-700">{authError}</p>}

            <button
              type="submit"
              disabled={authLoading || !authStatus}
              className="w-full bg-[#153E38] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C] disabled:opacity-50"
            >
              {authStatus?.mode === 'unclaimed'
                ? isKg
                  ? 'Сырсөз түзүп кирүү'
                  : 'Создать пароль и войти'
                : isKg
                  ? 'Кирүү'
                  : 'Войти'}
            </button>
          </form>
        </div>
      </main>
    );
  }

  const sampleProductsCount = dashboard?.productStats.samples ?? 0;

  return (
    <main className="mx-auto max-w-7xl px-4 py-10 sm:px-6 lg:px-8">
      <div className="flex flex-col items-start justify-between gap-4 border-b border-[#064B40]/15 pb-6 sm:flex-row sm:items-center">
        <div>
          <p className="text-xs font-semibold uppercase tracking-[0.2em] text-[#064B40]">
            NOVANTÉ Management · SQLite + Media Storage
          </p>
          <h1 className="mt-1 font-editorial text-3xl font-medium text-[#052F29] sm:text-4xl">
            {isKg ? 'Административдик панель' : 'Административная панель'}
          </h1>
        </div>

        <button
          type="button"
          onClick={() => setAdminToken(null)}
          className="inline-flex items-center gap-2 border border-[#064B40]/30 px-4 py-2 text-xs font-semibold text-[#064B40] hover:bg-[#F5F6F4]"
        >
          <LogOut className="h-4 w-4" />
          <span>{isKg ? 'Чыгуу' : 'Выйти'}</span>
        </button>
      </div>

      {/* Navigation Tabs */}
      <div className="mt-6 flex flex-wrap gap-2 border-b border-[#064B40]/10 pb-4">
        {(
          [
            ['products', isKg ? 'Товарлар жана сүрөттөр' : 'Товары и фото'],
            ['branches', isKg ? 'Филиалдар' : 'Филиалы'],
            ['orders', isKg ? 'Буйрутмалар' : 'Заказы'],
            ['overview', isKg ? 'Статистика' : 'Статистика'],
            ['taxonomy', isKg ? 'Категориялар жана бренддер' : 'Категории и бренды'],
            ['banners', isKg ? 'Баннерлер' : 'Баннеры'],
            ['social', isKg ? 'Instagram жана пикирлер' : 'Instagram и отзывы'],
            ['settings', isKg ? 'WhatsApp жана промокоддор' : 'WhatsApp и промокоды'],
          ] as Array<[AdminTab, string]>
        ).map(([key, label]) => (
          <button
            key={key}
            type="button"
            onClick={() => setTab(key)}
            className={`px-4 py-2 text-xs font-semibold transition-colors whitespace-nowrap ${
              tab === key
                ? 'bg-[#064B40] text-white'
                : 'bg-[#F5F6F4] text-[#052F29] hover:bg-[#B7CBB8]/30'
            }`}
          >
            {label}
          </button>
        ))}
      </div>

      {actionNotice && (
        <div className="mt-4 border border-[#064B40]/25 bg-[#B7CBB8]/25 px-4 py-3 text-xs font-medium text-[#052F29]">
          {actionNotice}
        </div>
      )}
      {actionError && (
        <div className="mt-4 border border-red-200 bg-red-50 px-4 py-3 text-xs font-medium text-red-800">
          {actionError}
        </div>
      )}

      {!dashboard ? (
        <div className="py-16 text-center text-sm text-[#064B40]">Загрузка данных...</div>
      ) : (
        <div className="mt-8">
          {/* 1. Overview & Analytics */}
          {tab === 'overview' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 gap-5 sm:grid-cols-2 lg:grid-cols-4">
                <div className="border border-[#064B40]/15 bg-white p-6">
                  <p className="text-xs text-[#052F29]/65">Выручка (активные заказы)</p>
                  <p className="tabular-nums mt-2 text-2xl font-semibold text-[#064B40]">
                    {formatPriceKgs(dashboard.analytics.totalRevenueKgs, 'ru')}
                  </p>
                </div>
                <div className="border border-[#064B40]/15 bg-white p-6">
                  <p className="text-xs text-[#052F29]/65">Всего заказов</p>
                  <p className="tabular-nums mt-2 text-2xl font-semibold text-[#052F29]">
                    {dashboard.analytics.ordersCount}
                  </p>
                </div>
                <div className="border border-[#064B40]/15 bg-white p-6">
                  <p className="text-xs text-[#052F29]/65">Средний чек</p>
                  <p className="tabular-nums mt-2 text-2xl font-semibold text-[#052F29]">
                    {formatPriceKgs(dashboard.analytics.averageCheckKgs, 'ru')}
                  </p>
                </div>
                <div className="border border-[#064B40]/15 bg-white p-6">
                  <p className="text-xs text-[#052F29]/65">Позиций с малым остатком (≤ 5)</p>
                  <p className="tabular-nums mt-2 text-2xl font-semibold text-[#064B40]">
                    {dashboard.analytics.lowStockCount}
                  </p>
                </div>
              </div>

              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium text-[#052F29]">
                  Последние заказы
                </h2>
                {dashboard.orders.length === 0 ? (
                  <p className="mt-4 text-sm text-[#052F29]/65">Заказов пока нет.</p>
                ) : (
                  <div className="mt-4 overflow-x-auto">
                    <table className="w-full text-left text-xs">
                      <thead>
                        <tr className="border-b border-[#064B40]/12 text-[#052F29]/65">
                          <th className="py-2.5 pr-4">Номер</th>
                          <th className="py-2.5 pr-4">Покупатель</th>
                          <th className="py-2.5 pr-4">Филиал / Доставка</th>
                          <th className="py-2.5 pr-4">Сумма</th>
                          <th className="py-2.5">Статус</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-[#064B40]/10">
                        {dashboard.orders.slice(0, 8).map((ord) => (
                          <tr key={ord.id}>
                            <td className="tabular-nums py-3 pr-4 font-semibold">
                              #{ord.orderNumber}
                            </td>
                            <td className="py-3 pr-4">
                              {ord.customerName} · {ord.customerPhone}
                            </td>
                            <td className="py-3 pr-4">{ord.branchLabel}</td>
                            <td className="tabular-nums py-3 pr-4 font-semibold text-[#064B40]">
                              {formatPriceKgs(ord.totalKgs, 'ru')}
                            </td>
                            <td className="py-3">{ord.status}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* 2. Products CRUD */}
          {tab === 'products' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-12">
              <div className="lg:col-span-12">
                <ProductImportPanel
                  token={adminToken}
                  onDone={async () => {
                    await loadDashboard();
                    await refreshStore();
                  }}
                />
              </div>
              <form
                ref={productFormRef}
                onSubmit={(e) => void handleSaveProduct(e)}
                className="space-y-4 border border-[#064B40]/15 bg-[#F6F8F6] p-6 lg:col-span-5"
              >
                <div className="flex items-center justify-between">
                  <h2 className="font-editorial text-2xl font-medium text-[#052F29]">
                    {editingProductId
                      ? isKg
                        ? 'Товарды өзгөртүү'
                        : 'Редактировать товар'
                      : isKg
                        ? 'Жаңы товар кошуу'
                        : 'Добавить новый товар'}
                  </h2>
                  {editingProductId && (
                    <button
                      type="button"
                      onClick={resetProductForm}
                      className="text-xs text-[#064B40] underline"
                    >
                      {isKg ? 'Жокко чыгаруу' : 'Отмена'}
                    </button>
                  )}
                </div>

                {/* 1. Photo Upload & Live Preview */}
                <div>
                  <label className="block text-xs font-semibold text-[#052F29]">
                    1. {isKg ? 'Косметиканын сүрөтүн жүктөө' : 'Загрузка фото косметики'}
                  </label>
                  <div
                    onDragOver={(e) => {
                      e.preventDefault();
                      setDragOver(true);
                    }}
                    onDragLeave={() => setDragOver(false)}
                    onDrop={(e) => {
                      e.preventDefault();
                      setDragOver(false);
                      const file = e.dataTransfer.files?.[0];
                      if (file) void handleFileUpload(file, setProdImageUrl);
                    }}
                    className={`mt-2 border border-dashed p-3 transition-colors ${
                      dragOver
                        ? 'border-[#064B40] bg-[#B7CBB8]/25'
                        : 'border-[#064B40]/30 bg-white'
                    }`}
                  >
                    <div className="aspect-[4/3] w-full overflow-hidden bg-[#F5F6F4]">
                      {prodImageUrl ? (
                        <img
                          src={prodImageUrl}
                          alt={prodNameKg || prodNameRu || 'Предпросмотр'}
                          className="h-full w-full object-cover"
                        />
                      ) : (
                        <div className="flex h-full flex-col items-center justify-center p-4 text-center text-[#052F29]/55">
                          <ImagePlus className="h-8 w-8 text-[#064B40]/60" />
                          <span className="mt-2 text-xs">
                            {isKg
                              ? 'Сүрөттү бул жерге таштаңыз же төмөнкү баскычты басыңыз'
                              : 'Перетащите фото сюда или выберите файл ниже'}
                          </span>
                        </div>
                      )}
                    </div>

                    <div className="mt-3 flex flex-wrap items-center gap-2">
                      <label className="inline-flex cursor-pointer items-center gap-2 bg-[#064B40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#083D35]">
                        <Upload className="h-3.5 w-3.5" />
                        <span>
                          {uploadingImage
                            ? isKg
                              ? 'Жүктөлүүдө...'
                              : 'Загрузка...'
                            : isKg
                              ? 'Сүрөт тандоо / жүктөө'
                              : 'Выбрать фото с устройства'}
                        </span>
                        <input
                          type="file"
                          aria-label={isKg ? 'Косметиканын сүрөтүн жүктөө' : 'Загрузка фото косметики'}
                          accept="image/png,image/jpeg,image/webp,image/avif"
                          className="hidden"
                          onChange={(e) => {
                            const f = e.target.files?.[0];
                            if (f) void handleFileUpload(f, setProdImageUrl);
                          }}
                        />
                      </label>
                      {prodImageUrl && (
                        <button
                          type="button"
                          onClick={() => setProdImageUrl('')}
                          className="border border-[#064B40]/25 px-3 py-2 text-xs text-[#052F29]/70 hover:text-red-700"
                        >
                          {isKg ? 'Тазалоо' : 'Убрать'}
                        </button>
                      )}
                    </div>

                    <input
                      type="text"
                      value={prodImageUrl}
                      onChange={(e) => setProdImageUrl(e.target.value)}
                      placeholder={isKg ? 'Же сүрөттүн URL дареги' : 'Или вставьте URL фото'}
                      aria-label={isKg ? 'Сүрөттүн URL дареги' : 'URL фотографии товара'}
                      className="mt-2 w-full border border-[#064B40]/15 bg-[#F6F8F6] px-3 py-1.5 text-xs text-[#052F29]"
                    />
                  </div>
                </div>

                {/* 2. Product Name */}
                <div>
                  <label className="block text-xs font-semibold text-[#052F29]">
                    2. {isKg ? 'Товардын аталышы' : 'Название товара'}
                  </label>
                  <input
                    type="text"
                    required
                    value={isKg ? prodNameKg || prodNameRu : prodNameRu || prodNameKg}
                    onChange={(e) => {
                      const val = e.target.value;
                      if (isKg) {
                        setProdNameKg(val);
                        if (!prodNameRu) setProdNameRu(val);
                      } else {
                        setProdNameRu(val);
                        if (!prodNameKg) setProdNameKg(val);
                      }
                    }}
                    placeholder={
                      isKg
                        ? 'Мисалы: VERANUM нымдандыруучу сыворотка'
                        : 'Например: VERANUM Увлажняющая сыворотка'
                    }
                    className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                  />
                </div>

                <div>
                  <label className="block text-[11px] text-[#052F29]/70">
                    {isKg
                      ? 'Орусча аталышы (кошумча)'
                      : 'Название на кыргызском (необязательно)'}
                  </label>
                  <input
                    type="text"
                    value={isKg ? prodNameRu : prodNameKg}
                    onChange={(e) =>
                      isKg ? setProdNameRu(e.target.value) : setProdNameKg(e.target.value)
                    }
                    className="mt-1 w-full border border-[#064B40]/15 bg-white px-3 py-1.5 text-xs"
                  />
                </div>

                {/* 3. Price in KGS + Stock + Volume */}
                <div className="grid grid-cols-3 gap-3">
                  <div>
                    <label className="block text-xs font-semibold text-[#052F29]">
                      3. {isKg ? 'Баасы (сом)' : 'Цена (сом)'}
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={prodPrice}
                      onChange={(e) => setProdPrice(e.target.value)}
                      placeholder="3500"
                      className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      {isKg ? 'Калдык (шт.)' : 'Остаток'}
                    </label>
                    <input
                      type="number"
                      required
                      min={0}
                      value={prodStock}
                      onChange={(e) => setProdStock(e.target.value)}
                      className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      {isKg ? 'Көлөмү' : 'Объём'}
                    </label>
                    <input
                      type="text"
                      value={prodVolume}
                      onChange={(e) => setProdVolume(e.target.value)}
                      placeholder="50 ml"
                      className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium">
                      {isKg ? 'Бренд' : 'Бренд'}
                    </label>
                    <select
                      value={prodBrand}
                      onChange={(e) => setProdBrand(e.target.value)}
                      className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                    >
                      {dashboard.brands.map((b) => (
                        <option key={b.id} value={b.slug}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      {isKg ? 'Артикул (SKU)' : 'Артикул (SKU)'}
                    </label>
                    <input
                      type="text"
                      value={prodSku}
                      onChange={(e) => setProdSku(e.target.value)}
                      className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-sm"
                    />
                  </div>
                </div>

                {/* 4. Product Info / Description */}
                <div>
                  <label className="block text-xs font-semibold text-[#052F29]">
                    4. {isKg ? 'Товар тууралуу маалымат' : 'Информация о товаре'}
                  </label>
                  <textarea
                    rows={3}
                    value={prodDescRu}
                    onChange={(e) => setProdDescRu(e.target.value)}
                    placeholder={
                      isKg
                        ? 'Териге тийгизген таасири, артыкчылыктары...'
                        : 'Описание, эффект и преимущества косметики...'
                    }
                    className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium">
                    {isKg ? 'Колдонуу ыкмасы' : 'Способ применения'}
                  </label>
                  <textarea
                    rows={2}
                    value={prodHowToRu}
                    onChange={(e) => setProdHowToRu(e.target.value)}
                    className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
                  />
                </div>

                <div>
                  <label className="block text-xs font-medium">
                    {isKg
                      ? 'Курамы (милдеттүү эмес — таңгактагы так курамды жазыңыз)'
                      : 'Состав (необязательно — указывайте только точный состав с упаковки)'}
                  </label>
                  <textarea
                    rows={2}
                    value={prodIngredients}
                    onChange={(e) => setProdIngredients(e.target.value)}
                    className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
                  />
                </div>

                {/* 5. Category Selection */}
                <div>
                  <label className="block text-xs font-semibold text-[#052F29] mb-1.5">
                    5. {isKg ? 'Категориясын тандоо' : 'Выбор категории'}
                  </label>
                  <div className="grid grid-cols-2 gap-1.5 text-xs">
                    {dashboard.categories.map((cat) => (
                      <label key={cat.id} className="flex items-center gap-1.5">
                        <input
                          type="checkbox"
                          checked={prodCategories.includes(cat.slug)}
                          onChange={(e) => {
                            if (e.target.checked) {
                              setProdCategories((prev) => [...prev, cat.slug]);
                            } else {
                              setProdCategories((prev) => prev.filter((c) => c !== cat.slug));
                            }
                          }}
                          className="accent-[#064B40]"
                        />
                        <span>{isKg ? cat.name.kg : cat.name.ru}</span>
                      </label>
                    ))}
                  </div>
                </div>

                {/* 6. Publish Controls */}
                <div className="space-y-2 border-t border-[#064B40]/12 pt-3 text-xs">
                  <label className="flex items-center gap-2 font-semibold text-[#064B40]">
                    <input
                      type="checkbox"
                      checked={prodPublished}
                      onChange={(e) => setProdPublished(e.target.checked)}
                      className="accent-[#064B40]"
                    />
                    <span>
                      6. {isKg ? 'Товарды сайтка жарыялоо' : 'Опубликовать товар на сайте'}
                    </span>
                  </label>

                  <div className="flex flex-wrap gap-4 pt-1">
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={prodNew}
                        onChange={(e) => setProdNew(e.target.checked)}
                        className="accent-[#064B40]"
                      />
                      <span>{isKg ? 'Жаңы келди' : 'Новинка'}</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={prodBestseller}
                        onChange={(e) => setProdBestseller(e.target.checked)}
                        className="accent-[#064B40]"
                      />
                      <span>{isKg ? 'Бестселлер' : 'Бестселлер'}</span>
                    </label>
                    <label className="flex items-center gap-1.5">
                      <input
                        type="checkbox"
                        checked={prodLuxury}
                        onChange={(e) => setProdLuxury(e.target.checked)}
                        className="accent-[#064B40]"
                      />
                      <span>Luxury Collection</span>
                    </label>
                  </div>
                </div>

                <button
                  type="submit"
                  className="w-full bg-[#064B40] px-5 py-3 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#083D35]"
                >
                  {editingProductId
                    ? isKg
                      ? 'Өзгөртүүлөрдү сактоо'
                      : 'Сохранить изменения'
                    : prodPublished
                      ? isKg
                        ? 'Сайтка жарыялоо'
                        : 'Опубликовать товар на сайте'
                      : isKg
                        ? 'Каралама катары сактоо'
                        : 'Сохранить черновик'}
                </button>
              </form>

              <div className="space-y-3 lg:col-span-7">
                {sampleProductsCount > 0 && (
                  <div className="flex flex-wrap items-center justify-between gap-3 border border-[#D9C7A0] bg-[#D9C7A0]/20 px-4 py-3 text-xs text-[#052F29]">
                    <div className="flex items-center gap-2">
                      <Sparkles className="h-4 w-4 shrink-0 text-[#064B40]" />
                      <span>
                        {isKg
                          ? `Үлгү товарлар: ${sampleProductsCount} даана. Алардын сүрөтүн алмаштырсаңыз же баарын өчүрсөңүз болот.`
                          : `На сайте ${sampleProductsCount} образцовых товаров. Вы можете заменить их фото или удалить все образцы.`}
                      </span>
                    </div>

                    {confirmClearSamples ? (
                      <div className="flex items-center gap-2">
                        <button
                          type="button"
                          onClick={() => void handleClearSampleProducts()}
                          className="bg-red-700 px-3 py-1.5 font-semibold text-white hover:bg-red-800"
                        >
                          {isKg ? 'Ырастоо (өчүрүү)' : 'Подтвердить удаление'}
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmClearSamples(false)}
                          className="border border-[#064B40]/30 px-2.5 py-1.5 text-[#052F29]"
                        >
                          {isKg ? 'Жок' : 'Отмена'}
                        </button>
                      </div>
                    ) : (
                      <button
                        type="button"
                        onClick={() => setConfirmClearSamples(true)}
                        className="border border-[#064B40] bg-white px-3 py-1.5 font-semibold text-[#064B40] hover:bg-[#064B40] hover:text-white"
                      >
                        {isKg ? 'Үлгү товарларды тазалоо' : 'Удалить все образцы'}
                      </button>
                    )}
                  </div>
                )}

                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="search"
                    value={productSearch}
                    onChange={(e) => setProductSearch(e.target.value)}
                    placeholder={isKg ? 'Аталышы, бренд же артикул боюнча издөө' : 'Поиск по названию, бренду или артикулу'}
                    aria-label="Поиск товаров"
                    className="min-w-0 flex-1 border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
                  />
                  <select
                    value={productFilter}
                    onChange={(e) => setProductFilter(e.target.value as typeof productFilter)}
                    aria-label="Фильтр товаров"
                    className="border border-[#064B40]/20 bg-white px-2 py-2 text-xs"
                  >
                    <option value="all">Все товары</option>
                    <option value="lowStock">Остаток ≤ 5</option>
                    <option value="samples">Образцы</option>
                  </select>
                  <span className="tabular-nums text-xs text-[#052F29]/65">
                    {productList
                      ? `${productList.total.toLocaleString('ru-RU')} из ${dashboard.productStats.total.toLocaleString('ru-RU')}`
                      : '…'}
                  </span>
                </div>

                {productList && productList.items.length === 0 ? (
                  <div className="border border-[#064B40]/12 bg-white p-10 text-center text-sm text-[#052F29]/70">
                    {productSearch || productFilter !== 'all'
                      ? 'Ничего не найдено.'
                      : isKg
                        ? 'Азырынча товар жок. Сол жактагы форма аркылуу биринчи косметикаңызды кошуңуз.'
                        : 'Товаров пока нет. Добавьте первую позицию через форму слева или загрузите файл.'}
                  </div>
                ) : (
                  (productList?.items || []).map((p) => {
                    const published = p.isPublished !== false;
                    return (
                      <div
                        key={p.id}
                        className="flex flex-col justify-between gap-4 border border-[#064B40]/12 bg-white p-4 sm:flex-row sm:items-center"
                      >
                        <div className="flex items-center gap-4 min-w-0">
                          <img
                            src={p.imageUrl}
                            alt={isKg ? p.name.kg : p.name.ru}
                            referrerPolicy="no-referrer"
                            className="h-16 w-16 shrink-0 object-cover bg-[#F5F6F4]"
                          />
                          <div className="min-w-0">
                            <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                              <span className="font-semibold uppercase text-[#064B40]">
                                {p.brandName} · {p.sku}
                              </span>
                              <span
                                className={`px-1.5 py-0.5 text-[10px] font-semibold ${
                                  published
                                    ? 'bg-[#B7CBB8]/40 text-[#052F29]'
                                    : 'bg-amber-100 text-amber-900'
                                }`}
                              >
                                {published
                                  ? isKg
                                    ? 'Жарыяланган'
                                    : 'На сайте'
                                  : isKg
                                    ? 'Каралама'
                                    : 'Черновик'}
                              </span>
                              {p.isSample && (
                                <span className="bg-[#D9C7A0]/35 px-1.5 py-0.5 text-[10px] font-semibold text-[#052F29]">
                                  {isKg ? 'Үлгү' : 'Образец'}
                                </span>
                              )}
                            </div>
                            <p className="mt-0.5 truncate text-sm font-medium text-[#052F29]">
                              {isKg ? p.name.kg : p.name.ru}
                            </p>
                            <p className="tabular-nums text-xs text-[#052F29]/75">
                              {formatPriceKgs(p.priceKgs, lang)} ·{' '}
                              {isKg ? 'Калдык' : 'Остаток'}: {p.stock} {isKg ? 'даана' : 'шт.'}
                            </p>
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center gap-2 shrink-0">
                          <label className="inline-flex cursor-pointer items-center gap-1 border border-[#064B40]/25 px-2.5 py-1.5 text-xs font-medium text-[#064B40] hover:bg-[#F5F6F4]">
                            <ImagePlus className="h-3.5 w-3.5" />
                            <span>{isKg ? 'Сүрөт' : 'Фото'}</span>
                            <input
                              type="file"
                              accept="image/png,image/jpeg,image/webp,image/avif"
                              className="hidden"
                              onChange={(e) => {
                                const f = e.target.files?.[0];
                                if (f) {
                                  void handleFileUpload(f, (url) =>
                                    handleQuickReplacePhoto(p, url)
                                  );
                                }
                              }}
                            />
                          </label>

                          <button
                            type="button"
                            onClick={() => void handleToggleProductPublish(p)}
                            aria-label={`${published ? 'Скрыть' : 'Опубликовать'} ${p.name.ru}`}
                            title={
                              published
                                ? isKg
                                  ? 'Сайттан жашыруу'
                                  : 'Скрыть с сайта'
                                : isKg
                                  ? 'Сайтка жарыялоо'
                                  : 'Опубликовать на сайте'
                            }
                            className="border border-[#064B40]/25 p-1.5 text-[#064B40] hover:bg-[#F5F6F4]"
                          >
                            {published ? (
                              <Eye className="h-4 w-4" />
                            ) : (
                              <EyeOff className="h-4 w-4" />
                            )}
                          </button>

                          <button
                            type="button"
                            onClick={() => startEditProduct(p)}
                            className="border border-[#064B40]/25 px-3 py-1.5 text-xs font-medium text-[#064B40] hover:bg-[#F5F6F4]"
                          >
                            {isKg ? 'Өзгөртүү' : 'Изменить'}
                          </button>

                          {confirmDeleteId === p.id ? (
                            <div className="flex items-center gap-1">
                              <button
                                type="button"
                                onClick={() => void handleDeleteProduct(p.id)}
                                className="bg-red-700 px-2.5 py-1.5 text-xs font-semibold text-white"
                              >
                                {isKg ? 'Өчүрүү?' : 'Точно?'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setConfirmDeleteId(null)}
                                className="border border-[#064B40]/20 px-2 py-1.5 text-xs"
                              >
                                ×
                              </button>
                            </div>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setConfirmDeleteId(p.id)}
                              aria-label={`${isKg ? 'Өчүрүү' : 'Удалить'} ${p.name.ru}`}
                              className="p-2 text-[#052F29]/50 hover:text-red-700"
                            >
                              <Trash2 className="h-4 w-4" />
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })
                )}
                {productList && productList.pages > 1 && (
                  <Pagination
                    page={productPage}
                    pages={productList.pages}
                    lang={lang}
                    onChange={setProductPage}
                  />
                )}
              </div>
            </div>
          )}

          {/* 3. Orders Management */}
          {tab === 'orders' && (
            <div className="space-y-4">
              {dashboard.orders.length === 0 ? (
                <p className="text-sm text-[#052F29]/70">Заказов пока не поступало.</p>
              ) : (
                dashboard.orders.map((ord) => (
                  <div key={ord.id} className="border border-[#064B40]/15 bg-white p-6">
                    <div className="flex flex-wrap items-center justify-between gap-4 border-b border-[#064B40]/10 pb-4">
                      <div>
                        <p className="tabular-nums text-base font-semibold text-[#052F29]">
                          Заказ #{ord.orderNumber} · {formatPriceKgs(ord.totalKgs, 'ru')}
                        </p>
                        <p className="mt-1 text-xs text-[#052F29]/70">
                          {ord.customerName} · {ord.customerPhone} · {ord.branchLabel}
                        </p>
                        <p className="mt-1 text-xs font-medium">
                          {ord.paymentMethod === 'card' || ord.paymentMethod === 'finik' ? (
                            <span
                              className={
                                ord.paymentStatus === 'paid'
                                  ? 'text-[#064B40]'
                                  : ord.paymentStatus === 'pending'
                                    ? 'text-amber-700'
                                    : 'text-red-700'
                              }
                            >
                              {ord.paymentMethod === 'finik' ? 'Finik: ' : 'Карта (Stripe): '}
                              {ord.paymentStatus === 'paid'
                                ? isKg
                                  ? 'төлөндү'
                                  : 'оплачено'
                                : ord.paymentStatus === 'pending'
                                  ? isKg
                                    ? 'төлөм күтүлүүдө'
                                    : 'ожидает оплаты'
                                  : isKg
                                    ? 'төлөнгөн жок'
                                    : 'не оплачено'}
                            </span>
                          ) : (
                            <span className="text-[#052F29]/70">
                              {isKg ? 'Алганда төлөө' : 'Оплата при получении'}
                            </span>
                          )}
                        </p>
                        {ord.comment && (
                          <p className="mt-1 text-xs text-[#064B40]">Комментарий: {ord.comment}</p>
                        )}
                      </div>

                      <select
                        aria-label={`Статус заказа ${ord.orderNumber}`}
                        value={ord.status}
                        onChange={(e) =>
                          void handleOrderStatusChange(ord.id, e.target.value as OrderStatus)
                        }
                        className="border border-[#064B40]/25 bg-white px-3 py-2 text-xs font-semibold text-[#052F29]"
                      >
                        <option value="new">Новый</option>
                        <option value="confirmed">Подтверждён</option>
                        <option value="ready">Готов к выдаче</option>
                        <option value="completed">Завершён</option>
                        <option value="cancelled">Отменён</option>
                      </select>
                    </div>

                    <ul className="mt-3 space-y-1 text-xs text-[#052F29]/80">
                      {ord.items.map((item, idx) => (
                        <li key={idx}>
                          {item.brandName} — {item.productName} × {item.quantity} (
                          {formatPriceKgs(item.priceKgs * item.quantity, 'ru')})
                        </li>
                      ))}
                    </ul>
                  </div>
                ))
              )}
            </div>
          )}

          {/* 4. Categories & Brands */}
          {tab === 'taxonomy' && (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium">Категории</h2>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Название категории (RU)"
                    value={newCatRu}
                    onChange={(e) => setNewCatRu(e.target.value)}
                    className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs"
                  />
                  <input
                    type="text"
                    placeholder="KG"
                    value={newCatKg}
                    onChange={(e) => setNewCatKg(e.target.value)}
                    className="w-28 border border-[#064B40]/20 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newCatRu.trim()) return;
                      const res = await fetch('/api/admin/categories', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${adminToken}`,
                        },
                        body: JSON.stringify({ nameRu: newCatRu, nameKg: newCatKg }),
                      });
                      const data = (await res.json()) as { error?: string };
                      if (!res.ok) {
                        setActionError(data.error || 'Ошибка');
                        return;
                      }
                      setNewCatRu('');
                      setNewCatKg('');
                      await loadDashboard();
                      await refreshStore();
                      notify('Категория добавлена.');
                    }}
                    className="bg-[#064B40] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <ul className="mt-4 divide-y divide-[#064B40]/10 text-sm">
                  {dashboard.categories.map((cat) => (
                    <li key={cat.id} className="flex items-center justify-between py-2.5">
                      <span>{cat.name.ru}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/categories/${cat.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${adminToken}` },
                          });
                          await loadDashboard();
                          await refreshStore();
                        }}
                        aria-label={`Удалить категорию ${cat.name.ru}`}
                        className="p-1 text-[#052F29]/45 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium">Бренды</h2>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Название бренда"
                    value={newBrandName}
                    onChange={(e) => setNewBrandName(e.target.value)}
                    className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!newBrandName.trim()) return;
                      const res = await fetch('/api/admin/brands', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${adminToken}`,
                        },
                        body: JSON.stringify({ name: newBrandName }),
                      });
                      const data = (await res.json()) as { error?: string };
                      if (!res.ok) {
                        setActionError(data.error || 'Ошибка');
                        return;
                      }
                      setNewBrandName('');
                      await loadDashboard();
                      await refreshStore();
                      notify('Бренд добавлен.');
                    }}
                    className="bg-[#064B40] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <ul className="mt-4 divide-y divide-[#064B40]/10 text-sm">
                  {dashboard.brands.map((brand) => (
                    <li key={brand.id} className="flex items-center justify-between py-2.5">
                      <span>{brand.name}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/brands/${brand.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${adminToken}` },
                          });
                          await loadDashboard();
                          await refreshStore();
                        }}
                        aria-label={`Удалить бренд ${brand.name}`}
                        className="p-1 text-[#052F29]/45 hover:text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>
            </div>
          )}

          {/* 5. Branches Management */}
          {tab === 'branches' && (
            <div className="space-y-8">
              <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
                {dashboard.branches.map((branch) => (
                  <BranchEditorCard
                    key={branch.id}
                    branch={branch}
                    isKg={isKg}
                    canDelete={dashboard.branches.length > 1}
                    uploading={uploadingImage}
                    onUploadFile={handleFileUpload}
                    onSave={handleSaveBranch}
                    onDelete={handleDeleteBranch}
                  />
                ))}
              </div>

              <NewBranchForm
                isKg={isKg}
                uploading={uploadingImage}
                onUploadFile={handleFileUpload}
                onCreate={handleCreateBranch}
              />
            </div>
          )}

          {/* 5b. Banners */}
          {tab === 'banners' && (
            <div className="border border-[#064B40]/15 bg-white p-6">
              <h2 className="font-editorial text-2xl font-medium">
                {isKg ? 'Башкы беттин баннерлери' : 'Баннеры главной страницы'}
              </h2>
              <div className="mt-4 grid grid-cols-1 gap-3 md:grid-cols-4">
                <input
                  type="text"
                  placeholder="Заголовок баннера"
                  value={bannerTitleRu}
                  onChange={(e) => setBannerTitleRu(e.target.value)}
                  className="border border-[#064B40]/20 px-3 py-2 text-xs"
                />
                <input
                  type="text"
                  placeholder="Подзаголовок"
                  value={bannerSubtitleRu}
                  onChange={(e) => setBannerSubtitleRu(e.target.value)}
                  className="border border-[#064B40]/20 px-3 py-2 text-xs"
                />
                <div className="flex gap-1.5">
                  <input
                    type="text"
                    placeholder="URL изображения"
                    value={bannerImageUrl}
                    onChange={(e) => setBannerImageUrl(e.target.value)}
                    className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs"
                  />
                  <label className="inline-flex cursor-pointer items-center gap-1 border border-[#064B40] px-2.5 py-2 text-xs font-medium text-[#064B40]">
                    <ImagePlus className="h-3.5 w-3.5" />
                    <input
                      type="file"
                      accept="image/png,image/jpeg,image/webp,image/avif"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0];
                        if (f) void handleFileUpload(f, setBannerImageUrl);
                      }}
                    />
                  </label>
                </div>
                <button
                  type="button"
                  onClick={async () => {
                    if (!bannerTitleRu.trim()) return;
                    await fetch('/api/admin/banners', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${adminToken}`,
                      },
                      body: JSON.stringify({
                        title: { ru: bannerTitleRu, kg: bannerTitleRu },
                        subtitle: { ru: bannerSubtitleRu, kg: bannerSubtitleRu },
                        imageUrl: bannerImageUrl,
                      }),
                    });
                    setBannerTitleRu('');
                    setBannerSubtitleRu('');
                    await loadDashboard();
                    await refreshStore();
                    notify('Баннер добавлен.');
                  }}
                  className="bg-[#064B40] px-4 py-2 text-xs font-semibold text-white"
                >
                  Добавить баннер
                </button>
              </div>

              <div className="mt-5 space-y-2">
                {dashboard.banners.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between border border-[#064B40]/10 p-3 text-xs"
                  >
                    <div>
                      <p className="font-semibold">{b.title.ru}</p>
                      <p className="text-[#052F29]/70">{b.subtitle.ru}</p>
                    </div>
                    <button
                      type="button"
                      onClick={async () => {
                        await fetch(`/api/admin/banners/${b.id}`, {
                          method: 'DELETE',
                          headers: { Authorization: `Bearer ${adminToken}` },
                        });
                        await loadDashboard();
                        await refreshStore();
                      }}
                      aria-label={`Удалить баннер ${b.title.ru}`}
                      className="p-1 text-red-700"
                    >
                      <Trash2 className="h-4 w-4" />
                    </button>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* 6. Instagram & Reviews */}
          {tab === 'social' && (
            <div className="grid grid-cols-1 gap-8 lg:grid-cols-2">
              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium">
                  Публикации Instagram (@novante.skincare)
                </h2>
                <p className="mt-1 text-xs text-[#052F29]/70">
                  Meta Graph API:{' '}
                  {dashboard.instagramGraphConnected
                    ? 'Подключён'
                    : 'Токен INSTAGRAM_ACCESS_TOKEN не задан — используйте ручное добавление реальных постов.'}
                </p>

                <div className="mt-4 space-y-3">
                  <div className="flex gap-2">
                    <input
                      type="text"
                      placeholder="URL изображения / обложки"
                      value={igMediaUrl}
                      onChange={(e) => setIgMediaUrl(e.target.value)}
                      className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs"
                    />
                    <label className="cursor-pointer border border-[#064B40] px-3 py-2 text-xs font-medium text-[#064B40]">
                      Файл
                      <input
                        type="file"
                        accept="image/png,image/jpeg,image/webp"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          if (f) void handleFileUpload(f, setIgMediaUrl);
                        }}
                      />
                    </label>
                  </div>

                  <input
                    type="url"
                    placeholder="Ссылка на публикацию (https://www.instagram.com/p/...)"
                    value={igPermalink}
                    onChange={(e) => setIgPermalink(e.target.value)}
                    className="w-full border border-[#064B40]/20 px-3 py-2 text-xs"
                  />

                  <div className="flex gap-2">
                    <select
                      value={igType}
                      onChange={(e) =>
                        setIgType(e.target.value as 'IMAGE' | 'REELS' | 'CAROUSEL')
                      }
                      className="border border-[#064B40]/20 px-3 py-2 text-xs"
                    >
                      <option value="IMAGE">Фото</option>
                      <option value="REELS">Reels</option>
                      <option value="CAROUSEL">Карусель</option>
                    </select>
                    <input
                      type="text"
                      placeholder="Текст / описание поста"
                      value={igCaption}
                      onChange={(e) => setIgCaption(e.target.value)}
                      className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs"
                    />
                  </div>

                  <button
                    type="button"
                    onClick={async () => {
                      if (!igMediaUrl.trim() || !igPermalink.trim()) return;
                      await fetch('/api/admin/instagram', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${adminToken}`,
                        },
                        body: JSON.stringify({
                          mediaUrl: igMediaUrl,
                          permalink: igPermalink,
                          caption: igCaption,
                          mediaType: igType,
                        }),
                      });
                      setIgMediaUrl('');
                      setIgCaption('');
                      await loadDashboard();
                      await refreshStore();
                      notify('Публикация добавлена.');
                    }}
                    className="w-full bg-[#064B40] px-4 py-2.5 text-xs font-semibold text-white"
                  >
                    Добавить публикацию
                  </button>
                </div>

                <div className="mt-5 space-y-2">
                  {dashboard.instagramPosts.map((post) => (
                    <div
                      key={post.id}
                      className="flex items-center justify-between border border-[#064B40]/10 p-2.5 text-xs"
                    >
                      <span className="truncate pr-3">{post.caption || post.permalink}</span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/instagram/${post.id}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${adminToken}` },
                          });
                          await loadDashboard();
                          await refreshStore();
                        }}
                        aria-label="Удалить пост"
                        className="text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                  ))}
                </div>
              </div>

              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium">Модерация отзывов</h2>
                <div className="mt-4 space-y-3">
                  {dashboard.reviews.map((rev) => (
                    <div key={rev.id} className="border border-[#064B40]/10 p-4 text-xs">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">
                          {rev.authorName} · {rev.rating}/5
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/reviews/${rev.id}`, {
                                method: 'PATCH',
                                headers: {
                                  'Content-Type': 'application/json',
                                  Authorization: `Bearer ${adminToken}`,
                                },
                                body: JSON.stringify({ approved: !rev.approved }),
                              });
                              await loadDashboard();
                              await refreshStore();
                            }}
                            className={`inline-flex items-center gap-1 px-2.5 py-1 text-[11px] font-semibold ${
                              rev.approved
                                ? 'bg-[#064B40] text-white'
                                : 'border border-[#064B40] text-[#064B40]'
                            }`}
                          >
                            <Check className="h-3 w-3" />
                            <span>{rev.approved ? 'Опубликован' : 'Одобрить'}</span>
                          </button>
                          <button
                            type="button"
                            onClick={async () => {
                              await fetch(`/api/admin/reviews/${rev.id}`, {
                                method: 'DELETE',
                                headers: { Authorization: `Bearer ${adminToken}` },
                              });
                              await loadDashboard();
                              await refreshStore();
                            }}
                            aria-label="Удалить отзыв"
                            className="p-1 text-red-700"
                          >
                            <Trash2 className="h-4 w-4" />
                          </button>
                        </div>
                      </div>
                      <p className="mt-2 text-[#052F29]/80">{rev.comment}</p>
                    </div>
                  ))}
                </div>
              </div>
            </div>
          )}

          {/* 7. WhatsApp Settings & Promos */}
          {tab === 'settings' && (
            <div className="grid grid-cols-1 gap-8 md:grid-cols-2">
              <div className="space-y-3 border border-[#064B40]/15 bg-white p-6 md:col-span-2">
                <h2 className="font-editorial text-2xl font-medium">Бегущая строка над меню</h2>
                <label className="flex items-center gap-2 text-xs text-[#052F29]">
                  <input
                    type="checkbox"
                    checked={annEnabled}
                    onChange={(e) => setAnnEnabled(e.target.checked)}
                    className="accent-[#064B40]"
                  />
                  Показывать бегущую строку на сайте
                </label>
                <label className="block text-xs text-[#052F29]/75">
                  Сообщения — каждое с новой строки (до {MAX_ANNOUNCEMENT_ITEMS}, до {MAX_ANNOUNCEMENT_LENGTH}{' '}
                  символов). Значок ✦ и разделители добавятся сами.
                  <textarea
                    value={annText}
                    onChange={(e) => setAnnText(e.target.value)}
                    rows={6}
                    className="mt-1.5 w-full border border-[#064B40]/20 px-3 py-2 text-sm text-[#052F29]"
                  />
                </label>
                <div className="flex flex-wrap gap-2">
                  <button
                    type="button"
                    disabled={annSaving}
                    onClick={() => void handleSaveAnnouncement()}
                    className="bg-[#064B40] px-4 py-2 text-xs font-semibold text-white hover:bg-[#05382F] disabled:opacity-50"
                  >
                    {annSaving ? 'Сохранение…' : 'Сохранить бегущую строку'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setAnnText(DEFAULT_ANNOUNCEMENT_ITEMS.join('\n'))}
                    className="border border-[#064B40]/30 px-4 py-2 text-xs font-semibold text-[#064B40] hover:bg-[#F5F6F4]"
                  >
                    Вернуть текст по умолчанию
                  </button>
                </div>
              </div>
              <div className="space-y-3 border border-[#064B40]/15 bg-white p-6 md:col-span-2">
                <h2 className="font-editorial text-2xl font-medium">Уведомления в Telegram</h2>
                {dashboard.telegramConfigured ? (
                  <p className="text-xs text-[#052F29]/75">
                    Подключено: о каждом новом заказе (и об онлайн-оплате) придёт сообщение в Telegram.
                  </p>
                ) : (
                  <p className="text-xs text-amber-900">
                    Не настроено. Добавьте в переменные окружения хостинга TELEGRAM_BOT_TOKEN (от @BotFather) и
                    TELEGRAM_CHAT_ID, затем сделайте новый деплой.
                  </p>
                )}
                <button
                  type="button"
                  disabled={!dashboard.telegramConfigured}
                  onClick={async () => {
                    const res = await fetch('/api/admin/telegram/test', {
                      method: 'POST',
                      headers: { Authorization: `Bearer ${adminToken}` },
                    });
                    const data = (await res.json().catch(() => ({}))) as { error?: string };
                    if (res.ok) notify('Тестовое сообщение отправлено в Telegram.');
                    else setActionError(data.error || 'Не удалось отправить сообщение.');
                  }}
                  className="border border-[#064B40] px-4 py-2 text-xs font-semibold text-[#064B40] hover:bg-[#064B40] hover:text-white disabled:opacity-40"
                >
                  Отправить тестовое сообщение
                </button>
              </div>
              <form
                onSubmit={(e) => void handleSaveSettings(e)}
                className="space-y-4 border border-[#064B40]/15 bg-white p-6"
              >
                <h2 className="font-editorial text-2xl font-medium">WhatsApp и доставка</h2>
                <div>
                  <label className="block text-xs font-medium">
                    Официальный номер WhatsApp магазина (например, +996777660601)
                  </label>
                  <input
                    type="text"
                    value={whatsappInput}
                    onChange={(e) => setWhatsappInput(e.target.value)}
                    placeholder="+996777660601"
                    className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-sm"
                  />
                </div>
                <div className="grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-medium">Стоимость доставки (сом)</label>
                    <input
                      type="number"
                      value={deliveryFeeInput}
                      onChange={(e) => setDeliveryFeeInput(e.target.value)}
                      className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-sm"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-medium">
                      Бесплатная доставка от (сом)
                    </label>
                    <input
                      type="number"
                      value={freeThresholdInput}
                      onChange={(e) => setFreeThresholdInput(e.target.value)}
                      className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-sm"
                    />
                  </div>
                </div>
                <button
                  type="submit"
                  className="bg-[#064B40] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white"
                >
                  Сохранить настройки
                </button>
              </form>

              <div className="border border-[#064B40]/15 bg-white p-6">
                <h2 className="font-editorial text-2xl font-medium">Промокоды</h2>
                <div className="mt-4 flex gap-2">
                  <input
                    type="text"
                    placeholder="Код (NOVANTE15)"
                    value={promoCode}
                    onChange={(e) => setPromoCode(e.target.value)}
                    className="flex-1 border border-[#064B40]/20 px-3 py-2 text-xs uppercase"
                  />
                  <input
                    type="number"
                    placeholder="%"
                    value={promoPercent}
                    onChange={(e) => setPromoPercent(e.target.value)}
                    className="w-16 border border-[#064B40]/20 px-2 py-2 text-xs"
                  />
                  <input
                    type="number"
                    placeholder="Мин. сом"
                    value={promoMinOrder}
                    onChange={(e) => setPromoMinOrder(e.target.value)}
                    className="w-24 border border-[#064B40]/20 px-2 py-2 text-xs"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      if (!promoCode.trim()) return;
                      await fetch('/api/admin/promos', {
                        method: 'POST',
                        headers: {
                          'Content-Type': 'application/json',
                          Authorization: `Bearer ${adminToken}`,
                        },
                        body: JSON.stringify({
                          code: promoCode,
                          discountPercent: Number(promoPercent),
                          minOrderKgs: Number(promoMinOrder),
                        }),
                      });
                      setPromoCode('');
                      await loadDashboard();
                      await refreshStore();
                      notify('Промокод добавлен.');
                    }}
                    className="bg-[#064B40] px-4 py-2 text-xs font-semibold text-white"
                  >
                    <Plus className="h-4 w-4" />
                  </button>
                </div>

                <ul className="mt-4 divide-y divide-[#064B40]/10 text-xs">
                  {dashboard.promoCodes.map((p) => (
                    <li key={p.code} className="flex items-center justify-between py-2.5">
                      <span>
                        <strong>{p.code}</strong> — −{p.discountPercent}% (от{' '}
                        {formatPriceKgs(p.minOrderKgs, 'ru')})
                      </span>
                      <button
                        type="button"
                        onClick={async () => {
                          await fetch(`/api/admin/promos/${p.code}`, {
                            method: 'DELETE',
                            headers: { Authorization: `Bearer ${adminToken}` },
                          });
                          await loadDashboard();
                          await refreshStore();
                        }}
                        aria-label={`Удалить промокод ${p.code}`}
                        className="text-red-700"
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </li>
                  ))}
                </ul>
              </div>

              <form
                onSubmit={async (e) => {
                  e.preventDefault();
                  if (!adminToken) return;
                  setActionError(null);
                  try {
                    const res = await fetch('/api/admin/change-password', {
                      method: 'POST',
                      headers: {
                        'Content-Type': 'application/json',
                        Authorization: `Bearer ${adminToken}`,
                      },
                      body: JSON.stringify({ newPassword: newAdminPassword }),
                    });
                    const data = (await res.json()) as { ok?: boolean; error?: string };
                    if (!res.ok || !data.ok) {
                      throw new Error(data.error || 'Не удалось обновить пароль.');
                    }
                    setNewAdminPassword('');
                    notify(
                      isKg
                        ? 'Администратор сырсөзү жаңыртылды.'
                        : 'Пароль администратора обновлён.'
                    );
                  } catch (err) {
                    setActionError(
                      err instanceof Error ? err.message : 'Ошибка обновления пароля.'
                    );
                  }
                }}
                className="space-y-4 border border-[#064B40]/15 bg-white p-6 md:col-span-2"
              >
                <h2 className="font-editorial text-2xl font-medium">
                  {isKg ? 'Администратор сырсөзүн өзгөртүү' : 'Смена пароля администратора'}
                </h2>
                <div className="flex flex-col gap-3 sm:flex-row sm:items-end">
                  <div className="flex-1">
                    <label className="block text-xs font-medium">
                      {isKg ? 'Жаңы сырсөз (кеминде 6 белги)' : 'Новый пароль (минимум 6 символов)'}
                    </label>
                    <input
                      type="password"
                      required
                      minLength={6}
                      value={newAdminPassword}
                      onChange={(e) => setNewAdminPassword(e.target.value)}
                      placeholder="••••••"
                      className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-sm"
                    />
                  </div>
                  <button
                    type="submit"
                    className="bg-[#064B40] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#083D35]"
                  >
                    {isKg ? 'Сырсөздү сактоо' : 'Обновить пароль'}
                  </button>
                </div>
              </form>
            </div>
          )}
        </div>
      )}
    </main>
  );
}

function BranchEditorCard({
  branch,
  isKg,
  canDelete,
  uploading,
  onUploadFile,
  onSave,
  onDelete,
}: {
  branch: StoreBranch;
  isKg: boolean;
  canDelete: boolean;
  uploading: boolean;
  onUploadFile: (file: File, onUrl: (url: string) => void | Promise<void>) => Promise<void>;
  onSave: (branch: StoreBranch, customMsg?: string) => Promise<void>;
  onDelete: (id: string) => Promise<void>;
}) {
  const [nameRu, setNameRu] = useState(branch.name.ru);
  const [nameKg, setNameKg] = useState(branch.name.kg);
  const [streetRu, setStreetRu] = useState(branch.streetAddress.ru);
  const [streetKg, setStreetKg] = useState(branch.streetAddress.kg);
  const [landmarkRu, setLandmarkRu] = useState(branch.mallOrLandmark.ru);
  const [houseNumber, setHouseNumber] = useState(branch.houseNumber);
  const [verified, setVerified] = useState(branch.houseNumberVerified);
  const [cityRu, setCityRu] = useState(branch.city.ru);
  const [hoursRu, setHoursRu] = useState(branch.hours.ru);
  const [mapQuery, setMapQuery] = useState(branch.mapSearchQuery);
  const [imageUrl, setImageUrl] = useState(branch.imageUrl);
  const [confirmDelete, setConfirmDelete] = useState(false);

  useEffect(() => {
    setNameRu(branch.name.ru);
    setNameKg(branch.name.kg);
    setStreetRu(branch.streetAddress.ru);
    setStreetKg(branch.streetAddress.kg);
    setLandmarkRu(branch.mallOrLandmark.ru);
    setHouseNumber(branch.houseNumber);
    setVerified(branch.houseNumberVerified);
    setCityRu(branch.city.ru);
    setHoursRu(branch.hours.ru);
    setMapQuery(branch.mapSearchQuery);
    setImageUrl(branch.imageUrl);
  }, [branch]);

  const buildBranchPayload = (overrideImageUrl?: string): StoreBranch => ({
    ...branch,
    name: {
      ru: nameRu.trim() || branch.name.ru,
      kg: nameKg.trim() || nameRu.trim() || branch.name.kg,
    },
    streetAddress: {
      ru: streetRu.trim(),
      kg: streetKg.trim() || streetRu.trim(),
    },
    mallOrLandmark: {
      ru: landmarkRu.trim(),
      kg: landmarkRu.trim(),
    },
    houseNumber: houseNumber.trim(),
    houseNumberVerified: verified,
    city: {
      ru: cityRu.trim() || 'Бишкек, Кыргызстан',
      kg: cityRu.trim() || 'Бишкек, Кыргызстан',
    },
    hours: {
      ru: hoursRu.trim() || 'Ежедневно с 10:00 до 21:00',
      kg: branch.hours.kg,
    },
    mapSearchQuery: mapQuery.trim(),
    imageUrl: overrideImageUrl !== undefined ? overrideImageUrl : imageUrl.trim(),
  });

  return (
    <div
      data-branch-card={branch.id}
      className="border border-[#064B40]/15 bg-white p-6 space-y-4"
    >
      <div className="flex items-start justify-between gap-3">
        <div>
          <p className="text-[11px] font-semibold uppercase tracking-wider text-[#064B40]">
            {branch.id}
          </p>
          <h3 className="font-editorial text-2xl font-medium text-[#052F29]">
            {isKg ? nameKg || nameRu : nameRu}
          </h3>
        </div>

        {canDelete && (
          confirmDelete ? (
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => void onDelete(branch.id)}
                className="bg-red-700 px-2.5 py-1 text-xs font-semibold text-white"
              >
                {isKg ? 'Өчүрүү?' : 'Точно?'}
              </button>
              <button
                type="button"
                onClick={() => setConfirmDelete(false)}
                className="border border-[#064B40]/20 px-2 py-1 text-xs"
              >
                ×
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={() => setConfirmDelete(true)}
              aria-label={`${isKg ? 'Өчүрүү' : 'Удалить филиал'} ${nameRu}`}
              className="inline-flex items-center gap-1 border border-red-200 px-2.5 py-1 text-xs text-red-700 hover:bg-red-50"
            >
              <Trash2 className="h-3.5 w-3.5" />
              <span>{isKg ? 'Өчүрүү' : 'Удалить'}</span>
            </button>
          )
        )}
      </div>

      {/* Original Branch Photo Manager */}
      <div className="border border-[#064B40]/15 bg-[#F6F8F6] p-3">
        <p className="mb-2 text-xs font-semibold text-[#052F29]">
          {isKg ? 'Филиалдын чыныгы сүрөтү' : 'Оригинальная фотография филиала'}
        </p>
        <div className="aspect-[4/3] w-full overflow-hidden bg-white">
          {imageUrl ? (
            <img
              src={imageUrl}
              alt={nameRu}
              referrerPolicy="no-referrer"
              className="h-full w-full object-cover"
            />
          ) : (
            <div className="flex h-full flex-col items-center justify-center p-4 text-center text-[#052F29]/55">
              <ImagePlus className="h-7 w-7 text-[#064B40]/60" />
              <span className="mt-2 text-xs">
                {isKg ? 'Сүрөт жүктөлгөн эмес' : 'Фото не загружено'}
              </span>
            </div>
          )}
        </div>

        <div className="mt-3 flex flex-wrap items-center gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#064B40] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#083D35]">
            <Upload className="h-3.5 w-3.5" />
            <span>
              {uploading
                ? isKg
                  ? 'Жүктөлүүдө...'
                  : 'Загрузка...'
                : imageUrl
                  ? isKg
                    ? 'Сүрөттү алмаштыруу'
                    : 'Заменить фото'
                  : isKg
                    ? 'Сүрөт жүктөө'
                    : 'Загрузить фото'}
            </span>
            <input
              type="file"
              aria-label={`Фото филиала ${nameRu}`}
              accept="image/png,image/jpeg,image/webp,image/avif"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0];
                if (f) {
                  void onUploadFile(f, async (uploadedUrl) => {
                    setImageUrl(uploadedUrl);
                    await onSave(
                      buildBranchPayload(uploadedUrl),
                      isKg
                        ? 'Филиалдын сүрөтү жаңыртылды!'
                        : 'Фотография филиала сохранена в базе!'
                    );
                  });
                }
              }}
            />
          </label>

          {imageUrl && (
            <button
              type="button"
              onClick={() => {
                setImageUrl('');
                void onSave(
                  buildBranchPayload(''),
                  isKg ? 'Филиалдын сүрөтү өчүрүлдү.' : 'Фотография филиала удалена.'
                );
              }}
              className="border border-red-300 bg-white px-3 py-2 text-xs font-medium text-red-700 hover:bg-red-50"
            >
              {isKg ? 'Сүрөттү өчүрүү' : 'Удалить фото'}
            </button>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Филиалдын аталышы (RU)' : 'Название филиала (RU)'}
          </label>
          <input
            type="text"
            value={nameRu}
            onChange={(e) => setNameRu(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Филиалдын аталышы (KG)' : 'Название филиала (KG)'}
          </label>
          <input
            type="text"
            value={nameKg}
            onChange={(e) => setNameKg(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Көчө / СБ (RU)' : 'Улица / ТЦ (RU)'}
          </label>
          <input
            type="text"
            value={streetRu}
            onChange={(e) => setStreetRu(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Көчө / СБ (KG)' : 'Улица / ТЦ (KG)'}
          </label>
          <input
            type="text"
            value={streetKg}
            onChange={(e) => setStreetKg(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Үй / бутик номери' : 'Номер дома / бутика'}
          </label>
          <input
            type="text"
            value={houseNumber}
            onChange={(e) => setHouseNumber(e.target.value)}
            placeholder="Например: 171/2"
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Багыт / ТЦ' : 'Ориентир / ТЦ'}
          </label>
          <input
            type="text"
            value={landmarkRu}
            onChange={(e) => setLandmarkRu(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <label className="flex items-center gap-2 text-xs font-medium text-[#064B40]">
        <input
          type="checkbox"
          checked={verified}
          onChange={(e) => setVerified(e.target.checked)}
          className="accent-[#064B40]"
        />
        <span>
          {isKg
            ? 'Үй номери текшерилген жана сайтта көрсөтүлөт'
            : 'Номер дома проверен и разрешён к публикации на сайте'}
        </span>
      </label>

      <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
        <div>
          <label className="block text-xs font-medium">{isKg ? 'Шаар' : 'Город'}</label>
          <input
            type="text"
            value={cityRu}
            onChange={(e) => setCityRu(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
        <div>
          <label className="block text-xs font-medium">
            {isKg ? 'Иш графиги' : 'График работы'}
          </label>
          <input
            type="text"
            value={hoursRu}
            onChange={(e) => setHoursRu(e.target.value)}
            className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
          />
        </div>
      </div>

      <div>
        <label className="block text-xs font-medium">
          {isKg ? 'Google Maps издөө суроосу' : 'Поисковый запрос для Google Maps'}
        </label>
        <input
          type="text"
          value={mapQuery}
          onChange={(e) => setMapQuery(e.target.value)}
          className="mt-1 w-full border border-[#064B40]/20 px-3 py-2 text-xs"
        />
      </div>

      <button
        type="button"
        onClick={() => void onSave(buildBranchPayload())}
        className="w-full bg-[#064B40] px-5 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#083D35]"
      >
        {isKg ? 'Филиалды сактоо' : 'Сохранить изменения филиала'}
      </button>
    </div>
  );
}

function NewBranchForm({
  isKg,
  uploading,
  onUploadFile,
  onCreate,
}: {
  isKg: boolean;
  uploading: boolean;
  onUploadFile: (file: File, onUrl: (url: string) => void | Promise<void>) => Promise<void>;
  onCreate: (payload: Partial<StoreBranch>) => Promise<boolean>;
}) {
  const [nameRu, setNameRu] = useState('');
  const [nameKg, setNameKg] = useState('');
  const [streetRu, setStreetRu] = useState('');
  const [houseNumber, setHouseNumber] = useState('');
  const [cityRu, setCityRu] = useState('Бишкек, Кыргызстан');
  const [hoursRu, setHoursRu] = useState('Ежедневно с 10:00 до 21:00');
  const [mapQuery, setMapQuery] = useState('');
  const [imageUrl, setImageUrl] = useState('');

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!nameRu.trim()) return;
    const ok = await onCreate({
      name: { ru: nameRu.trim(), kg: nameKg.trim() || nameRu.trim() },
      streetAddress: { ru: streetRu.trim(), kg: streetRu.trim() },
      mallOrLandmark: { ru: '', kg: '' },
      houseNumber: houseNumber.trim(),
      houseNumberVerified: true,
      city: { ru: cityRu.trim() || 'Бишкек, Кыргызстан', kg: cityRu.trim() || 'Бишкек, Кыргызстан' },
      hours: {
        ru: hoursRu.trim() || 'Ежедневно с 10:00 до 21:00',
        kg: 'Күн сайын саат 10:00дөн 21:00гө чейин',
      },
      mapSearchQuery:
        mapQuery.trim() || [streetRu.trim(), houseNumber.trim(), cityRu.trim()].filter(Boolean).join(', '),
      imageUrl: imageUrl.trim(),
    });
    if (ok) {
      setNameRu('');
      setNameKg('');
      setStreetRu('');
      setHouseNumber('');
      setMapQuery('');
      setImageUrl('');
    }
  };

  return (
    <form
      onSubmit={(e) => void handleSubmit(e)}
      className="border border-[#064B40]/15 bg-[#F6F8F6] p-6 space-y-4"
    >
      <h2 className="font-editorial text-2xl font-medium text-[#052F29]">
        {isKg ? 'Жаңы филиал кошуу' : 'Добавить новый филиал'}
      </h2>

      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-5">
          <p className="mb-2 text-xs font-semibold text-[#052F29]">
            {isKg ? 'Филиалдын сүрөтү' : 'Фотография нового филиала'}
          </p>
          <div className="border border-dashed border-[#064B40]/30 bg-white p-3">
            <div className="aspect-[4/3] w-full overflow-hidden bg-[#F5F6F4]">
              {imageUrl ? (
                <img src={imageUrl} alt="Новый филиал" className="h-full w-full object-cover" />
              ) : (
                <div className="flex h-full flex-col items-center justify-center p-4 text-center text-[#052F29]/55">
                  <ImagePlus className="h-7 w-7 text-[#064B40]/60" />
                  <span className="mt-2 text-xs">
                    {isKg ? 'Дүкөндүн чыныгы сүрөтүн тандаңыз' : 'Выберите оригинальное фото магазина'}
                  </span>
                </div>
              )}
            </div>
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <label className="inline-flex cursor-pointer items-center gap-1.5 bg-[#064B40] px-3.5 py-2 text-xs font-semibold text-white hover:bg-[#083D35]">
                <Upload className="h-3.5 w-3.5" />
                <span>
                  {uploading
                    ? isKg
                      ? 'Жүктөлүүдө...'
                      : 'Загрузка...'
                    : isKg
                      ? 'Сүрөт жүктөө'
                      : 'Загрузить фото'}
                </span>
                <input
                  type="file"
                  aria-label="Фотография нового филиала"
                  accept="image/png,image/jpeg,image/webp,image/avif"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void onUploadFile(f, setImageUrl);
                  }}
                />
              </label>
              {imageUrl && (
                <button
                  type="button"
                  onClick={() => setImageUrl('')}
                  className="border border-red-300 px-3 py-2 text-xs text-red-700"
                >
                  {isKg ? 'Өчүрүү' : 'Удалить фото'}
                </button>
              )}
            </div>
          </div>
        </div>

        <div className="space-y-3 lg:col-span-7">
          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium">
                {isKg ? 'Филиалдын аталышы (RU)' : 'Название филиала'}
              </label>
              <input
                type="text"
                required
                value={nameRu}
                onChange={(e) => setNameRu(e.target.value)}
                placeholder="Например: Филиал №3 — ТРЦ «Азия Молл»"
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">
                {isKg ? 'Кыргызча аталышы' : 'Название на кыргызском (необязательно)'}
              </label>
              <input
                type="text"
                value={nameKg}
                onChange={(e) => setNameKg(e.target.value)}
                placeholder="№3 филиал — «Азия Молл»"
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium">
                {isKg ? 'Көчө же СБ' : 'Улица или ТРЦ'}
              </label>
              <input
                type="text"
                required
                value={streetRu}
                onChange={(e) => setStreetRu(e.target.value)}
                placeholder="Например: пр. Ч. Айтматова"
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">
                {isKg ? 'Үй / бутик номери' : 'Номер дома / бутика'}
              </label>
              <input
                type="text"
                value={houseNumber}
                onChange={(e) => setHouseNumber(e.target.value)}
                placeholder="Например: 3, бутик 204"
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
            <div>
              <label className="block text-xs font-medium">{isKg ? 'Шаар' : 'Город'}</label>
              <input
                type="text"
                value={cityRu}
                onChange={(e) => setCityRu(e.target.value)}
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-medium">
                {isKg ? 'Иш графиги' : 'График работы'}
              </label>
              <input
                type="text"
                value={hoursRu}
                onChange={(e) => setHoursRu(e.target.value)}
                className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
              />
            </div>
          </div>

          <div>
            <label className="block text-xs font-medium">
              {isKg ? 'Google Maps издөө суроосу' : 'Поисковый запрос для Google Maps (необязательно)'}
            </label>
            <input
              type="text"
              value={mapQuery}
              onChange={(e) => setMapQuery(e.target.value)}
              placeholder="Бишкек, Кыргызстан"
              className="mt-1 w-full border border-[#064B40]/20 bg-white px-3 py-2 text-xs"
            />
          </div>

          <button
            type="submit"
            className="inline-flex items-center gap-2 bg-[#064B40] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#083D35]"
          >
            <Plus className="h-4 w-4" />
            <span>{isKg ? 'Филиал кошуу' : 'Добавить филиал'}</span>
          </button>
        </div>
      </div>
    </form>
  );
}
