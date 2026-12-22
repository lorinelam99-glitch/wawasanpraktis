import type { ViewRoute } from '../types/blog';

export interface SeoPayload {
  title: string;
  description: string;
  ogType?: 'website' | 'article';
  ogImage?: string;
  canonicalUrl?: string;
  robots?: string;
  jsonLd?: Record<string, unknown> | null;
}

export interface ParsedRoute {
  view: ViewRoute;
  slug?: string;
  fromLegacyHash?: boolean;
}

const VALID_STATIC_VIEWS = new Set<ViewRoute>([
  'beranda',
  'artikel',
  'arus-kas',
  'kategori',
  'arsip',
  'tentang',
  'tulis',
  'privasi',
  'syarat',
  'refund',
]);

export function safeDecodeURIComponent(value: string): string {
  try {
    return decodeURIComponent(value);
  } catch {
    return value;
  }
}

export function getViewPath(view: ViewRoute, slug?: string): string {
  if (view === 'baca' && slug) {
    return `/baca/${encodeURIComponent(slug)}`;
  }
  if (view === 'beranda' || view === 'not-found') return '/';
  return `/${view}`;
}

export function parseLocationRoute(pathname: string, hash: string): ParsedRoute | null {
  const cleanHash = (hash || '').replace(/^#\/?/, '').trim();
  if (cleanHash) {
    if (cleanHash.startsWith('baca/')) {
      const slug = safeDecodeURIComponent(cleanHash.slice(5)).trim();
      if (slug) return { view: 'baca', slug, fromLegacyHash: true };
    }
    if (cleanHash === 'keuangan') {
      return { view: 'arus-kas', fromLegacyHash: true };
    }
    if (VALID_STATIC_VIEWS.has(cleanHash as ViewRoute)) {
      return { view: cleanHash as ViewRoute, fromLegacyHash: true };
    }
  }

  const cleanPath = (pathname || '/').replace(/\/+$/, '') || '/';
  if (cleanPath === '/' || cleanPath === '/beranda') {
    return { view: 'beranda' };
  }
  if (cleanPath === '/keuangan') {
    return { view: 'arus-kas' };
  }
  if (cleanPath.startsWith('/baca/')) {
    const slug = safeDecodeURIComponent(cleanPath.slice(6)).trim();
    if (slug) return { view: 'baca', slug };
  }
  const seg = cleanPath.slice(1);
  if (VALID_STATIC_VIEWS.has(seg as ViewRoute)) {
    return { view: seg as ViewRoute };
  }
  return null;
}

function setMetaContent(selector: string, attrName: string, attrValue: string, content: string): void {
  let el = document.querySelector<HTMLMetaElement>(selector);
  if (!el) {
    el = document.createElement('meta');
    el.setAttribute(attrName, attrValue);
    document.head.appendChild(el);
  }
  el.setAttribute('content', content);
}

function setCanonicalLink(url: string): void {
  let link = document.querySelector<HTMLLinkElement>('link[rel="canonical"]');
  if (!link) {
    link = document.createElement('link');
    link.setAttribute('rel', 'canonical');
    document.head.appendChild(link);
  }
  link.setAttribute('href', url);
}

export function applyPageSeo(payload: SeoPayload): void {
  if (typeof document === 'undefined') return;
  document.title = payload.title;

  const desc = payload.description.slice(0, 165);
  const ogType = payload.ogType || 'website';
  const robots = payload.robots || 'index, follow, max-image-preview:large';
  const cleanPathname = window.location.pathname.replace(/\/+$/, '') || '/';
  const rawUrl = payload.canonicalUrl || `${window.location.origin}${cleanPathname}`;
  const url = rawUrl.split('#')[0];

  setMetaContent('meta[name="description"]', 'name', 'description', desc);
  setMetaContent('meta[name="robots"]', 'name', 'robots', robots);
  setMetaContent('meta[property="og:title"]', 'property', 'og:title', payload.title);
  setMetaContent('meta[property="og:description"]', 'property', 'og:description', desc);
  setMetaContent('meta[property="og:type"]', 'property', 'og:type', ogType);
  setMetaContent('meta[property="og:url"]', 'property', 'og:url', url);
  if (payload.ogImage) {
    setMetaContent('meta[property="og:image"]', 'property', 'og:image', payload.ogImage);
    setMetaContent('meta[name="twitter:image"]', 'name', 'twitter:image', payload.ogImage);
  }
  setMetaContent('meta[name="twitter:title"]', 'name', 'twitter:title', payload.title);
  setMetaContent('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
  setCanonicalLink(url);

  const ssrScript = document.getElementById('wp-ssr-jsonld');
  if (ssrScript) ssrScript.remove();

  const scriptId = 'wp-dynamic-jsonld';
  const existing = document.getElementById(scriptId);
  if (existing) existing.remove();

  if (payload.jsonLd) {
    const script = document.createElement('script');
    script.id = scriptId;
    script.type = 'application/ld+json';
    script.textContent = JSON.stringify(payload.jsonLd);
    document.head.appendChild(script);
  }
}
