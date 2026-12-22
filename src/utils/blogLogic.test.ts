import test from 'node:test';
import assert from 'node:assert/strict';
import {
  slugify,
  estimateReadMinutes,
  formatDateId,
  filterAndSortPosts,
  groupPostsByYear,
  getCategoryCounts,
  getBlogStats,
  parseMarkdownBlocks,
  autoFormatArticleMarkdown,
  validateAuthorName,
  validatePostInput,
  isValidCoverUrl,
  isSafeHref,
  extractTableOfContents,
  getHeadingAnchorId,
  extractReadableText,
  splitTextIntoSpeechChunks,
  getRelatedPosts,
} from './blogLogic';
import type { BlogPost } from '../types/blog';

const samplePosts: BlogPost[] = [
  {
    id: 'p1',
    title: 'Menyusun Anggaran Bulanan 50/30/20',
    slug: 'menyusun-anggaran-bulanan-50-30-20',
    excerpt: 'Panduan praktis membagi penghasilan bulanan untuk kebutuhan, keinginan, dan tabungan.',
    content: 'Membagi arus kas bulanan secara konsisten membantu menjaga kesehatan keuangan keluarga.',
    category: 'Arus Kas',
    coverImage: '/src/assets/images/finance_hero_editorial_1797667772667.jpg',
    tags: ['anggaran', 'arus kas'],
    readMinutes: 4,
    status: 'published',
    featured: true,
    authorId: 'u1',
    authorName: 'Wawasan Praktis',
    publishedAt: '2026-12-12',
    likesCount: 18,
    source: 'local',
  },
  {
    id: 'p2',
    title: 'Dasar Diversifikasi Reksa Dana dan Obligasi',
    slug: 'dasar-diversifikasi-reksa-dana-dan-obligasi',
    excerpt: 'Cara menyebar risiko portofolio sesuai profil risiko dan horizon waktu.',
    content: 'Diversifikasi membantu menyeimbangkan pertumbuhan dan stabilitas investasi jangka panjang.',
    category: 'Investasi',
    coverImage: '',
    tags: ['investasi', 'obligasi'],
    readMinutes: 6,
    status: 'published',
    featured: false,
    authorId: 'u1',
    authorName: 'Wawasan Praktis',
    publishedAt: '2025-11-04',
    likesCount: 32,
    source: 'local',
  },
  {
    id: 'p3',
    title: 'Draf Pribadi Dana Darurat',
    slug: 'draf-pribadi-dana-darurat',
    excerpt: 'Draf yang tidak boleh tampil pada halaman publik.',
    content: 'Ini adalah isi draf tentang dana darurat enam bulan biaya hidup rutin.',
    category: 'Perencanaan',
    coverImage: '',
    tags: [],
    readMinutes: 2,
    status: 'draft',
    featured: false,
    authorId: 'u1',
    authorName: 'Wawasan Praktis',
    publishedAt: '2026-12-18',
    likesCount: 0,
    source: 'local',
  },
];

test('slugify converts Indonesian financial titles cleanly', () => {
  assert.equal(slugify('Panduan Arus Kas: 50/30/20!'), 'panduan-arus-kas-50-30-20');
  assert.equal(slugify('   '), 'artikel-baru');
});

test('estimateReadMinutes calculates reading time with minimum 1 minute', () => {
  assert.equal(estimateReadMinutes('pendek saja'), 1);
  const longText = new Array(400).fill('rupiah').join(' ');
  assert.equal(estimateReadMinutes(longText), 3);
});

test('formatDateId formats short and long Indonesian dates', () => {
  assert.equal(formatDateId('2026-12-05', 'short'), '5 Des 2026');
  assert.equal(formatDateId('2026-08-17', 'long'), '17 Agustus 2026');
  assert.equal(formatDateId('invalid-date'), 'invalid-date');
});

test('filterAndSortPosts hides drafts by default, searches, and sorts properly', () => {
  const pub = filterAndSortPosts(samplePosts);
  assert.equal(pub.length, 2);
  assert.equal(pub[0].id, 'p1');

  const popular = filterAndSortPosts(samplePosts, { sort: 'terpopuler' });
  assert.equal(popular[0].id, 'p2');

  const searched = filterAndSortPosts(samplePosts, { query: 'obligasi' });
  assert.deepEqual(searched.map((p) => p.id), ['p2']);

  const byCat = filterAndSortPosts(samplePosts, { category: 'Investasi' });
  assert.deepEqual(byCat.map((p) => p.id), ['p2']);

  const withDraft = filterAndSortPosts(samplePosts, { includeDrafts: true });
  assert.equal(withDraft.length, 3);
});

test('groupPostsByYear, getCategoryCounts, and getBlogStats handle data and empty lists', () => {
  const groups = groupPostsByYear(samplePosts);
  assert.deepEqual(groups.map((g) => g.year), ['2026', '2025']);
  assert.equal(groups[0].posts.length, 1);

  const counts = getCategoryCounts(samplePosts);
  assert.equal(counts['Arus Kas'], 1);
  assert.equal(counts.Investasi, 1);
  assert.equal(counts.Perencanaan, 0);

  const emptyStats = getBlogStats([]);
  assert.equal(emptyStats.publishedCount, 0);
  assert.equal(emptyStats.avgReadMinutes, 0);
});

