import {
  ALL_CASHFLOW_CATEGORIES,
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type CashflowCategory,
  type CashflowInput,
  type CashflowTransaction,
  type CashflowValidationResult,
  type ExpenseCategory,
} from '../types/blog';

const MONTHS_ID_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export const DEFAULT_TOOL_SETTINGS = {
  priceLabel: 'Rp99.000',
  priceAmount: 99000,
  billingLabel: 'Langganan fleksibel · Batalkan kapan saja',
  monthlyPriceAmount: 15000,
  monthlyPriceLabel: 'Rp15.000',
  annualPriceAmount: 99000,
  annualPriceLabel: 'Rp99.000',
  paymentUrl: '',
  paymentNote:
    'Setelah pembayaran dikonfirmasi, akses langganan Buku Keuangan langsung aktif untuk akun Google Anda.',
};

export function getAnnualSavingsPct(monthlyAmount: number, annualAmount: number): number {
  const yearlyMonthly = monthlyAmount * 12;
  if (!Number.isFinite(yearlyMonthly) || yearlyMonthly <= 0 || annualAmount >= yearlyMonthly) {
    return 0;
  }
  return Math.round(((yearlyMonthly - annualAmount) / yearlyMonthly) * 100);
}

export function isAccessExpiryValid(expiresAtIso?: string, nowMs: number = Date.now()): boolean {
  if (!expiresAtIso) return true; // legacy lifetime record
  const ms = Date.parse(expiresAtIso);
  if (!Number.isFinite(ms)) return false;
  return ms > nowMs;
}

export function formatRupiah(amount: number): string {
  const safe = Number.isFinite(amount) ? Math.round(amount) : 0;
  const abs = Math.abs(safe);
  const formatted = abs.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.');
  return safe < 0 ? `-Rp${formatted}` : `Rp${formatted}`;
}

export function parseRupiahInput(raw: string): number {
  const digits = raw.replace(/[^\d]/g, '');
  if (!digits) return 0;
  const n = Number(digits);
  if (!Number.isFinite(n)) return 0;
  return Math.min(999_999_999_999, Math.round(n));
}

export function getCurrentMonthKey(date: Date = new Date()): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

export function shiftMonthKey(monthKey: string, deltaMonths: number): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return getCurrentMonthKey();
  const year = Number(match[1]);
  const monthIdx = Number(match[2]) - 1;
  const shifted = new Date(year, monthIdx + deltaMonths, 1);
  return `${shifted.getFullYear()}-${String(shifted.getMonth() + 1).padStart(2, '0')}`;
}

export function getMonthLabelId(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  if (monthIdx < 0 || monthIdx > 11) return monthKey;
  return `${MONTHS_ID_FULL[monthIdx]} ${year}`;
}

export function isValidPaymentUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > 500) return false;
  return /^https:\/\/[a-zA-Z0-9\-.]+\/.*$/.test(trimmed);
}

export function validateCashflowInput(input: CashflowInput): CashflowValidationResult {
  const errors: Partial<Record<keyof CashflowInput, string>> = {};
  const title = input.title.trim();
  const amount = parseRupiahInput(input.amountInput);
  const date = input.date.trim();
  const notes = (input.notes || '').trim().slice(0, 240);

  if (title.length < 2) {
    errors.title = 'Tulis keterangan minimal 2 karakter.';
  } else if (title.length > 100) {
    errors.title = 'Keterangan maksimal 100 karakter.';
  }

  if (amount <= 0) {
    errors.amountInput = 'Masukkan nominal lebih dari Rp0.';
  } else if (amount > 999_999_999_999) {
    errors.amountInput = 'Nominal terlalu besar.';
  }

  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) {
    errors.date = 'Pilih tanggal yang valid.';
  }

  if (
    input.type === 'income' &&
    !INCOME_CATEGORIES.includes(input.category as (typeof INCOME_CATEGORIES)[number])
  ) {
    errors.category = 'Pilih kategori pemasukan yang sesuai.';
  } else if (
    input.type === 'expense' &&
    !EXPENSE_CATEGORIES.includes(input.category as ExpenseCategory)
  ) {
    errors.category = 'Pilih kategori pengeluaran yang sesuai.';
  } else if (!ALL_CASHFLOW_CATEGORIES.includes(input.category as CashflowCategory)) {
    errors.category = 'Kategori tidak valid.';
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  return {
    valid: true,
    errors: {},
    sanitized: {
      type: input.type,
      category: input.category,
      title,
      amount,
      date,
      monthKey: date.slice(0, 7),
      notes,
    },
  };
}

export function filterTransactionsByMonth(
  transactions: CashflowTransaction[],
  monthKey: string
): CashflowTransaction[] {
  return transactions
    .filter((tx) => tx.monthKey === monthKey)
    .sort((a, b) => b.date.localeCompare(a.date) || b.id.localeCompare(a.id));
}

export interface MonthCashflowSummary {
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  savingsAmount: number;
  savingsRatePct: number;
  byExpenseCategory: Record<ExpenseCategory, number>;
}

