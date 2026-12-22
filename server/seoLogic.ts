export interface SeoPostSummary {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: string;
  coverImage: string;
  authorName: string;
  publishedAt: string;
  status: 'draft' | 'published';
  readMinutes: number;
  featured?: boolean;
  tags?: string[];
  authorId?: string;
  likesCount?: number;
  source?: 'cloud' | 'local';
}

export interface PageSeoMeta {
  title: string;
  description: string;
  canonicalUrl: string;
  ogType: 'website' | 'article';
  ogImage: string;
  robots: string;
  jsonLd: Record<string, unknown> | null;
  fallbackHtml: string;
  statusCode: number;
}

export interface PreloadImageHint {
  href: string;
  type?: string;
}

export interface InjectSeoOptions {
  isCrawler?: boolean;
  preloadImage?: PreloadImageHint | null;
  initialCloudPosts?: SeoPostSummary[];
  activeSlug?: string | null;
}

export const DEFAULT_SITE_ORIGIN = 'https://wawasanpraktis.com';
export const ADSENSE_PUBLISHER_ID = 'pub-3908695246961205';
export const ADSENSE_CLIENT_ID = `ca-${ADSENSE_PUBLISHER_ID}`;
export const DEFAULT_HERO_IMAGE = '/src/assets/images/hero_finance_navy_1797702033082.jpg';

const LEGACY_COVER_MAP: Record<string, string> = {
  '/src/assets/images/finance_hero_editorial_1797667772667.jpg':
    '/src/assets/images/investasi_editorial_navy_1797703263724.jpg',
  '/src/assets/images/finance_planning_still_1797667771431.jpg':
    '/src/assets/images/planning_editorial_teal_1797702034629.jpg',
};

const CRAWLER_UA_PATTERN =
  /googlebot|adsbot-google|mediapartners-google|google-inspectiontool|bingbot|duckduckbot|slurp|baiduspider|yandex|facebookexternalhit|twitterbot|whatsapp|linkedinbot|slackbot|applebot|telegrambot|discordbot|pinterestbot|petalbot|semrushbot|ahrefsbot/i;

const PUBLIC_STATIC_ROUTES: Array<{
  path: string;
  changefreq: 'daily' | 'weekly' | 'monthly';
  priority: string;
}> = [
  { path: '/', changefreq: 'daily', priority: '1.0' },
  { path: '/artikel', changefreq: 'daily', priority: '0.9' },
  { path: '/arus-kas', changefreq: 'weekly', priority: '0.9' },
  { path: '/kategori', changefreq: 'weekly', priority: '0.8' },
  { path: '/arsip', changefreq: 'weekly', priority: '0.7' },
  { path: '/tentang', changefreq: 'monthly', priority: '0.7' },
  { path: '/privasi', changefreq: 'monthly', priority: '0.4' },
  { path: '/syarat', changefreq: 'monthly', priority: '0.4' },
  { path: '/refund', changefreq: 'monthly', priority: '0.4' },
];

export function isCrawlerUserAgent(userAgent?: string): boolean {
  if (!userAgent) return false;
  return CRAWLER_UA_PATTERN.test(userAgent);
}

export function normalizeSiteOrigin(rawOrigin?: string): string {
  const cleaned = (rawOrigin || '').trim().replace(/\/+$/, '');
  if (/^https?:\/\/[a-z0-9.-]+(:\d+)?$/i.test(cleaned)) {
    return cleaned;
  }
  return DEFAULT_SITE_ORIGIN;
}

export function escapeXml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&apos;');
}