test('parseMarkdownBlocks parses headings, quotes, lists, code, and paragraphs safely', () => {
  const md = [
    '## Rencana Kas',
    '',
    'Sisihkan dana darurat terlebih dahulu.',
    '',
    '> Disiplin kecil mengalahkan strategi rumit.',
    '',
    '- Catat pemasukan',
    '- Evaluasi bulanan',
    '',
    '```ts',
    'const tabungan = pendapatan * 0.2;',
    '```',
  ].join('\n');

  const blocks = parseMarkdownBlocks(md);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'paragraph');
  assert.equal(blocks[2].type, 'blockquote');
  assert.equal(blocks[3].type, 'ul');
  assert.equal(blocks[4].type, 'code');
});

test('validateAuthorName enforces blueprint bounds (1..100 chars)', () => {
  assert.equal(validateAuthorName('   ').valid, false);
  assert.equal(validateAuthorName('A'.repeat(101)).valid, false);
  const ok = validateAuthorName('  Tim Redaksi Wawasan Praktis  ');
  assert.equal(ok.valid, true);
  assert.equal(ok.value, 'Tim Redaksi Wawasan Praktis');
});

test('validatePostInput enforces schema limits and financial categories', () => {
  const bad = validatePostInput({
    title: 'Hi',
    excerpt: 'pendek',
    content: 'kurang',
    category: 'Arus Kas',
    coverImage: 'javascript:alert(1)',
    tagsInput: 'a, b',
    status: 'draft',
    featured: false,
    publishedAt: '2026-12-18',
    authorName: '   ',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.excerpt);
  assert.ok(bad.errors.content);
  assert.ok(bad.errors.coverImage);
  assert.ok(bad.errors.authorName);

  const good = validatePostInput({
    title: 'Strategi Dana Darurat untuk Keluarga Muda',
    excerpt: 'Langkah sederhana menentukan target dana darurat ideal sesuai pengeluaran rutin.',
    content: 'Dana darurat adalah fondasi utama sebelum mulai mengalokasikan dana ke instrumen berisiko.',
    category: 'Perencanaan',
    coverImage: '/src/assets/images/finance_planning_still_1797667771431.jpg',
    tagsInput: 'dana darurat, perencanaan, dana darurat',
    status: 'published',
    featured: true,
    publishedAt: '2026-12-18',
    authorName: '  Raka Pratama  ',
  });
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.slug, 'strategi-dana-darurat-untuk-keluarga-muda');
  assert.deepEqual(good.sanitized?.tags, ['dana darurat', 'perencanaan']);
  assert.equal(good.sanitized?.authorName, 'Raka Pratama');
});

test('URL safety helpers restrict protocols and allow uploaded /media paths', () => {
  assert.equal(isValidCoverUrl('/src/assets/images/finance_hero_editorial_1797667772667.jpg'), true);
  assert.equal(isValidCoverUrl('/media/cov_1797700123_abc123'), true);
  assert.equal(isValidCoverUrl('/media/bad'), false);
  assert.equal(isValidCoverUrl('/media/../../etc/passwd'), false);
  assert.equal(isValidCoverUrl('data:image/webp;base64,UklGRh4AAABXRUJQVlA4'), false);
  assert.equal(isValidCoverUrl('https://wawasanpraktis.com/photo.jpg'), true);
  assert.equal(isValidCoverUrl('javascript:alert(1)'), false);
  assert.equal(isSafeHref('https://wawasanpraktis.com'), true);
  assert.equal(isSafeHref('javascript:alert(1)'), false);
});

test('parseMarkdownBlocks parses financial tables, callouts, and pasted single-newline articles', () => {
  const pasted = [
    'Poin Penting',
    ' * Bunga majemuk dihitung dari pokok plus akumulasi bunga.',
    ' * Waktu lebih menentukan daripada menebak pasar.',
    '1. Bunga Sederhana',
    'Pada skema ini bunga selalu dihitung dari modal awal.',
    '| Tahun | Bunga Tahunan | Total Saldo |',
    '|---|---|---|',
    '| 1 | Rp600.000 | Rp10.600.000 |',
    '| 2 | Rp600.000 | Rp11.200.000 |',
    'Seberapa sering bunga dimajemukkan?',
    'Tergantung produknya, bisa harian, bulanan, atau tahunan.',
    'Catatan: Artikel ini bersifat edukatif.',
  ].join('\n');

  const blocks = parseMarkdownBlocks(pasted);
  assert.equal(blocks[0].type, 'heading');
  assert.equal(blocks[1].type, 'ul');
  assert.equal(blocks[2].type, 'heading');
  assert.equal(blocks[3].type, 'paragraph');
  assert.equal(blocks[4].type, 'table');
  if (blocks[4].type === 'table') {
    assert.deepEqual(blocks[4].headers, ['Tahun', 'Bunga Tahunan', 'Total Saldo']);
    assert.equal(blocks[4].rows.length, 2);
  }
  assert.equal(blocks[5].type, 'heading');
  assert.equal(blocks[6].type, 'paragraph');
  assert.equal(blocks[7].type, 'callout');
});

