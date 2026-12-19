export interface SeoPayload {
  title: string;
  description: string;
  ogType?: 'website' | 'article';
  canonicalUrl?: string;
  jsonLd?: Record<string, unknown> | null;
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
  const url =
    payload.canonicalUrl ||
    `${window.location.origin}${window.location.pathname}${window.location.hash}`;

  setMetaContent('meta[name="description"]', 'name', 'description', desc);
  setMetaContent('meta[property="og:title"]', 'property', 'og:title', payload.title);
  setMetaContent('meta[property="og:description"]', 'property', 'og:description', desc);
  setMetaContent('meta[property="og:type"]', 'property', 'og:type', ogType);
  setMetaContent('meta[property="og:url"]', 'property', 'og:url', url);
  setMetaContent('meta[name="twitter:title"]', 'name', 'twitter:title', payload.title);
  setMetaContent('meta[name="twitter:description"]', 'name', 'twitter:description', desc);
  setCanonicalLink(url);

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
