import crypto from 'node:crypto';

export type CashflowAnalysisLang = 'id' | 'en';
export type CashflowAnalysisCurrency = 'IDR' | 'USD';

export interface CashflowAnalysisTxSummary {
  title: string;
  category: string;
  type: 'income' | 'expense';
  amountIdr: number;
}

export interface ValidatedCashflowAnalysisRequest {
  monthKey: string;
  monthLabel: string;
  lang: CashflowAnalysisLang;
  currency: CashflowAnalysisCurrency;
  usdToIdr: number;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  savingsRatePct: number;
  prevMonthExpense: number;
  byExpenseCategory: Record<string, number>;
  budgets: Record<string, number>;
  topTransactions: CashflowAnalysisTxSummary[];
  goalsCount: number;
  unpaidBillsCount: number;
}

export interface CashflowAiAnalysis {
  healthScore: number;
  grade: string;
  headline: string;
  insights: string[];
  savingsTips: string[];
  topOpportunity: string;
}

function clampAmount(val: unknown): number {
  if (typeof val !== 'number' || !Number.isFinite(val)) return 0;
  return Math.max(-999_999_999_999, Math.min(999_999_999_999, Math.round(val)));
}

function sanitizeCategoryMap(raw: unknown): Record<string, number> {
  if (!raw || typeof raw !== 'object') return {};
  const out: Record<string, number> = {};
  const entries = Object.entries(raw as Record<string, unknown>).slice(0, 16);
  for (const [key, val] of entries) {
    const cleanKey = key.trim().slice(0, 48);
    if (!cleanKey) continue;
    const num = clampAmount(val);
    if (num > 0) out[cleanKey] = num;
  }
  return out;
}

export function validateCashflowAnalysisRequest(
  body: unknown
):
  | { ok: true; data: ValidatedCashflowAnalysisRequest }
  | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Invalid analysis request.' };
  }
  const rec = body as Record<string, unknown>;
  const lang: CashflowAnalysisLang = rec.lang === 'en' ? 'en' : 'id';
  const currency: CashflowAnalysisCurrency = rec.currency === 'USD' ? 'USD' : 'IDR';
  const monthKey =
    typeof rec.monthKey === 'string' && /^\d{4}-\d{2}$/.test(rec.monthKey.trim())
      ? rec.monthKey.trim()
      : '';
  if (!monthKey) {
    return {
      ok: false,
      error: lang === 'en' ? 'Valid month key is required.' : 'Periode bulan belum valid.',
    };
  }

  const monthLabel =
    typeof rec.monthLabel === 'string' && rec.monthLabel.trim()
      ? rec.monthLabel.trim().slice(0, 40)
      : monthKey;
  const rawRate = typeof rec.usdToIdr === 'number' && Number.isFinite(rec.usdToIdr) ? rec.usdToIdr : 16200;
  const usdToIdr = Math.max(10000, Math.min(30000, Math.round(rawRate)));

  const totalIncome = Math.max(0, clampAmount(rec.totalIncome));
  const totalExpense = Math.max(0, clampAmount(rec.totalExpense));
  const netCashflow = clampAmount(
    typeof rec.netCashflow === 'number' ? rec.netCashflow : totalIncome - totalExpense
  );
  const savingsRatePct =
    typeof rec.savingsRatePct === 'number' && Number.isFinite(rec.savingsRatePct)
      ? Math.max(-500, Math.min(100, Math.round(rec.savingsRatePct)))
      : totalIncome > 0
        ? Math.round(((totalIncome - totalExpense) / totalIncome) * 100)
        : 0;
  const prevMonthExpense = Math.max(0, clampAmount(rec.prevMonthExpense));

  const byExpenseCategory = sanitizeCategoryMap(rec.byExpenseCategory);
  const budgets = sanitizeCategoryMap(rec.budgets);

  const rawTxs = Array.isArray(rec.topTransactions) ? rec.topTransactions : [];
  const topTransactions: CashflowAnalysisTxSummary[] = [];
  for (const item of rawTxs.slice(0, 12)) {
    if (!item || typeof item !== 'object') continue;
    const t = item as Record<string, unknown>;
    const title = typeof t.title === 'string' ? t.title.trim().slice(0, 80) : '';
    const category = typeof t.category === 'string' ? t.category.trim().slice(0, 48) : '';
    const type = t.type === 'income' ? 'income' : 'expense';
    const amountIdr = Math.max(0, clampAmount(t.amountIdr));
    if (title && amountIdr > 0) {
      topTransactions.push({ title, category, type, amountIdr });
    }
  }

  const goalsCount =
    typeof rec.goalsCount === 'number' && Number.isFinite(rec.goalsCount)
      ? Math.max(0, Math.min(100, Math.round(rec.goalsCount)))
      : 0;
  const unpaidBillsCount =
    typeof rec.unpaidBillsCount === 'number' && Number.isFinite(rec.unpaidBillsCount)
      ? Math.max(0, Math.min(100, Math.round(rec.unpaidBillsCount)))
      : 0;

  if (totalIncome === 0 && totalExpense === 0 && topTransactions.length === 0) {
    return {
      ok: false,
      error:
        lang === 'en'
          ? 'Add at least one transaction in this month before running AI analysis.'
          : 'Catat minimal satu transaksi di bulan ini sebelum menjalankan analisis AI.',
    };
  }

  return {
    ok: true,
    data: {
      monthKey,
      monthLabel,
      lang,
      currency,
      usdToIdr,
      totalIncome,
      totalExpense,
      netCashflow,
      savingsRatePct,
      prevMonthExpense,
      byExpenseCategory,
      budgets,
      topTransactions,
      goalsCount,
      unpaidBillsCount,
    },
  };
}

