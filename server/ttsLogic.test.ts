import test from 'node:test';
import assert from 'node:assert/strict';
import {
  MAX_TTS_CHARS,
  buildTtsCacheKey,
  createRateLimiter,
  createTtsCache,
  validateTtsRequest,
} from './ttsLogic';

test('validateTtsRequest accepts valid ID/EN text and defaults to Charon/id', () => {
  const ok = validateTtsRequest({ text: 'Halo pembaca Wawasan Praktis.' });
  assert.equal(ok.ok, true);
  if (ok.ok) {
    assert.equal(ok.data.voice, 'Charon');
    assert.equal(ok.data.lang, 'id');
    assert.equal(ok.data.text, 'Halo pembaca Wawasan Praktis.');
  }

  const fenrir = validateTtsRequest({ text: 'English narrator test.', voice: 'Fenrir', lang: 'en' });
  assert.equal(fenrir.ok, true);
  if (fenrir.ok) {
    assert.equal(fenrir.data.voice, 'Fenrir');
    assert.equal(fenrir.data.lang, 'en');
  }
});

test('validateTtsRequest rejects empty, oversized, or disallowed voice inputs', () => {
  assert.equal(validateTtsRequest(null).ok, false);
  assert.equal(validateTtsRequest({ text: '   ' }).ok, false);
  assert.equal(validateTtsRequest({ text: 'a'.repeat(MAX_TTS_CHARS + 1) }).ok, false);
  assert.equal(validateTtsRequest({ text: 'Halo', voice: 'Kore' }).ok, false);
});

test('buildTtsCacheKey distinguishes voice, language, and text deterministically', () => {
  const k1 = buildTtsCacheKey('Charon', 'Teks satu', 'id');
  const k2 = buildTtsCacheKey('Charon', 'Teks satu', 'id');
  const k3 = buildTtsCacheKey('Fenrir', 'Teks satu', 'id');
  const k4 = buildTtsCacheKey('Charon', 'Teks satu', 'en');
  assert.equal(k1, k2);
  assert.notEqual(k1, k3);
  assert.notEqual(k1, k4);
  assert.equal(k1.length, 64);
});

test('createTtsCache evicts least recently used entries and respects byte limit', () => {
  const cache = createTtsCache(2, 10);
  cache.set('a', Buffer.alloc(4));
  cache.set('b', Buffer.alloc(4));
  // Touch 'a' so 'b' becomes oldest
  assert.ok(cache.get('a'));
  cache.set('c', Buffer.alloc(4));
  assert.equal(cache.size(), 2);
  assert.ok(cache.get('a'));
  assert.equal(cache.get('b'), undefined);
  assert.ok(cache.get('c'));

  // Reject single entry larger than total cap
  cache.set('huge', Buffer.alloc(12));
  assert.equal(cache.get('huge'), undefined);
});

test('createRateLimiter enforces per-IP quota within rolling window', () => {
  const limiter = createRateLimiter(2, 1000);
  assert.equal(limiter.allow('ip1', 100), true);
  assert.equal(limiter.allow('ip1', 200), true);
  assert.equal(limiter.allow('ip1', 300), false);
  assert.equal(limiter.allow('ip2', 300), true);
  assert.equal(limiter.allow('ip1', 1200), true);
});
