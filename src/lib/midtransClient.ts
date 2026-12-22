import type { User } from 'firebase/auth';

export interface MidtransPublicConfig {
  configured: boolean;
  isProduction: boolean;
  clientKey: string;
  snapJsUrl: string;
  adminWriteReady: boolean;
  webhookUrl: string;
}

export interface MidtransCreateResult {
  orderId: string;
  token: string;
  redirectUrl: string;
  amount: number;
  planLabel: string;
}

export interface MidtransVerifyResult {
  orderId: string;
  status: 'pending' | 'paid' | 'failed' | 'expired' | 'refunded';
  activated: boolean;
}

export interface MidtransOrderItem {
  orderId: string;
  userId: string;
  email: string;
  displayName: string;
  amount: number;
  planLabel: string;
  status: string;
  paymentType: string;
  createdAtIso: string;
}

interface SnapCallbackPayload {
  order_id?: string;
  transaction_status?: string;
}

interface MidtransSnapGlobal {
  pay: (
    token: string,
    options: {
      onSuccess?: (result: SnapCallbackPayload) => void;
      onPending?: (result: SnapCallbackPayload) => void;
      onError?: (result: SnapCallbackPayload) => void;
      onClose?: () => void;
    }
  ) => void;
}

declare global {
  interface Window {
    snap?: MidtransSnapGlobal;
  }
}

const ALLOWED_SNAP_HOSTS = new Set([
  'https://app.sandbox.midtrans.com/snap/snap.js',
  'https://app.midtrans.com/snap/snap.js',
]);

export async function fetchMidtransConfig(): Promise<MidtransPublicConfig | null> {
  try {
    const resp = await fetch('/api/payments/midtrans/config');
    if (!resp.ok) return null;
    return (await resp.json()) as MidtransPublicConfig;
  } catch {
    return null;
  }
}

export function loadMidtransSnapScript(snapJsUrl: string, clientKey: string): Promise<boolean> {
  if (!ALLOWED_SNAP_HOSTS.has(snapJsUrl) || !clientKey) {
    return Promise.resolve(false);
  }
  if (typeof window === 'undefined') return Promise.resolve(false);
  if (window.snap) return Promise.resolve(true);

  const existing = document.querySelector<HTMLScriptElement>('script[data-midtrans-snap="true"]');
  if (existing) {
    if (existing.dataset.srcLoaded === snapJsUrl) {
      return new Promise((resolve) => {
        existing.addEventListener('load', () => resolve(Boolean(window.snap)), { once: true });
        existing.addEventListener('error', () => resolve(false), { once: true });
      });
    }
    existing.remove();
  }

  return new Promise((resolve) => {
    const script = document.createElement('script');
    script.src = snapJsUrl;
    script.setAttribute('data-client-key', clientKey);
    script.setAttribute('data-midtrans-snap', 'true');
    script.async = true;
    script.onload = () => {
      script.dataset.srcLoaded = snapJsUrl;
      resolve(Boolean(window.snap));
    };
    script.onerror = () => resolve(false);
    document.head.appendChild(script);
  });
}

export async function createMidtransTransaction(
  user: User,
  planId: 'monthly' | 'annual' = 'annual'
): Promise<MidtransCreateResult> {
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/payments/midtrans/create-transaction', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ planId }),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<MidtransCreateResult> & {
    error?: string;
  };
  if (!resp.ok || !data.token || !data.orderId) {
    throw new Error(data.error || 'Gagal memulai pembayaran Midtrans.');
  }
  return {
    orderId: data.orderId,
    token: data.token,
    redirectUrl: data.redirectUrl || '',
    amount: Number(data.amount || 0),
    planLabel: data.planLabel || (planId === 'monthly' ? 'Bulanan' : 'Tahunan'),
  };
}

export async function verifyMidtransOrder(
  user: User,
  orderId: string
): Promise<MidtransVerifyResult> {
  const idToken = await user.getIdToken();
  const resp = await fetch('/api/payments/midtrans/verify', {
    method: 'POST',
    headers: {
      'Content-Type': 'application/json',
      Authorization: `Bearer ${idToken}`,
    },
    body: JSON.stringify({ orderId }),
  });
  const data = (await resp.json().catch(() => ({}))) as Partial<MidtransVerifyResult> & {
    error?: string;
  };
  if (!resp.ok) {
    throw new Error(data.error || 'Gagal memeriksa status pembayaran.');
  }
  return {
    orderId: data.orderId || orderId,
    status: data.status || 'pending',
    activated: Boolean(data.activated),
  };
}

export async function fetchMidtransOrders(
  user: User
): Promise<{ orders: MidtransOrderItem[]; adminWriteReady: boolean }> {
  try {
    const idToken = await user.getIdToken();
    const resp = await fetch('/api/payments/midtrans/orders', {
      headers: { Authorization: `Bearer ${idToken}` },
    });
    if (!resp.ok) return { orders: [], adminWriteReady: false };
    const data = (await resp.json()) as {
      orders?: MidtransOrderItem[];
      adminWriteReady?: boolean;
    };
    return {
      orders: Array.isArray(data.orders) ? data.orders : [],
      adminWriteReady: Boolean(data.adminWriteReady),
    };
  } catch {
    return { orders: [], adminWriteReady: false };
  }
}

export function isValidMidtransRedirectUrl(url: string): boolean {
  if (!url) return false;
  try {
    const parsed = new URL(url);
    return (
      parsed.protocol === 'https:' &&
      (parsed.hostname === 'app.midtrans.com' || parsed.hostname === 'app.sandbox.midtrans.com')
    );
  } catch {
    return false;
  }
}
