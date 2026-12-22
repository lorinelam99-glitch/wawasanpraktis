import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type CashflowCategory,
  type CashflowTxType,
} from '../src/types/blog.ts';

export type QuickTxCurrency = 'IDR' | 'USD';

export interface ValidatedQuickTxRequest {
  text: string;
  imageBase64: string;
  imageMimeType: 'image/jpeg' | 'image/png' | 'image/webp' | '';
  currency: QuickTxCurrency;
  usdToIdr: number;
  lang: 'id' | 'en';
  wallets: string[];
  todayIso: string;
}

export interface ParsedQuickTransaction {
  type: CashflowTxType;
  category: CashflowCategory;
  title: string;
  amountIdr: number;
  date: string;
  walletHint: string;
  notes: string;
}

export interface QuickTxParseResult {
  transactions: ParsedQuickTransaction[];
  summary: string;
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/png', 'image/webp']);
const MAX_BASE64_LENGTH = 2_800_000; // ~2.1 MB binary image max
const ISO_DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

function getFallbackIsoDate(): string {
  return new Date().toISOString().slice(0, 10);
}

export function validateQuickTxRequest(
  body: unknown
): { ok: true; data: ValidatedQuickTxRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Data transaksi cepat tidak valid.' };
  }

  const raw = body as Record<string, unknown>;
  const lang: 'id' | 'en' = raw.lang === 'en' ? 'en' : 'id';
  const currency: QuickTxCurrency = raw.currency === 'USD' ? 'USD' : 'IDR';
  const rawRate = Number(raw.usdToIdr);
  const usdToIdr =
    Number.isFinite(rawRate) && rawRate >= 10000 && rawRate <= 30000 ? rawRate : 16200;

  const text = typeof raw.text === 'string' ? raw.text.trim().slice(0, 1000) : '';
  let imageBase64 = typeof raw.imageBase64 === 'string' ? raw.imageBase64.trim() : '';
  let imageMimeType = typeof raw.imageMimeType === 'string' ? raw.imageMimeType.trim().toLowerCase() : '';

  // Strip optional data URL prefix if client accidentally sent one
  const dataUrlMatch = /^data:(image\/(?:jpeg|png|webp));base64,([a-zA-Z0-9+/=\s]+)$/i.exec(imageBase64);
  if (dataUrlMatch) {
    imageMimeType = dataUrlMatch[1].toLowerCase();
    imageBase64 = dataUrlMatch[2].replace(/\s+/g, '');
  } else if (imageBase64) {
    imageBase64 = imageBase64.replace(/\s+/g, '');
  }

  if (imageBase64) {
    if (!ALLOWED_IMAGE_MIMES.has(imageMimeType)) {
      return {
        ok: false,
        error:
          lang === 'en'
            ? 'Unsupported receipt image format. Use JPG, PNG, or WebP.'
            : 'Format foto struk tidak didukung. Gunakan JPG, PNG, atau WebP.',
      };
    }
    if (imageBase64.length > MAX_BASE64_LENGTH) {
      return {
        ok: false,
        error:
          lang === 'en'
            ? 'Receipt image is too large. Please upload a smaller photo (max ~2 MB).'
            : 'Ukuran foto struk terlalu besar. Unggah foto yang lebih ringkas (maks ~2 MB).',
      };
    }
    if (!/^[A-Za-z0-9+/=]+$/.test(imageBase64)) {
      return {
        ok: false,
        error:
          lang === 'en'
            ? 'Receipt image data is corrupted.'
            : 'Data gambar struk tidak valid.',
      };
    }
  } else {
    imageMimeType = '';
  }

