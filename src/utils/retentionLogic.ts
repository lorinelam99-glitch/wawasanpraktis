import type { BlogCategory, BlogPost } from '../types/blog';

export const NEWSLETTER_TOPICS = [
  'Semua Topik',
  'Arus Kas',
  'Investasi',
  'Perencanaan',
  'Pajak & Proteksi',
] as const;

export type NewsletterTopic = (typeof NEWSLETTER_TOPICS)[number];
export type NewsletterSource = 'home' | 'article' | 'cashflow';

export interface NewsletterSubscriberRecord {
  id: string;
  email: string;
  name: string;
  topic: NewsletterTopic;
  source: NewsletterSource | 'google';
  collection: 'newsletterLeads' | 'subscribers';
  createdAtIso: string;
  createdAtMs: number;
}

export interface RankedPostStat {
  post: BlogPost;
  views: number;
  likes: number;
  barPct: number;
}

export interface StudioAnalyticsSummary {
  totalViews: number;
  totalLikes: number;
  publishedCount: number;
  draftCount: number;
  avgViewsPerPublished: number;
  rankedPosts: RankedPostStat[];
}

const EMAIL_REGEX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function normalizeEmail(raw: string): string {
  return String(raw || '').trim().toLowerCase();
}

export function isValidSubscriberEmail(raw: string): boolean {
  const clean = normalizeEmail(raw);
  return clean.length >= 5 && clean.length <= 180 && EMAIL_REGEX.test(clean);
}

export function sanitizeSubscriberName(raw?: string): string {
  if (!raw) return '';
  return raw.replace(/[\u0000-\u001F\u007F]/g, '').trim().slice(0, 80);
}

export function coerceNewsletterTopic(raw: unknown): NewsletterTopic {
  if (typeof raw === 'string' && (NEWSLETTER_TOPICS as readonly string[]).includes(raw)) {
    return raw as NewsletterTopic;
  }
  return 'Semua Topik';
}

export function categoryToNewsletterTopic(category?: BlogCategory): NewsletterTopic {
  if (!category) return 'Semua Topik';
  return coerceNewsletterTopic(category);
}

/**
 * Produces a deterministic, Firestore-safe document ID (`sub_<16hex>`) from a
 * normalized email address so duplicate signups collide on `create` without
 * exposing subscriber PII to unauthenticated reads.
 */
export function buildNewsletterLeadId(rawEmail: string): string {
  const email = normalizeEmail(rawEmail);
  let h1 = 0x811c9dc5;
  let h2 = 0x01000193;
  for (let i = 0; i < email.length; i += 1) {
    const code = email.charCodeAt(i);
    h1 ^= code;
    h1 = Math.imul(h1, 0x01000193);
    h2 ^= code + i * 31;
    h2 = Math.imul(h2, 0x85ebca6b);
  }
  const part1 = (h1 >>> 0).toString(16).padStart(8, '0');
  const part2 = (h2 >>> 0).toString(16).padStart(8, '0');
  return `sub_${part1}${part2}`;
}

export function buildStudioAnalytics(
  posts: BlogPost[],
  viewsByPostId: Record<string, number>
): StudioAnalyticsSummary {
  let totalViews = 0;
  let totalLikes = 0;
  let publishedCount = 0;
  let draftCount = 0;

  const items = posts.map((post) => {
    const rawViews = viewsByPostId[post.id];
    const views =
      typeof rawViews === 'number' && Number.isFinite(rawViews) && rawViews > 0
        ? Math.floor(rawViews)
        : 0;
    const likes =
      typeof post.likesCount === 'number' && Number.isFinite(post.likesCount) && post.likesCount > 0
        ? Math.floor(post.likesCount)
        : 0;

    totalViews += views;
    totalLikes += likes;
    if (post.status === 'published') {
      publishedCount += 1;
    } else {
      draftCount += 1;
    }
    return { post, views, likes };
  });

  items.sort((a, b) => {
    if (b.views !== a.views) return b.views - a.views;
    if (b.likes !== a.likes) return b.likes - a.likes;
    return b.post.publishedAt.localeCompare(a.post.publishedAt);
  });

  const maxViews = items.length > 0 ? items[0].views : 0;
  const rankedPosts: RankedPostStat[] = items.map((item) => ({
    ...item,
    barPct: maxViews > 0 ? Math.max(4, Math.round((item.views / maxViews) * 100)) : 0,
  }));

  return {
    totalViews,
    totalLikes,
    publishedCount,
    draftCount,
    avgViewsPerPublished: publishedCount > 0 ? Math.round(totalViews / publishedCount) : 0,
    rankedPosts,
  };
}

export function mergeAndDeduplicateSubscribers(
  leads: NewsletterSubscriberRecord[],
  legacySubs: NewsletterSubscriberRecord[]
): NewsletterSubscriberRecord[] {
  const byEmail = new Map<string, NewsletterSubscriberRecord>();

  // Insert legacy records first so richer lead records (with topic/source) take priority
  for (const sub of legacySubs) {
    const key = normalizeEmail(sub.email);
    if (!key) continue;
    const existing = byEmail.get(key);
    if (!existing || sub.createdAtMs > existing.createdAtMs) {
      byEmail.set(key, { ...sub, email: key });
    }
  }

  for (const lead of leads) {
    const key = normalizeEmail(lead.email);
    if (!key) continue;
    const existing = byEmail.get(key);
    if (
      !existing ||
      existing.collection === 'subscribers' ||
      lead.createdAtMs > existing.createdAtMs
    ) {
      byEmail.set(key, { ...lead, email: key });
    }
  }

  return Array.from(byEmail.values()).sort((a, b) => b.createdAtMs - a.createdAtMs);
}

function escapeCsvCell(raw: string): string {
  const str = String(raw ?? '').replace(/\r?\n/g, ' ');
  const safe = /^[=+\-@\t\r]/.test(str) ? `'${str}` : str;
  if (safe.includes(',') || safe.includes('"')) {
    return `"${safe.replace(/"/g, '""')}"`;
  }
  return safe;
}

export function buildSubscribersCsv(records: NewsletterSubscriberRecord[]): string {
  const header = ['Email', 'Nama', 'Topik Pilihan', 'Sumber', 'Tanggal Daftar'];
  const rows = records.map((rec) =>
    [
      escapeCsvCell(rec.email),
      escapeCsvCell(rec.name || '-'),
      escapeCsvCell(rec.topic),
      escapeCsvCell(rec.source),
      escapeCsvCell(rec.createdAtIso),
    ].join(',')
  );
  return `\uFEFF${[header.join(','), ...rows].join('\r\n')}`;
}
