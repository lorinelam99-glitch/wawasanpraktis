import crypto from 'node:crypto';

export const MAX_SUMMARY_TITLE_CHARS = 200;
export const MAX_SUMMARY_CATEGORY_CHARS = 60;
export const MIN_SUMMARY_CONTENT_CHARS = 40;
export const MAX_SUMMARY_REQUEST_CHARS = 40_000;
export const MAX_SUMMARY_PROMPT_CHARS = 18_000;

export interface ArticleSummaryData {
  overview: string;
  keyPoints: string[];
  actionStep: string;
}

export interface ValidatedSummaryRequest {
  title: string;
  category: string;
  content: string;
  lang: 'id' | 'en';
}

export function stripMarkdownForSummary(markdown: string): string {
  return markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/!\[[^\]]*\]\([^)]*\)/g, ' ')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/^#{1,6}\s+/gm, '')
    .replace(/[*_`~>#]+/g, ' ')
    .replace(/\|/g, ' ')
    .replace(/-{3,}/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

export function validateSummaryRequest(
  body: unknown
): { ok: true; data: ValidatedSummaryRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Permintaan ringkasan tidak valid.' };
  }

  const record = body as Record<string, unknown>;
  const rawTitle = typeof record.title === 'string' ? record.title.trim() : '';
  const rawCategory = typeof record.category === 'string' ? record.category.trim() : '';
  const rawContent = typeof record.content === 'string' ? record.content.trim() : '';
  const lang: 'id' | 'en' = record.lang === 'en' ? 'en' : 'id';

  if (!rawTitle || rawTitle.length > MAX_SUMMARY_TITLE_CHARS) {
    return {
      ok: false,
      error: `Judul artikel harus berisi 1 sampai ${MAX_SUMMARY_TITLE_CHARS} karakter.`,
    };
  }

  if (rawCategory.length > MAX_SUMMARY_CATEGORY_CHARS) {
    return {
      ok: false,
      error: `Kategori maksimal ${MAX_SUMMARY_CATEGORY_CHARS} karakter.`,
    };
  }

  if (rawContent.length > MAX_SUMMARY_REQUEST_CHARS) {
    return {
      ok: false,
      error: `Isi artikel melebihi batas ${MAX_SUMMARY_REQUEST_CHARS} karakter.`,
    };
  }

  const plainContent = stripMarkdownForSummary(rawContent);
  if (plainContent.length < MIN_SUMMARY_CONTENT_CHARS) {
    return {
      ok: false,
      error: 'Isi artikel terlalu singkat untuk diringkas otomatis.',
    };
  }

  return {
    ok: true,
    data: {
      title: rawTitle,
      category: rawCategory || 'Keuangan Pribadi',
      content: plainContent.slice(0, MAX_SUMMARY_PROMPT_CHARS),
      lang,
    },
  };
}

export function buildSummaryCacheKey(input: ValidatedSummaryRequest): string {
  return crypto
    .createHash('sha256')
    .update(`v1|${input.lang}|${input.title}|${input.category}|${input.content}`)
    .digest('hex');
}

function cleanSingleLine(raw: unknown, maxLen: number): string {
  if (typeof raw !== 'string') return '';
  return raw.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function parseSummaryOutput(rawText: string): ArticleSummaryData | null {
  const trimmed = rawText.trim();
  if (!trimmed) return null;

  // Allow accidental markdown code fences around JSON just in case
  const unwrapped = trimmed
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();

  let parsed: unknown;
  try {
    parsed = JSON.parse(unwrapped);
  } catch {
    return null;
  }

  if (!parsed || typeof parsed !== 'object' || Array.isArray(parsed)) {
    return null;
  }

  const record = parsed as Record<string, unknown>;
  const overview = cleanSingleLine(record.overview, 600);
  const actionStep = cleanSingleLine(record.actionStep, 300);

  const rawPoints = Array.isArray(record.keyPoints) ? record.keyPoints : [];
  const keyPoints: string[] = [];
  for (const item of rawPoints) {
    const cleaned = cleanSingleLine(item, 240);
    if (cleaned) {
      keyPoints.push(cleaned);
    }
    if (keyPoints.length >= 5) break;
  }

  if (overview.length < 15 || keyPoints.length < 2 || actionStep.length < 10) {
    return null;
  }

  return { overview, keyPoints, actionStep };
}

export interface SummaryLruCache {
  get(key: string): ArticleSummaryData | undefined;
  set(key: string, value: ArticleSummaryData): void;
  size(): number;
}

export function createSummaryCache(maxEntries = 100): SummaryLruCache {
  const map = new Map<string, ArticleSummaryData>();

  return {
    get(key: string): ArticleSummaryData | undefined {
      const hit = map.get(key);
      if (!hit) return undefined;
      map.delete(key);
      map.set(key, hit);
      return hit;
    },
    set(key: string, value: ArticleSummaryData): void {
      if (map.has(key)) {
        map.delete(key);
      }
      map.set(key, value);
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
