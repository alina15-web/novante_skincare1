// Browser side of the paged catalog API (server: /api/products*).
import { useEffect, useState } from 'react';
import type { Product, SortOption } from '../types/store';

export interface ProductPage {
  items: Product[];
  total: number;
  page: number;
  pageSize: number;
  pages: number;
}

export interface CatalogParams {
  q?: string;
  category?: string;
  brand?: string;
  inStock?: boolean;
  luxury?: boolean;
  sort?: SortOption;
  page?: number;
  pageSize?: number;
}

export function catalogQueryString(params: object): string {
  const qs = new URLSearchParams();
  for (const [k, v] of Object.entries(params as Record<string, unknown>)) {
    if (v === undefined || v === null || v === '' || v === false || v === 'all') continue;
    qs.set(k, v === true ? '1' : String(v));
  }
  return qs.toString();
}

export async function fetchProductPage(params: CatalogParams, signal?: AbortSignal): Promise<ProductPage> {
  const res = await fetch(`/api/products?${catalogQueryString(params)}`, { signal });
  if (!res.ok) throw new Error('Не удалось загрузить товары.');
  return (await res.json()) as ProductPage;
}

export async function fetchProductsByIds(ids: string[]): Promise<Product[]> {
  const out: Product[] = [];
  for (let i = 0; i < ids.length; i += 200) {
    const part = ids.slice(i, i + 200);
    const res = await fetch(`/api/products/by-ids?ids=${part.map(encodeURIComponent).join(',')}`);
    if (!res.ok) throw new Error('Не удалось загрузить товары.');
    out.push(...((await res.json()) as { items: Product[] }).items);
  }
  return out;
}

export async function fetchProduct(slug: string): Promise<Product | null> {
  const res = await fetch(`/api/products/${encodeURIComponent(slug)}`);
  if (res.status === 404) return null;
  if (!res.ok) throw new Error('Не удалось загрузить товар.');
  return ((await res.json()) as { product: Product }).product;
}

/**
 * Loads one catalog page for the given filters; refetches when they change (search text is
 * debounced) and ignores out-of-order answers.
 */
export function useProductPage(params: CatalogParams | null, onLoaded?: (items: Product[]) => void) {
  const [data, setData] = useState<ProductPage | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const key = params ? catalogQueryString(params) : null;

  useEffect(() => {
    if (key === null || !params) return;
    const ctrl = new AbortController();
    const delay = params.q ? 250 : 0;
    setLoading(true);
    const timer = setTimeout(() => {
      fetchProductPage(params, ctrl.signal)
        .then((page) => {
          setData(page);
          setError(null);
          onLoaded?.(page.items);
        })
        .catch((err) => {
          if (!ctrl.signal.aborted) setError(err instanceof Error ? err.message : String(err));
        })
        .finally(() => {
          if (!ctrl.signal.aborted) setLoading(false);
        });
    }, delay);
    return () => {
      clearTimeout(timer);
      ctrl.abort();
    };
    // The serialized key captures every parameter.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key]);

  return { data, loading, error };
}
