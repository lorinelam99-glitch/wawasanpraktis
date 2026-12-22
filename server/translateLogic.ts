import crypto from 'node:crypto';
import net from 'node:net';

export const MAX_TRANSLATE_TITLE_CHARS = 220;
export const MAX_TRANSLATE_EXCERPT_CHARS = 600;
export const MAX_TRANSLATE_CONTENT_CHARS = 38_000;
export const MAX_BATCH_CARDS = 24;

export interface GeoInfo {
  countryCode: string;
  isForeign: boolean;
  recommendedLang: 'id' | 'en';
  source: 'header' | 'ip' | 'local' | 'unknown';
}

export interface TranslatedArticle {
  title: string;
  excerpt: string;
  content: string;
}

export interface CardItemInput {
  id: string;
  title: string;
  excerpt: string;
}

export type ValidatedTranslateRequest =
  | {
      ok: true;
      mode: 'article';
      targetLang: 'en';
      title: string;
      excerpt: string;
      content: string;
    }
  | {
      ok: true;
      mode: 'cards';
      targetLang: 'en';
      items: CardItemInput[];
    }
  | { ok: false; error: string };

const COUNTRY_HEADER_KEYS = [
  'cf-ipcountry',
  'x-appengine-country',
  'x-vercel-ip-country',
  'x-geo-country',
  'x-country-code',
] as const;

export function normalizeCountryCode(raw: unknown): string | null {
  if (typeof raw !== 'string') return null;
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z]{2}$/.test(code)) return null;
  if (code === 'XX' || code === 'T1' || code === 'ZZ') return null;
  return code;
}

export function extractCountryFromHeaders(
  headers: Record<string, string | string[] | undefined>
): string | null {
  for (const key of COUNTRY_HEADER_KEYS) {
    const raw = headers[key];
    const value = Array.isArray(raw) ? raw[0] : raw;
    const normalized = normalizeCountryCode(value);
    if (normalized) return normalized;
  }
  return null;
}

export function extractClientIp(
  headers: Record<string, string | string[] | undefined>,
  fallbackIp?: string
): string | null {
  const xffRaw = headers['x-forwarded-for'];
  const xff = Array.isArray(xffRaw) ? xffRaw[0] : xffRaw;
  const candidates: string[] = [];

  if (typeof xff === 'string' && xff.trim()) {
    for (const part of xff.split(',')) {
      candidates.push(part.trim());
    }
  }
  if (typeof fallbackIp === 'string' && fallbackIp.trim()) {
    candidates.push(fallbackIp.trim());
  }

  for (const raw of candidates) {
    const cleaned = raw.replace(/^::ffff:/i, '').trim();
    if (net.isIP(cleaned) !== 0) {
      return cleaned;
    }
  }
  return null;
}

export function isPublicIp(ip: string): boolean {
  const version = net.isIP(ip);
  if (version === 4) {
    const parts = ip.split('.').map(Number);
    const [a, b] = parts;
    if (a === 10 || a === 127 || a === 0) return false;
    if (a === 169 && b === 254) return false;
    if (a === 172 && b >= 16 && b <= 31) return false;
    if (a === 192 && b === 168) return false;
    if (a === 100 && b >= 64 && b <= 127) return false; // CGNAT
    if (a >= 224) return false;
    return true;
  }
  if (version === 6) {
    const lower = ip.toLowerCase();
    if (lower === '::1' || lower === '::') return false;
    if (lower.startsWith('fc') || lower.startsWith('fd')) return false;
    if (lower.startsWith('fe80:')) return false;
    return true;
  }
  return false;
}

export function buildGeoResponse(
  countryCode: string | null,
  source: GeoInfo['source']
): GeoInfo {
  const code = normalizeCountryCode(countryCode) || 'ID';
  const isForeign = code !== 'ID';
  return {
    countryCode: code,
    isForeign,
    recommendedLang: isForeign ? 'en' : 'id',
    source,
  };
}

