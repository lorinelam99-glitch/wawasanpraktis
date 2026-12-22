import test from 'node:test';
import assert from 'node:assert/strict';
import {
  extractQuoteCandidates,
  resolveQuoteCardDimensions,
  wrapTextLines,
} from './quoteCard';

test('resolveQuoteCardDimensions returns standard Instagram Feed and Story resolutions', () => {
  assert.deepEqual(resolveQuoteCardDimensions('feed'), {
    width: 1080,
    height: 1350,
    label: 'Feed 4:5 (1080×1350)',
  });
  assert.deepEqual(resolveQuoteCardDimensions('story'), {
    width: 1080,
    height: 1920,
    label: 'Story 9:16 (1080×1920)',
  });
});

test('extractQuoteCandidates prioritizes blockquotes, strips Markdown, and deduplicates', () => {
  const markdown = [
    '## Pendahuluan',
    '',
    '> **Dana darurat** bukan untuk membuat kaya, melainkan menjaga ketenangan saat hidup tidak terduga.',
    '',
    'Banyak keluarga menunda menabung karena menunggu sisa gaji di akhir bulan yang hampir tidak pernah ada.',
    '',
    '- Daftar pendek',
  ].join('\n');

  const quotes = extractQuoteCandidates(
    'Panduan Dana Darurat',
    'Panduan praktis menyiapkan dana darurat secara bertahap untuk pekerja dan keluarga.',
    markdown
  );

  assert.ok(quotes.length >= 2);
  assert.equal(
    quotes[0],
    'Dana darurat bukan untuk membuat kaya, melainkan menjaga ketenangan saat hidup tidak terduga.'
  );
  assert.equal(quotes[0].includes('**'), false);
});

test('wrapTextLines wraps text cleanly and appends ellipsis when exceeding maxLines', () => {
  const measure = (s: string) => s.length * 10;
  const lines = wrapTextLines(
    'Mengatur arus kas rumah tangga dimulai dari kebiasaan mencatat setiap pengeluaran kecil secara rutin.',
    240,
    2,
    measure
  );
  assert.equal(lines.length, 2);
  assert.ok(lines[1].endsWith('…'));
  assert.ok(measure(lines[0]) <= 240);
});
