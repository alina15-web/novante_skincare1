// Run: node --import tsx --test server/seo.test.ts
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { injectMeta, isIndexableHost, robotsTxt } from './seo';
import { categorySeo, productSeo } from '../src/utils/seoText';
import type { Product } from '../src/types/store';

test('only the main .kg domain is indexable', () => {
  delete process.env.SITE_URL;
  assert.equal(isIndexableHost('novante.kg'), true);
  assert.equal(isIndexableHost('www.novante.kg'), true);
  assert.equal(isIndexableHost('novante-skincare.vercel.app'), false);
  assert.equal(isIndexableHost('novante-skincare-abc123-team.vercel.app'), false);
  assert.equal(isIndexableHost('localhost:3000'), false);

  process.env.SITE_URL = 'https://novante.kg';
  assert.equal(isIndexableHost('novante.kg'), true);
  assert.equal(isIndexableHost('www.novante.kg'), true);
  assert.equal(isIndexableHost('other-shop.kg'), false);
  assert.equal(isIndexableHost('novante-skincare.vercel.app'), false);
  delete process.env.SITE_URL;
});

test('robots.txt closes admin, cart and checkout and points to the sitemap', () => {
  const txt = robotsTxt('https://novante.kg');
  for (const line of ['Disallow: /admin', 'Disallow: /cart', 'Disallow: /checkout', 'Sitemap: https://novante.kg/sitemap.xml']) {
    assert.ok(txt.split('\n').includes(line), line);
  }
  assert.ok(!/Disallow: \/product/.test(txt));
  assert.ok(!/^Disallow: \/$/m.test(txt));
});

const product = {
  id: 'p1',
  slug: 'veranum-serum',
  sku: 'VR-1',
  name: { ru: 'Сыворотка с ниацинамидом "Glow"', kg: '', en: '', ko: '' },
  brandSlug: 'veranum',
  brandName: 'VERANUM',
  categorySlugs: [],
  priceKgs: 2450,
  volume: '30 мл',
  imageUrl: '/img.jpg',
  description: { ru: 'Выравнивает тон кожи и сужает поры. '.repeat(10), kg: '', en: '', ko: '' },
  howToUse: { ru: '', kg: '', en: '', ko: '' },
  stock: 3,
  isLuxury: false,
  isBestseller: false,
  isNew: false,
  skinTypes: [],
  concerns: [],
  createdAt: '',
} as Product;

test('product title and description mention Bishkek, the price and stay short', () => {
  const { title, description } = productSeo(product);
  assert.match(title, /^VERANUM Сыворотка с ниацинамидом "Glow", 30 мл — купить в Бишкеке/);
  assert.match(description, /2 450 сом/);
  assert.match(description, /в наличии в Бишкеке/);
  assert.ok(description.length <= 200, String(description.length));
  assert.match(categorySeo('Кремы').title, /Кремы — купить в Бишкеке/);
});

test('meta tags are replaced and escaped in the HTML', () => {
  const base =
    '<html><head><title>Old</title>\n<meta name="description" content="old" />\n<meta property="og:title" content="old" />\n</head><body></body></html>';
  const html = injectMeta(base, {
    title: 'A "quoted" <b> title',
    description: 'Desc & more',
    canonical: 'https://novante.kg/product/x',
    jsonLd: { name: '</script><script>alert(1)</script>' },
  });
  assert.match(html, /<title>A &quot;quoted&quot; &lt;b&gt; title<\/title>/);
  assert.match(html, /<meta name="description" content="Desc &amp; more" \/>/);
  assert.match(html, /<link rel="canonical" href="https:\/\/novante.kg\/product\/x" \/>/);
  assert.ok(!html.includes('</script><script>alert'));
  assert.equal((html.match(/<title>/g) || []).length, 1);
});

test('product photo replaces the default link-preview image', () => {
  const html = `<head>
    <title>x</title>
    <meta name="description" content="x" />
    <meta property="og:title" content="x" />
    <meta property="og:description" content="x" />
    <meta property="og:type" content="website" />
    <meta property="og:image" content="https://novante.kg/og-image.jpg" />
    <meta property="og:image:width" content="1200" />
    <meta property="og:image:height" content="630" />
    <meta property="og:image:type" content="image/jpeg" />
    <meta property="og:image:alt" content="NOVANTÉ" />
    <meta name="twitter:title" content="x" />
    <meta name="twitter:description" content="x" />
    <meta name="twitter:image" content="https://novante.kg/og-image.jpg" />
  </head>`;
  const plain = injectMeta(html, { title: 'Каталог', description: 'd' });
  assert.match(plain, /og:image" content="https:\/\/novante\.kg\/og-image\.jpg"/);
  assert.match(plain, /og:image:width/);

  const out = injectMeta(html, { title: 'Крем', description: 'd', image: 'https://novante.kg/uploads/a.jpg' });
  assert.equal(out.match(/property="og:image"/g)?.length, 1);
  assert.match(out, /og:image" content="https:\/\/novante\.kg\/uploads\/a\.jpg"/);
  assert.match(out, /twitter:image" content="https:\/\/novante\.kg\/uploads\/a\.jpg"/);
  assert.doesNotMatch(out, /og:image:(width|height|type)/);
});
