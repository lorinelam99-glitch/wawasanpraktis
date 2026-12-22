import type { SiteLang } from './i18n';

export type CurrencyCode = 'IDR' | 'USD';

export const DEFAULT_USD_TO_IDR = 16200;

export function getActiveCurrency(lang: SiteLang): CurrencyCode {
  return lang === 'en' ? 'USD' : 'IDR';
}

export function idrToUsd(amountIdr: number, usdToIdr = DEFAULT_USD_TO_IDR): number {
  const safeRate =
    Number.isFinite(usdToIdr) && usdToIdr >= 10000 && usdToIdr <= 30000
      ? usdToIdr
      : DEFAULT_USD_TO_IDR;
  if (!Number.isFinite(amountIdr)) return 0;
  return amountIdr / safeRate;
}

export function usdToIdrAmount(amountUsd: number, usdToIdr = DEFAULT_USD_TO_IDR): number {
  const safeRate =
    Number.isFinite(usdToIdr) && usdToIdr >= 10000 && usdToIdr <= 30000
      ? usdToIdr
      : DEFAULT_USD_TO_IDR;
  if (!Number.isFinite(amountUsd)) return 0;
  return Math.round(amountUsd * safeRate);
}

/**
 * Formats an exact IDR amount as either IDR (`Rp12.000.000`) or USD (`$741` / `$0.93`).
 * All persisted Firestore records stay stored in exact IDR so switching language never drifts values.
 */
export function formatMoney(
  amountIdr: number,
  currency: CurrencyCode = 'IDR',
  usdToIdr = DEFAULT_USD_TO_IDR,
  options?: { decimals?: number }
): string {
  const safe = Number.isFinite(amountIdr) ? amountIdr : 0;
  if (currency === 'USD') {
    const usd = idrToUsd(safe, usdToIdr);
    const abs = Math.abs(usd);
    const decimals =
      options?.decimals !== undefined ? options.decimals : abs > 0 && abs < 100 ? 2 : 0;
    const formatted = abs.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
    return usd < 0 ? `-$${formatted}` : `$${formatted}`;
  }
  const rounded = Math.round(safe);
  const abs = Math.abs(rounded);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return rounded < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

/**
 * Parses a user-entered monetary input string in the active currency and returns the exact IDR integer.
 */
export function parseMoneyInputToIdr(
  raw: string,
  currency: CurrencyCode = 'IDR',
  usdToIdr = DEFAULT_USD_TO_IDR
): number {
  if (currency === 'USD') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) return 0;
    const parts = cleaned.split('.');
    const normalized = parts.length > 2 ? `${parts[0]}.${parts.slice(1).join('')}` : cleaned;
    const num = Number(normalized);
    if (!Number.isFinite(num) || num <= 0) return 0;
    return Math.min(999_999_999_999, usdToIdrAmount(num, usdToIdr));
  }
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  if (!Number.isFinite(n)) return 0;
  return Math.min(999_999_999_999, Math.round(n));
}

/**
 * Formats an input value string cleanly while typing in either IDR (`500.000`) or USD (`31` / `1,250.50`).
 */
export function sanitizeMoneyInputDisplay(raw: string, currency: CurrencyCode = 'IDR'): string {
  if (currency === 'USD') {
    const cleaned = raw.replace(/[^0-9.]/g, '');
    if (!cleaned) return '';
    const dotIdx = cleaned.indexOf('.');
    if (dotIdx === -1) {
      const intVal = Number(cleaned);
      return Number.isFinite(intVal) && intVal > 0 ? intVal.toLocaleString('en-US') : '';
    }
    const intPart = cleaned.slice(0, dotIdx);
    const decPart = cleaned.slice(dotIdx + 1).replace(/\./g, '').slice(0, 2);
    const formattedInt = intPart ? Number(intPart).toLocaleString('en-US') : '0';
    return `${formattedInt}.${decPart}`;
  }
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return '';
  const n = Number(digits);
  if (!Number.isFinite(n) || n <= 0) return '';
  return Math.min(999_999_999_999, Math.round(n))
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

/**
 * Formats a stored IDR integer back into an editable text input value in the active currency.
 */
export function formatInputValueFromIdr(
  amountIdr: number,
  currency: CurrencyCode = 'IDR',
  usdToIdr = DEFAULT_USD_TO_IDR
): string {
  if (!Number.isFinite(amountIdr) || amountIdr <= 0) return '';
  if (currency === 'USD') {
    const usd = idrToUsd(amountIdr, usdToIdr);
    const decimals = usd < 100 ? 2 : 0;
    const rounded = Number(usd.toFixed(decimals));
    return rounded.toLocaleString('en-US', {
      minimumFractionDigits: decimals,
      maximumFractionDigits: decimals,
    });
  }
  return Math.round(amountIdr)
    .toString()
    .replace(/\B(?=(\d{3})+(?!\d))/g, '.');
}

export function getCurrencyUnitLabel(currency: CurrencyCode): string {
  return currency === 'USD' ? 'USD' : 'Rp';
}

export function getFxRateLabel(usdToIdr = DEFAULT_USD_TO_IDR): string {
  const safe = Math.round(usdToIdr || DEFAULT_USD_TO_IDR);
  return `$1 ≈ Rp${safe.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
