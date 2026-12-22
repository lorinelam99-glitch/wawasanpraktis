import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildGeoResponse,
  createBoundedCache,
  extractClientIp,
  extractCountryFromHeaders,
  isPublicIp,
  parseTranslatedArticle,
  parseTranslatedCards,
  validateTranslateRequest,
} from './translateLogic.ts';

test('extractCountryFromHeaders reads trusted proxy headers and ignores placeholders', () => {
  assert.equal(extractCountryFromHeaders({ 'cf-ipcountry': 'us' }), 'US');
  assert.equal(extractCountryFromHeaders({ 'cf-ipcountry': 'XX', 'x-appengine-country': 'id' }), 'ID');
  assert.equal(extractCountryFromHeaders({ 'x-vercel-ip-country': 'T1' }), null);
  assert.equal(extractCountryFromHeaders({}), null);
});

test('extractClientIp and isPublicIp block loopback and private RFC1918 addresses', () => {
  assert.equal(extractClientIp({ 'x-forwarded-for': '8.8.8.8, 10.0.0.1' }), '8.8.8.8');
  assert.equal(extractClientIp({}, '::ffff:127.0.0.1'), '127.0.0.1');
  assert.equal(isPublicIp('8.8.8.8'), true);
  assert.equal(isPublicIp('127.0.0.1'), false);
  assert.equal(isPublicIp('10.0.0.5'), false);
  assert.equal(isPublicIp('192.168.1.10'), false);
  assert.equal(isPublicIp('172.16.4.2'), false);
  assert.equal(isPublicIp('169.254.169.254'), false);
  assert.equal(isPublicIp('::1'), false);
});

test('buildGeoResponse recommends English for non-ID countries and Indonesian for ID', () => {
  assert.deepEqual(buildGeoResponse('US', 'header'), {
    countryCode: 'US',
    isForeign: true,
    recommendedLang: 'en',
    source: 'header',
  });
  assert.deepEqual(buildGeoResponse('ID', 'ip'), {
    countryCode: 'ID',
    isForeign: false,
    recommendedLang: 'id',
    source: 'ip',
  });
});

test('validateTranslateRequest handles article and cards modes safely', () => {
  assert.equal(validateTranslateRequest(null).ok, false);
  assert.equal(validateTranslateRequest({ mode: 'article', title: '', content: 'hi' }).ok, false);
  assert.equal(validateTranslateRequest({ mode: 'cards', items: [] }).ok, false);

  const okArticle = validateTranslateRequest({
    mode: 'article',
    targetLang: 'en',
    title: 'Cara Mengatur Arus Kas',
    excerpt: 'Panduan singkat.',
    content: '## Langkah 1\nCatat seluruh pengeluaran bulanan.',
  });
  assert.equal(okArticle.ok, true);

  const okCards = validateTranslateRequest({
    mode: 'cards',
    targetLang: 'en',
    items: [{ id: 'p1', title: 'Dana Darurat', excerpt: 'Target 6 bulan pengeluaran.' }],
  });
  assert.equal(okCards.ok, true);
});

test('parseTranslatedArticle and parseTranslatedCards handle fenced JSON and filter allowed IDs', () => {
  const article = parseTranslatedArticle(
    '```json\n{"title":"How to Manage Cash Flow","excerpt":"A short guide.","content":"## Step 1\\nTrack monthly expenses."}\n```'
  );
  assert.ok(article);
  assert.equal(article.title, 'How to Manage Cash Flow');

  const cards = parseTranslatedCards(
    JSON.stringify({
      items: [
        { id: 'p1', title: 'Emergency Fund', excerpt: 'Six-month target.' },
        { id: 'evil', title: 'Injected', excerpt: 'Should be ignored.' },
      ],
    }),
    new Set(['p1'])
  );
  assert.ok(cards);
  assert.equal(cards.length, 1);
  assert.equal(cards[0].id, 'p1');
});

test('createBoundedCache supports TTL expiration and LRU eviction', () => {
  const cache = createBoundedCache<string>(2);
  cache.set('a', '1', 1000, 100);
  cache.set('b', '2', 1000, 100);
  assert.equal(cache.get('a', 1500), undefined);
  cache.set('c', '3', 1000, 100);
  assert.equal(cache.size() <= 2, true);
  assert.equal(cache.get('c', 200), '3');
});
