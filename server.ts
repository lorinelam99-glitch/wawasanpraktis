import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express, { type Request, type Response } from 'express';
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

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const ADMIN_EMAIL = 'lorinelam99@gmail.com';
const DEFAULT_PRICE_AMOUNT = 29000;
const DEFAULT_PRICE_LABEL = 'Rp29.000';

interface FirebaseAppletConfig {
  projectId: string;
  firestoreDatabaseId: string;
}

function loadFirebaseConfig(): FirebaseAppletConfig {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  const raw = JSON.parse(fs.readFileSync(cfgPath, 'utf8')) as Partial<FirebaseAppletConfig>;
  return {
    projectId: String(raw.projectId || ''),
    firestoreDatabaseId: String(raw.firestoreDatabaseId || '(default)'),
  };
}

const fbConfig = loadFirebaseConfig();

let adminApp: AdminApp | null = null;
let adminDb: Firestore | null = null;
let adminReady = false;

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

// Dedicated v1beta client for Gemini TTS (SDK 3.0+ defaults to v1 where TTS models return 404)
const audioAi = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  apiVersion: 'v1beta',
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const ttsCache = createTtsCache(48, 32 * 1024 * 1024);
const ttsRateLimiter = createRateLimiter(40, 60_000);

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

interface AuthoritativePrice {
  priceAmount: number;
  priceLabel: string;
}

async function fetchAuthoritativePrice(): Promise<AuthoritativePrice> {
  if (adminDb) {
    try {
      const snap = await adminDb.doc('settings/cashflowTool').get();
      if (snap.exists) {
        const data = snap.data() || {};
        const amount =
          typeof data.priceAmount === 'number' && Number.isFinite(data.priceAmount)
            ? Math.round(data.priceAmount)
            : DEFAULT_PRICE_AMOUNT;
        const label =
          typeof data.priceLabel === 'string' && data.priceLabel.trim()
            ? data.priceLabel.trim().slice(0, 40)
            : DEFAULT_PRICE_LABEL;
        if (amount >= 1000 && amount <= 100_000_000) {
          return { priceAmount: amount, priceLabel: label };
        }
      }
    } catch {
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
          fields?: {
            priceAmount?: { integerValue?: string; doubleValue?: number };
            priceLabel?: { stringValue?: string };
          };
        };
        const rawAmount = json.fields?.priceAmount?.integerValue ?? json.fields?.priceAmount?.doubleValue;
        const amount = Number(rawAmount);
        const label = json.fields?.priceLabel?.stringValue || DEFAULT_PRICE_LABEL;
        if (Number.isFinite(amount) && amount >= 1000 && amount <= 100_000_000) {
          return { priceAmount: Math.round(amount), priceLabel: label.slice(0, 40) };
        }
      }
    } catch {
      // Ignore fallback error
    }
  }
  return { priceAmount: DEFAULT_PRICE_AMOUNT, priceLabel: DEFAULT_PRICE_LABEL };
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
  const planLabel = typeof order.planLabel === 'string' ? order.planLabel : DEFAULT_PRICE_LABEL;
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
    batch.set(adminDb.doc(`toolAccess/${userId}`), {
      userId,
      email: email.slice(0, 180),
      active: true,
      planLabel: planLabel.slice(0, 60),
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
      planLabel: planLabel.slice(0, 60),
      updatedAt: FieldValue.serverTimestamp(),
    });
  }

  await batch.commit();
  return { status: mappedStatus, updated: true };
}

async function startServer() {
  const app = express();
  app.disable('x-powered-by');
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '100kb' }));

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
  app.post('/api/payments/midtrans/create-transaction', async (req: Request, res: Response) => {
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

    const price = await fetchAuthoritativePrice();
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
          id: 'arus-kas-keluarga',
          price: price.priceAmount,
          quantity: 1,
          name: 'Akses Arus Kas Keluarga',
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
        finish: `${appBase}/#arus-kas`,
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
  });

  // Midtrans server-to-server notification webhook (SHA-512 verified + status re-queried)
  app.post('/api/payments/midtrans/webhook', async (req: Request, res: Response) => {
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
  });

  // Buyer-triggered verification immediately after completing Snap popup
  app.post('/api/payments/midtrans/verify', async (req: Request, res: Response) => {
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
  });

  // Admin-only Midtrans order history
  app.get('/api/payments/midtrans/orders', async (req: Request, res: Response) => {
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
  });

  // Server-side Text-to-Speech (professional Indonesian male narrator)
  app.post('/api/tts', async (req: Request, res: Response) => {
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

    if (!(process.env.GEMINI_API_KEY || '').trim()) {
      res.status(503).json({
        error: 'Layanan suara narator belum aktif di server saat ini.',
      });
      return;
    }

    const { text, voice } = validated.data;
    const cacheKey = buildTtsCacheKey(voice, text);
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
      const interaction = await audioAi.interactions.create({
        model: 'gemini-3.8-flash-lite-tts',
        input: [
          {
            type: 'text',
            text,
            annotations: [
              {
                type: 'speech_metadata',
                style: TTS_STYLE_MAP[voice],
              },
            ],
          },
        ],
        response_format: { type: 'audio' },
        generation_config: {
          speech_config: [
            {
              language: 'id-ID',
              voice,
            },
          ],
        },
        store: false,
      });

      const audioBase64 = interaction.output_audio?.data;
      if (!audioBase64) {
        res.status(502).json({
          error: 'Audio tidak berhasil dibuat untuk bagian ini. Coba ulangi sebentar lagi.',
        });
        return;
      }

      const wavBuffer = Buffer.from(audioBase64, 'base64');
      if (wavBuffer.byteLength === 0) {
        res.status(502).json({
          error: 'Berkas audio kosong. Silakan coba putar ulang.',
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
          error: 'Kuota layanan suara sedang penuh. Coba beberapa saat lagi.',
        });
        return;
      }
      if (
        lower.includes('403') ||
        lower.includes('permission_denied') ||
        lower.includes('api_key_invalid')
      ) {
        res.status(503).json({
          error: 'Konfigurasi layanan suara belum valid di Settings > Secrets.',
        });
        return;
      }
      console.error('TTS generation error:', msg.slice(0, 240));
      res.status(502).json({
        error: 'Gagal membuat suara narator saat ini. Silakan coba lagi.',
      });
    }
  });

  // Reject unknown /api/* routes cleanly
  app.use('/api', (_req: Request, res: Response) => {
    res.status(404).json({ error: 'Endpoint tidak ditemukan.' });
  });

  const isProd = process.env.NODE_ENV === 'production';
  if (isProd) {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.use((_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  } else {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  }

  const port = Number(process.env.PORT) || 3000;
  app.listen(port, '0.0.0.0', () => {
    console.log(`Wawasan Praktis server listening on http://localhost:${port}`);
  });
}

void startServer();
