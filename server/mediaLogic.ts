export type AllowedCoverMime = 'image/webp' | 'image/jpeg';

export interface StoredCoverMedia {
  mimeType: AllowedCoverMime;
  buffer: Buffer;
  width: number;
  height: number;
}

const MEDIA_ID_RE = /^[a-zA-Z0-9_\-]{6,128}$/;
const ALLOWED_MIMES = new Set<AllowedCoverMime>(['image/webp', 'image/jpeg']);
export const MAX_COVER_BASE64_LENGTH = 360_000; // ~270 KB binary max

export function isValidMediaId(id: string): boolean {
  return MEDIA_ID_RE.test(id);
}

export function isValidCoverMediaPath(url: string): boolean {
  return /^\/media\/[a-zA-Z0-9_\-]{6,128}$/.test(url.trim());
}

export function parseFirestoreRestMediaDoc(raw: unknown): StoredCoverMedia | null {
  if (!raw || typeof raw !== 'object') return null;
  const docObj = raw as { fields?: Record<string, { stringValue?: string; integerValue?: string }> };
  const fields = docObj.fields;
  if (!fields || typeof fields !== 'object') return null;

  const mime = (fields.mimeType?.stringValue || '').trim().toLowerCase() as AllowedCoverMime;
  const base64 = (fields.dataBase64?.stringValue || '').trim();
  const width = Number(fields.width?.integerValue || 0);
  const height = Number(fields.height?.integerValue || 0);

  return decodeStoredCoverMedia({ mimeType: mime, dataBase64: base64, width, height });
}

export function decodeStoredCoverMedia(raw: {
  mimeType?: unknown;
  dataBase64?: unknown;
  width?: unknown;
  height?: unknown;
}): StoredCoverMedia | null {
  const mime = typeof raw.mimeType === 'string' ? raw.mimeType.trim().toLowerCase() : '';
  if (!ALLOWED_MIMES.has(mime as AllowedCoverMime)) return null;

  const base64 = typeof raw.dataBase64 === 'string' ? raw.dataBase64.replace(/\s+/g, '') : '';
  if (base64.length < 32 || base64.length > MAX_COVER_BASE64_LENGTH) return null;
  if (!/^[A-Za-z0-9+/=]+$/.test(base64)) return null;

  const buffer = Buffer.from(base64, 'base64');
  if (buffer.byteLength < 16) return null;

  const width = Math.max(0, Math.round(Number(raw.width) || 0));
  const height = Math.max(0, Math.round(Number(raw.height) || 0));

  return {
    mimeType: mime as AllowedCoverMime,
    buffer,
    width,
    height,
  };
}

export interface MediaBinaryCache {
  get: (key: string) => StoredCoverMedia | undefined;
  set: (key: string, value: StoredCoverMedia) => void;
  size: () => number;
}

export function createMediaCache(maxEntries = 60, maxTotalBytes = 16 * 1024 * 1024): MediaBinaryCache {
  const map = new Map<string, StoredCoverMedia>();
  let totalBytes = 0;

  return {
    get(key: string) {
      const hit = map.get(key);
      if (!hit) return undefined;
      map.delete(key);
      map.set(key, hit);
      return hit;
    },
    set(key: string, value: StoredCoverMedia) {
      if (value.buffer.byteLength > maxTotalBytes) return;
      const existing = map.get(key);
      if (existing) {
        totalBytes -= existing.buffer.byteLength;
        map.delete(key);
      }
      while (
        map.size > 0 &&
        (map.size >= maxEntries || totalBytes + value.buffer.byteLength > maxTotalBytes)
      ) {
        const oldestKey = map.keys().next().value;
        if (!oldestKey) break;
        const oldestVal = map.get(oldestKey);
        if (oldestVal) totalBytes -= oldestVal.buffer.byteLength;
        map.delete(oldestKey);
      }
      map.set(key, value);
      totalBytes += value.buffer.byteLength;
    },
    size() {
      return map.size;
    },
  };
}
