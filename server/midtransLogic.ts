import { createHash, randomBytes, timingSafeEqual } from 'node:crypto';

export type OrderPaymentStatus = 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';

export interface MidtransEndpoints {
  snapApiUrl: string;
  snapJsUrl: string;
  statusApiBase: string;
}

export function getMidtransEndpoints(isProduction: boolean): MidtransEndpoints {
  if (isProduction) {
    return {
      snapApiUrl: 'https://app.midtrans.com/snap/v1/transactions',
      snapJsUrl: 'https://app.midtrans.com/snap/snap.js',
      statusApiBase: 'https://api.midtrans.com/v2',
    };
  }
  return {
    snapApiUrl: 'https://app.sandbox.midtrans.com/snap/v1/transactions',
    snapJsUrl: 'https://app.sandbox.midtrans.com/snap/snap.js',
    statusApiBase: 'https://api.sandbox.midtrans.com/v2',
  };
}

export function computeMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  serverKey: string
): string {
  return createHash('sha512')
    .update(`${orderId}${statusCode}${grossAmount}${serverKey}`)
    .digest('hex');
}

export function verifyMidtransSignature(
  orderId: string,
  statusCode: string,
  grossAmount: string,
  receivedSignature: string,
  serverKey: string
): boolean {
  if (!orderId || !statusCode || !grossAmount || !receivedSignature || !serverKey) {
    return false;
  }
  const normalizedReceived = receivedSignature.trim().toLowerCase();
  if (!/^[0-9a-f]{128}$/.test(normalizedReceived)) {
    return false;
  }
  const expected = computeMidtransSignature(orderId, statusCode, grossAmount, serverKey);
  const a = Buffer.from(expected, 'hex');
  const b = Buffer.from(normalizedReceived, 'hex');
  if (a.length !== b.length) return false;
  return timingSafeEqual(a, b);
}

export function mapMidtransStatus(
  transactionStatus: string,
  fraudStatus?: string
): OrderPaymentStatus {
  const status = transactionStatus.trim().toLowerCase();
  const fraud = (fraudStatus || '').trim().toLowerCase();

  if (status === 'settlement') {
    return 'paid';
  }
  if (status === 'capture') {
    if (fraud === 'challenge') return 'pending';
    if (fraud === 'deny') return 'failed';
    return 'paid';
  }
  if (status === 'pending' || status === 'authorize') {
    return 'pending';
  }
  if (status === 'expire') {
    return 'expired';
  }
  if (status === 'refund' || status === 'partial_refund' || status === 'chargeback') {
    return 'refunded';
  }
  return 'failed';
}

export function generateOrderId(uid: string): string {
  const cleanUid = uid.replace(/[^a-zA-Z0-9]/g, '').slice(0, 8) || 'user';
  const ts = Date.now().toString(36);
  const rand = randomBytes(4).toString('hex');
  return `wp-cf-${cleanUid}-${ts}-${rand}`.slice(0, 50);
}

export function isValidOrderId(orderId: string): boolean {
  return typeof orderId === 'string' && /^[a-zA-Z0-9_-]{6,64}$/.test(orderId);
}

export function sanitizeCustomerName(rawName: string | undefined, fallback = 'Pembaca'): string {
  const cleaned = (rawName || '').trim().replace(/\s+/g, ' ').slice(0, 60);
  return cleaned || fallback;
}

export function isAmountMatching(expectedAmount: number, grossAmountRaw: string | number): boolean {
  const parsed = Number(grossAmountRaw);
  if (!Number.isFinite(parsed) || parsed <= 0) return false;
  return Math.round(parsed) === Math.round(expectedAmount);
}

export function normalizeBaseUrl(rawUrl: string | undefined): string {
  if (!rawUrl) return '';
  const trimmed = rawUrl.trim().replace(/\/+$/, '');
  if (!/^https?:\/\/[a-zA-Z0-9.-]+(:\d+)?$/.test(trimmed)) return '';
  return trimmed;
}

export function buildBasicAuthHeader(serverKey: string): string {
  return `Basic ${Buffer.from(`${serverKey}:`).toString('base64')}`;
}