export function escapeHtml(value: string): string {
  return value
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

export function escapeJsonForScript(obj: unknown): string {
  return JSON.stringify(obj)
    .replace(/</g, '\\u003c')
    .replace(/>/g, '\\u003e')
    .replace(/\u2028/g, '\\u2028')
    .replace(/\u2029/g, '\\u2029');
}

export function buildRobotsTxt(siteOrigin = DEFAULT_SITE_ORIGIN): string {
  const origin = normalizeSiteOrigin(siteOrigin);
  return [
    'User-agent: *',
    'Allow: /',
    'Disallow: /api/',
    'Disallow: /tulis',
    '',
    `Sitemap: ${origin}/sitemap.xml`,
    '',
  ].join('\n');
}

export function buildAdsTxt(): string {
  return `google.com, ${ADSENSE_PUBLISHER_ID}, DIRECT, f08c47fec0942fa0\n`;
}

export function deduplicatePublishedPosts(posts: SeoPostSummary[]): SeoPostSummary[] {
  const seenSlugs = new Set<string>();
  const result: SeoPostSummary[] = [];
  for (const post of posts) {
    if (post.status !== 'published') continue;
    const slug = (post.slug || '').trim().toLowerCase();
    if (!slug || seenSlugs.has(slug)) continue;
    seenSlugs.add(slug);
    result.push({ ...post, slug });
  }
  return result.sort((a, b) => (b.publishedAt || '').localeCompare(a.publishedAt || ''));
}

export function buildSitemapXml(
  siteOrigin = DEFAULT_SITE_ORIGIN,
  posts: SeoPostSummary[] = []
): string {
  const origin = normalizeSiteOrigin(siteOrigin);
  const published = deduplicatePublishedPosts(posts);
  const latestDate =
    published.find((p) => /^\d{4}-\d{2}-\d{2}$/.test(p.publishedAt))?.publishedAt ||
    new Date().toISOString().slice(0, 10);

  const lines: string[] = [
    '<?xml version="1.0" encoding="UTF-8"?>',
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">',
  ];

  for (const route of PUBLIC_STATIC_ROUTES) {
    const loc = `${origin}${route.path}`;
    lines.push(
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(latestDate)}</lastmod>`,
      `    <changefreq>${route.changefreq}</changefreq>`,
      `    <priority>${route.priority}</priority>`,
      '  </url>'
    );
  }

  for (const post of published) {
    const loc = `${origin}/baca/${encodeURIComponent(post.slug)}`;
    const lastmod = /^\d{4}-\d{2}-\d{2}$/.test(post.publishedAt)
      ? post.publishedAt
      : latestDate;
    lines.push(
      '  <url>',
      `    <loc>${escapeXml(loc)}</loc>`,
      `    <lastmod>${escapeXml(lastmod)}</lastmod>`,
      '    <changefreq>monthly</changefreq>',
      '    <priority>0.8</priority>',
      '  </url>'
    );
  }

  lines.push('</urlset>', '');
  return lines.join('\n');
}

function toPreloadHint(rawSrc?: string): PreloadImageHint | null {
  const trimmed = (rawSrc || '').trim();
  if (!trimmed) return null;
  const mapped = LEGACY_COVER_MAP[trimmed] || trimmed;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+\.jpg$/i.test(mapped)) {
    return {
      href: mapped.replace(/\.jpg$/i, '.webp'),
      type: 'image/webp',
    };
  }
  if (/^\/media\/[a-zA-Z0-9_\-]{6,128}$/.test(mapped)) {
    return { href: mapped };
  }
  if (/^https:\/\//i.test(mapped)) {
    return { href: mapped };
  }
  return null;
}

export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function resolveLcpPreloadImage(
  rawPathname: string,
  posts: SeoPostSummary[] = []
): PreloadImageHint | null {
  const cleanPath = (rawPathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const published = deduplicatePublishedPosts(posts);

  if (cleanPath === '/' || cleanPath === '/beranda') {
    const heroPost = published.find((p) => p.featured) || published[0];
    return toPreloadHint(heroPost?.coverImage || DEFAULT_HERO_IMAGE);
  }

  if (cleanPath.startsWith('/baca/')) {
    const slug = safeDecodeURIComponent(cleanPath.slice('/baca/'.length)).trim().toLowerCase();
    const post = published.find((p) => p.slug === slug);
    if (post?.coverImage) {
      return toPreloadHint(post.coverImage);
    }
  }

  return null;
}

export function buildInitialPostsScript(
  posts: SeoPostSummary[],
  activeSlug?: string | null
): string {
  const cloudPublished = deduplicatePublishedPosts(posts)
    .filter((p) => p.source === 'cloud')
    .slice(0, 24);
  if (cloudPublished.length === 0) return '';

  const normalizedActive = (activeSlug || '').trim().toLowerCase();
  const payload = cloudPublished.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    excerpt: p.excerpt,
    content: normalizedActive && p.slug === normalizedActive ? p.content : '',
    category: p.category,
    coverImage: p.coverImage,
    tags: Array.isArray(p.tags) ? p.tags.slice(0, 8) : [],
    readMinutes: p.readMinutes,
    status: p.status,
    featured: Boolean(p.featured),
    authorId: p.authorId || '',
    authorName: p.authorName,
    publishedAt: p.publishedAt,
    likesCount: typeof p.likesCount === 'number' ? p.likesCount : 0,
  }));

  return `<script id="wp-initial-posts">window.__WP_INITIAL_POSTS__=${escapeJsonForScript(payload)};</script>`;
}

export function buildSecurityHeaders(isProd: boolean, isHttps: boolean): Record<string, string> {
  const devConnect = isProd ? '' : ' ws://localhost:* ws://127.0.0.1:*';
  const cspDirectives = [
    "default-src 'self'",
    "base-uri 'self'",
    "object-src 'none'",
    "script-src 'self' 'unsafe-inline' https://apis.google.com https://accounts.google.com https://*.gstatic.com https://*.googlesyndication.com https://partner.googleadservices.com https://*.adtrafficquality.google https://fundingchoicesmessages.google.com https://*.google.com https://app.midtrans.com https://app.sandbox.midtrans.com",
    "style-src 'self' 'unsafe-inline' https://fonts.googleapis.com",
    "font-src 'self' data: https://fonts.gstatic.com",
    "img-src 'self' data: blob: https:",
    "media-src 'self' blob: data:",
    `connect-src 'self'${devConnect} https://*.googleapis.com https://*.firebaseio.com https://*.firebaseapp.com https://securetoken.googleapis.com https://identitytoolkit.googleapis.com https://firestore.googleapis.com https://*.googlesyndication.com https://*.adtrafficquality.google https://*.doubleclick.net https://fundingchoicesmessages.google.com https://*.google.com https://app.midtrans.com https://app.sandbox.midtrans.com https://api.midtrans.com https://api.sandbox.midtrans.com`,
    "frame-src 'self' https://accounts.google.com https://*.firebaseapp.com https://*.doubleclick.net https://*.googlesyndication.com https://*.adtrafficquality.google https://*.google.com https://fundingchoicesmessages.google.com https://app.midtrans.com https://app.sandbox.midtrans.com",
  ];

  if (isProd && isHttps) {
    cspDirectives.push('upgrade-insecure-requests');
  }

  const headers: Record<string, string> = {
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Cross-Origin-Opener-Policy': 'same-origin-allow-popups',
    'Permissions-Policy': 'camera=(), microphone=(), geolocation=()',
    'Content-Security-Policy': cspDirectives.join('; '),
  };

  if (isProd || isHttps) {
    headers['Strict-Transport-Security'] = 'max-age=31536000; includeSubDomains; preload';
  }

  return headers;
}

function markdownToSimpleHtml(markdown: string): string {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const htmlParts: string[] = [];
  for (const raw of lines) {
    const line = raw.trim();
    if (!line || line === '---' || line.startsWith('```')) continue;
    if (line.startsWith('### ')) {
      htmlParts.push(`<h3>${escapeHtml(line.slice(4).trim())}</h3>`);
    } else if (line.startsWith('## ')) {
      htmlParts.push(`<h2>${escapeHtml(line.slice(3).trim())}</h2>`);
    } else if (line.startsWith('# ')) {
      htmlParts.push(`<h2>${escapeHtml(line.slice(2).trim())}</h2>`);
    } else if (/^[-*]\s+/.test(line)) {
      htmlParts.push(`<p>${escapeHtml(line.replace(/^[-*]\s+/, '').replace(/\*\*/g, ''))}</p>`);
    } else if (!line.startsWith('|')) {
      htmlParts.push(`<p>${escapeHtml(line.replace(/^>\s?/, '').replace(/\*\*/g, ''))}</p>`);
    }
    if (htmlParts.length >= 28) break;
  }
  return htmlParts.join('\n');
}

function buildNavFallbackHtml(posts: SeoPostSummary[]): string {
  const articleLinks = posts
    .slice(0, 12)
    .map(
      (p) =>
        `<li><a href="/baca/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a> — ${escapeHtml(p.excerpt)}</li>`
    )
    .join('\n');

  return [
    '<main style="max-width:780px;margin:2rem auto;padding:0 1.25rem;font-family:system-ui,sans-serif;line-height:1.6">',
    '<nav aria-label="Navigasi utama"><a href="/">Beranda</a> | <a href="/artikel">Artikel</a> | <a href="/kategori">Topik</a> | <a href="/arus-kas">Buku Keuangan</a> | <a href="/arsip">Arsip</a> | <a href="/tentang">Tentang</a></nav>',
    '<h1>Wawasan Praktis — Blog Keuangan Pribadi &amp; Buku Keuangan</h1>',
    '<p>Panduan praktis keuangan pribadi, kalkulator dana darurat, simulasi bunga majemuk, dan alat Buku Keuangan di wawasanpraktis.com.</p>',
    articleLinks ? `<section><h2>Artikel Terbaru</h2><ul>${articleLinks}</ul></section>` : '',
    '<footer><a href="/privasi">Kebijakan Privasi</a> | <a href="/syarat">Syarat &amp; Ketentuan</a> | <a href="/refund">Kebijakan Refund</a></footer>',
    '</main>',
  ].join('\n');
}

function resolveOgImage(origin: string, coverImage?: string): string {
  const trimmed = (coverImage || '').trim();
  const mapped = LEGACY_COVER_MAP[trimmed] || trimmed;
  if (/^\/media\/[a-zA-Z0-9_\-]{6,128}$/.test(mapped)) return `${origin}${mapped}`;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+\.(jpg|jpeg|png|webp)$/i.test(mapped)) {
    return `${origin}${mapped}`;
  }
  if (/^https:\/\//i.test(mapped)) return mapped;
  return `${origin}/assets/og-logo.jpg`;
}

function buildNotFoundFallbackHtml(isArticle: boolean): string {
  const heading = isArticle ? 'Artikel Tidak Ditemukan' : 'Halaman Tidak Ditemukan';
  const desc = isArticle
    ? 'Artikel yang Anda cari tidak tersedia atau telah dipindahkan.'
    : 'Halaman yang Anda cari tidak ditemukan di wawasanpraktis.com.';
  return [
    '<main style="max-width:720px;margin:3rem auto;padding:0 1.25rem;font-family:system-ui,sans-serif;line-height:1.6">',
    `<h1>${heading}</h1>`,
    `<p>${desc}</p>`,
    '<p><a href="/">Kembali ke Beranda</a> | <a href="/artikel">Lihat Semua Artikel</a></p>',
    '</main>',
  ].join('\n');
}

export function resolveSeoForPath(
  rawPathname: string,
  siteOrigin = DEFAULT_SITE_ORIGIN,
  posts: SeoPostSummary[] = []
): PageSeoMeta {
  const origin = normalizeSiteOrigin(siteOrigin);
  const cleanPath = (rawPathname || '/').split('?')[0].replace(/\/+$/, '') || '/';
  const published = deduplicatePublishedPosts(posts);
  const defaultOgImage = `${origin}/assets/og-logo.jpg`;

  if (cleanPath === '/tulis') {
    return {
      title: 'Studio Penulis — Wawasan Praktis',
      description: 'Halaman khusus pemilik blog Wawasan Praktis.',
      canonicalUrl: `${origin}/tulis`,
      ogType: 'website',
      ogImage: defaultOgImage,
      robots: 'noindex, nofollow',
      jsonLd: null,
      fallbackHtml: '',
      statusCode: 200,
    };
  }

  if (cleanPath.startsWith('/baca/')) {
    const slug = safeDecodeURIComponent(cleanPath.slice('/baca/'.length)).trim().toLowerCase();
    const post = published.find((p) => p.slug === slug);
    if (post) {
      const canonicalUrl = `${origin}/baca/${encodeURIComponent(post.slug)}`;
      const ogImage = resolveOgImage(origin, post.coverImage);
      const bodyHtml = markdownToSimpleHtml(post.content);
      const relatedLinks = published
        .filter((p) => p.slug !== post.slug)
        .slice(0, 4)
        .map((p) => `<li><a href="/baca/${encodeURIComponent(p.slug)}">${escapeHtml(p.title)}</a></li>`)
        .join('\n');
      const fallbackHtml = [
        '<article style="max-width:780px;margin:2rem auto;padding:0 1.25rem;font-family:system-ui,sans-serif;line-height:1.7">',
        '<nav><a href="/">Beranda</a> &rsaquo; <a href="/artikel">Artikel</a></nav>',
        `<h1>${escapeHtml(post.title)}</h1>`,
        `<p><strong>Penulis:</strong> ${escapeHtml(post.authorName)} | <strong>Terbit:</strong> ${escapeHtml(post.publishedAt)}</p>`,
        `<p>${escapeHtml(post.excerpt)}</p>`,
        bodyHtml,
        relatedLinks ? `<aside><h2>Artikel Lainnya</h2><ul>${relatedLinks}</ul></aside>` : '',
        '</article>',
      ].join('\n');

      return {
        title: `${post.title} — Wawasan Praktis`,
        description: (post.excerpt || post.title).slice(0, 160),
        canonicalUrl,
        ogType: 'article',
        ogImage,
        robots: 'index, follow, max-image-preview:large',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: post.title,
          description: post.excerpt,
          image: ogImage,
          datePublished: post.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
          author: { '@type': 'Person', name: post.authorName },
          publisher: {
            '@type': 'Organization',
            name: 'Wawasan Praktis',
            url: origin,
          },
          articleSection: post.category,
          inLanguage: 'id-ID',
        },
        fallbackHtml,
        statusCode: 200,
      };
    }

    return {
      title: 'Artikel Tidak Ditemukan — Wawasan Praktis',
      description: 'Artikel yang Anda cari tidak tersedia atau telah dipindahkan di wawasanpraktis.com.',
      canonicalUrl: `${origin}/artikel`,
      ogType: 'website',
      ogImage: defaultOgImage,
      robots: 'noindex, follow',
      jsonLd: null,
      fallbackHtml: buildNotFoundFallbackHtml(true),
      statusCode: 404,
    };
  }

  const staticMeta: Record<
    string,
    { title: string; description: string; jsonLd?: Record<string, unknown> }
  > = {
    '/': {
      title: 'Wawasan Praktis — Blog & Buku Keuangan',
      description:
        'Panduan praktis keuangan pribadi, kalkulator dana darurat, simulasi bunga majemuk, dan alat Buku Keuangan di wawasanpraktis.com.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'WebSite',
        name: 'Wawasan Praktis',
        url: origin,
        image: defaultOgImage,
        description: 'Blog keuangan pribadi, kalkulator keuangan gratis, dan alat Buku Keuangan.',
        inLanguage: 'id-ID',
      },
    },
    '/beranda': {
      title: 'Wawasan Praktis — Blog & Buku Keuangan',
      description:
        'Panduan praktis keuangan pribadi, kalkulator dana darurat, simulasi bunga majemuk, dan alat Buku Keuangan di wawasanpraktis.com.',
    },
    '/artikel': {
      title: 'Daftar Artikel Keuangan — Wawasan Praktis',
      description:
        'Kumpulan tulisan praktis tentang arus kas, investasi jangka panjang, perencanaan keuangan, serta pajak dan proteksi.',
    },
    '/arus-kas': {
      title: 'Buku Keuangan & Kalkulator Gratis — Wawasan Praktis',
      description:
        'Coba gratis kalkulator 50/30/20, dana darurat, dan bunga majemuk. Buka alat Buku Keuangan privat dengan grafik tren bulanan.',
      jsonLd: {
        '@context': 'https://schema.org',
        '@type': 'SoftwareApplication',
        name: 'Buku Keuangan — Wawasan Praktis',
        applicationCategory: 'FinanceApplication',
        operatingSystem: 'All',
        description:
          'Alat Buku Keuangan keluarga untuk mencatat pemasukan, pengeluaran, target tabungan, dan analisis rasio 50/30/20.',
        offers: {
          '@type': 'AggregateOffer',
          lowPrice: '15000',
          highPrice: '99000',
          priceCurrency: 'IDR',
          offerCount: '2',
        },
      },
    },
    '/keuangan': {
      title: 'Buku Keuangan & Kalkulator Gratis — Wawasan Praktis',
      description:
        'Coba gratis kalkulator 50/30/20, dana darurat, dan bunga majemuk. Buka alat Buku Keuangan privat dengan grafik tren bulanan.',
    },
    '/kategori': {
      title: 'Topik Keuangan — Wawasan Praktis',
      description:
        'Telusuri artikel berdasarkan topik arus kas, investasi, perencanaan keuangan, dan pajak serta proteksi.',
    },
    '/arsip': {
      title: 'Arsip Tulisan — Wawasan Praktis',
      description:
        'Daftar kronologis seluruh artikel keuangan pribadi yang diterbitkan di wawasanpraktis.com.',
    },
    '/tentang': {
      title: 'Tentang Wawasan Praktis — wawasanpraktis.com',
      description: 'Profil dan prinsip penulisan jurnal keuangan pribadi Wawasan Praktis.',
    },
    '/privasi': {
      title: 'Kebijakan Privasi — Wawasan Praktis',
      description:
        'Penjelasan pengelolaan data pribadi, autentikasi Google, dan keamanan transaksi di wawasanpraktis.com.',
    },
    '/syarat': {
      title: 'Syarat & Ketentuan — Wawasan Praktis',
      description:
        'Ketentuan penggunaan situs edukatif dan lisensi produk digital Buku Keuangan di wawasanpraktis.com.',
    },
    '/refund': {
      title: 'Kebijakan Pengembalian Dana — Wawasan Praktis',
      description:
        'Prosedur dan syarat pengajuan pengembalian dana untuk alat Buku Keuangan di wawasanpraktis.com.',
    },
  };

  const canonicalPath =
    cleanPath === '/beranda' ? '/' : cleanPath === '/keuangan' ? '/arus-kas' : cleanPath;
  const matched = staticMeta[cleanPath];
  if (!matched) {
    return {
      title: 'Halaman Tidak Ditemukan — Wawasan Praktis',
      description: 'Halaman yang Anda cari tidak ditemukan di wawasanpraktis.com.',
      canonicalUrl: `${origin}/`,
      ogType: 'website',
      ogImage: defaultOgImage,
      robots: 'noindex, follow',
      jsonLd: null,
      fallbackHtml: buildNotFoundFallbackHtml(false),
      statusCode: 404,
    };
  }

  return {
    title: matched.title,
    description: matched.description,
    canonicalUrl: `${origin}${canonicalPath}`,
    ogType: 'website',
    ogImage: defaultOgImage,
    robots: 'index, follow, max-image-preview:large',
    jsonLd: matched.jsonLd || null,
    fallbackHtml: buildNavFallbackHtml(published),
    statusCode: 200,
  };
}

