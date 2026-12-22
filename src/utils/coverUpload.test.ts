import test from 'node:test';
import assert from 'node:assert/strict';
import {
  computeScaledCoverDimensions,
  formatBytesReadable,
  CURATED_COVER_GALLERY,
} from './coverUpload';
import { isValidCoverUrl } from './blogLogic';

test('computeScaledCoverDimensions preserves aspect ratio within bounds and respects minimum 100px', () => {
  // Large 4:3 image shrinks proportionally to 1200x900
  assert.deepEqual(computeScaledCoverDimensions(4000, 3000, 1200, 900), {
    width: 1200,
    height: 900,
  });

  // Wide 16:9 image fits width cap
  assert.deepEqual(computeScaledCoverDimensions(2560, 1440, 1200, 900), {
    width: 1200,
    height: 675,
  });

  // Portrait image fits height cap
  assert.deepEqual(computeScaledCoverDimensions(1200, 1800, 1200, 900), {
    width: 600,
    height: 900,
  });

  // Already small image is not upscaled
  assert.deepEqual(computeScaledCoverDimensions(800, 600, 1200, 900), {
    width: 800,
    height: 600,
  });

  // Tiny dimensions clamp safely to >= 100px
  assert.deepEqual(computeScaledCoverDimensions(40, 40, 1200, 900), {
    width: 100,
    height: 100,
  });
});

test('formatBytesReadable formats KB and MB cleanly in Indonesian decimal style', () => {
  assert.equal(formatBytesReadable(0), '0 KB');
  assert.equal(formatBytesReadable(512), '1 KB');
  assert.equal(formatBytesReadable(150 * 1024), '150 KB');
  assert.equal(formatBytesReadable(2.5 * 1024 * 1024), '2,5 MB');
});

test('CURATED_COVER_GALLERY items all use valid cover URLs', () => {
  assert.ok(CURATED_COVER_GALLERY.length >= 4);
  for (const item of CURATED_COVER_GALLERY) {
    assert.equal(isValidCoverUrl(item.url), true, `Expected valid cover URL: ${item.url}`);
    assert.ok(item.label.trim().length > 0);
  }
});
