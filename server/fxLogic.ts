export const DEFAULT_USD_TO_IDR = 16200;
export const MIN_VALID_USD_TO_IDR = 10000;
export const MAX_VALID_USD_TO_IDR = 30000;
export const FX_CACHE_TTL_MS = 6 * 60 * 60 * 1000;

export interface FxRatePayload {
  usdToIdr: number;
  source: 'live' | 'fallback';
  updatedAt: string;
}

export function parseUsdToIdrRate(json: unknown): number | null {
  if (!json || typeof json !== 'object') return null;
  const record = json as Record<string, unknown>;
  const rates = record.rates;
  if (!rates || typeof rates !== 'object') return null;
  const rawIdr = (rates as Record<string, unknown>).IDR;
  if (typeof rawIdr !== 'number' || !Number.isFinite(rawIdr)) return null;
  if (rawIdr < MIN_VALID_USD_TO_IDR || rawIdr > MAX_VALID_USD_TO_IDR) return null;
  return Math.round(rawIdr);
}

export function buildFxPayload(
  usdToIdr: number | null,
  nowIso = new Date().toISOString()
): FxRatePayload {
  if (
    usdToIdr !== null &&
    Number.isFinite(usdToIdr) &&
    usdToIdr >= MIN_VALID_USD_TO_IDR &&
    usdToIdr <= MAX_VALID_USD_TO_IDR
  ) {
    return {
      usdToIdr: Math.round(usdToIdr),
      source: 'live',
      updatedAt: nowIso,
    };
  }
  return {
    usdToIdr: DEFAULT_USD_TO_IDR,
    source: 'fallback',
    updatedAt: nowIso,
  };
}
