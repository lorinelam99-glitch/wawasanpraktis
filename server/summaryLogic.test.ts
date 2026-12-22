import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildSummaryCacheKey,
  createSummaryCache,
  parseSummaryOutput,
  stripMarkdownForSummary,
  validateSummaryRequest,
} from './summaryLogic.ts';

test('stripMarkdownForSummary removes code blocks, headings, links, and tables cleanly', () => {
  const md = [
    '## Judul Bagian',
    'Baca [panduan lengkap](https://example.com) tentang **dana darurat**.',
    '```ts',
    'const x = 1;',
    '```',
    '| Pos | Persen |',
    '| --- | --- |',
    '| Kebutuhan | 50% |',
  ].join('\n');

  const plain = stripMarkdownForSummary(md);
  assert.ok(plain.includes('Judul Bagian'));
  assert.ok(plain.includes('panduan lengkap'));
  assert.ok(plain.includes('dana darurat'));
  assert.ok(!plain.includes('const x = 1'));
  assert.ok(!plain.includes('https://example.com'));
  assert.ok(!plain.includes('##'));
});

test('validateSummaryRequest validates bounds and sanitizes content', () => {
  assert.equal(validateSummaryRequest(null).ok, false);
  assert.equal(validateSummaryRequest({ title: '', content: 'a'.repeat(100) }).ok, false);
  assert.equal(validateSummaryRequest({ title: 'Judul', content: 'terlalu pendek' }).ok, false);
  assert.equal(
    validateSummaryRequest({ title: 'Judul', content: 'a'.repeat(45_000) }).ok,
    false
  );

  const valid = validateSummaryRequest({
    title: '  Aturan 50/30/20 untuk Keluarga Muda  ',
    category: 'Keuangan Harian',
    content: 'Membagi penghasilan bulanan menjadi tiga pos besar membantu keluarga menjaga kestabilan arus kas dan tabungan jangka panjang.',
  });
  assert.equal(valid.ok, true);
  if (valid.ok) {
    assert.equal(valid.data.title, 'Aturan 50/30/20 untuk Keluarga Muda');
    assert.equal(valid.data.category, 'Keuangan Harian');
  }
});

test('parseSummaryOutput handles clean JSON and rejects malformed responses', () => {
  assert.equal(parseSummaryOutput(''), null);
  assert.equal(parseSummaryOutput('bukan json'), null);
  assert.equal(parseSummaryOutput(JSON.stringify({ overview: 'pendek', keyPoints: [] })), null);

  const fenced = '```json\n' + JSON.stringify({
    overview: 'Artikel ini menjelaskan cara membagi gaji bulanan dengan aturan sederhana agar arus kas tetap sehat dan tabungan terjaga.',
    keyPoints: [
      'Alokasikan 50% untuk kebutuhan pokok rumah tangga.',
      'Sisihkan minimal 20% untuk tabungan dan dana darurat.',
      'Batasi gaya hidup maksimal 30% dari penghasilan bersih.',
    ],
    actionStep: 'Catat seluruh pengeluaran rutin bulan ini dan kelompokkan ke tiga pos tersebut.',
  }) + '\n```';

  const parsed = parseSummaryOutput(fenced);
  assert.ok(parsed);
  assert.equal(parsed.keyPoints.length, 3);
  assert.ok(parsed.overview.includes('membagi gaji'));
  assert.ok(parsed.actionStep.includes('Catat seluruh pengeluaran'));
});

test('buildSummaryCacheKey and createSummaryCache handle LRU eviction', () => {
  const k1 = buildSummaryCacheKey({
    title: 'Judul A',
    category: 'Investasi',
    content: 'Isi artikel yang cukup panjang untuk menghasilkan kunci unik.',
    lang: 'id',
  });
  const k2 = buildSummaryCacheKey({
    title: 'Judul B',
    category: 'Investasi',
    content: 'Isi artikel yang cukup panjang untuk menghasilkan kunci unik.',
    lang: 'id',
  });
  assert.notEqual(k1, k2);

  const cache = createSummaryCache(2);
  const sample = {
    overview: 'Ringkasan contoh yang cukup panjang untuk lulus pengecekan.',
    keyPoints: ['Poin pertama', 'Poin kedua'],
    actionStep: 'Langkah praktis pertama hari ini.',
  };
  cache.set('a', sample);
  cache.set('b', sample);
  assert.ok(cache.get('a')); // refreshes 'a', so 'b' becomes oldest
  cache.set('c', sample);
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('b'), undefined);
  assert.ok(cache.get('a'));
  assert.ok(cache.get('c'));
});
