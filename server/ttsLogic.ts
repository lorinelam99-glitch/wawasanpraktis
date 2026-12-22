import crypto from 'node:crypto';

export const ALLOWED_TTS_VOICES = ['Charon', 'Fenrir'] as const;
export type AllowedTtsVoice = (typeof ALLOWED_TTS_VOICES)[number];

export const DEFAULT_TTS_VOICE: AllowedTtsVoice = 'Charon';
export const MAX_TTS_CHARS = 1800;

export type TtsLang = 'id' | 'en';

export const TTS_STYLE_MAP: Record<TtsLang, Record<AllowedTtsVoice, string>> = {
  id: {
    Charon:
      'Professional Indonesian male financial news narrator with a warm, deep baritone voice, calm and composed delivery, crisp Bahasa Indonesia articulation, steady measured pace, and natural pauses at punctuation.',
    Fenrir:
      'Professional Indonesian male editorial host and financial analyst with a confident, articulate voice, clear Bahasa Indonesia pronunciation, engaging yet calm pace, and natural pauses between ideas.',
  },
  en: {
    Charon:
      'Professional American English male financial news narrator with a warm, deep baritone voice, calm and composed delivery, crisp articulation, steady measured pace, and natural pauses at punctuation.',
    Fenrir:
      'Professional American English male editorial host and financial analyst with a confident, articulate voice, clear pronunciation, engaging yet calm pace, and natural pauses between ideas.',
  },
};

export interface ValidatedTtsRequest {
  text: string;
  voice: AllowedTtsVoice;
  lang: TtsLang;
}

export function validateTtsRequest(
  body: unknown
): { ok: true; data: ValidatedTtsRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Permintaan audio tidak valid.' };
  }

  const record = body as Record<string, unknown>;
  const lang: TtsLang = record.lang === 'en' ? 'en' : 'id';
  const rawText = typeof record.text === 'string' ? record.text.trim() : '';
  if (!rawText) {
    return {
      ok: false,
      error: lang === 'en' ? 'Article text is empty.' : 'Teks artikel kosong.',
    };
  }
  if (rawText.length > MAX_TTS_CHARS) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? `Maximum length per section is ${MAX_TTS_CHARS} characters.`
          : `Panjang teks per bagian maksimal ${MAX_TTS_CHARS} karakter.`,
    };
  }

  const rawVoice =
    typeof record.voice === 'string' && record.voice.trim()
      ? record.voice.trim()
      : DEFAULT_TTS_VOICE;

  if (!ALLOWED_TTS_VOICES.includes(rawVoice as AllowedTtsVoice)) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Selected narrator voice is unavailable.'
          : 'Pilihan suara narator tidak tersedia.',
    };
  }

  return {
    ok: true,
    data: {
      text: rawText,
      voice: rawVoice as AllowedTtsVoice,
      lang,
    },
  };
}

export function buildTtsCacheKey(
  voice: AllowedTtsVoice,
  text: string,
  lang: TtsLang = 'id'
): string {
  const bcp47 = lang === 'en' ? 'en-US' : 'id-ID';
  return crypto
    .createHash('sha256')
    .update(`${bcp47}|${voice}|${text}`)
    .digest('hex');
}

export interface TtsLruCache {
  get(key: string): Buffer | undefined;
  set(key: string, value: Buffer): void;
  size(): number;
}

export function createTtsCache(
  maxEntries = 48,
  maxTotalBytes = 32 * 1024 * 1024
): TtsLruCache {
  const map = new Map<string, Buffer>();
  let totalBytes = 0;

  return {
    get(key: string): Buffer | undefined {
      const hit = map.get(key);
      if (!hit) return undefined;
      // Refresh recency for LRU eviction
      map.delete(key);
      map.set(key, hit);
      return hit;
    },
    set(key: string, value: Buffer): void {
      if (value.byteLength > maxTotalBytes) return;

      const existing = map.get(key);
      if (existing) {
        totalBytes -= existing.byteLength;
        map.delete(key);
      }

      map.set(key, value);
      totalBytes += value.byteLength;

      while (map.size > maxEntries || totalBytes > maxTotalBytes) {
        const oldestKey = map.keys().next().value;
        if (!oldestKey) break;
        const oldestVal = map.get(oldestKey);
        if (oldestVal) {
          totalBytes -= oldestVal.byteLength;
        }
        map.delete(oldestKey);
      }
    },
    size(): number {
      return map.size;
    },
  };
}

export function createRateLimiter(maxRequests = 40, windowMs = 60_000) {
  const buckets = new Map<string, number[]>();

  return {
    allow(key: string, now = Date.now()): boolean {
      // Periodic cleanup to keep memory bounded
      if (buckets.size > 500) {
        for (const [k, timestamps] of buckets) {
          const active = timestamps.filter((t) => now - t < windowMs);
          if (active.length === 0) buckets.delete(k);
          else buckets.set(k, active);
        }
      }

      const prev = buckets.get(key) ?? [];
      const active = prev.filter((t) => now - t < windowMs);
      if (active.length >= maxRequests) {
        buckets.set(key, active);
        return false;
      }
      active.push(now);
      buckets.set(key, active);
      return true;
    },
  };
}
