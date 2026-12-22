import test from 'node:test';
import assert from 'node:assert/strict';
import {
  createMediaCache,
  decodeStoredCoverMedia,
  isValidCoverMediaPath,
  isValidMediaId,
  parseFirestoreRestMediaDoc,
} from './mediaLogic';

test('isValidMediaId and isValidCoverMediaPath reject traversal and invalid characters', () => {
  assert.equal(isValidMediaId('cov_1797700000_ab12cd'), true);
  assert.equal(isValidMediaId('../secret'), false);
  assert.equal(isValidMediaId('short'), false);
  assert.equal(isValidCoverMediaPath('/media/cov_1797700000_ab12cd'), true);
  assert.equal(isValidCoverMediaPath('/media/cov_123/extra'), false);
  assert.equal(isValidCoverMediaPath('javascript:alert(1)'), false);
});

test('parseFirestoreRestMediaDoc decodes valid WebP media and rejects unsupported MIME', () => {
  const sampleBase64 = Buffer.from('0123456789abcdef0123456789abcdef').toString('base64');
  const parsed = parseFirestoreRestMediaDoc({
    fields: {
      mimeType: { stringValue: 'image/webp' },
      dataBase64: { stringValue: sampleBase64 },
      width: { integerValue: '1200' },
      height: { integerValue: '675' },
    },
  });
  assert.ok(parsed);
  assert.equal(parsed.mimeType, 'image/webp');
  assert.equal(parsed.width, 1200);
  assert.equal(parsed.buffer.toString('utf8'), '0123456789abcdef0123456789abcdef');

  assert.equal(
    decodeStoredCoverMedia({
      mimeType: 'image/svg+xml',
      dataBase64: sampleBase64,
    }),
    null
  );
});

test('createMediaCache evicts oldest items when byte budget is reached', () => {
  const cache = createMediaCache(10, 40);
  const makeEntry = (len: number) => ({
    mimeType: 'image/jpeg' as const,
    buffer: Buffer.alloc(len, 1),
    width: 100,
    height: 100,
  });
  cache.set('a', makeEntry(20));
  cache.set('b', makeEntry(20));
  assert.equal(cache.size(), 2);
  cache.set('c', makeEntry(20));
  assert.equal(cache.size(), 2);
  assert.equal(cache.get('a'), undefined);
  assert.ok(cache.get('b'));
  assert.ok(cache.get('c'));
});
