import test from 'node:test';
import assert from 'node:assert/strict';
import type { BlogPost } from '../types/blog';
import {
  buildNewsletterLeadId,
  buildStudioAnalytics,
  buildSubscribersCsv,
  categoryToNewsletterTopic,
  isValidSubscriberEmail,
  mergeAndDeduplicateSubscribers,
  normalizeEmail,
  sanitizeSubscriberName,
  type NewsletterSubscriberRecord,
} from './retentionLogic';

function makePost(overrides: Partial<BlogPost>): BlogPost {
  return {
    id: 'p1',
    title: 'Judul Contoh',
    slug: 'judul-contoh',
    excerpt: 'Ringkasan contoh artikel keuangan.',
    content: 'Isi artikel keuangan pribadi yang cukup panjang untuk pengujian.',
    category: 'Arus Kas',
    coverImage: '',
    tags: [],
    readMinutes: 4,
    status: 'published',
    featured: false,
    authorId: 'admin-1',
    authorName: 'Wawasan Praktis',
    publishedAt: '2026-12-10',
    likesCount: 0,
    source: 'cloud',
    ...overrides,
  };
}

test('normalizeEmail & isValidSubscriberEmail validate real emails and reject invalid ones', () => {
  assert.equal(normalizeEmail('  Reader@Example.COM '), 'reader@example.com');
  assert.equal(isValidSubscriberEmail('pembaca@wawasanpraktis.com'), true);
  assert.equal(isValidSubscriberEmail('user+tag@sub.domain.co.id'), true);
  assert.equal(isValidSubscriberEmail(''), false);
  assert.equal(isValidSubscriberEmail('tanpa-domain@'), false);
  assert.equal(isValidSubscriberEmail('spasi di@email.com'), false);
  assert.equal(isValidSubscriberEmail('a@b'), false);
});

test('buildNewsletterLeadId is deterministic, case-insensitive, and Firestore-safe', () => {
  const idA = buildNewsletterLeadId('Pembaca@Gmail.com');
  const idB = buildNewsletterLeadId('  pembaca@gmail.com  ');
  const idC = buildNewsletterLeadId('lain@gmail.com');

  assert.equal(idA, idB);
  assert.notEqual(idA, idC);
  assert.match(idA, /^sub_[0-9a-f]{16}$/);
});

test('sanitizeSubscriberName strips control characters and caps length at 80', () => {
  assert.equal(sanitizeSubscriberName('  Budi\n\tSantoso  '), 'BudiSantoso');
  assert.equal(sanitizeSubscriberName('A'.repeat(120)).length, 80);
});

test('categoryToNewsletterTopic maps blog categories and falls back to Semua Topik', () => {
  assert.equal(categoryToNewsletterTopic('Investasi'), 'Investasi');
  assert.equal(categoryToNewsletterTopic(undefined), 'Semua Topik');
});

test('buildStudioAnalytics computes totals, average, and view-ranked bars', () => {
  const posts = [
    makePost({ id: 'a', title: 'Artikel A', likesCount: 4, status: 'published', publishedAt: '2026-12-01' }),
    makePost({ id: 'b', title: 'Artikel B', likesCount: 9, status: 'published', publishedAt: '2026-12-05' }),
    makePost({ id: 'c', title: 'Draf C', likesCount: 0, status: 'draft', publishedAt: '2026-12-12' }),
  ];

  const stats = buildStudioAnalytics(posts, { a: 50, b: 200, c: 0 });
  assert.equal(stats.totalViews, 250);
  assert.equal(stats.totalLikes, 13);
  assert.equal(stats.publishedCount, 2);
  assert.equal(stats.draftCount, 1);
  assert.equal(stats.avgViewsPerPublished, 125);
  assert.equal(stats.rankedPosts[0].post.id, 'b');
  assert.equal(stats.rankedPosts[0].barPct, 100);
  assert.equal(stats.rankedPosts[1].post.id, 'a');
  assert.equal(stats.rankedPosts[1].barPct, 25);
});

test('mergeAndDeduplicateSubscribers prefers richer leads and sorts newest first', () => {
  const legacy: NewsletterSubscriberRecord[] = [
    {
      id: 'uid_1',
      email: 'Ani@Example.com',
      name: '',
      topic: 'Semua Topik',
      source: 'google',
      collection: 'subscribers',
      createdAtIso: '2026-12-01',
      createdAtMs: 1000,
    },
    {
      id: 'uid_2',
      email: 'budi@example.com',
      name: '',
      topic: 'Semua Topik',
      source: 'google',
      collection: 'subscribers',
      createdAtIso: '2026-12-15',
      createdAtMs: 3000,
    },
  ];
  const leads: NewsletterSubscriberRecord[] = [
    {
      id: 'sub_1234',
      email: 'ani@example.com',
      name: 'Ani',
      topic: 'Investasi',
      source: 'article',
      collection: 'newsletterLeads',
      createdAtIso: '2026-12-05',
      createdAtMs: 2000,
    },
  ];

  const merged = mergeAndDeduplicateSubscribers(leads, legacy);
  assert.equal(merged.length, 2);
  assert.equal(merged[0].email, 'budi@example.com');
  assert.equal(merged[1].email, 'ani@example.com');
  assert.equal(merged[1].topic, 'Investasi');
  assert.equal(merged[1].collection, 'newsletterLeads');
});

test('buildSubscribersCsv neutralizes spreadsheet formula injection and adds UTF-8 BOM', () => {
  const csv = buildSubscribersCsv([
    {
      id: 'sub_1',
      email: 'aman@example.com',
      name: '=HYPERLINK("http://evil.test","Klik")',
      topic: 'Arus Kas',
      source: 'home',
      collection: 'newsletterLeads',
      createdAtIso: '2026-12-20',
      createdAtMs: 5000,
    },
  ]);

  assert.ok(csv.startsWith('\uFEFFEmail,Nama,Topik Pilihan,Sumber,Tanggal Daftar'));
  assert.ok(csv.includes(`"'=HYPERLINK(""http://evil.test"",""Klik"")"`));
});
