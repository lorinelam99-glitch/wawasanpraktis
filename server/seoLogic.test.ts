import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildAdsTxt,
  buildInitialPostsScript,
  buildRobotsTxt,
  buildSecurityHeaders,
  buildSitemapXml,
  injectSeoIntoHtml,
  isCrawlerUserAgent,
  resolveLcpPreloadImage,
  resolveSeoForPath,
  type SeoPostSummary,
} from './seoLogic';

const SAMPLE_POSTS: SeoPostSummary[] = [
  {
    id: 'p1',
    title: 'Menata Arus Kas Keluarga 50/30/20',
    slug: 'menata-arus-kas-keluarga-50-30-20',
    excerpt: 'Langkah sederhana membagi penghasilan rumah tangga agar akhir bulan tetap tenang.',
    content: '## Mengapa Arus Kas Penting\n\nMulai mencatat pengeluaran rutin setiap pekan.',
    category: 'Arus Kas',
    coverImage: '/src/assets/images/hero_finance_navy_1797702033082.jpg',
    authorName: 'Wawasan Praktis',
    publishedAt: '2026-12-10',
    status: 'published',
    readMinutes: 5,
    featured: true,
    source: 'cloud',
  },
  {
    id: 'p2-draft',
    title: 'Draf Rahasia Belum Terbit',
    slug: 'draf-rahasia',
    excerpt: 'Tidak boleh muncul di sitemap.',
    content: 'Isi draf.',
    category: 'Investasi',
    coverImage: '',
    authorName: 'Wawasan Praktis',
    publishedAt: '2026-12-18',
    status: 'draft',
    readMinutes: 3,
    source: 'cloud',
  },
];

test('buildRobotsTxt allows crawling public pages, blocks /api and /tulis, and declares sitemap', () => {
  const robots = buildRobotsTxt('https://wawasanpraktis.com/');
  assert.ok(robots.includes('User-agent: *'));
  assert.ok(robots.includes('Allow: /'));
  assert.ok(robots.includes('Disallow: /api/'));
  assert.ok(robots.includes('Disallow: /tulis'));
  assert.ok(robots.includes('Sitemap: https://wawasanpraktis.com/sitemap.xml'));
});

test('buildAdsTxt outputs valid Google AdSense publisher line', () => {
  const ads = buildAdsTxt();
  assert.equal(ads.trim(), 'google.com, pub-3908695246961205, DIRECT, f08c47fec0942fa0');
});

test('buildSitemapXml includes public pages and published articles only without fragments', () => {
  const xml = buildSitemapXml('https://wawasanpraktis.com', SAMPLE_POSTS);
  assert.ok(xml.startsWith('<?xml version="1.0" encoding="UTF-8"?>'));
  assert.ok(xml.includes('<loc>https://wawasanpraktis.com/</loc>'));
  assert.ok(xml.includes('<loc>https://wawasanpraktis.com/artikel</loc>'));
  assert.ok(xml.includes('<loc>https://wawasanpraktis.com/arus-kas</loc>'));
  assert.ok(xml.includes('<loc>https://wawasanpraktis.com/baca/menata-arus-kas-keluarga-50-30-20</loc>'));
  assert.equal(xml.includes('draf-rahasia'), false);
  assert.equal(xml.includes('/tulis'), false);
  assert.equal(xml.includes('#'), false);
});

test('isCrawlerUserAgent distinguishes search/AdSense bots from standard browsers', () => {
  assert.equal(
    isCrawlerUserAgent('Mozilla/5.0 (compatible; Googlebot/2.1; +http://www.google.com/bot.html)'),
    true
  );
  assert.equal(isCrawlerUserAgent('Mediapartners-Google'), true);
  assert.equal(
    isCrawlerUserAgent(
      'Mozilla/5.0 (Linux; Android 11; moto g power) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/136.0.0.0 Mobile Safari/537.36'
    ),
    false
  );
});

test('resolveLcpPreloadImage resolves local hero JPG to WebP for homepage and article pages', () => {
  const homePreload = resolveLcpPreloadImage('/', SAMPLE_POSTS);
  assert.deepEqual(homePreload, {
    href: '/src/assets/images/hero_finance_navy_1797702033082.webp',
    type: 'image/webp',
  });

  const articlePreload = resolveLcpPreloadImage('/baca/menata-arus-kas-keluarga-50-30-20', SAMPLE_POSTS);
  assert.deepEqual(articlePreload, {
    href: '/src/assets/images/hero_finance_navy_1797702033082.webp',
    type: 'image/webp',
  });
});

