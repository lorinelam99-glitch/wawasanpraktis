import test from 'node:test';
import assert from 'node:assert/strict';
import {
  parseStudioAssistOutput,
  validateStudioAssistRequest,
} from './studioAiLogic';

test('validateStudioAssistRequest rejects invalid mode and short polish drafts', () => {
  assert.equal(validateStudioAssistRequest({ mode: 'unknown', topic: 'Dana darurat' }).ok, false);
  assert.equal(validateStudioAssistRequest({ mode: 'titles', topic: 'ab' }).ok, false);
  assert.equal(
    validateStudioAssistRequest({ mode: 'polish', content: 'Terlalu pendek.' }).ok,
    false
  );
});

test('validateStudioAssistRequest accepts valid modes and normalizes category', () => {
  const res = validateStudioAssistRequest({
    mode: 'outline',
    topic: 'Cara mengatur gaji UMR agar tetap bisa menabung',
    category: 'Unknown',
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.mode, 'outline');
    assert.equal(res.data.category, 'Arus Kas');
  }
});

test('parseStudioAssistOutput sanitizes titles, tags, excerpt, and markdown cleanly', () => {
  const raw = JSON.stringify({
    titles: [
      '  Cara Mengatur Gaji UMR Tanpa Merasa Tercekik  ',
      'cara mengatur gaji umr tanpa merasa tercekik',
      'Panduan Praktis Pembagian Pos Gaji Bulanan untuk Pemula',
      'Pendek',
    ],
    excerpt: 'Langkah konkret membagi gaji bulanan secara tenang agar kebutuhan dan tabungan tetap berjalan seimbang.',
    tags: ['#Gaji', 'Arus Kas', 'arus kas', 'Tabungan', 'Anggaran', 'Pemula', 'Ekstra'],
    markdown: '',
    notes: 'Fokus pada kata kunci gaji bulanan dan anggaran rumah tangga.',
  });

  const parsed = parseStudioAssistOutput('titles', raw);
  assert.ok(parsed);
  assert.equal(parsed.titles.length, 2);
  assert.deepEqual(parsed.tags, ['gaji', 'arus kas', 'tabungan', 'anggaran', 'pemula', 'ekstra']);
  assert.ok(parsed.excerpt.length > 20);
});

test('parseStudioAssistOutput rejects empty markdown for outline/polish modes', () => {
  const raw = JSON.stringify({
    titles: ['Judul Bagus Sekali'],
    excerpt: 'Ringkasan',
    tags: ['investasi'],
    markdown: 'Terlalu singkat',
    notes: '',
  });
  assert.equal(parseStudioAssistOutput('outline', raw), null);
  assert.equal(parseStudioAssistOutput('polish', raw), null);
});
