import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { pipeline } from 'node:stream';
import { fileURLToPath } from 'node:url';
import zlib from 'node:zlib';
import express, {
  type NextFunction,
  type Request,
  type RequestHandler,
  type Response,
} from 'express';
import {
  applicationDefault,
  cert,
  getApps,
  initializeApp,
  type App as AdminApp,
  type ServiceAccount,
} from 'firebase-admin/app';
import { getAuth, type DecodedIdToken } from 'firebase-admin/auth';
import { FieldValue, getFirestore, Timestamp, type Firestore } from 'firebase-admin/firestore';
import { GoogleGenAI } from '@google/genai';
import {
  buildBasicAuthHeader,
  generateOrderId,
  getMidtransEndpoints,
  isAmountMatching,
  isValidOrderId,
  mapMidtransStatus,
  normalizeBaseUrl,
  sanitizeCustomerName,
  verifyMidtransSignature,
  type OrderPaymentStatus,
} from './server/midtransLogic.ts';
import {
  TTS_STYLE_MAP,
  buildTtsCacheKey,
  createRateLimiter,
  createTtsCache,
  validateTtsRequest,
} from './server/ttsLogic.ts';
import {
  buildSummaryCacheKey,
  createSummaryCache,
  parseSummaryOutput,
  validateSummaryRequest,
} from './server/summaryLogic.ts';
import {
  buildArticleTranslateKey,
  buildCardTranslateKey,
  buildGeoResponse,
  createBoundedCache,
  extractClientIp,
  extractCountryFromHeaders,
  isPublicIp,
  parseTranslatedArticle,
  parseTranslatedCards,
  validateTranslateRequest,
  type GeoInfo,
  type TranslatedArticle,
} from './server/translateLogic.ts';
import {
  FX_CACHE_TTL_MS,
  buildFxPayload,
  parseUsdToIdrRate,
  type FxRatePayload,
} from './server/fxLogic.ts';
import {
  buildCashflowAnalysisCacheKey,
  formatAmountForPrompt,
  parseCashflowAnalysisOutput,
  validateCashflowAnalysisRequest,
  type CashflowAiAnalysis,
} from './server/cashflowAiLogic.ts';
import {
  DEFAULT_SITE_ORIGIN,
  buildAdsTxt,
  buildRobotsTxt,
  buildSecurityHeaders,
  buildSitemapXml,
  injectSeoIntoHtml,
  isCrawlerUserAgent,
  resolveLcpPreloadImage,
  resolveSeoForPath,
  safeDecodeURIComponent,
  type SeoPostSummary,
} from './server/seoLogic.ts';
import {
  parseStudioAssistOutput,
  validateStudioAssistRequest,
} from './server/studioAiLogic.ts';
import {
  parseQuickTxOutput,
  validateQuickTxRequest,
} from './server/quickTxLogic.ts';
import {
  createMediaCache,
  decodeStoredCoverMedia,
  isValidMediaId,
  parseFirestoreRestMediaDoc,
  type StoredCoverMedia,
} from './server/mediaLogic.ts';
import { STARTER_ARTICLES } from './src/data/starterArticles.ts';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'lorinelam99@gmail.com';
const DEFAULT_MONTHLY_AMOUNT = 15000;
const DEFAULT_MONTHLY_LABEL = 'Rp15.000';
const DEFAULT_ANNUAL_AMOUNT = 99000;
const DEFAULT_ANNUAL_LABEL = 'Rp99.000';
const DAY_MS = 86_400_000;

type SubscriptionPlanId = 'monthly' | 'annual';

function parsePlanId(raw: unknown): SubscriptionPlanId {
  return raw === 'monthly' ? 'monthly' : 'annual';
}

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
  apiKey: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  try {
    const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
    const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseAppletConfig>;
    return {
      projectId: String(raw.projectId || ''),
      firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)'),
      apiKey: String(raw.apiKey || ''),
    };
  } catch (err: unknown) {
    console.warn('firebase-applet-config.json tidak terbaca:', err instanceof Error ? err.message : '');
    return { projectId: '', firestoreDatabaseId: '(default)', apiKey: '' };
  }
}

const fbConfig = loadFirebaseConfig();

let adminApp: AdminApp | null = null;
let adminDb: Firestore | null = null;
let adminReady = false;
let adminReadDegradedUntil = 0;

function withTimeout<T>(promise: Promise<T>, ms: number, label: string): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error(`${label} timeout (${ms}ms)`)), ms);
    promise.then(
      (value) => {
        clearTimeout(timer);
        resolve(value);
      },
      (err) => {
        clearTimeout(timer);
        reject(err);
      }
    );
  });
}

function canUseAdminReads(): boolean {
  return Boolean(adminReady && adminDb && Date.now() >= adminReadDegradedUntil);
}

function markAdminReadDegraded(reason: unknown): void {
  adminReadDegradedUntil = Date.now() + 5 * 60 * 1000;
  const msg = reason instanceof Error ? reason.message : String(reason || '');
  console.warn('Firebase Admin read fallback ke REST API selama 5 menit:', msg.slice(0, 160));
}

function asyncHandler(
  fn: (req: Request, res: Response, next: NextFunction) => Promise<void>
): RequestHandler {
  return (req, res, next) => {
    Promise.resolve(fn(req, res, next)).catch(next);
  };
}

function initAdminSdk(): void {
  const existing = getApps();
  if (existing.length > 0) {
    adminApp = existing[0];
    adminDb = getFirestore(adminApp, fbConfig.firestoreDatabaseId);
    adminReady = true;
    return;
  }

  const rawServiceAccount = (process.env.FIREBASE_SERVICE_ACCOUNT_JSON || '').trim();
  if (rawServiceAccount) {
    try {
      const parsed = JSON.parse(rawServiceAccount) as ServiceAccount;
      adminApp = initializeApp({
        credential: cert(parsed),
        projectId: fbConfig.projectId,
      });
      adminDb = getFirestore(adminApp, fbConfig.firestoreDatabaseId);
      adminReady = true;
      return;
    } catch {
      console.error('FIREBASE_SERVICE_ACCOUNT_JSON tidak valid; pastikan format JSON utuh.');
    }
  }

  // Only attempt ADC when explicitly running with credentials or on Cloud Run
  if (process.env.GOOGLE_APPLICATION_CREDENTIALS || process.env.K_SERVICE) {
    try {
      adminApp = initializeApp({
        credential: applicationDefault(),
        projectId: fbConfig.projectId,
      });
      adminDb = getFirestore(adminApp, fbConfig.firestoreDatabaseId);
      adminReady = true;
    } catch {
      console.warn('Firebase Admin ADC belum tersedia.');
    }
  }
}

initAdminSdk();

// Lazy Gemini SDK clients so startup never fails or logs noise when GEMINI_API_KEY is unset
let _audioAi: GoogleGenAI | null = null;
let _summaryAi: GoogleGenAI | null = null;

