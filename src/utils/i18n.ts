import type { BlogCategory, BlogPost } from '../types/blog';

export type SiteLang = 'id' | 'en';

export interface TranslatedCardText {
  title: string;
  excerpt: string;
}

export interface TranslatedArticleText {
  title: string;
  excerpt: string;
  content: string;
}

const TX_CARD_PREFIX = 'wp_tx_en_card_v1_';
const TX_ARTICLE_PREFIX = 'wp_tx_en_article_v1_';

export const CATEGORY_LABELS_EN: Record<BlogCategory, string> = {
  'Arus Kas': 'Daily Finance',
  Investasi: 'Investing',
  Perencanaan: 'Planning',
  'Pajak & Proteksi': 'Tax & Protection',
};

export const NAV_LABELS: Record<SiteLang, Record<string, string>> = {
  id: {
    beranda: 'Beranda',
    artikel: 'Artikel',
    kategori: 'Topik',
    'arus-kas': 'Keuangan',
    arsip: 'Arsip',
    tentang: 'Tentang',
    tulis: 'Tulis',
  },
  en: {
    beranda: 'Home',
    artikel: 'Articles',
    kategori: 'Topics',
    'arus-kas': 'Finance',
    arsip: 'Archive',
    tentang: 'About',
    tulis: 'Write',
  },
};

export function hashShort(input: string): string {
  let h = 5381;
  for (let i = 0; i < input.length; i += 1) {
    h = ((h << 5) + h) ^ input.charCodeAt(i);
  }
  return `${input.length}_${(h >>> 0).toString(36)}`;
}

export function getCardCacheKey(post: Pick<BlogPost, 'id' | 'title' | 'excerpt'>): string {
  return `${TX_CARD_PREFIX}${post.id}_${hashShort(`${post.title}|${post.excerpt}`)}`;
}

export function getArticleCacheKey(
  post: Pick<BlogPost, 'id' | 'title' | 'excerpt' | 'content'>
): string {
  return `${TX_ARTICLE_PREFIX}${post.id}_${hashShort(`${post.title}|${post.excerpt}|${post.content}`)}`;
}