function upsertHeadTag(html: string, regex: RegExp, replacement: string): string {
  if (regex.test(html)) {
    return html.replace(regex, replacement);
  }
  return html.replace('</head>', `    ${replacement}\n  </head>`);
}

export function injectSeoIntoHtml(
  html: string,
  meta: PageSeoMeta,
  options: InjectSeoOptions = {}
): string {
  const isCrawler = options.isCrawler ?? true;
  let out = html;
  const safeTitle = escapeHtml(meta.title);
  const safeDesc = escapeHtml(meta.description);
  const safeCanonical = escapeHtml(meta.canonicalUrl);
  const safeOgImage = escapeHtml(meta.ogImage);
  const safeRobots = escapeHtml(meta.robots);

  out = upsertHeadTag(out, /<title>[\s\S]*?<\/title>/i, `<title>${safeTitle}</title>`);
  out = upsertHeadTag(
    out,
    /<meta\s+name="description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name="robots"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="robots" content="${safeRobots}" />`
  );
  out = upsertHeadTag(
    out,
    /<link\s+rel="canonical"\s+href="[^"]*"\s*\/?>/i,
    `<link rel="canonical" href="${safeCanonical}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property="og:type"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:type" content="${meta.ogType}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property="og:url"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:url" content="${safeCanonical}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property="og:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:title" content="${safeTitle}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property="og:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+property="og:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta property="og:image" content="${safeOgImage}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name="twitter:title"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:title" content="${safeTitle}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name="twitter:description"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:description" content="${safeDesc}" />`
  );
  out = upsertHeadTag(
    out,
    /<meta\s+name="twitter:image"\s+content="[^"]*"\s*\/?>/i,
    `<meta name="twitter:image" content="${safeOgImage}" />`
  );

  if (options.preloadImage?.href) {
    const typeAttr = options.preloadImage.type
      ? ` type="${escapeHtml(options.preloadImage.type)}"`
      : '';
    const preloadTag = `<link rel="preload" as="image" href="${escapeHtml(options.preloadImage.href)}"${typeAttr} fetchpriority="high" />`;
    out = out.replace('</head>', `    ${preloadTag}\n  </head>`);
  }

  if (meta.jsonLd) {
    const ldTag = `<script id="wp-ssr-jsonld" type="application/ld+json">${escapeJsonForScript(meta.jsonLd)}</script>`;
    out = out.replace('</head>', `    ${ldTag}\n  </head>`);
  }

  if (!isCrawler && options.initialCloudPosts && options.initialCloudPosts.length > 0) {
    const preloadScript = buildInitialPostsScript(options.initialCloudPosts, options.activeSlug);
    if (preloadScript) {
      out = out.replace('</head>', `    ${preloadScript}\n  </head>`);
    }
  }

  if (meta.fallbackHtml) {
    if (isCrawler) {
      out = out.replace(
        /<div id="root"><\/div>/i,
        `<div id="root">${meta.fallbackHtml}</div>`
      );
    } else {
      out = out.replace(
        /<div id="root"><\/div>/i,
        `<div id="root"></div>\n    <noscript>${meta.fallbackHtml}</noscript>`
      );
    }
  }

  return out;
}