test('resolveSeoForPath & injectSeoIntoHtml differentiate crawler SSR vs browser zero-CLS hydration', () => {
  const baseHtml = `<!doctype html><html><head><title>Default</title><meta name="description" content="Default" /></head><body><div id="root"></div></body></html>`;

  const articleMeta = resolveSeoForPath(
    '/baca/menata-arus-kas-keluarga-50-30-20',
    'https://wawasanpraktis.com',
    SAMPLE_POSTS
  );
  assert.equal(articleMeta.ogType, 'article');
  assert.equal(
    articleMeta.canonicalUrl,
    'https://wawasanpraktis.com/baca/menata-arus-kas-keluarga-50-30-20'
  );
  assert.equal(articleMeta.robots, 'index, follow, max-image-preview:large');

  const crawlerRendered = injectSeoIntoHtml(baseHtml, articleMeta, { isCrawler: true });
  assert.ok(crawlerRendered.includes('<title>Menata Arus Kas Keluarga 50/30/20 — Wawasan Praktis</title>'));
  assert.ok(crawlerRendered.includes('<div id="root"><article'));
  assert.ok(crawlerRendered.includes('<h1>Menata Arus Kas Keluarga 50/30/20</h1>'));

  const browserRendered = injectSeoIntoHtml(baseHtml, articleMeta, {
    isCrawler: false,
    preloadImage: resolveLcpPreloadImage('/baca/menata-arus-kas-keluarga-50-30-20', SAMPLE_POSTS),
    initialCloudPosts: SAMPLE_POSTS,
    activeSlug: 'menata-arus-kas-keluarga-50-30-20',
  });
  assert.ok(browserRendered.includes('<div id="root"></div>'));
  assert.ok(browserRendered.includes('<noscript><article'));
  assert.ok(
    browserRendered.includes(
      '<link rel="preload" as="image" href="/src/assets/images/hero_finance_navy_1797702033082.webp" type="image/webp" fetchpriority="high" />'
    )
  );
  assert.ok(browserRendered.includes('window.__WP_INITIAL_POSTS__='));
  assert.equal(browserRendered.includes('draf-rahasia'), false);

  const studioMeta = resolveSeoForPath('/tulis', 'https://wawasanpraktis.com', SAMPLE_POSTS);
  assert.equal(studioMeta.robots, 'noindex, nofollow');
});

test('buildInitialPostsScript escapes script-breaking characters safely', () => {
  const xssPost: SeoPostSummary = {
    ...SAMPLE_POSTS[0],
    title: 'Test </script><script>alert(1)</script>',
  };
  const script = buildInitialPostsScript([xssPost]);
  assert.equal(script.includes('</script><script>'), false);
  assert.ok(script.includes('\\u003c/script\\u003e'));
});

test('buildSecurityHeaders emits COOP, CSP, HSTS, and nosniff without blocking popups or iframes', () => {
  const prodHeaders = buildSecurityHeaders(true, true);
  assert.equal(prodHeaders['X-Content-Type-Options'], 'nosniff');
  assert.equal(prodHeaders['Cross-Origin-Opener-Policy'], 'same-origin-allow-popups');
  assert.ok(prodHeaders['Strict-Transport-Security']?.includes('max-age=31536000'));
  assert.ok(prodHeaders['Content-Security-Policy']?.includes("object-src 'none'"));
  assert.ok(prodHeaders['Content-Security-Policy']?.includes('https://*.googlesyndication.com'));
  assert.equal('X-Frame-Options' in prodHeaders, false);
});

test('resolveSeoForPath resolves local asset OG images and returns HTTP 404 for unknown routes and missing slugs', () => {
  const articleSeo = resolveSeoForPath(
    '/baca/menata-arus-kas-keluarga-50-30-20',
    'https://wawasanpraktis.com',
    SAMPLE_POSTS
  );
  assert.equal(articleSeo.statusCode, 200);
  assert.equal(
    articleSeo.ogImage,
    'https://wawasanpraktis.com/src/assets/images/hero_finance_navy_1797702033082.jpg'
  );

  const missingSlug = resolveSeoForPath('/baca/artikel-tidak-ada', 'https://wawasanpraktis.com', SAMPLE_POSTS);
  assert.equal(missingSlug.statusCode, 404);
  assert.equal(missingSlug.robots, 'noindex, follow');

  const unknownPage = resolveSeoForPath('/halaman-tidak-ada', 'https://wawasanpraktis.com', SAMPLE_POSTS);
  assert.equal(unknownPage.statusCode, 404);
  assert.equal(unknownPage.robots, 'noindex, follow');

  const malformed = resolveSeoForPath('/baca/%E0%A4%A', 'https://wawasanpraktis.com', SAMPLE_POSTS);
  assert.equal(malformed.statusCode, 404);
  assert.equal(malformed.robots, 'noindex, follow');

  const preload = resolveLcpPreloadImage('/baca/%E0%A4%A', SAMPLE_POSTS);
  assert.equal(preload, null);
});