export function validateTranslateRequest(body: unknown): ValidatedTranslateRequest {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Permintaan terjemahan tidak valid.' };
  }

  const record = body as Record<string, unknown>;
  const mode = record.mode === 'cards' ? 'cards' : 'article';
  const targetLang = record.targetLang === 'en' || !record.targetLang ? 'en' : null;
  if (!targetLang) {
    return { ok: false, error: 'Bahasa tujuan saat ini hanya mendukung Bahasa Inggris (en).' };
  }

  if (mode === 'cards') {
    if (!Array.isArray(record.items) || record.items.length === 0) {
      return { ok: false, error: 'Daftar artikel untuk diterjemahkan kosong.' };
    }
    if (record.items.length > MAX_BATCH_CARDS) {
      return {
        ok: false,
        error: `Maksimal ${MAX_BATCH_CARDS} artikel per permintaan terjemahan.`,
      };
    }
    const items: CardItemInput[] = [];
    for (const rawItem of record.items) {
      if (!rawItem || typeof rawItem !== 'object') continue;
      const obj = rawItem as Record<string, unknown>;
      const id = typeof obj.id === 'string' ? obj.id.trim().slice(0, 128) : '';
      const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, MAX_TRANSLATE_TITLE_CHARS) : '';
      const excerpt =
        typeof obj.excerpt === 'string' ? obj.excerpt.trim().slice(0, MAX_TRANSLATE_EXCERPT_CHARS) : '';
      if (!id || !title) continue;
      items.push({ id, title, excerpt });
    }
    if (items.length === 0) {
      return { ok: false, error: 'Tidak ada item artikel valid untuk diterjemahkan.' };
    }
    return { ok: true, mode: 'cards', targetLang: 'en', items };
  }

  const title = typeof record.title === 'string' ? record.title.trim() : '';
  const excerpt = typeof record.excerpt === 'string' ? record.excerpt.trim() : '';
  const content = typeof record.content === 'string' ? record.content.trim() : '';

  if (!title || title.length > MAX_TRANSLATE_TITLE_CHARS) {
    return {
      ok: false,
      error: `Judul artikel harus berisi 1 sampai ${MAX_TRANSLATE_TITLE_CHARS} karakter.`,
    };
  }
  if (excerpt.length > MAX_TRANSLATE_EXCERPT_CHARS) {
    return {
      ok: false,
      error: `Ringkasan maksimal ${MAX_TRANSLATE_EXCERPT_CHARS} karakter.`,
    };
  }
  if (!content || content.length > MAX_TRANSLATE_CONTENT_CHARS) {
    return {
      ok: false,
      error: `Isi artikel harus berisi 1 sampai ${MAX_TRANSLATE_CONTENT_CHARS} karakter.`,
    };
  }

  return {
    ok: true,
    mode: 'article',
    targetLang: 'en',
    title,
    excerpt,
    content,
  };
}

export function buildArticleTranslateKey(title: string, excerpt: string, content: string): string {
  return crypto
    .createHash('sha256')
    .update(`tx:en:article:v1|${title}|${excerpt}|${content}`)
    .digest('hex');
}

export function buildCardTranslateKey(title: string, excerpt: string): string {
  return crypto
    .createHash('sha256')
    .update(`tx:en:card:v1|${title}|${excerpt}`)
    .digest('hex');
}

function unwrapJsonFence(rawText: string): string {
  return rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
}

export function parseTranslatedArticle(rawText: string): TranslatedArticle | null {
  const cleaned = unwrapJsonFence(rawText);
  if (!cleaned) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }
  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) return null;
  const record = parsed as Record<string, unknown>;
  const title = typeof record.title === 'string' ? record.title.trim().slice(0, 260) : '';
  const excerpt = typeof record.excerpt === 'string' ? record.excerpt.trim().slice(0, 700) : '';
  const content = typeof record.content === 'string' ? record.content.trim().slice(0, 48_000) : '';
  if (!title || !content) return null;
  return { title, excerpt, content };
}

export function parseTranslatedCards(
  rawText: string,
  allowedIds: Set<string>
): Array<{ id: string; title: string; excerpt: string }> | null {
  const cleaned = unwrapJsonFence(rawText);
  if (!cleaned) return null;
  let parsed: unknown;
  try {
    parsed = JSON.parse(cleaned);
  } catch {
    return null;
  }
  const arr =
    Array.isArray(parsed)
      ? parsed
      : parsed && typeof parsed === 'object' && Array.isArray((parsed as Record<string, unknown>).items)
        ? ((parsed as Record<string, unknown>).items as unknown[])
        : null;
  if (!arr) return null;

  const out: Array<{ id: string; title: string; excerpt: string }> = [];
  for (const rawItem of arr) {
    if (!rawItem || typeof rawItem !== 'object') continue;
    const obj = rawItem as Record<string, unknown>;
    const id = typeof obj.id === 'string' ? obj.id.trim() : '';
    const title = typeof obj.title === 'string' ? obj.title.trim().slice(0, 260) : '';
    const excerpt = typeof obj.excerpt === 'string' ? obj.excerpt.trim().slice(0, 700) : '';
    if (!id || !allowedIds.has(id) || !title) continue;
    out.push({ id, title, excerpt });
  }
  return out.length > 0 ? out : null;
}

export function createBoundedCache<T>(maxEntries = 100) {
  const map = new Map<string, { value: T; expiresAt?: number }>();

  return {
    get(key: string, now = Date.now()): T | undefined {
      const hit = map.get(key);
      if (!hit) return undefined;
      if (hit.expiresAt !== undefined && now > hit.expiresAt) {
        map.delete(key);
        return undefined;
      }
      map.delete(key);
      map.set(key, hit);
      return hit.value;
    },
    set(key: string, value: T, ttlMs?: number, now = Date.now()): void {
      if (map.has(key)) map.delete(key);
      map.set(key, {
        value,
        expiresAt: ttlMs ? now + ttlMs : undefined,
      });
      while (map.size > maxEntries) {
        const oldestKey = map.keys().next().value;
        if (!oldestKey) break;
        map.delete(oldestKey);
      }
    },
    size(): number {
      return map.size;
    },
  };
}