function getAudioAi(): GoogleGenAI {
  if (!_audioAi) {
    _audioAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      apiVersion: 'v1beta',
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return _audioAi;
}

function getSummaryAi(): GoogleGenAI {
  if (!_summaryAi) {
    _summaryAi = new GoogleGenAI({
      apiKey: process.env.GEMINI_API_KEY,
      httpOptions: {
        headers: {
          'User-Agent': 'aistudio-build',
        },
      },
    });
  }
  return _summaryAi;
}

const ttsCache = createTtsCache(48, 32 * 1024 * 1024);
const ttsRateLimiter = createRateLimiter(40, 60_000);
const summaryCache = createSummaryCache(100);
const summaryRateLimiter = createRateLimiter(20, 60_000);
const geoCache = createBoundedCache<GeoInfo>(500);
const geoRateLimiter = createRateLimiter(60, 60_000);
const articleTxCache = createBoundedCache<TranslatedArticle>(80);
const cardTxCache = createBoundedCache<{ title: string; excerpt: string }>(200);
const translateRateLimiter = createRateLimiter(30, 60_000);
const fxCache = createBoundedCache<FxRatePayload>(4);
const cashflowAiCache = createBoundedCache<CashflowAiAnalysis>(120);
const cashflowAiRateLimiter = createRateLimiter(15, 60_000);
const quickTxRateLimiter = createRateLimiter(20, 60_000);
const studioAiRateLimiter = createRateLimiter(20, 60_000);
const mediaCache = createMediaCache(60, 16 * 1024 * 1024);

async function fetchCoverMediaById(mediaId: string): Promise<StoredCoverMedia | null> {
  const cached = mediaCache.get(mediaId);
  if (cached) return cached;

  if (canUseAdminReads() && adminDb) {
    try {
      const snap = await withTimeout(adminDb.doc(`media/${mediaId}`).get(), 2500, 'adminDb.media');
      if (snap.exists) {
        const decoded = decodeStoredCoverMedia(snap.data() || {});
        if (decoded) {
          mediaCache.set(mediaId, decoded);
          return decoded;
        }
      }
      return null;
    } catch (err) {
      markAdminReadDegraded(err);
      // Fall back to Firestore REST lookup below
    }
  }

  if (!fbConfig.projectId) return null;
  try {
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/media/${encodeURIComponent(
      mediaId
    )}`;
    const resp = await fetch(endpoint, {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(4500),
    });
    if (!resp.ok) return null;
    const json = (await resp.json()) as unknown;
    const decoded = parseFirestoreRestMediaDoc(json);
    if (decoded) {
      mediaCache.set(mediaId, decoded);
      return decoded;
    }
    return null;
  } catch {
    return null;
  }
}

async function getLiveUsdToIdr(): Promise<FxRatePayload> {
  const cached = fxCache.get('usd_idr');
  if (cached) return cached;

  try {
    const resp = await fetch('https://open.er-api.com/v6/latest/USD', {
      method: 'GET',
      headers: { Accept: 'application/json' },
      signal: AbortSignal.timeout(2500),
    });
    if (resp.ok) {
      const json = (await resp.json()) as unknown;
      const rate = parseUsdToIdrRate(json);
      if (rate !== null) {
        const payload = buildFxPayload(rate);
        fxCache.set('usd_idr', payload, FX_CACHE_TTL_MS);
        return payload;
      }
    }
  } catch {
    // Fall back safely to default FX rate below
  }

  const fallback = buildFxPayload(null);
  fxCache.set('usd_idr', fallback, 15 * 60 * 1000);
  return fallback;
}

function getMidtransConfig() {
  const serverKey = (process.env.MIDTRANS_SERVER_KEY || '').trim();
  const clientKey = (process.env.MIDTRANS_CLIENT_KEY || '').trim();
  const isProduction = String(process.env.MIDTRANS_IS_PRODUCTION || 'false').toLowerCase() === 'true';
  return {
    serverKey,
    clientKey,
    isProduction,
    configured: Boolean(serverKey && clientKey),
    endpoints: getMidtransEndpoints(isProduction),
  };
}

function isAdminToken(decoded: DecodedIdToken): boolean {
  return Boolean(
    decoded.email_verified &&
      decoded.email &&
      decoded.email.toLowerCase() === ADMIN_EMAIL.toLowerCase()
  );
}

async function verifyBearerToken(req: Request): Promise<DecodedIdToken | null> {
  if (!adminApp) return null;
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;
  try {
    return await getAuth(adminApp).verifyIdToken(idToken, false);
  } catch {
    return null;
  }
}

interface VerifiedFirebaseIdentity {
  uid: string;
  email: string;
  emailVerified: boolean;
}

/**
 * Authoritatively verifies a Firebase ID token via Admin SDK when initialized,
 * or via Google Identity Toolkit REST accounts:lookup when running without Admin credentials.
 */
async function verifyFirebaseIdentity(req: Request): Promise<VerifiedFirebaseIdentity | null> {
  const authHeader = req.headers.authorization || '';
  if (!authHeader.startsWith('Bearer ')) return null;
  const idToken = authHeader.slice(7).trim();
  if (!idToken || idToken.length > 4096) return null;

  if (adminApp) {
    try {
      const decoded = await getAuth(adminApp).verifyIdToken(idToken, false);
      if (!decoded.uid) return null;
      return {
        uid: decoded.uid,
        email: String(decoded.email || ''),
        emailVerified: Boolean(decoded.email_verified),
      };
    } catch {
      return null;
    }
  }

  if (!fbConfig.apiKey) return null;
  try {
    const resp = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(fbConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
        signal: AbortSignal.timeout(4000),
      }
    );
    if (!resp.ok) return null;
    const data = (await resp.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const userRec = data.users?.[0];
    if (!userRec?.localId) return null;
    return {
      uid: userRec.localId,
      email: String(userRec.email || ''),
      emailVerified: Boolean(userRec.emailVerified),
    };
  } catch {
    return null;
  }
}

interface AuthoritativePrice {
  planId: SubscriptionPlanId;
  durationDays: number;
  priceAmount: number;
  priceLabel: string;
  planName: string;
}

async function fetchAuthoritativePrice(planId: SubscriptionPlanId): Promise<AuthoritativePrice> {
  const isMonthly = planId === 'monthly';
  const durationDays = isMonthly ? 30 : 365;
  const fallbackAmount = isMonthly ? DEFAULT_MONTHLY_AMOUNT : DEFAULT_ANNUAL_AMOUNT;
  const fallbackLabel = isMonthly ? DEFAULT_MONTHLY_LABEL : DEFAULT_ANNUAL_LABEL;
  const planName = isMonthly ? 'Langganan Bulanan (30 Hari)' : 'Langganan Tahunan (365 Hari)';

  const fieldAmount = isMonthly ? 'monthlyPriceAmount' : 'annualPriceAmount';
  const fieldLabel = isMonthly ? 'monthlyPriceLabel' : 'annualPriceLabel';

  if (canUseAdminReads() && adminDb) {
    try {
      const snap = await withTimeout(adminDb.doc('settings/cashflowTool').get(), 2500, 'adminDb.settings');
      if (snap.exists) {
        const data = snap.data() || {};
        const rawAmount = data[fieldAmount];
        const amount =
          typeof rawAmount === 'number' && Number.isFinite(rawAmount) && rawAmount >= 1000
            ? Math.round(rawAmount)
            : fallbackAmount;
        const rawLabel = data[fieldLabel];
        const label =
          typeof rawLabel === 'string' && rawLabel.trim()
            ? rawLabel.trim().slice(0, 40)
            : fallbackLabel;
        if (amount >= 1000 && amount <= 100_000_000) {
          return {
            planId,
            durationDays,
            priceAmount: amount,
            priceLabel: `${label}/${isMonthly ? 'bln' : 'thn'}`.slice(0, 40),
            planName,
          };
        }
      }
    } catch (err) {
      markAdminReadDegraded(err);
      // Fall back to default price below
    }
  } else if (fbConfig.projectId) {
    try {
      const restUrl = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
        fbConfig.projectId
      )}/databases/${encodeURIComponent(fbConfig.firestoreDatabaseId)}/documents/settings/cashflowTool`;
      const resp = await fetch(restUrl, { signal: AbortSignal.timeout(5000) });
      if (resp.ok) {
        const json = (await resp.json()) as {
          fields?: Record<string, { integerValue?: string; doubleValue?: number; stringValue?: string }>;
        };
        const rawAmount = json.fields?.[fieldAmount]?.integerValue ?? json.fields?.[fieldAmount]?.doubleValue;
        const amount = Number(rawAmount);
        const label = json.fields?.[fieldLabel]?.stringValue || fallbackLabel;
        if (Number.isFinite(amount) && amount >= 1000 && amount <= 100_000_000) {
          return {
            planId,
            durationDays,
            priceAmount: Math.round(amount),
            priceLabel: `${label}/${isMonthly ? 'bln' : 'thn'}`.slice(0, 40),
            planName,
          };
        }
      }
    } catch {
      // Ignore fallback error
    }
  }
  return {
    planId,
    durationDays,
    priceAmount: fallbackAmount,
    priceLabel: `${fallbackLabel}/${isMonthly ? 'bln' : 'thn'}`,
    planName,
  };
}

interface MidtransStatusPayload {
  order_id?: string;
  status_code?: string;
  gross_amount?: string;
  transaction_status?: string;
  fraud_status?: string;
  payment_type?: string;
  transaction_id?: string;
}

async function queryMidtransStatus(
  orderId: string,
  serverKey: string,
  statusApiBase: string
): Promise<MidtransStatusPayload | null> {
  if (!isValidOrderId(orderId)) return null;
  try {
    const resp = await fetch(`${statusApiBase}/${encodeURIComponent(orderId)}/status`, {
      method: 'GET',
      headers: {
        Accept: 'application/json',
        Authorization: buildBasicAuthHeader(serverKey),
      },
      signal: AbortSignal.timeout(10000),
    });
    if (!resp.ok) return null;
    return (await resp.json()) as MidtransStatusPayload;
  } catch {
    return null;
  }
}

async function applyVerifiedPaymentUpdate(
  orderId: string,
  verified: MidtransStatusPayload
): Promise<{ status: OrderPaymentStatus; updated: boolean; reason?: string }> {
  if (!adminDb) {
    return { status: 'pending', updated: false, reason: 'admin_not_ready' };
  }

  const orderRef = adminDb.doc(`paymentOrders/${orderId}`);
  const snap = await orderRef.get();
  if (!snap.exists) {
    return { status: 'pending', updated: false, reason: 'order_not_found' };
  }

  const order = snap.data() || {};
  const expectedAmount = Number(order.amount || 0);
  const userId = typeof order.userId === 'string' ? order.userId : '';
  const email = typeof order.email === 'string' ? order.email : '';
  const planLabel = typeof order.planLabel === 'string' ? order.planLabel : DEFAULT_ANNUAL_LABEL;
  const planId: SubscriptionPlanId = order.planId === 'monthly' ? 'monthly' : 'annual';
  const durationDays =
    typeof order.durationDays === 'number' && order.durationDays >= 1 && order.durationDays <= 3660
      ? Math.round(order.durationDays)
      : planId === 'monthly'
        ? 30
        : 365;
  const previousStatus = typeof order.status === 'string' ? order.status : 'pending';

  if (!userId || !isAmountMatching(expectedAmount, verified.gross_amount || '')) {
    return { status: 'pending', updated: false, reason: 'amount_mismatch' };
  }

  const mappedStatus = mapMidtransStatus(
    verified.transaction_status || '',
    verified.fraud_status
  );

  // Idempotent safeguard: do not downgrade a paid order unless explicitly refunded
  if (previousStatus === 'paid' && mappedStatus !== 'refunded') {
    return { status: 'paid', updated: false };
  }

  const batch = adminDb.batch();
  batch.update(orderRef, {
    status: mappedStatus,
    transactionStatus: String(verified.transaction_status || '').slice(0, 60),
    paymentType: String(verified.payment_type || '').slice(0, 60),
    transactionId: String(verified.transaction_id || '').slice(0, 100),
    updatedAt: FieldValue.serverTimestamp(),
  });

  if (mappedStatus === 'paid') {
    const accessRef = adminDb.doc(`toolAccess/${userId}`);
    const existingAccess = await accessRef.get();
    const nowMs = Date.now();
    let baseMs = nowMs;
    if (existingAccess.exists) {
      const existingExpiry = existingAccess.data()?.expiresAt;
      if (existingExpiry instanceof Timestamp && existingExpiry.toMillis() > nowMs) {
        baseMs = existingExpiry.toMillis();
      }
    }
    const expiresAt = Timestamp.fromMillis(baseMs + durationDays * DAY_MS);

    batch.set(accessRef, {
      userId,
      email: email.slice(0, 180),
      active: true,
      planId,
      planLabel: planLabel.slice(0, 60),
      expiresAt,
      updatedAt: FieldValue.serverTimestamp(),
    });
    const reqRef = adminDb.doc(`accessRequests/${userId}`);
    const reqSnap = await reqRef.get();
    if (reqSnap.exists) {
      batch.update(reqRef, {
        status: 'approved',
        updatedAt: FieldValue.serverTimestamp(),
      });
    }
  } else if (mappedStatus === 'refunded') {
    batch.set(adminDb.doc(`toolAccess/${userId}`), {
      userId,
      email: email.slice(0, 180),
      active: false,
      planId,
      planLabel: planLabel.slice(0, 60),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();
  return { status: mappedStatus, updated: true };
}

const COMPRESSIBLE_STATIC_MIME: Record<string, string> = {
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.svg': 'image/svg+xml; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.map': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
};

function pickCompressionEncoding(req: Request): 'br' | 'gzip' | null {
  const accept = (req.get('accept-encoding') || '').toLowerCase();
  if (accept.includes('br')) return 'br';
  if (accept.includes('gzip')) return 'gzip';
  return null;
}

function sendCompressedBody(
  req: Request,
  res: Response,
  statusCode: number,
  contentType: string,
  body: string
): void {
  const raw = Buffer.from(body, 'utf8');
  res.setHeader('Content-Type', contentType);
  res.setHeader('Vary', 'Accept-Encoding');

  if (raw.byteLength < 512) {
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(raw.byteLength));
      res.status(statusCode).end();
      return;
    }
    res.status(statusCode).send(raw);
    return;
  }

  const encoding = pickCompressionEncoding(req);
  if (encoding === 'br') {
    const compressed = zlib.brotliCompressSync(raw, {
      params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 },
    });
    res.setHeader('Content-Encoding', 'br');
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(compressed.byteLength));
      res.status(statusCode).end();
      return;
    }
    res.status(statusCode).send(compressed);
    return;
  }
  if (encoding === 'gzip') {
    const compressed = zlib.gzipSync(raw, { level: 6 });
    res.setHeader('Content-Encoding', 'gzip');
    if (req.method === 'HEAD') {
      res.setHeader('Content-Length', String(compressed.byteLength));
      res.status(statusCode).end();
      return;
    }
    res.status(statusCode).send(compressed);
    return;
  }

  if (req.method === 'HEAD') {
    res.setHeader('Content-Length', String(raw.byteLength));
    res.status(statusCode).end();
    return;
  }
  res.status(statusCode).send(raw);
}