  if (text.length < 2 && !imageBase64) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Type a transaction sentence or attach a receipt photo first.'
          : 'Ketik kalimat transaksi atau unggah foto struk terlebih dahulu.',
    };
  }

  const wallets = Array.isArray(raw.wallets)
    ? raw.wallets
        .filter((w): w is string => typeof w === 'string')
        .map((w) => w.trim().slice(0, 40))
        .filter(Boolean)
        .slice(0, 12)
    : [];

  const rawToday = typeof raw.todayIso === 'string' ? raw.todayIso.trim() : '';
  const todayIso = ISO_DATE_RE.test(rawToday) ? rawToday : getFallbackIsoDate();

  return {
    ok: true,
    data: {
      text,
      imageBase64,
      imageMimeType: imageMimeType as 'image/jpeg' | 'image/png' | 'image/webp' | '',
      currency,
      usdToIdr,
      lang,
      wallets,
      todayIso,
    },
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function normalizeCategory(type: CashflowTxType, rawCat: unknown): CashflowCategory {
  const val = typeof rawCat === 'string' ? rawCat.trim() : '';
  const lower = val.toLowerCase();

  if (type === 'income') {
    const exact = INCOME_CATEGORIES.find((c) => c.toLowerCase() === lower);
    if (exact) return exact;
    if (lower.includes('gaji') || lower.includes('salary') || lower.includes('bonus')) return 'Gaji';
    if (lower.includes('usaha') || lower.includes('freelance') || lower.includes('bisnis') || lower.includes('side')) {
      return 'Usaha & Sampingan';
    }
    return 'Pendapatan Lain';
  }

  const exact = EXPENSE_CATEGORIES.find((c) => c.toLowerCase() === lower);
  if (exact) return exact;
  if (lower.includes('tabung') || lower.includes('invest') || lower.includes('saving') || lower.includes('emas') || lower.includes('reksa')) {
    return 'Tabungan & Investasi';
  }
  if (lower.includes('cicil') || lower.includes('kredit') || lower.includes('kpr') || lower.includes('utang') || lower.includes('debt') || lower.includes('loan')) {
    return 'Cicilan';
  }
  if (lower.includes('ingin') || lower.includes('hibur') || lower.includes('ngopi') || lower.includes('kopi') || lower.includes('jajan') || lower.includes('want') || lower.includes('lifestyle') || lower.includes('cafe')) {
    return 'Keinginan';
  }
  return 'Kebutuhan';
}

export function parseQuickTxOutput(
  rawText: string,
  fallbackDate: string,
  defaultCurrency: QuickTxCurrency,
  usdToIdr: number
): QuickTxParseResult | null {
  if (!rawText || !rawText.trim()) return null;

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(stripJsonFences(rawText));
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    parsed = obj as Record<string, unknown>;
  } catch {
    return null;
  }

  const safeDate = ISO_DATE_RE.test(fallbackDate) ? fallbackDate : getFallbackIsoDate();
  const safeRate =
    Number.isFinite(usdToIdr) && usdToIdr >= 10000 && usdToIdr <= 30000 ? usdToIdr : 16200;

  const rawItems = Array.isArray(parsed.transactions) ? parsed.transactions : [];
  const transactions: ParsedQuickTransaction[] = [];

  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;

    const type: CashflowTxType = rec.type === 'income' ? 'income' : 'expense';
    const title = typeof rec.title === 'string' ? rec.title.replace(/\s+/g, ' ').trim().slice(0, 100) : '';
    if (title.length < 2) continue;

    const itemCurrency: QuickTxCurrency =
      rec.currency === 'USD'
        ? 'USD'
        : rec.currency === 'IDR'
          ? 'IDR'
          : defaultCurrency;

    const rawAmount = Number(rec.amount);
    if (!Number.isFinite(rawAmount) || rawAmount <= 0) continue;

    const amountIdr =
      itemCurrency === 'USD'
        ? Math.min(999_999_999_999, Math.max(1, Math.round(rawAmount * safeRate)))
        : Math.min(999_999_999_999, Math.max(1, Math.round(rawAmount)));

    const rawDate = typeof rec.date === 'string' ? rec.date.trim() : '';
    const date = ISO_DATE_RE.test(rawDate) ? rawDate : safeDate;
    const category = normalizeCategory(type, rec.category);
    const walletHint =
      typeof rec.walletHint === 'string' ? rec.walletHint.replace(/\s+/g, ' ').trim().slice(0, 40) : '';
    const notes =
      typeof rec.notes === 'string' ? rec.notes.replace(/\s+/g, ' ').trim().slice(0, 240) : '';

    transactions.push({
      type,
      category,
      title,
      amountIdr,
      date,
      walletHint,
      notes,
    });

    if (transactions.length >= 10) break;
  }

  if (transactions.length === 0) return null;

  const summary =
    typeof parsed.summary === 'string'
      ? parsed.summary.replace(/\s+/g, ' ').trim().slice(0, 220)
      : '';

  return { transactions, summary };
}
