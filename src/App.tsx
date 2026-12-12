import React from 'react';
import { StoreProvider, useStore } from './context/StoreContext';
import { AdminView } from './components/AdminView';
import { AnnouncementBar } from './components/AnnouncementBar';
import { AiAssistantDrawer } from './components/AiAssistantDrawer';
import { CartDrawer } from './components/CartDrawer';
import { CatalogView } from './components/CatalogView';
import { CheckoutResultView } from './components/CheckoutResultView';
import { HomeView } from './components/HomeView';
import { InstagramView } from './components/InstagramView';
import {
  Footer,
  Header,
  SearchModal,
  WhatsAppPreviewModal,
} from './components/Layout';
import { LegalView, type LegalPage } from './components/LegalView';
import { LuxuryView } from './components/LuxuryView';
import { ProductDetailView } from './components/ProductDetailView';
import { StoresView } from './components/StoresView';
import { categorySeo, productSeo } from './utils/seoText';
import { useSeo } from './utils/useSeo';

function AppShell() {
  const { route: fullRoute, loading, error, refreshStore, gmpQuotaExceeded, products, categories, brands } =
    useStore();
  // navigate() may carry a query string (e.g. /catalog?q=…); pages match on the path.
  const route = fullRoute.split('?')[0];

  // Tab title / description for product and category pages (same texts as the server sends).
  let seo: { title: string; description: string } | null = null;
  if (route.startsWith('/product/')) {
    const slug = decodeURIComponent(route.slice('/product/'.length));
    const product = products.find((p) => p.slug === slug || p.id === slug);
    if (product) seo = productSeo(product);
  } else if (route.startsWith('/catalog/')) {
    const slug = decodeURIComponent(route.slice('/catalog/'.length));
    const cat = categories.find((c) => c.slug === slug);
    const brand = brands.find((b) => b.slug === slug);
    if (cat) seo = categorySeo(cat.name.ru, cat);
    else if (brand) seo = categorySeo(brand.name, { description: brand.description });
  }
  useSeo(seo);

  const renderPage = () => {
    if (route === '/' || route === '') {
      return <HomeView />;
    }
    if (route === '/catalog') {
      // Re-mount when the search in the address changes, so it is picked up.
      return <CatalogView key={fullRoute} />;
    }
    if (route.startsWith('/catalog/')) {
      const slug = decodeURIComponent(route.replace('/catalog/', '').split('?')[0]);
      return <CatalogView initialCategorySlug={slug} />;
    }
    if (route.startsWith('/product/')) {
      const slug = decodeURIComponent(route.replace('/product/', '').split('?')[0]);
      return <ProductDetailView slug={slug} />;
    }
    if (route === '/luxury') {
      return <LuxuryView />;
    }
    if (route === '/stores') {
      return <StoresView />;
    }
    if (route === '/instagram') {
      return <InstagramView />;
    }
    if (route === '/favorites') {
      return <CatalogView favoritesOnly />;
    }
    if (route === '/admin') {
      return <AdminView />;
    }
    if (route === '/checkout/success') {
      return <CheckoutResultView outcome="success" />;
    }
    if (route === '/checkout/cancel') {
      return <CheckoutResultView outcome="cancel" />;
    }
    if (route === '/checkout/finik') {
      return <CheckoutResultView outcome="finik" />;
    }
    if (route === '/legal/offer' || route === '/legal/privacy' || route === '/legal/returns') {
      return <LegalView page={route.replace('/legal/', '') as LegalPage} />;
    }
    return <HomeView />;
  };

  return (
    <div className="flex min-h-screen flex-col bg-[#F3F6F4] text-[#0E2B26]">
      {gmpQuotaExceeded && (
        <div className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm">
          <span>
            Google Maps Platform quota reached. If you are the app owner, visit{' '}
            <a
              href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
              target="_blank"
              rel="noopener noreferrer"
              className="underline font-semibold text-amber-950 hover:text-amber-800"
            >
              maps developer site
            </a>{' '}
            for instructions to update your account.
          </span>
        </div>
      )}

      <AnnouncementBar />
      <Header />

      {loading ? (
        <div className="flex flex-1 items-center justify-center py-28">
          <p className="text-sm tracking-widest uppercase text-[#153E38]">NOVANTÉ...</p>
        </div>
      ) : error ? (
        <div className="flex flex-1 flex-col items-center justify-center px-4 py-24 text-center">
          <p className="text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={() => void refreshStore()}
            className="mt-4 bg-[#153E38] px-6 py-2.5 text-xs font-semibold uppercase tracking-wider text-white hover:bg-[#10312C]"
          >
            Повторить
          </button>
        </div>
      ) : (
        <div className="flex-1">{renderPage()}</div>
      )}

      <Footer />
      <CartDrawer />
      <AiAssistantDrawer />
      <SearchModal />
      <WhatsAppPreviewModal />
    </div>
  );
}

export default function App() {
  return (
    <StoreProvider>
      <AppShell />
    </StoreProvider>
  );
}
