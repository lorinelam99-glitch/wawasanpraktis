import test from 'node:test';
import assert from 'node:assert/strict';
import { getViewPath, parseLocationRoute } from './seo';

test('getViewPath produces clean fragment-free URLs', () => {
  assert.equal(getViewPath('beranda'), '/');
  assert.equal(getViewPath('artikel'), '/artikel');
  assert.equal(getViewPath('arus-kas'), '/arus-kas');
  assert.equal(
    getViewPath('baca', 'menata-arus-kas-keluarga-50-30-20'),
    '/baca/menata-arus-kas-keluarga-50-30-20'
  );
});

test('parseLocationRoute parses clean paths and legacy hash URLs cleanly', () => {
  assert.deepEqual(parseLocationRoute('/', ''), { view: 'beranda' });
  assert.deepEqual(parseLocationRoute('/artikel/', ''), { view: 'artikel' });
  assert.deepEqual(parseLocationRoute('/keuangan', ''), { view: 'arus-kas' });
  assert.deepEqual(parseLocationRoute('/baca/dana-darurat', ''), {
    view: 'baca',
    slug: 'dana-darurat',
  });
  assert.deepEqual(parseLocationRoute('/', '#tentang'), {
    view: 'tentang',
    fromLegacyHash: true,
  });
  assert.deepEqual(parseLocationRoute('/', '#baca/dana-darurat'), {
    view: 'baca',
    slug: 'dana-darurat',
    fromLegacyHash: true,
  });
  assert.equal(parseLocationRoute('/halaman-tidak-ada', ''), null);
  assert.deepEqual(parseLocationRoute('/baca/%E0%A4%A', ''), {
    view: 'baca',
    slug: '%E0%A4%A',
  });
  assert.deepEqual(parseLocationRoute('/', '#baca/%E0%A4%A'), {
    view: 'baca',
    slug: '%E0%A4%A',
    fromLegacyHash: true,
  });
});

