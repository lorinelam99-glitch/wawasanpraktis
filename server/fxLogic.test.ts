import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_USD_TO_IDR,
  buildFxPayload,
  parseUsdToIdrRate,
} from './fxLogic';

test('parseUsdToIdrRate extracts valid rounded IDR rate from API payload', () => {
  assert.equal(parseUsdToIdrRate({ rates: { IDR: 16245.7 } }), 16246);
  assert.equal(parseUsdToIdrRate({ rates: { IDR: 15500 } }), 15500);
});

test('parseUsdToIdrRate rejects invalid, missing, or out-of-range rates', () => {
  assert.equal(parseUsdToIdrRate(null), null);
  assert.equal(parseUsdToIdrRate({}), null);
  assert.equal(parseUsdToIdrRate({ rates: { IDR: '16000' } }), null);
  assert.equal(parseUsdToIdrRate({ rates: { IDR: 500 } }), null);
  assert.equal(parseUsdToIdrRate({ rates: { IDR: 99999 } }), null);
  assert.equal(parseUsdToIdrRate({ rates: { IDR: Number.NaN } }), null);
});

test('buildFxPayload returns live payload when valid and fallback otherwise', () => {
  const live = buildFxPayload(16400, '2026-12-20T00:00:00.000Z');
  assert.deepEqual(live, {
    usdToIdr: 16400,
    source: 'live',
    updatedAt: '2026-12-20T00:00:00.000Z',
  });

  const fb = buildFxPayload(null, '2026-12-20T00:00:00.000Z');
  assert.deepEqual(fb, {
    usdToIdr: DEFAULT_USD_TO_IDR,
    source: 'fallback',
    updatedAt: '2026-12-20T00:00:00.000Z',
  });
});