function resolveStaticCacheControl(reqPath: string): string {
  // Vite hashed assets (e.g. /assets/index-Ab12Cd34.js or .css)
  if (/^\/assets\/[^/]+-[a-zA-Z0-9_-]{6,}\.(js|mjs|css|woff2|svg|png|jpg|webp)(\.map)?$/i.test(reqPath)) {
    return 'public, max-age=31536000, immutable';
  }
  // Editorial images, optimized logos, and favicon
  if (
    reqPath.startsWith('/src/assets/images/') ||
    reqPath.startsWith('/assets/logo-') ||
    reqPath === '/assets/og-logo.jpg' ||
    reqPath === '/favicon.ico'
  ) {
    return 'public, max-age=604800, stale-while-revalidate=86400';
  }
  return 'public, max-age=3600';
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);

  // Trust & Safety security headers (HSTS, COOP, CSP, nosniff, Referrer-Policy)
  app.use((req: Request, res: Response, next) => {
    const isHttps =
      req.secure || (req.get('x-forwarded-proto') || '').toLowerCase().includes('https');
    const secHeaders = buildSecurityHeaders(process.env.NODE_ENV === 'production', isHttps);
    for (const [headerName, headerValue] of Object.entries(secHeaders)) {
      res.setHeader(headerName, headerValue);
    }
    next();
  });

  app.get('/healthz', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ ok: true });
  });

  // Route-scoped higher JSON body limit ONLY for receipt image scanning (all other routes stay capped at 100kb)
  app.post(
    '/api/cashflow/quick-parse',
    express.json({ limit: '3mb' }),
    asyncHandler(async (req: Request, res: Response) => {
      const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
      if (!quickTxRateLimiter.allow(clientIp)) {
        res.status(429).json({
          error: 'Terlalu banyak permintaan catat cepat. Tunggu sebentar lalu coba lagi.',
        });
        return;
      }

      const validated = validateQuickTxRequest(req.body);
      if (!validated.ok) {
        res.status(400).json({ error: validated.error });
        return;
      }

      const d = validated.data;
      const isEn = d.lang === 'en';

      if (!(process.env.GEMINI_API_KEY || '').trim()) {
        res.status(503).json({
          error: isEn
            ? 'AI quick entry service is not active on the server right now.'
            : 'Layanan catat cepat AI belum aktif di server saat ini.',
        });
        return;
      }

      try {
        const walletHintList = d.wallets.length > 0 ? d.wallets.join(', ') : 'Tidak disebutkan';
        const promptLines = [
          `Today's date (fallback if not mentioned): ${d.todayIso}`,
          `User's active display currency: ${d.currency} (USD/IDR rate: ${Math.round(d.usdToIdr)})`,
          `User's existing wallets: ${walletHintList}`,
          'Allowed expense categories (use exact Indonesian label): Kebutuhan, Keinginan, Tabungan & Investasi, Cicilan',
          'Allowed income categories (use exact Indonesian label): Gaji, Usaha & Sampingan, Pendapatan Lain',
          d.text ? `User note/text: ${d.text}` : 'Extract the transaction(s) from the attached receipt photo.',
          'Instructions: Extract 1 to 10 real financial transactions. If a receipt shows one grand total paid at a store/restaurant, return 1 combined transaction with the merchant name and final total (list key items briefly in notes) instead of splitting tax/sub-items, unless the user explicitly asked to split. For Indonesian shorthand like 35rb/35k -> 35000, 1.5jt -> 1500000. Use currency="USD" ONLY when the amount is explicitly in USD/dollars or user active currency is USD with no Rp indicator; otherwise use currency="IDR". Match walletHint to one of the user wallets if mentioned.',
        ].join('\n');

        const inputPayload = d.imageBase64
          ? [
              {
                type: 'image' as const,
                mime_type: d.imageMimeType as 'image/jpeg' | 'image/png' | 'image/webp',
                data: d.imageBase64,
              },
              {
                type: 'text' as const,
                text: promptLines,
              },
            ]
          : promptLines;

        const interaction = await getSummaryAi().interactions.create({
          model: 'gemini-helium',
          system_instruction: isEn
            ? 'You are a meticulous personal finance transaction parser for Wawasan Praktis Finance Book. Extract clean, accurate transaction entries from casual sentences or receipt photos strictly following the JSON schema. Never invent amounts that are not visible or stated. Write summary in concise English.'
            : 'Anda adalah asisten pencatat transaksi keuangan yang teliti untuk Buku Keuangan Wawasan Praktis. Ekstrak transaksi secara akurat dari kalimat bebas atau foto struk belanja sesuai skema JSON. Jangan mengarang nominal yang tidak tertulis. Tulis ringkasan singkat dalam Bahasa Indonesia.',
          input: inputPayload,
          generation_config: {
            thinking_level: 'low',
          },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                summary: {
                  type: 'string',
                  description: 'One concise sentence summarizing what was detected.',
                },
                transactions: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      type: { type: 'string', description: 'income or expense' },
                      category: {
                        type: 'string',
                        description:
                          'Exact category label: Kebutuhan, Keinginan, Tabungan & Investasi, Cicilan, Gaji, Usaha & Sampingan, or Pendapatan Lain',
                      },
                      title: { type: 'string', description: 'Short merchant or transaction description' },
                      amount: { type: 'number', description: 'Positive numeric amount in the detected currency' },
                      currency: { type: 'string', description: 'IDR or USD' },
                      date: { type: 'string', description: 'YYYY-MM-DD date' },
                      walletHint: { type: 'string', description: 'Detected payment method or wallet name, or empty string' },
                      notes: { type: 'string', description: 'Brief item details or receipt note, or empty string' },
                    },
                    required: ['type', 'category', 'title', 'amount', 'currency', 'date'],
                  },
                },
              },
              required: ['summary', 'transactions'],
            },
          },
          store: false,
        });

        const parsed = parseQuickTxOutput(
          interaction.output_text ?? '',
          d.todayIso,
          d.currency,
          d.usdToIdr
        );
        if (!parsed) {
          res.status(422).json({
            error: isEn
              ? 'Could not detect a clear transaction amount. Try writing the item and amount more clearly or upload a sharper receipt photo.'
              : 'Belum terdeteksi transaksi dengan nominal yang jelas. Coba tulis keterangan & nominal lebih jelas atau unggah foto struk yang lebih tajam.',
          });
          return;
        }

        res.set('Cache-Control', 'no-store').json(parsed);
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        const lower = msg.toLowerCase();
        if (lower.includes('429') || lower.includes('resource_exhausted')) {
          res.status(429).json({
            error: isEn
              ? 'AI quick entry quota is busy right now. Please try again shortly.'
              : 'Kuota layanan catat cepat AI sedang penuh. Coba beberapa saat lagi.',
          });
          return;
        }
        if (
          lower.includes('403') ||
          lower.includes('permission_denied') ||
          lower.includes('api_key_invalid')
        ) {
          res.status(503).json({
            error: isEn
              ? 'Gemini API key configuration is invalid in Settings > Secrets.'
              : 'Konfigurasi kunci Gemini API belum valid di Settings > Secrets.',
          });
          return;
        }
        console.error('Quick tx parse error:', msg.slice(0, 240));
        res.status(502).json({
          error: isEn
            ? 'Failed to parse transaction right now. Please try again.'
            : 'Gagal memproses transaksi cepat saat ini. Silakan coba lagi.',
        });
      }
    })
  );

  app.use(express.json({ limit: '100kb' }));

  // Public immutable image route for uploaded article cover photos stored in Firestore media/{mediaId}
  const handleServeMedia = async (req: Request, res: Response) => {
    const rawId = typeof req.params.mediaId === 'string' ? req.params.mediaId.trim() : '';
    if (!isValidMediaId(rawId)) {
      res.status(400).type('text/plain').send('Invalid media ID');
      return;
    }

    const media = await fetchCoverMediaById(rawId);
    if (!media) {
      res.status(404).type('text/plain').send('Media not found');
      return;
    }

    res.setHeader('Content-Type', media.mimeType);
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Content-Length', String(media.buffer.byteLength));
    if (req.method === 'HEAD') {
      res.status(200).end();
      return;
    }
    res.status(200).send(media.buffer);
  };

  app.get('/media/:mediaId', asyncHandler(handleServeMedia));
  app.head('/media/:mediaId', asyncHandler(handleServeMedia));

  // Public Midtrans configuration (NEVER exposes server key)
  app.get('/api/payments/midtrans/config', (req: Request, res: Response) => {
    const cfg = getMidtransConfig();
    const baseUrl = normalizeBaseUrl(process.env.APP_URL) || `${req.protocol}://${req.get('host') || 'localhost:3000'}`;
    res.json({
      configured: cfg.configured,
      isProduction: cfg.isProduction,
      clientKey: cfg.clientKey,
      snapJsUrl: cfg.endpoints.snapJsUrl,
      adminWriteReady: adminReady,
      webhookUrl: `${baseUrl}/api/payments/midtrans/webhook`,
    });
  });

  // Authenticated Snap checkout creation
  app.post('/api/payments/midtrans/create-transaction', asyncHandler(async (req: Request, res: Response) => {
    const cfg = getMidtransConfig();
    if (!cfg.configured) {
      res.status(503).json({
        error: 'Kunci Midtrans belum diatur di server. Tambahkan MIDTRANS_SERVER_KEY dan MIDTRANS_CLIENT_KEY di Secrets.',
      });
      return;
    }
    if (!adminReady || !adminDb) {
      res.status(503).json({
        error: 'Kredensial Firebase Admin server (FIREBASE_SERVICE_ACCOUNT_JSON) belum diatur sehingga akses otomatis belum aktif.',
      });
      return;
    }

    const decoded = await verifyBearerToken(req);
    if (!decoded || !decoded.uid || !decoded.email || !decoded.email_verified) {
      res.status(401).json({
        error: 'Silakan masuk dengan akun Google yang terverifikasi terlebih dahulu.',
      });
      return;
    }

    const requestedPlanId = parsePlanId(req.body?.planId);
    const price = await fetchAuthoritativePrice(requestedPlanId);
    const orderId = generateOrderId(decoded.uid);
    const displayName = sanitizeCustomerName(decoded.name, decoded.email.split('@')[0] || 'Pembaca');

    // Create pending order record first so webhooks always verify against authoritative data
    const orderRef = adminDb.doc(`paymentOrders/${orderId}`);
    await orderRef.set({
      orderId,
      userId: decoded.uid,
      email: decoded.email.slice(0, 180),
      displayName,
      amount: price.priceAmount,
      planId: price.planId,
      durationDays: price.durationDays,
      planLabel: price.priceLabel,
      status: 'pending',
      paymentType: '',
      transactionStatus: 'created',
      provider: 'midtrans',
      createdAt: FieldValue.serverTimestamp(),
      updatedAt: FieldValue.serverTimestamp(),
    });

    const appBase = normalizeBaseUrl(process.env.APP_URL);
    const snapBody: Record<string, unknown> = {
      transaction_details: {
        order_id: orderId,
        gross_amount: price.priceAmount,
      },
      item_details: [
        {
          id: `arus-kas-${price.planId}`,
          price: price.priceAmount,
          quantity: 1,
          name: `Buku Keuangan - ${price.planName}`.slice(0, 50),
        },
      ],
      customer_details: {
        first_name: displayName,
        email: decoded.email.slice(0, 180),
      },
      custom_field1: decoded.uid,
    };

    if (appBase) {
      snapBody.callbacks = {
        finish: `${appBase}/arus-kas`,
      };
    }

    try {
      const snapResp = await fetch(cfg.endpoints.snapApiUrl, {
        method: 'POST',
        headers: {
          Accept: 'application/json',
          'Content-Type': 'application/json',
          Authorization: buildBasicAuthHeader(cfg.serverKey),
        },
        body: JSON.stringify(snapBody),
        signal: AbortSignal.timeout(15000),
      });

      if (!snapResp.ok) {
        await orderRef.update({
          status: 'failed',
          transactionStatus: `snap_http_${snapResp.status}`,
          updatedAt: FieldValue.serverTimestamp(),
        });
        res.status(502).json({
          error: 'Midtrans menolak pembuatan transaksi. Periksa kecocokan Server Key/Client Key dan mode Sandbox/Production.',
        });
        return;
      }

      const snapData = (await snapResp.json()) as {
        token?: string;
        redirect_url?: string;
      };

      if (!snapData.token) {
        await orderRef.update({
          status: 'failed',
          transactionStatus: 'snap_missing_token',
          updatedAt: FieldValue.serverTimestamp(),
        });
        res.status(502).json({ error: 'Token pembayaran tidak diterima dari Midtrans.' });
        return;
      }

      await orderRef.update({
        transactionStatus: 'snap_created',
        updatedAt: FieldValue.serverTimestamp(),
      });

      res.json({
        orderId,
        token: snapData.token,
        redirectUrl: typeof snapData.redirect_url === 'string' ? snapData.redirect_url : '',
        amount: price.priceAmount,
        planLabel: price.priceLabel,
      });
    } catch {
      await orderRef.update({
        status: 'failed',
        transactionStatus: 'snap_network_error',
        updatedAt: FieldValue.serverTimestamp(),
      });
      res.status(502).json({
        error: 'Tidak dapat menghubungi server Midtrans saat ini. Coba beberapa saat lagi.',
      });
    }
  }));

  // Midtrans server-to-server notification webhook (SHA-512 verified + status re-queried)
  app.post('/api/payments/midtrans/webhook', asyncHandler(async (req: Request, res: Response) => {
    const cfg = getMidtransConfig();
    if (!cfg.configured || !adminReady) {
      res.status(503).json({ error: 'Server pembayaran belum siap.' });
      return;
    }

    const body = (req.body || {}) as Record<string, unknown>;
    const orderId = typeof body.order_id === 'string' ? body.order_id.trim() : '';
    const statusCode = typeof body.status_code === 'string' ? body.status_code.trim() : String(body.status_code ?? '');
    const grossAmount = typeof body.gross_amount === 'string' ? body.gross_amount.trim() : String(body.gross_amount ?? '');
    const signatureKey = typeof body.signature_key === 'string' ? body.signature_key.trim() : '';

    if (!isValidOrderId(orderId) || !statusCode || !grossAmount || !signatureKey) {
      res.status(400).json({ error: 'Payload notifikasi tidak lengkap.' });
      return;
    }

    const sigValid = verifyMidtransSignature(
      orderId,
      statusCode,
      grossAmount,
      signatureKey,
      cfg.serverKey
    );
    if (!sigValid) {
      res.status(403).json({ error: 'Tanda tangan notifikasi tidak valid.' });
      return;
    }

    // Double-check live status from Midtrans API for defense-in-depth
    const verified = await queryMidtransStatus(orderId, cfg.serverKey, cfg.endpoints.statusApiBase);
    if (!verified) {
      res.status(502).json({ error: 'Gagal memverifikasi status transaksi ke Midtrans.' });
      return;
    }

    const result = await applyVerifiedPaymentUpdate(orderId, verified);
    if (result.reason === 'order_not_found') {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }
    if (result.reason === 'amount_mismatch') {
      res.status(400).json({ error: 'Nominal pembayaran tidak sesuai pesanan.' });
      return;
    }

    res.status(200).json({ ok: true, status: result.status });
  }));

  // Buyer-triggered verification immediately after completing Snap popup
  app.post('/api/payments/midtrans/verify', asyncHandler(async (req: Request, res: Response) => {
    const cfg = getMidtransConfig();
    if (!cfg.configured || !adminReady || !adminDb) {
      res.status(503).json({ error: 'Layanan verifikasi Midtrans belum siap.' });
      return;
    }

    const decoded = await verifyBearerToken(req);
    if (!decoded || !decoded.uid) {
      res.status(401).json({ error: 'Harap masuk dengan akun Google.' });
      return;
    }

    const orderId = typeof req.body?.orderId === 'string' ? req.body.orderId.trim() : '';
    if (!isValidOrderId(orderId)) {
      res.status(400).json({ error: 'Order ID tidak valid.' });
      return;
    }

    const orderSnap = await adminDb.doc(`paymentOrders/${orderId}`).get();
    if (!orderSnap.exists) {
      res.status(404).json({ error: 'Pesanan tidak ditemukan.' });
      return;
    }

    const order = orderSnap.data() || {};
    if (order.userId !== decoded.uid && !isAdminToken(decoded)) {
      res.status(403).json({ error: 'Anda tidak memiliki akses ke pesanan ini.' });
      return;
    }

    const verified = await queryMidtransStatus(orderId, cfg.serverKey, cfg.endpoints.statusApiBase);
    if (!verified) {
      res.json({
        orderId,
        status: (order.status as OrderPaymentStatus) || 'pending',
        activated: order.status === 'paid',
      });
      return;
    }

    const result = await applyVerifiedPaymentUpdate(orderId, verified);
    res.json({
      orderId,
      status: result.status,
      activated: result.status === 'paid',
    });
  }));

  // Admin-only Midtrans order history
  app.get('/api/payments/midtrans/orders', asyncHandler(async (req: Request, res: Response) => {
    if (!adminReady || !adminDb) {
      res.json({ orders: [], adminWriteReady: false });
      return;
    }

    const decoded = await verifyBearerToken(req);
    if (!decoded || !isAdminToken(decoded)) {
      res.status(403).json({ error: 'Khusus pemilik blog.' });
      return;
    }

    try {
      const snap = await adminDb
        .collection('paymentOrders')
        .orderBy('createdAt', 'desc')
        .limit(100)
        .get();

      const orders = snap.docs.map((docSnap) => {
        const d = docSnap.data();
        const ts = d.createdAt instanceof Timestamp ? d.createdAt.toDate() : null;
        return {
          orderId: String(d.orderId || docSnap.id),
          userId: String(d.userId || ''),
          email: String(d.email || ''),
          displayName: String(d.displayName || 'Pembaca'),
          amount: Number(d.amount || 0),
          planLabel: String(d.planLabel || ''),
          status: String(d.status || 'pending'),
          paymentType: String(d.paymentType || ''),
          createdAtIso: ts ? ts.toISOString() : '',
        };
      });

      res.json({ orders, adminWriteReady: true });
    } catch {
      res.json({ orders: [], adminWriteReady: true });
    }
  }));

  // Server-side Text-to-Speech (Indonesian & American English narrators)
  app.post('/api/tts', asyncHandler(async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!ttsRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan audio. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const validated = validateTtsRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const { text, voice, lang } = validated.data;
    const isEn = lang === 'en';
    const bcp47 = isEn ? 'en-US' : 'id-ID';

    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: isEn
          ? 'Narrator audio service is not active right now.'
          : 'Layanan suara narator belum aktif di server saat ini.',
      });
      return;
    }

    const cacheKey = buildTtsCacheKey(voice, text, lang);
    const cached = ttsCache.get(cacheKey);
    if (cached) {
      res
        .set('Content-Type', 'audio/wav')
        .set('Cache-Control', 'private, max-age=3600')
        .set('X-TTS-Cache', 'HIT')
        .send(cached);
      return;
    }

    try {
      const interaction = await getAudioAi().interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: TTS_STYLE_MAP[lang][voice],
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: bcp47,
              voice,
            },
          ],
        },
        store: false,
      });

      const audioBase64 = interaction.output_audio?.data;
      if (!audioBase64) {
        res.status(502).json({
          error: isEn
            ? 'Unable to generate audio for this section. Please try again shortly.'
            : 'Audio tidak berhasil dibuat untuk bagian ini. Coba ulangi sebentar lagi.',
        });
        return;
      }

      const wavBuffer = Buffer.from(audioBase64, 'base64');
      if (wavBuffer.byteLength === 0) {
        res.status(502).json({
          error: isEn
            ? 'Generated audio file was empty. Please try playing again.'
            : 'Berkas audio kosong. Silakan coba putar ulang.',
        });
        return;
      }

      ttsCache.set(cacheKey, wavBuffer);
      res
        .set('Content-Type', 'audio/wav')
        .set('Cache-Control', 'private, max-age=3600')
        .set('X-TTS-Cache', 'MISS')
        .send(wavBuffer);
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: isEn
            ? 'Narrator audio quota is temporarily busy. Please try again soon.'
            : 'Kuota layanan suara sedang penuh. Coba beberapa saat lagi.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: isEn
            ? 'Narrator service configuration is invalid in Settings > Secrets.'
            : 'Konfigurasi layanan suara belum valid di Settings > Secrets.',
        });
        return;
      }
      console.error('TTS generation error:', msg.slice(0, 240));
      res.status(502).json({
        error: isEn
          ? 'Could not generate narrator audio right now. Please try again.'
          : 'Gagal membuat suara narator saat ini. Silakan coba lagi.',
      });
    }
  }));

  // Server-side AI Article Summarization (Gemini Helium via Interactions API)
  app.post('/api/summarize', asyncHandler(async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!summaryRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan ringkasan. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const validated = validateSummaryRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: 'Layanan ringkasan AI belum aktif di server saat ini.',
      });
      return;
    }

    const forceRefresh = req.body?.refresh === true;
    const cacheKey = buildSummaryCacheKey(validated.data);
    if (!forceRefresh) {
      const cached = summaryCache.get(cacheKey);
      if (cached) {
        res
          .set('Cache-Control', 'private, max-age=1800')
          .set('X-Summary-Cache', 'HIT')
          .json({ summary: cached, cached: true });
        return;
      }
    }

    try {
      const isEnglish = validated.data.lang === 'en';
      const interaction = await getSummaryAi().interactions.create({
        model: 'gemini-helium',
        system_instruction: isEnglish
          ? 'You are the editor of the personal finance journal Wawasan Praktis. Summarize the article accurately, clearly, practically, and neutrally without inventing facts outside the article or giving licensed financial advice. Always respond in natural, concise American English following the JSON schema: overview (2-3 sentence summary), keyPoints (3-4 concise takeaways, 1 sentence each), and actionStep (1 easy practical first step the reader can apply today).'
          : 'Anda adalah editor jurnal keuangan pribadi berbahasa Indonesia untuk Wawasan Praktis. Tugas Anda meringkas artikel secara akurat, jernih, praktis, dan netral tanpa menambah fakta di luar isi artikel dan tanpa memberikan nasihat keuangan berlisensi. Selalu balas dalam Bahasa Indonesia yang alami dan ringkas sesuai skema JSON: overview berisi 2-3 kalimat ringkasan inti, keyPoints berisi 3-4 poin utama (masing-masing maksimal 1 kalimat padat), dan actionStep berisi 1 langkah pertama yang paling mudah langsung diterapkan pembaca hari ini.',
        input: [
          `${isEnglish ? 'Title' : 'Judul'}: ${validated.data.title}`,
          `${isEnglish ? 'Topic' : 'Topik'}: ${validated.data.category}`,
          '',
          isEnglish ? 'Article Content:' : 'Isi Artikel:',
          validated.data.content,
        ].join('\n'),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              overview: {
                type: 'string',
                description: 'Ringkasan inti artikel dalam 2 sampai 3 kalimat Bahasa Indonesia.',
              },
              keyPoints: {
                type: 'array',
                items: { type: 'string' },
                description: 'Daftar 3 sampai 4 poin penting yang diambil langsung dari artikel.',
              },
              actionStep: {
                type: 'string',
                description: 'Satu langkah praktis pertama yang bisa diterapkan pembaca hari ini.',
              },
            },
            required: ['overview', 'keyPoints', 'actionStep'],
          },
        },
        store: false,
      });

      const parsed = parseSummaryOutput(interaction.output_text ?? '');
      if (!parsed) {
        res.status(502).json({
          error: 'Format ringkasan dari AI belum sesuai. Silakan coba buat ulang.',
        });
        return;
      }

      summaryCache.set(cacheKey, parsed);
      res
        .set('Cache-Control', 'private, max-age=1800')
        .set('X-Summary-Cache', 'MISS')
        .json({ summary: parsed, cached: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Kuota layanan ringkasan AI sedang penuh. Coba beberapa saat lagi.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: 'Konfigurasi kunci Gemini API belum valid di Settings > Secrets.',
        });
        return;
      }
      console.error('Summary generation error:', msg.slice(0, 240));
      res.status(502).json({
        error: 'Gagal membuat ringkasan artikel saat ini. Silakan coba lagi.',
      });
    }
  }));

  // Live USD/IDR exchange rate endpoint for automatic USD display in English/foreign mode
  app.get('/api/fx', asyncHandler(async (_req: Request, res: Response) => {
    const fx = await getLiveUsdToIdr();
    res.set('Cache-Control', 'public, max-age=1800').json(fx);
  }));

  // Server-side AI Monthly Cashflow Analysis & Savings Tips (Gemini Helium)
  app.post('/api/cashflow/analyze', asyncHandler(async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!cashflowAiRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Too many analysis requests. Please wait a moment and try again.',
      });
      return;
    }

    const validated = validateCashflowAnalysisRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    const d = validated.data;
    const isEn = d.lang === 'en';
    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: isEn
          ? 'AI financial analysis is not active on the server right now.'
          : 'Layanan analisis keuangan AI belum aktif di server saat ini.',
      });
      return;
    }

    const forceRefresh = req.body?.refresh === true;
    const cacheKey = buildCashflowAnalysisCacheKey(d);
    if (!forceRefresh) {
      const cached = cashflowAiCache.get(cacheKey);
      if (cached) {
        res
          .set('Cache-Control', 'private, max-age=900')
          .set('X-Cashflow-AI-Cache', 'HIT')
          .json({ analysis: cached, cached: true });
        return;
      }
    }

    const fmt = (val: number) => formatAmountForPrompt(val, d.currency, d.usdToIdr);
    const catSummary = Object.entries(d.byExpenseCategory)
      .map(([cat, amt]) => {
        const cap = d.budgets[cat] || 0;
        const capNote = cap > 0 ? ` (budget cap: ${fmt(cap)})` : '';
        return `- ${cat}: ${fmt(amt)}${capNote}`;
      })
      .join('\n');
    const txSummary = d.topTransactions
      .map((t) => `- [${t.type}] ${t.title} (${t.category}): ${fmt(t.amountIdr)}`)
      .join('\n');

    try {
      const interaction = await getSummaryAi().interactions.create({
        model: 'gemini-helium',
        system_instruction: isEn
          ? 'You are a calm, practical personal finance coach for Wawasan Praktis. Analyze the user’s monthly cash flow metrics and give specific, realistic, non-judgmental educational insights and savings steps. Always reference exact amounts in USD as supplied in the prompt. Never promise investment returns or claim to be a licensed financial advisor. Respond strictly as JSON matching the schema: healthScore (0-100 integer), grade ("Excellent", "Healthy", "Needs Attention", or "Critical"), headline (1 crisp sentence), insights (3 concise data-grounded observations), savingsTips (3 concrete actions with approximate dollar impact), and topOpportunity (1 single highest-leverage move for next month).'
          : 'Anda adalah pelatih keuangan pribadi yang tenang dan praktis untuk Wawasan Praktis. Analisis data arus kas bulanan pengguna dan berikan wawasan serta langkah hemat yang spesifik, realistis, dan tidak menghakimi. Selalu rujuk nominal Rupiah persis seperti data yang diberikan. Jangan menjanjikan imbal hasil investasi atau mengklaim sebagai penasihat keuangan berlisensi. Balas ketat sebagai JSON sesuai skema: healthScore (integer 0-100), grade ("Sangat Sehat", "Sehat", "Perlu Perhatian", atau "Kritis"), headline (1 kalimat padat), insights (3 pengamatan tajam berbasis angka), savingsTips (3 langkah hemat konkret beserta perkiraan nominal penghematan), dan topOpportunity (1 langkah berdampak terbesar untuk bulan depan).',
        input: [
          `Period: ${d.monthLabel} (${d.monthKey})`,
          `Currency: ${d.currency}`,
          `Total Income: ${fmt(d.totalIncome)}`,
          `Total Expenses: ${fmt(d.totalExpense)}`,
          `Net Cashflow: ${fmt(d.netCashflow)}`,
          `Savings Rate: ${d.savingsRatePct}%`,
          `Previous Month Total Expenses: ${d.prevMonthExpense > 0 ? fmt(d.prevMonthExpense) : 'N/A'}`,
          `Active Savings Goals: ${d.goalsCount}`,
          `Unpaid Bills This Month: ${d.unpaidBillsCount}`,
          '',
          'Expense Breakdown by Category:',
          catSummary || '- None recorded',
          '',
          'Top Transactions:',
          txSummary || '- None recorded',
        ].join('\n'),
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              healthScore: { type: 'integer' },
              grade: { type: 'string' },
              headline: { type: 'string' },
              insights: { type: 'array', items: { type: 'string' } },
              savingsTips: { type: 'array', items: { type: 'string' } },
              topOpportunity: { type: 'string' },
            },
            required: ['healthScore', 'grade', 'headline', 'insights', 'savingsTips', 'topOpportunity'],
          },
        },
        store: false,
      });

      const parsed = parseCashflowAnalysisOutput(interaction.output_text ?? '');
      if (!parsed) {
        res.status(502).json({
          error: isEn
            ? 'AI response format was unexpected. Please try again.'
            : 'Format analisis dari AI belum sesuai. Silakan coba ulang.',
        });
        return;
      }

      cashflowAiCache.set(cacheKey, parsed, 15 * 60 * 1000);
      res
        .set('Cache-Control', 'private, max-age=900')
        .set('X-Cashflow-AI-Cache', 'MISS')
        .json({ analysis: parsed, cached: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: isEn
            ? 'AI analysis quota is temporarily full. Please try again shortly.'
            : 'Kuota layanan analisis AI sedang penuh. Coba beberapa saat lagi.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: isEn
            ? 'Gemini API key configuration is invalid in Settings > Secrets.'
            : 'Konfigurasi kunci Gemini API belum valid di Settings > Secrets.',
        });
        return;
      }
      console.error('Cashflow AI analysis error:', msg.slice(0, 240));
      res.status(502).json({
        error: isEn
          ? 'Could not analyze finances right now. Please try again.'
          : 'Gagal menganalisis keuangan saat ini. Silakan coba lagi.',
      });
    }
  }));

  // Admin-only Author Studio AI Writing Assistant (SEO headlines, outline, draft polish)
  app.post('/api/studio/assist', asyncHandler(async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!studioAiRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Terlalu banyak permintaan asisten penulis. Tunggu sebentar lalu coba lagi.',
      });
      return;
    }

    const identity = await verifyFirebaseIdentity(req);
    if (!identity) {
      res.status(401).json({
        error: 'Sesi admin tidak terverifikasi. Silakan masuk ulang dengan akun Google pemilik blog.',
      });
      return;
    }
    if (!identity.emailVerified || identity.email.toLowerCase() !== ADMIN_EMAIL.toLowerCase()) {
      res.status(403).json({
        error: 'Akses asisten penulis hanya tersedia untuk pemilik blog Wawasan Praktis.',
      });
      return;
    }

    const validated = validateStudioAssistRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: 'Layanan AI Gemini belum aktif di server saat ini.',
      });
      return;
    }

    const d = validated.data;
    const modeDirectives: Record<typeof d.mode, string> = {
      titles: [
        'Mode: IDE JUDUL SEO & METADATA.',
        'Hasilkan 4 variasi judul artikel Bahasa Indonesia yang kuat untuk SEO Google, jelas, konkret, dan tidak clickbait murahan.',
        'Sertakan 1 ringkasan meta (excerpt) padat 130-160 karakter yang menarik di hasil pencarian Google, serta 4-5 tag relevan.',
        'Field markdown boleh dikosongkan.',
      ].join(' '),
      outline: [
        'Mode: BUAT KERANGKA ARTIKEL MARKDOWN.',
        'Susun kerangka artikel Bahasa Indonesia yang siap dikembangkan di Wawasan Praktis dengan struktur: paragraf pembuka singkat (hook), 4-5 subjudul ## yang logis, poin-poin praktis (-), 1 kutipan inti (>), dan penutup langkah pertama.',
        'Sertakan juga 2 saran judul SEO, 1 excerpt meta, dan 4 tag relevan.',
      ].join(' '),
      polish: [
        'Mode: RAPIKAN & POLES DRAF.',
        'Rapikan struktur, ejaan, alur paragraf, dan keterbacaan draf Markdown penulis tanpa mengubah makna asli atau mengarang data statistik/angka baru.',
        'Pertahankan nada tenang, edukatif, praktis khas Wawasan Praktis. Gunakan subjudul ## dan daftar poin agar mudah dipindai pembaca.',
        'Sertakan juga perbaikan excerpt dan 1-2 saran judul opsional.',
      ].join(' '),
    };

    try {
      const interaction = await getSummaryAi().interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'Anda adalah editor senior blog keuangan pribadi Indonesia "Wawasan Praktis" (wawasanpraktis.com). Gaya tulisan Anda tenang, jernih, praktis, bebas clickbait berlebihan, bebas nasihat keuangan berlisensi, dan ramah SEO Google Indonesia. Selalu balas dalam Bahasa Indonesia yang alami mengikuti skema JSON yang diminta.',
        input: [
          modeDirectives[d.mode],
          `Kategori: ${d.category}`,
          d.topic ? `Ide/Kata Kunci Penulis: ${d.topic}` : '',
          d.title ? `Judul Saat Ini: ${d.title}` : '',
          d.excerpt ? `Ringkasan Saat Ini: ${d.excerpt}` : '',
          d.content ? `Draf Markdown Saat Ini:\n${d.content}` : '',
        ]
          .filter(Boolean)
          .join('\n\n'),
        generation_config: {
          thinking_level: 'low',
        },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              titles: {
                type: 'array',
                items: { type: 'string' },
                description: 'Daftar saran judul artikel SEO Bahasa Indonesia.',
              },
              excerpt: {
                type: 'string',
                description: 'Ringkasan meta artikel 1-2 kalimat (maks 160 karakter).',
              },
              tags: {
                type: 'array',
                items: { type: 'string' },
                description: 'Daftar 4-5 tag relevan huruf kecil.',
              },
              markdown: {
                type: 'string',
                description: 'Isi kerangka atau hasil polesan artikel dalam format Markdown bersih.',
              },
              notes: {
                type: 'string',
                description: 'Satu kalimat catatan editor singkat mengenai fokus SEO atau perbaikan.',
              },
            },
            required: ['titles', 'excerpt', 'tags', 'markdown', 'notes'],
          },
        },
        store: false,
      });

      const parsed = parseStudioAssistOutput(d.mode, interaction.output_text ?? '');
      if (!parsed) {
        res.status(502).json({
          error: 'Format hasil asisten penulisan belum lengkap. Silakan coba jalankan ulang.',
        });
        return;
      }

      res.set('Cache-Control', 'no-store').json({ result: parsed });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Kuota layanan AI sedang penuh. Coba beberapa saat lagi.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: 'Konfigurasi kunci Gemini API belum valid di Settings > Secrets.',
        });
        return;
      }
      console.error('Studio AI assist error:', msg.slice(0, 240));
      res.status(502).json({
        error: 'Gagal menjalankan asisten penulis saat ini. Silakan coba lagi.',
      });
    }
  }));

  // Detect visitor country from trusted proxy headers or public IP for automatic translation + FX
  app.get('/api/geo', asyncHandler(async (req: Request, res: Response) => {
    const fxPromise = getLiveUsdToIdr();
    const headerCountry = extractCountryFromHeaders(req.headers);
    if (headerCountry) {
      const fx = await fxPromise;
      res
        .set('Cache-Control', 'private, max-age=1800')
        .json({ ...buildGeoResponse(headerCountry, 'header'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
      return;
    }

    const clientIp = extractClientIp(req.headers, req.ip || req.socket.remoteAddress || '');
    if (!clientIp || !isPublicIp(clientIp)) {
      const fx = await fxPromise;
      res
        .set('Cache-Control', 'private, max-age=300')
        .json({ ...buildGeoResponse('ID', 'local'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
      return;
    }

    const cachedGeo = geoCache.get(clientIp);
    if (cachedGeo) {
      const fx = await fxPromise;
      res
        .set('Cache-Control', 'private, max-age=1800')
        .json({ ...cachedGeo, usdToIdr: fx.usdToIdr, fxSource: fx.source });
      return;
    }

    if (!geoRateLimiter.allow(clientIp)) {
      const fx = await fxPromise;
      res.json({ ...buildGeoResponse('ID', 'unknown'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
      return;
    }

    try {
      // Strictly validated public IP literal passed to fixed HTTPS geolocation endpoint
      const [geoResp, fx] = await Promise.all([
        fetch(`https://ipwho.is/${encodeURIComponent(clientIp)}?fields=success,country_code`, {
          method: 'GET',
          headers: { Accept: 'application/json' },
          signal: AbortSignal.timeout(2500),
        }),
        fxPromise,
      ]);
      if (!geoResp.ok) {
        res.json({ ...buildGeoResponse('ID', 'unknown'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
        return;
      }
      const data = (await geoResp.json()) as { success?: boolean; country_code?: string };
      if (!data.success || typeof data.country_code !== 'string') {
        res.json({ ...buildGeoResponse('ID', 'unknown'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
        return;
      }
      const info = buildGeoResponse(data.country_code, 'ip');
      geoCache.set(clientIp, info, 6 * 3600 * 1000);
      res
        .set('Cache-Control', 'private, max-age=1800')
        .json({ ...info, usdToIdr: fx.usdToIdr, fxSource: fx.source });
    } catch {
      const fx = await fxPromise;
      res.json({ ...buildGeoResponse('ID', 'unknown'), usdToIdr: fx.usdToIdr, fxSource: fx.source });
    }
  }));

  // Server-side automatic translation (Indonesian -> natural American English) via Gemini Helium
  app.post('/api/translate', asyncHandler(async (req: Request, res: Response) => {
    const clientIp = req.ip || req.socket.remoteAddress || 'unknown';
    if (!translateRateLimiter.allow(clientIp)) {
      res.status(429).json({
        error: 'Too many translation requests. Please wait a moment and try again.',
      });
      return;
    }

    const validated = validateTranslateRequest(req.body);
    if (!validated.ok) {
      res.status(400).json({ error: validated.error });
      return;
    }

    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: 'Translation service is not active on the server right now.',
      });
      return;
    }

    if (validated.mode === 'cards') {
      const results: Array<{ id: string; title: string; excerpt: string }> = [];
      const misses: Array<{ id: string; title: string; excerpt: string; cacheKey: string }> = [];

      for (const item of validated.items) {
        const key = buildCardTranslateKey(item.title, item.excerpt);
        const cached = cardTxCache.get(key);
        if (cached) {
          results.push({ id: item.id, title: cached.title, excerpt: cached.excerpt });
        } else {
          misses.push({ ...item, cacheKey: key });
        }
      }

      if (misses.length === 0) {
        res
          .set('Cache-Control', 'private, max-age=3600')
          .set('X-Translate-Cache', 'HIT')
          .json({ items: results });
        return;
      }

      try {
        const interaction = await getSummaryAi().interactions.create({
          model: 'gemini-helium',
          system_instruction:
            'You are a professional Indonesian-to-American-English financial editor. Translate each article title and short excerpt faithfully into clear, natural American English while preserving the exact "id" values. Do not add commentary or extra facts.',
          input: JSON.stringify(
            misses.map(({ id, title, excerpt }) => ({ id, title, excerpt }))
          ),
          generation_config: { thinking_level: 'low' },
          response_format: {
            type: 'text',
            mime_type: 'application/json',
            schema: {
              type: 'object',
              properties: {
                items: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      id: { type: 'string' },
                      title: { type: 'string' },
                      excerpt: { type: 'string' },
                    },
                    required: ['id', 'title', 'excerpt'],
                  },
                },
              },
              required: ['items'],
            },
          },
          store: false,
        });

        const allowedIds = new Set(misses.map((m) => m.id));
        const parsed = parseTranslatedCards(interaction.output_text ?? '', allowedIds);
        if (!parsed) {
          res.status(502).json({ error: 'Unable to parse translated article cards.' });
          return;
        }

        const missById = new Map(misses.map((m) => [m.id, m]));
        for (const item of parsed) {
          const orig = missById.get(item.id);
          if (orig) {
            cardTxCache.set(orig.cacheKey, { title: item.title, excerpt: item.excerpt });
          }
          results.push(item);
        }

        res
          .set('Cache-Control', 'private, max-age=3600')
          .set('X-Translate-Cache', 'MISS')
          .json({ items: results });
        return;
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : '';
        console.error('Card translation error:', msg.slice(0, 220));
        res.status(502).json({ error: 'Translation failed. Please try again shortly.' });
        return;
      }
    }

    // Single full article Markdown translation
    const cacheKey = buildArticleTranslateKey(
      validated.title,
      validated.excerpt,
      validated.content
    );
    const cached = articleTxCache.get(cacheKey);
    if (cached) {
      res
        .set('Cache-Control', 'private, max-age=3600')
        .set('X-Translate-Cache', 'HIT')
        .json({ article: cached, cached: true });
      return;
    }

    try {
      const interaction = await getSummaryAi().interactions.create({
        model: 'gemini-helium',
        system_instruction:
          'You are a professional Indonesian-to-American-English editorial translator for a personal finance journal (Wawasan Praktis). Translate the article title, excerpt, and full Markdown body into clear, natural American English. Strictly preserve all Markdown syntax (## and ### headings, tables with | separators, bullet/numbered lists, > blockquotes, bold **text**, inline links, code blocks, and horizontal rules ---). Keep Indonesian currency figures accurate (e.g. Rp10,000,000 or IDR where appropriate) and preserve Indonesian regulatory terms with a brief English clarification only when helpful. Do not invent facts or shorten sections.',
        input: JSON.stringify({
          title: validated.title,
          excerpt: validated.excerpt,
          content: validated.content,
        }),
        generation_config: { thinking_level: 'low' },
        response_format: {
          type: 'text',
          mime_type: 'application/json',
          schema: {
            type: 'object',
            properties: {
              title: { type: 'string' },
              excerpt: { type: 'string' },
              content: { type: 'string' },
            },
            required: ['title', 'excerpt', 'content'],
          },
        },
        store: false,
      });

      const parsed = parseTranslatedArticle(interaction.output_text ?? '');
      if (!parsed) {
        res.status(502).json({ error: 'Unable to parse translated article output.' });
        return;
      }

      articleTxCache.set(cacheKey, parsed);
      res
        .set('Cache-Control', 'private, max-age=3600')
        .set('X-Translate-Cache', 'MISS')
        .json({ article: parsed, cached: false });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : '';
      const lower = msg.toLowerCase();
      if (lower.includes('429') || lower.includes('resource_exhausted')) {
        res.status(429).json({
          error: 'Translation quota is temporarily full. Please try again shortly.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: 'Gemini API key configuration is invalid in Settings > Secrets.',
        });
        return;
      }
      console.error('Article translation error:', msg.slice(0, 220));
      res.status(502).json({ error: 'Failed to translate article right now.' });
    }
  }));

  // Reject unknown /api/* routes cleanly
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  // Cached public posts loader for sitemap.xml and crawler-visible SSR SEO HTML
  const SEO_POSTS_TTL_MS = 5 * 60 * 1000;
  let seoPostsCache: { expiresAt: number; posts: SeoPostSummary[] } | null = null;

  const starterSeoPosts: SeoPostSummary[] = STARTER_ARTICLES.map((p) => ({
    id: p.id,
    title: p.title,
    slug: p.slug,
    excerpt: p.excerpt,
    content: p.content,
    category: p.category,
    coverImage: p.coverImage,
    authorName: p.authorName,
    publishedAt: p.publishedAt,
    status: p.status,
    readMinutes: p.readMinutes,
    featured: p.featured,
    tags: p.tags,
    authorId: p.authorId,
    likesCount: p.likesCount,
    source: 'local',
  }));

  async function fetchPublishedCloudPostsRest(): Promise<SeoPostSummary[]> {
    if (!fbConfig.projectId || fbConfig.projectId === 'remixed-project-id') return [];
    const dbId = fbConfig.firestoreDatabaseId || '(default)';
    const endpoint = `https://firestore.googleapis.com/v1/projects/${encodeURIComponent(
      fbConfig.projectId
    )}/databases/${encodeURIComponent(dbId)}/documents:runQuery`;

    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), 3500);
    try {
      const resp = await fetch(endpoint, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          structuredQuery: {
            from: [{ collectionId: 'posts' }],
            where: {
              fieldFilter: {
                field: { fieldPath: 'status' },
                op: 'EQUAL',
                value: { stringValue: 'published' },
              },
            },
            limit: 100,
          },
        }),
        signal: controller.signal,
      });
      if (!resp.ok) return [];
      const rows = (await resp.json()) as Array<{
        document?: {
          name?: string;
          fields?: Record<
            string,
            {
              stringValue?: string;
              integerValue?: string;
              booleanValue?: boolean;
              arrayValue?: { values?: Array<{ stringValue?: string }> };
            }
          >;
        };
      }>;
      const out: SeoPostSummary[] = [];
      for (const row of rows) {
        const doc = row.document;
        if (!doc?.fields) continue;
        const f = doc.fields;
        const id = (doc.name || '').split('/').pop() || '';
        const slug = f.slug?.stringValue || id;
        const title = f.title?.stringValue || '';
        if (!slug || !title) continue;
        const rawTags = f.tags?.arrayValue?.values || [];
        const tags = rawTags
          .map((v) => v.stringValue || '')
          .filter(Boolean)
          .slice(0, 8);
        out.push({
          id,
          title,
          slug,
          excerpt: f.excerpt?.stringValue || '',
          content: f.content?.stringValue || '',
          category: f.category?.stringValue || 'Arus Kas',
          coverImage: f.coverImage?.stringValue || '',
          authorName: f.authorName?.stringValue || 'Wawasan Praktis',
          publishedAt: f.publishedAt?.stringValue || '2026-12-01',
          status: 'published',
          readMinutes: Number(f.readMinutes?.integerValue || 4),
          featured: Boolean(f.featured?.booleanValue),
          tags,
          authorId: f.authorId?.stringValue || '',
          likesCount: Number(f.likesCount?.integerValue || 0),
          source: 'cloud',
        });
      }
      return out;
    } catch {
      return [];
    } finally {
      clearTimeout(timer);
    }
  }

  async function loadPublicPostsForSeo(): Promise<SeoPostSummary[]> {
    const now = Date.now();
    if (seoPostsCache && seoPostsCache.expiresAt > now) {
      return seoPostsCache.posts;
    }
    let cloudPosts: SeoPostSummary[] = [];
    if (canUseAdminReads() && adminDb) {
      try {
        const snap = await withTimeout(
          adminDb
            .collection('posts')
            .where('status', '==', 'published')
            .limit(100)
            .get(),
          2500,
          'adminDb.posts'
        );
        cloudPosts = snap.docs.map((d) => {
          const data = d.data();
          return {
            id: d.id,
            title: typeof data.title === 'string' ? data.title : '',
            slug: typeof data.slug === 'string' ? data.slug : d.id,
            excerpt: typeof data.excerpt === 'string' ? data.excerpt : '',
            content: typeof data.content === 'string' ? data.content : '',
            category: typeof data.category === 'string' ? data.category : 'Arus Kas',
            coverImage: typeof data.coverImage === 'string' ? data.coverImage : '',
            authorName: typeof data.authorName === 'string' ? data.authorName : 'Wawasan Praktis',
            publishedAt: typeof data.publishedAt === 'string' ? data.publishedAt : '2026-12-01',
            status: 'published' as const,
            readMinutes: typeof data.readMinutes === 'number' ? data.readMinutes : 4,
            featured: Boolean(data.featured),
            tags: Array.isArray(data.tags)
              ? data.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
              : [],
            authorId: typeof data.authorId === 'string' ? data.authorId : '',
            likesCount: typeof data.likesCount === 'number' ? data.likesCount : 0,
            source: 'cloud' as const,
          };
        });
      } catch (err) {
        markAdminReadDegraded(err);
        cloudPosts = await fetchPublishedCloudPostsRest();
      }
    } else {
      cloudPosts = await fetchPublishedCloudPostsRest();
    }
    const merged = [...cloudPosts, ...starterSeoPosts];
    seoPostsCache = { expiresAt: now + SEO_POSTS_TTL_MS, posts: merged };
    return merged;
  }

  function resolveCanonicalOrigin(req: Request): string {
    const host = (req.get('x-forwarded-host') || req.get('host') || '').toLowerCase();
    if (host.includes('wawasanpraktis.com')) {
      return DEFAULT_SITE_ORIGIN;
    }
    if (process.env.NODE_ENV === 'production') {
      return DEFAULT_SITE_ORIGIN;
    }
    return host ? `${req.protocol}://${host}` : DEFAULT_SITE_ORIGIN;
  }

  // Dedicated SEO & AdSense crawler endpoints (must run before static/SPA fallback)
  app.get('/robots.txt', (req: Request, res: Response) => {
    const origin = resolveCanonicalOrigin(req);
    res.setHeader('Cache-Control', 'public, max-age=3600');
    sendCompressedBody(req, res, 200, 'text/plain; charset=utf-8', buildRobotsTxt(origin));
  });

  app.get('/ads.txt', (req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'public, max-age=3600');
    sendCompressedBody(req, res, 200, 'text/plain; charset=utf-8', buildAdsTxt());
  });

  app.get('/sitemap.xml', asyncHandler(async (req: Request, res: Response) => {
    const origin = resolveCanonicalOrigin(req);
    const posts = await loadPublicPostsForSeo();
    res.setHeader('Cache-Control', 'public, max-age=600');
    sendCompressedBody(req, res, 200, 'application/xml; charset=utf-8', buildSitemapXml(origin, posts));
  }));

  const isProd = process.env.NODE_ENV === 'production';
  const distDir = path.resolve(__dirname, 'dist');
  const distIndexPath = path.join(distDir, 'index.html');
  const hasProdBuild = isProd && fs.existsSync(distIndexPath);

  if (hasProdBuild) {
    const distIndexHtml = fs.readFileSync(distIndexPath, 'utf8');

    // Compressed static delivery for JS/CSS/SVG/JSON/source maps with strict path confinement
    app.use((req: Request, res: Response, next) => {
      if (req.method !== 'GET' || req.headers.range) {
        next();
        return;
      }
      const ext = path.extname(req.path).toLowerCase();
      const mimeType = COMPRESSIBLE_STATIC_MIME[ext];
      const encoding = pickCompressionEncoding(req);
      if (!mimeType || !encoding) {
        next();
        return;
      }
      let decodedRel = '';
      try {
        decodedRel = decodeURIComponent(req.path).replace(/^\/+/, '');
      } catch {
        next();
        return;
      }
      if (!decodedRel) {
        next();
        return;
      }
      const resolvedPath = path.resolve(distDir, decodedRel);
      if (!resolvedPath.startsWith(distDir + path.sep)) {
        res.status(403).type('text/plain').send('Forbidden');
        return;
      }
      let stat: fs.Stats;
      try {
        stat = fs.statSync(resolvedPath);
      } catch {
        next();
        return;
      }
      if (!stat.isFile() || stat.size < 512) {
        next();
        return;
      }
      res.setHeader('Content-Type', mimeType);
      res.setHeader('Cache-Control', resolveStaticCacheControl(req.path));
      res.setHeader('Vary', 'Accept-Encoding');
      res.setHeader('Content-Encoding', encoding);
      const stream = fs.createReadStream(resolvedPath);
      const encoder =
        encoding === 'br'
          ? zlib.createBrotliCompress({ params: { [zlib.constants.BROTLI_PARAM_QUALITY]: 4 } })
          : zlib.createGzip({ level: 6 });
      pipeline(stream, encoder, res, (err) => {
        if (err && !res.headersSent) {
          res.status(500).end();
        }
      });
    });

    const staticMiddleware = express.static(distDir, {
      index: false,
      setHeaders(res, filePath) {
        const rel = '/' + path.relative(distDir, filePath).replace(/\\/g, '/');
        res.setHeader('Cache-Control', resolveStaticCacheControl(rel));
      },
    });
    app.use((req: Request, res: Response, next: NextFunction) => {
      try {
        decodeURIComponent(req.path);
      } catch {
        next();
        return;
      }
      staticMiddleware(req, res, next);
    });

    app.use(asyncHandler(async (req: Request, res: Response, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      if (/\.[a-z0-9]{1,8}$/i.test(req.path)) {
        res.status(404).type('text/plain').send('Not Found');
        return;
      }
      const origin = resolveCanonicalOrigin(req);
      const posts = await loadPublicPostsForSeo();
      const seoMeta = resolveSeoForPath(req.path, origin, posts);
      const isCrawler = isCrawlerUserAgent(req.get('user-agent'));
      const preloadImage = resolveLcpPreloadImage(req.path, posts);
      const activeSlug = req.path.startsWith('/baca/')
        ? safeDecodeURIComponent(req.path.slice('/baca/'.length)).trim().toLowerCase()
        : null;
      const renderedHtml = injectSeoIntoHtml(distIndexHtml, seoMeta, {
        isCrawler,
        preloadImage,
        initialCloudPosts: posts,
        activeSlug,
      });
      res.setHeader('Cache-Control', 'public, max-age=0, must-revalidate');
      sendCompressedBody(req, res, seoMeta.statusCode, 'text/html; charset=utf-8', renderedHtml);
    }));
  } else {
    if (isProd) {
      console.warn('dist/index.html belum ditemukan pada NODE_ENV=production; fallback ke Vite middleware.');
    }
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'custom',
    });

    // Apply proper cache lifetimes to static images/logos/favicon in dev mode too
    app.use((req: Request, res: Response, next) => {
      if (
        req.method === 'GET' &&
        (req.path.startsWith('/src/assets/images/') ||
          req.path.startsWith('/assets/logo-') ||
          req.path === '/assets/og-logo.jpg' ||
          req.path === '/favicon.ico')
      ) {
        res.setHeader('Cache-Control', resolveStaticCacheControl(req.path));
      }
      next();
    });

    app.use((req: Request, res: Response, next: NextFunction) => {
      try {
        decodeURIComponent(req.path);
      } catch {
        next();
        return;
      }
      vite.middlewares(req, res, next);
    });
    app.use(asyncHandler(async (req: Request, res: Response, next) => {
      if (req.method !== 'GET' && req.method !== 'HEAD') {
        next();
        return;
      }
      const reqPath = req.path;
      // Skip non-HTML asset/module paths
      if (
        reqPath.startsWith('/@') ||
        reqPath.startsWith('/src/') ||
        reqPath.startsWith('/node_modules/') ||
        /\.[a-z0-9]{1,8}$/i.test(reqPath)
      ) {
        next();
        return;
      }
      try {
        const rawHtml = fs.readFileSync(path.resolve(__dirname, 'index.html'), 'utf8');
        let transformTarget = req.originalUrl;
        try {
          decodeURIComponent(reqPath);
        } catch {
          transformTarget = '/';
        }
        const transformed = await vite.transformIndexHtml(transformTarget, rawHtml);
        const origin = resolveCanonicalOrigin(req);
        const posts = await loadPublicPostsForSeo();
        const seoMeta = resolveSeoForPath(reqPath, origin, posts);
        const isCrawler = isCrawlerUserAgent(req.get('user-agent'));
        const preloadImage = resolveLcpPreloadImage(reqPath, posts);
        const activeSlug = reqPath.startsWith('/baca/')
          ? safeDecodeURIComponent(reqPath.slice('/baca/'.length)).trim().toLowerCase()
          : null;
        const renderedHtml = injectSeoIntoHtml(transformed, seoMeta, {
          isCrawler,
          preloadImage,
          initialCloudPosts: posts,
          activeSlug,
        });
        res.setHeader('Cache-Control', 'no-cache');
        sendCompressedBody(req, res, seoMeta.statusCode, 'text/html; charset=utf-8', renderedHtml);
      } catch (err) {
        vite.ssrFixStacktrace(err as Error);
        next(err);
      }
    }));
  }

  // Final Express error middleware: prevent unhandled route errors from crashing the server (502)
  app.use((err: unknown, req: Request, res: Response, _next: NextFunction) => {
    if (res.headersSent) {
      res.end();
      return;
    }
    if (err instanceof URIError) {
      if (req.path.startsWith('/api/')) {
        res.status(400).json({ error: 'Format URL permintaan tidak valid.' });
        return;
      }
      res.status(400).type('text/plain').send('Format URL tidak valid.');
      return;
    }
    const msg = err instanceof Error ? err.message : String(err || 'Unknown server error');
    console.error(`Unhandled route error [${req.method} ${req.path}]:`, msg.slice(0, 240));
    if (req.path.startsWith('/api/')) {
      res.status(500).json({ error: 'Terjadi gangguan sementara pada server. Silakan coba lagi.' });
      return;
    }
    res.status(500).type('text/plain').send('Terjadi gangguan sementara. Silakan muat ulang halaman.');
  });

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Wawasan Praktis server listening on http://localhost:${port}`);
  });
}

process.on('unhandledRejection', (reason) => {
  const msg = reason instanceof Error ? reason.message : String(reason || '');
  console.error('Unhandled promise rejection prevented crash:', msg.slice(0, 240));
});

startServer().catch((err) => {
  console.error('Fatal startup error:', err instanceof Error ? err.stack || err.message : err);
  process.exit(1);
});