export function summarizeMonthCashflow(
  transactions: CashflowTransaction[]
): MonthCashflowSummary {
  const byExpenseCategory: Record<ExpenseCategory, number> = {
    Kebutuhan: 0,
    Keinginan: 0,
    'Tabungan & Investasi': 0,
    Cicilan: 0,
  };

  let totalIncome = 0;
  let totalExpense = 0;

  for (const tx of transactions) {
    if (tx.type === 'income') {
      totalIncome += tx.amount;
    } else {
      totalExpense += tx.amount;
      if (tx.category in byExpenseCategory) {
        byExpenseCategory[tx.category as ExpenseCategory] += tx.amount;
      }
    }
  }

  const netCashflow = totalIncome - totalExpense;
  const savingsAmount = byExpenseCategory['Tabungan & Investasi'];
  const savingsRatePct =
    totalIncome > 0 ? Math.round((savingsAmount / totalIncome) * 100) : 0;

  return {
    totalIncome,
    totalExpense,
    netCashflow,
    savingsAmount,
    savingsRatePct,
    byExpenseCategory,
  };
}

export interface AllocationBucket {
  id: 'needs' | 'wants' | 'savings';
  label: string;
  targetPct: number;
  actualAmount: number;
  actualPct: number;
  targetAmount: number;
  status: 'aman' | 'mendekati' | 'melebihi';
}

export function compute503020Breakdown(
  totalIncome: number,
  byExpenseCategory: Record<ExpenseCategory, number>
): AllocationBucket[] {
  // Needs includes essential living + debt installments (Cicilan)
  const needsActual = byExpenseCategory.Kebutuhan + byExpenseCategory.Cicilan;
  const wantsActual = byExpenseCategory.Keinginan;
  const savingsActual = byExpenseCategory['Tabungan & Investasi'];

  const pct = (val: number) => (totalIncome > 0 ? Math.round((val / totalIncome) * 100) : 0);

  const needsPct = pct(needsActual);
  const wantsPct = pct(wantsActual);
  const savingsPct = pct(savingsActual);

  return [
    {
      id: 'needs',
      label: 'Kebutuhan & Cicilan',
      targetPct: 50,
      actualAmount: needsActual,
      actualPct: needsPct,
      targetAmount: Math.round(totalIncome * 0.5),
      status: needsPct > 55 ? 'melebihi' : needsPct > 48 ? 'mendekati' : 'aman',
    },
    {
      id: 'wants',
      label: 'Keinginan',
      targetPct: 30,
      actualAmount: wantsActual,
      actualPct: wantsPct,
      targetAmount: Math.round(totalIncome * 0.3),
      status: wantsPct > 35 ? 'melebihi' : wantsPct > 28 ? 'mendekati' : 'aman',
    },
    {
      id: 'savings',
      label: 'Tabungan & Investasi',
      targetPct: 20,
      actualAmount: savingsActual,
      actualPct: savingsPct,
      targetAmount: Math.round(totalIncome * 0.2),
      status:
        totalIncome === 0
          ? 'aman'
          : savingsPct >= 20
            ? 'aman'
            : savingsPct >= 12
              ? 'mendekati'
              : 'melebihi',
    },
  ];
}

function escapeCsvCell(value: string): string {
  const safe = /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
  return `"${safe.replace(/"/g, '""')}"`;
}

export function buildCashflowCsv(transactions: CashflowTransaction[]): string {
  const header = ['Tanggal', 'Jenis', 'Kategori', 'Keterangan', 'Nominal (Rp)', 'Catatan'];
  const rows = transactions.map((tx) => [
    escapeCsvCell(tx.date),
    escapeCsvCell(tx.type === 'income' ? 'Pemasukan' : 'Pengeluaran'),
    escapeCsvCell(tx.category),
    escapeCsvCell(tx.title),
    String(tx.amount),
    escapeCsvCell(tx.notes || ''),
  ]);
  return [header.join(','), ...rows.map((r) => r.join(','))].join('\n');
}

const MONTHS_ID_SHORT = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export interface MonthlyTrendPoint {
  monthKey: string;
  label: string;
  income: number;
  expense: number;
  net: number;
}

export function getShortMonthLabelId(monthKey: string): string {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return monthKey;
  const idx = Number(match[2]) - 1;
  if (idx < 0 || idx > 11) return monthKey;
  return `${MONTHS_ID_SHORT[idx]} '${match[1].slice(2)}`;
}

export function computeMonthlyTrend(
  transactions: CashflowTransaction[],
  endMonthKey: string,
  monthsCount = 6
): MonthlyTrendPoint[] {
  const count = Math.max(1, Math.min(12, Math.round(monthsCount)));
  const buckets = new Map<string, { income: number; expense: number }>();

  const keys: string[] = [];
  for (let i = count - 1; i >= 0; i--) {
    const k = shiftMonthKey(endMonthKey, -i);
    keys.push(k);
    buckets.set(k, { income: 0, expense: 0 });
  }

  for (const tx of transactions) {
    const entry = buckets.get(tx.monthKey);
    if (!entry) continue;
    if (tx.type === 'income') {
      entry.income += tx.amount;
    } else {
      entry.expense += tx.amount;
    }
  }

  return keys.map((k) => {
    const e = buckets.get(k) || { income: 0, expense: 0 };
    return {
      monthKey: k,
      label: getShortMonthLabelId(k),
      income: e.income,
      expense: e.expense,
      net: e.income - e.expense,
    };
  });
}