test('autoFormatArticleMarkdown strips draft preamble, SEO metadata block, and duplicate title', () => {
  const raw = [
    'Berikut versi artikel orisinal yang sudah dirombak total.',
    'Paket Metadata SEO',
    ' * Judul SEO: Mengenal Bunga Majemuk',
    ' * Slug URL: /bunga-majemuk',
    ' * Meta Description: Panduan lengkap bunga majemuk.',
    'Mengenal Bunga Majemuk',
    'Bunga majemuk membantu uang bertumbuh seiring waktu.',
    'Poin Penting',
    ' * Mulai lebih awal: Beri waktu pada portofolio.',
    'Catatan: Edukasi umum saja.',
  ].join('\n');

  const cleaned = autoFormatArticleMarkdown(raw, 'Mengenal Bunga Majemuk');
  assert.equal(cleaned.includes('Paket Metadata SEO'), false);
  assert.equal(cleaned.includes('Berikut versi artikel'), false);
  assert.equal(cleaned.startsWith('Bunga majemuk membantu uang bertumbuh'), true);
  assert.equal(cleaned.includes('## Poin Penting'), true);
  assert.equal(cleaned.includes('- **Mulai lebih awal:** Beri waktu pada portofolio.'), true);
  assert.equal(cleaned.includes('**Catatan:** Edukasi umum saja.'), true);
});

test('extractTableOfContents extracts matching anchors and cleans Markdown syntax', () => {
  const md = [
    '# Judul Besar',
    '',
    'Paragraf pembuka.',
    '',
    '## **Strategi** Menabung',
    '',
    'Isi paragraf.',
    '',
    '### Cara [Atur Kas](https://wawasanpraktis.com)',
  ].join('\n');

  const toc = extractTableOfContents(md);
  assert.equal(toc.length, 2);
  assert.deepEqual(toc[0], {
    id: getHeadingAnchorId(2, '**Strategi** Menabung'),
    level: 2,
    text: 'Strategi Menabung',
  });
  assert.deepEqual(toc[1], {
    id: getHeadingAnchorId(4, 'Cara [Atur Kas](https://wawasanpraktis.com)'),
    level: 3,
    text: 'Cara Atur Kas',
  });
});

test('extractReadableText and splitTextIntoSpeechChunks produce clean speech chunks', () => {
  const md = [
    '## Ringkasan',
    '',
    'Gunakan **metode 50/30/20** untuk [mengatur kas](https://wawasanpraktis.com).',
    '',
    '```ts',
    'const rahasia = 123;',
    '```',
    '',
    'Catatan: Mulai dari nominal kecil.',
  ].join('\n');

  const plain = extractReadableText('Judul Uji', 'Ringkasan singkat.', md);
  assert.equal(plain.includes('**'), false);
  assert.equal(plain.includes('https://'), false);
  assert.equal(plain.includes('const rahasia'), false);
  assert.equal(plain.includes('Catatan. Mulai dari nominal kecil.'), true);

  const longText = [
    'Kalimat pertama yang cukup panjang untuk menguji pemisahan kalimat secara rapi.',
    'Kalimat kedua menjelaskan prinsip dana darurat untuk keluarga muda setiap bulan.',
    'Kalimat ketiga menekankan pentingnya konsistensi mencatat pemasukan dan pengeluaran rutin.',
  ].join(' ');

  const chunks = splitTextIntoSpeechChunks(longText, 160);
  assert.ok(chunks.length >= 2);
  for (const chunk of chunks) {
    assert.ok(chunk.length <= 160);
  }
  assert.equal(chunks.join(' '), longText);
});

test('getRelatedPosts excludes current and draft posts and ranks by category then shared tags', () => {
  const current: BlogPost = {
    ...samplePosts[0],
    id: 'curr',
    category: 'Arus Kas',
    tags: ['obligasi', 'anggaran'],
  };
  const extra: BlogPost[] = [
    {
      ...samplePosts[1],
      id: 'p_same_cat_and_tag',
      category: 'Arus Kas',
      tags: ['anggaran', 'obligasi'],
      publishedAt: '2024-05-01',
    },
    {
      ...samplePosts[1],
      id: 'p_diff_cat_shared_tag',
      category: 'Perencanaan',
      tags: ['obligasi'],
      publishedAt: '2026-12-01',
    },
    {
      ...samplePosts[1],
      id: 'p_unrelated',
      category: 'Perencanaan',
      tags: ['inflasi'],
      publishedAt: '2026-12-10',
    },
  ];

  const related = getRelatedPosts(current, [current, ...samplePosts, ...extra], 3);
  assert.equal(related.length, 3);
  assert.equal(related.some((p) => p.id === 'curr'), false);
  assert.equal(related.some((p) => p.status === 'draft'), false);
  assert.equal(related[0].id, 'p_same_cat_and_tag');
  assert.equal(related[1].id, 'p1');
  assert.equal(related[2].id, 'p_diff_cat_shared_tag');
});
