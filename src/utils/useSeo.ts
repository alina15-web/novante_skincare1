import { useEffect } from 'react';
import { DEFAULT_DESCRIPTION, DEFAULT_TITLE } from './seoText';

function setMeta(selector: string, attr: 'name' | 'property', key: string, value: string) {
  let el = document.head.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attr, key);
    document.head.appendChild(el);
  }
  el.setAttribute('content', value);
}

/**
 * Keeps the tab title and description in step while navigating inside the app.
 * (Search engines get the same texts in the HTML from the server; see server/seo.ts.)
 * Pass null to restore the site defaults.
 */
export function useSeo(meta: { title: string; description: string } | null) {
  const title = meta?.title || DEFAULT_TITLE;
  const description = meta?.description || DEFAULT_DESCRIPTION;
  useEffect(() => {
    document.title = title;
    setMeta('meta[name="description"]', 'name', 'description', description);
    setMeta('meta[property="og:title"]', 'property', 'og:title', title);
    setMeta('meta[property="og:description"]', 'property', 'og:description', description);
  }, [title, description]);
}
