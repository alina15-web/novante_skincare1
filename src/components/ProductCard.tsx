import React, { useState } from 'react';
import { Heart, MessageCircle, ShoppingBag } from 'lucide-react';
import { useStore } from '../context/StoreContext';
import type { Product } from '../types/store';
import { formatPriceKgs } from '../utils/commerce';
import { t, loc } from '../utils/i18n';
import { photoSources } from '../utils/images';

interface ProductCardProps {
  product: Product;
  variant?: 'light' | 'luxury';
}

export function ProductCard({ product, variant = 'light' }: ProductCardProps) {
  const {
    lang,
    navigate,
    addToCart,
    favorites,
    toggleFavorite,
    triggerWhatsAppProductOrder,
  } = useStore();
  const labels = t(lang);
  const [imgFailed, setImgFailed] = useState(false);

  const isFav = favorites.includes(product.id);
  const inStock = product.stock > 0;
  const isLuxuryTheme = variant === 'luxury';

  return (
    <article
      className={`group flex min-w-0 flex-col justify-between transition-transform duration-200 hover:-translate-y-0.5 ${
        isLuxuryTheme
          ? 'bg-[#10312C] border border-[#D9C7A0]/25 text-white'
          : 'bg-white border border-[#153E38]/12 text-[#0E2B26]'
      }`}
    >
      <div>
        <div
          className={`relative aspect-[4/3] w-full overflow-hidden ${
            isLuxuryTheme ? 'bg-[#153E38]' : 'bg-[#EEF2EF]'
          }`}
        >
          {!imgFailed && product.imageUrl ? (
            <img
              {...photoSources(product.imageUrl, '(min-width: 1024px) 400px, 50vw')}
              alt={loc(product.name, lang)}
              referrerPolicy="no-referrer"
              onError={() => setImgFailed(true)}
              className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
              loading="lazy"
            />
          ) : (
            <div className="flex h-full w-full flex-col items-center justify-center bg-gradient-to-br from-[#153E38]/15 via-[#B7CBB8]/25 to-[#D9C7A0]/20 p-3 text-center md:p-6">
              <span className="font-editorial text-base tracking-wide md:text-xl text-[#153E38]">
                {product.brandName}
              </span>
              <span className="mt-1 line-clamp-2 text-[11px] text-[#0E2B26]/70 md:text-xs">{loc(product.name, lang)}</span>
            </div>
          )}

          <button
            type="button"
            onClick={() => toggleFavorite(product.id)}
            aria-label={`${labels.navFavorites}: ${loc(product.name, lang)}`}
            className={`absolute top-2 right-2 flex h-9 w-9 md:top-3 md:right-3 md:h-10 md:w-10 items-center justify-center rounded-full transition-colors ${
              isFav
                ? 'bg-[#153E38] text-white'
                : 'bg-white/90 text-[#0E2B26] hover:bg-white'
            }`}
          >
            <Heart className={`h-4 w-4 ${isFav ? 'fill-current' : ''}`} />
          </button>
        </div>

        <div className="p-2.5 md:p-5">
          <div
            className={`flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[10px] md:gap-2 md:text-xs ${
              isLuxuryTheme ? 'text-[#D9C7A0]' : 'text-[#153E38]/75'
            }`}
          >
            <span className="font-semibold tracking-wider uppercase">{product.brandName}</span>
            {product.volume && (
              <>
                <span aria-hidden="true">·</span>
                <span>{product.volume}</span>
              </>
            )}
            <span aria-hidden="true" className="hidden md:inline">·</span>
            <span className={`w-full md:w-auto ${inStock ? '' : 'opacity-70'}`}>
              {inStock ? `${labels.inStock} (${product.stock})` : labels.outOfStock}
            </span>
          </div>

          <h3 className="mt-1.5 line-clamp-2 text-[13px] font-medium leading-snug break-words md:mt-2 md:text-lg">
            <a
              href={`/product/${product.slug}`}
              onClick={(e) => {
                e.preventDefault();
                navigate(`/product/${product.slug}`);
              }}
              className="hover:underline"
            >
              {loc(product.name, lang)}
            </a>
          </h3>

          <p
            className={`mt-2 hidden text-sm leading-relaxed md:line-clamp-2 ${
              isLuxuryTheme ? 'text-white/75' : 'text-[#0E2B26]/70'
            }`}
          >
            {loc(product.description, lang)}
          </p>
        </div>
      </div>

      <div
        className={`border-t p-2.5 md:px-5 md:py-4 ${
          isLuxuryTheme ? 'border-[#D9C7A0]/20' : 'border-[#153E38]/10'
        }`}
      >
        <div className="flex flex-wrap items-baseline justify-between gap-x-2 gap-y-0.5 md:gap-x-3">
          <span
            className={`tabular-nums whitespace-nowrap text-sm font-semibold md:text-lg ${
              isLuxuryTheme ? 'text-[#D9C7A0]' : 'text-[#153E38]'
            }`}
          >
            {formatPriceKgs(product.priceKgs, lang)}
          </span>
          <a
            href={`/product/${product.slug}`}
            onClick={(e) => {
              e.preventDefault();
              navigate(`/product/${product.slug}`);
            }}
            className={`text-[11px] font-medium underline underline-offset-4 md:text-xs whitespace-nowrap shrink-0 ${
              isLuxuryTheme
                ? 'text-white/85 hover:text-[#D9C7A0]'
                : 'text-[#153E38] hover:text-[#0E2B26]'
            }`}
          >
            {labels.details}
          </a>
        </div>

        <div className="mt-2 flex flex-col gap-1.5 md:mt-3 md:flex-row md:flex-wrap md:items-center">
          <button
            type="button"
            disabled={!inStock}
            onClick={() => addToCart(product.id, 1)}
            className={`flex min-h-9 items-center justify-center gap-1.5 px-1.5 py-1.5 text-[11px] font-medium leading-tight transition-colors md:grow-[3] md:px-2.5 md:py-2.5 md:whitespace-nowrap disabled:cursor-not-allowed disabled:opacity-45 ${
              isLuxuryTheme
                ? 'bg-[#D9C7A0] text-[#0E2B26] hover:bg-[#e5d5b3]'
                : 'bg-[#153E38] text-white hover:bg-[#10312C]'
            }`}
          >
            <ShoppingBag className="h-3.5 w-3.5 shrink-0" />
            <span>{labels.addToCart}</span>
          </button>

          <button
            type="button"
            onClick={() => triggerWhatsAppProductOrder(product)}
            className={`flex min-h-9 items-center justify-center gap-1.5 border px-1.5 py-1.5 text-[11px] font-medium leading-tight transition-colors md:grow md:px-2.5 md:py-2.5 md:whitespace-nowrap ${
              isLuxuryTheme
                ? 'border-[#D9C7A0]/50 text-[#D9C7A0] hover:bg-[#D9C7A0]/10'
                : 'border-[#153E38]/30 text-[#153E38] hover:bg-[#B7CBB8]/25'
            }`}
          >
            <MessageCircle className="h-3.5 w-3.5 shrink-0" />
            <span>WhatsApp</span>
          </button>
        </div>
      </div>
    </article>
  );
}