export function buildCashflowAnalysisCacheKey(data: ValidatedCashflowAnalysisRequest): string {
  const payload = JSON.stringify({
    monthKey: data.monthKey,
    lang: data.lang,
    currency: data.currency,
    usdToIdr: data.usdToIdr,
    totalIncome: data.totalIncome,
    totalExpense: data.totalExpense,
    prevMonthExpense: data.prevMonthExpense,
    byExpenseCategory: data.byExpenseCategory,
    budgets: data.budgets,
    topTransactions: data.topTransactions.map((t) => `${t.type}:${t.category}:${t.amountIdr}`),
    goalsCount: data.goalsCount,
    unpaidBillsCount: data.unpaidBillsCount,
  });
  return crypto.createHash('sha256').update(payload).digest('hex');
}

export function parseCashflowAnalysisOutput(raw: string): CashflowAiAnalysis | null {
  const cleaned = raw
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/, '')
    .trim();
  if (!cleaned) return null;

  try {
    const parsed = JSON.parse(cleaned) as Record<string, unknown>;
    const rawScore = Number(parsed.healthScore);
    const healthScore = Number.isFinite(rawScore)
      ? Math.max(0, Math.min(100, Math.round(rawScore)))
      : 0;
    const grade = typeof parsed.grade === 'string' ? parsed.grade.trim().slice(0, 40) : '';
    const headline = typeof parsed.headline === 'string' ? parsed.headline.trim().slice(0, 220) : '';
    const topOpportunity =
      typeof parsed.topOpportunity === 'string'
        ? parsed.topOpportunity.trim().slice(0, 260)
        : '';

    const insights = Array.isArray(parsed.insights)
      ? parsed.insights
          .filter((x): x is string => typeof x === 'string')
          .map((s) => s.trim().slice(0, 260))
          .filter(Boolean)
          .slice(0, 4)
      : [];

    const savingsTips = Array.isArray(parsed.savingsTips)
      ? parsed.savingsTips
          .filter((x): x is string => typeof x === 'string')
          .map((s) => s.trim().slice(0, 260))
          .filter(Boolean)
          .slice(0, 4)
      : [];

    if (!grade || !headline || insights.length === 0 || savingsTips.length === 0 || !topOpportunity) {
      return null;
    }

    return {
      healthScore,
      grade,
      headline,
      insights,
      savingsTips,
      topOpportunity,
    };
  } catch {
    return null;
  }
}

export function formatAmountForPrompt(
  amountIdr: number,
  currency: CashflowAnalysisCurrency,
  usdToIdr: number
): string {
  if (currency === 'USD') {
    const usd = amountIdr / Math.max(10000, usdToIdr);
    return `$${Math.round(usd).toLocaleString('en-US')}`;
  }
  return `Rp${Math.round(amountIdr).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.')}`;
}