export function readCachedCard(
  post: Pick<BlogPost, 'id' | 'title' | 'excerpt'>
): TranslatedCardText | null {
  try {
    const raw = localStorage.getItem(getCardCacheKey(post));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TranslatedCardText>;
    if (typeof parsed.title === 'string' && parsed.title.trim()) {
      return {
        title: parsed.title,
        excerpt: typeof parsed.excerpt === 'string' ? parsed.excerpt : post.excerpt,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedCard(
  post: Pick<BlogPost, 'id' | 'title' | 'excerpt'>,
  data: TranslatedCardText
): void {
  try {
    localStorage.setItem(getCardCacheKey(post), JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function readCachedArticle(
  post: Pick<BlogPost, 'id' | 'title' | 'excerpt' | 'content'>
): TranslatedArticleText | null {
  try {
    const raw = localStorage.getItem(getArticleCacheKey(post));
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<TranslatedArticleText>;
    if (
      typeof parsed.title === 'string' &&
      parsed.title.trim() &&
      typeof parsed.content === 'string' &&
      parsed.content.trim()
    ) {
      return {
        title: parsed.title,
        excerpt: typeof parsed.excerpt === 'string' ? parsed.excerpt : post.excerpt,
        content: parsed.content,
      };
    }
    return null;
  } catch {
    return null;
  }
}

export function writeCachedArticle(
  post: Pick<BlogPost, 'id' | 'title' | 'excerpt' | 'content'>,
  data: TranslatedArticleText
): void {
  try {
    localStorage.setItem(getArticleCacheKey(post), JSON.stringify(data));
  } catch {
    // ignore storage quota errors
  }
}

export function formatCategoryByLang(category: BlogCategory, lang: SiteLang, idLabel: string): string {
  return lang === 'en' ? CATEGORY_LABELS_EN[category] || idLabel : idLabel;
}

const MONTHS_EN_SHORT = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
const MONTHS_EN_LONG = [
  'January',
  'February',
  'March',
  'April',
  'May',
  'June',
  'July',
  'August',
  'September',
  'October',
  'November',
  'December',
];

export function formatDateEn(isoDate: string, style: 'short' | 'long' = 'short'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day) || day < 1 || day > 31) {
    return isoDate;
  }
  const month = style === 'long' ? MONTHS_EN_LONG[monthIdx] : MONTHS_EN_SHORT[monthIdx];
  return `${month} ${day}, ${year}`;
}

export function getCountryDisplayName(code: string): string {
  const names: Record<string, string> = {
    US: 'United States',
    GB: 'United Kingdom',
    CA: 'Canada',
    AU: 'Australia',
    SG: 'Singapore',
    MY: 'Malaysia',
    DE: 'Germany',
    NL: 'Netherlands',
    JP: 'Japan',
    KR: 'South Korea',
    ID: 'Indonesia',
  };
  return names[code.toUpperCase()] || code.toUpperCase();
}

export const CATEGORY_INFO_EN: Record<BlogCategory, { description: string; number: string }> = {
  'Arus Kas': {
    number: '01',
    description: 'Monthly budgets, tracking income and expenses, and building consistent saving habits.',
  },
  Investasi: {
    number: '02',
    description: 'Mutual funds, bonds, stocks, gold, portfolio diversification, and long-term investing principles.',
  },
  Perencanaan: {
    number: '03',
    description: 'Emergency funds, education savings, retirement planning, home purchases, and paying off debt.',
  },
  'Pajak & Proteksi': {
    number: '04',
    description: 'Personal tax basics, annual filing, health insurance, and financial risk protection.',
  },
};

export const AUTHOR_PROFILE_EN = {
  tagline: 'Personal Finance Journal',
  role: 'Writer & Personal Finance Editor',
  location: 'Indonesia',
  shortBio:
    'Practical notes on managing cash flow, long-term investing, financial goal planning, and protecting your family assets.',
  longBio: [
    'Wawasan Praktis (wawasanpraktis.com) is an independent journal dedicated to personal finance written in plain, clear language you can apply every day.',
    'There are no get-rich-quick promises or confusing jargon. Every article builds on timeless money fundamentals: honest cash flow tracking, a solid emergency fund, disciplined investing, and protecting long-term goals.',
    'All articles on this site are educational personal notes and do not constitute licensed financial advice. Please adapt every step to your own financial circumstances.',
  ],
};

export const CASHFLOW_CATEGORY_LABELS_EN: Record<string, string> = {
  Gaji: 'Salary',
  'Usaha & Sampingan': 'Business & Side Income',
  'Pendapatan Lain': 'Other Income',
  Kebutuhan: 'Needs',
  Keinginan: 'Wants',
  'Tabungan & Investasi': 'Savings & Investing',
  Cicilan: 'Debt & Installments',
};

export function formatCashflowCategory(category: string, lang: SiteLang): string {
  if (lang !== 'en') return category;
  return CASHFLOW_CATEGORY_LABELS_EN[category] || category;
}

export const WALLET_KIND_LABELS_EN: Record<string, string> = {
  bank: 'Bank',
  ewallet: 'E-Wallet',
  tunai: 'Cash',
  tabungan: 'Savings',
};

export const BILL_KIND_LABELS_EN: Record<string, string> = {
  tagihan: 'Recurring Bill',
  cicilan: 'Installment',
};

export const BUCKET_503020_LABELS_EN: Record<string, string> = {
  needs: 'Needs & Debt',
  wants: 'Wants',
  savings: 'Savings & Investing',
  'Kebutuhan & Cicilan': 'Needs & Debt',
  'Kebutuhan & Tagihan': 'Needs & Bills',
  Keinginan: 'Wants',
  'Tabungan & Investasi': 'Savings & Investing',
};

export function formatBucketLabel(label: string, lang: SiteLang, idKey?: string): string {
  if (lang !== 'en') return label;
  if (idKey && BUCKET_503020_LABELS_EN[idKey]) return BUCKET_503020_LABELS_EN[idKey];
  return BUCKET_503020_LABELS_EN[label] || label;
}

export function formatMonthEn(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey.trim());
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${MONTHS_EN_LONG[monthIdx]} ${year}`;
}

export function localizeShortMonthLabel(label: string, lang: SiteLang): string {
  if (lang !== 'en') return label;
  return label
    .replace(/\bMei\b/g, 'May')
    .replace(/\bAgu\b/g, 'Aug')
    .replace(/\bOkt\b/g, 'Oct')
    .replace(/\bDes\b/g, 'Dec');
}

export function localizeDefaultWalletName(name: string, lang: SiteLang): string {
  if (lang !== 'en') return name;
  if (name === 'Bank Utama') return 'Primary Bank';
  if (name === 'Tunai') return 'Cash';
  return name;
}

export function localizeDefaultGoalTitle(title: string, lang: SiteLang): string {
  if (lang !== 'en') return title;
  if (title === 'Dana Darurat Keluarga') return 'Family Emergency Fund';
  return title;
}

export function localizeCsvReason(reason: string | undefined, lang: SiteLang): string {
  if (!reason || lang !== 'en') return reason || '';
  return reason
    .replace('Sudah ada di Buku Kas', 'Already in ledger')
    .replace('Duplikat di file CSV', 'Duplicate in CSV')
    .replace('Tanggal tidak valid', 'Invalid date')
    .replace('Nominal kosong/nol', 'Empty or zero amount')
    .replace('Keterangan kosong', 'Missing description');
}

