import type { CashflowTransaction } from '../types/blog';

export type WalletKind = 'bank' | 'ewallet' | 'tunai' | 'tabungan';

export interface CashflowWallet {
  id: string;
  name: string;
  kind: WalletKind;
  initialBalance: number;
}

export interface WalletTransfer {
  id: string;
  fromWalletId: string;
  toWalletId: string;
  amount: number;
  date: string; // YYYY-MM-DD
  notes?: string;
}

export const DEFAULT_TRANSFERS: WalletTransfer[] = [];

export interface WalletBalanceSummary extends CashflowWallet {
  incomeTotal: number;
  expenseTotal: number;
  currentBalance: number;
  txCount: number;
}

export interface SavingsGoal {
  id: string;
  title: string;
  targetAmount: number;
  currentAmount: number;
  monthlyTarget: number;
  isEmergencyFund?: boolean;
}

export interface GoalProgress {
  pct: number;
  remaining: number;
  reached: boolean;
  monthsToTarget: number | null;
}

export const WALLET_KIND_LABELS: Record<WalletKind, string> = {
  bank: 'Bank',
  ewallet: 'E-Wallet',
  tunai: 'Tunai',
  tabungan: 'Tabungan',
};

export const DEFAULT_WALLETS: CashflowWallet[] = [
  { id: 'bank-utama', name: 'Bank Utama', kind: 'bank', initialBalance: 0 },
  { id: 'ewallet', name: 'E-Wallet', kind: 'ewallet', initialBalance: 0 },
  { id: 'tunai', name: 'Tunai', kind: 'tunai', initialBalance: 0 },
];

export const DEFAULT_GOALS: SavingsGoal[] = [
  {
    id: 'dana-darurat',
    title: 'Dana Darurat Keluarga',
    targetAmount: 30_000_000,
    currentAmount: 0,
    monthlyTarget: 1_500_000,
    isEmergencyFund: true,
  },
];

export function computeWalletBalances(
  wallets: CashflowWallet[],
  transactions: CashflowTransaction[],
  txWalletMap: Record<string, string>,
  transfers: WalletTransfer[] = []
): { items: WalletBalanceSummary[]; totalBalance: number } {
  const safeWallets = wallets.length > 0 ? wallets : DEFAULT_WALLETS;
  const fallbackWalletId = safeWallets[0].id;
  const buckets = new Map<string, WalletBalanceSummary>();

  for (const w of safeWallets) {
    buckets.set(w.id, {
      ...w,
      incomeTotal: 0,
      expenseTotal: 0,
      currentBalance: Math.round(w.initialBalance || 0),
      txCount: 0,
    });
  }

  for (const tx of transactions) {
    const mappedId = txWalletMap[tx.id];
    const target = buckets.get(mappedId) || buckets.get(fallbackWalletId);
    if (!target) continue;
    const amt = Math.round(tx.amount || 0);
    if (tx.type === 'income') {
      target.incomeTotal += amt;
      target.currentBalance += amt;
    } else {
      target.expenseTotal += amt;
      target.currentBalance -= amt;
    }
    target.txCount += 1;
  }

  // Internal transfers move balances without affecting income/expense totals
  for (const tr of transfers) {
    const amt = Math.round(tr.amount || 0);
    if (amt <= 0 || tr.fromWalletId === tr.toWalletId) continue;
    const from = buckets.get(tr.fromWalletId);
    const to = buckets.get(tr.toWalletId);
    if (!from || !to) continue;
    from.currentBalance -= amt;
    to.currentBalance += amt;
  }

  const items = Array.from(buckets.values());
  const totalBalance = items.reduce((acc, item) => acc + item.currentBalance, 0);
  return { items, totalBalance };
}

export interface LedgerFilterOptions {
  type: 'all' | 'income' | 'expense';
  category: 'all' | string;
  walletId: 'all' | string;
  query: string;
  txWalletMap: Record<string, string>;
  fallbackWalletId: string;
  walletNames?: Record<string, string>;
}

export function filterLedgerTransactions(
  transactions: CashflowTransaction[],
  opts: LedgerFilterOptions
): CashflowTransaction[] {
  const q = opts.query.trim().toLowerCase();
  return transactions.filter((tx) => {
    if (opts.type !== 'all' && tx.type !== opts.type) return false;
    if (opts.category !== 'all' && tx.category !== opts.category) return false;
    const resolvedWalletId =
      opts.txWalletMap[tx.id] && opts.walletNames?.[opts.txWalletMap[tx.id]]
        ? opts.txWalletMap[tx.id]
        : opts.txWalletMap[tx.id] || opts.fallbackWalletId;
    if (opts.walletId !== 'all' && resolvedWalletId !== opts.walletId) return false;
    if (q) {
      const walletName = opts.walletNames?.[resolvedWalletId] || '';
      const haystack = `${tx.title} ${tx.notes || ''} ${tx.category} ${walletName}`.toLowerCase();
      if (!haystack.includes(q)) return false;
    }
    return true;
  });
}

export function computeGoalProgress(goal: SavingsGoal): GoalProgress {
  const target = Math.max(0, Math.round(goal.targetAmount || 0));
  const current = Math.max(0, Math.round(goal.currentAmount || 0));
  const monthly = Math.max(0, Math.round(goal.monthlyTarget || 0));

  if (target <= 0) {
    return { pct: 0, remaining: 0, reached: false, monthsToTarget: null };
  }

  const remaining = Math.max(0, target - current);
  const reached = current >= target;
  const pct = Math.min(100, Math.round((current / target) * 100));
  const monthsToTarget =
    reached ? 0 : monthly > 0 ? Math.ceil(remaining / monthly) : null;

  return { pct, remaining, reached, monthsToTarget };
}

export type BillKind = 'tagihan' | 'cicilan';

export interface RecurringBill {
  id: string;
  title: string;
  kind: BillKind;
  amount: number;
  dueDay: number; // 1..31
  paidMonths: Record<string, boolean>; // key: YYYY-MM
  totalInstallments?: number; // optional tenor for cicilan (months)
  paidBefore?: number; // installments already paid before tracking started
}

export type BillDueStatus = 'paid' | 'overdue' | 'due_soon' | 'upcoming';

export interface BillMonthStatus {
  bill: RecurringBill;
  isPaid: boolean;
  dueDayClamped: number;
  dueDateIso: string;
  daysUntilDue: number | null; // null if comparing outside current month
  status: BillDueStatus;
  installmentsDone: number;
  installmentsTotal: number;
  remainingBalance: number;
  isFinished: boolean;
}

export interface MonthlyBillsSummary {
  totalDue: number;
  totalPaid: number;
  totalRemaining: number;
  paidPct: number;
  unpaidCount: number;
  overdueCount: number;
  dueSoonCount: number;
  items: BillMonthStatus[];
}

export const BILL_KIND_LABELS: Record<BillKind, string> = {
  tagihan: 'Tagihan Rutin',
  cicilan: 'Cicilan',
};

export const BILL_PRESETS: Array<{ title: string; kind: BillKind; dueDay: number }> = [
  { title: 'Listrik (PLN)', kind: 'tagihan', dueDay: 20 },
  { title: 'Internet Rumah', kind: 'tagihan', dueDay: 15 },
  { title: 'BPJS Kesehatan', kind: 'tagihan', dueDay: 10 },
  { title: 'Cicilan Rumah (KPR)', kind: 'cicilan', dueDay: 5 },
  { title: 'Cicilan Kendaraan', kind: 'cicilan', dueDay: 25 },
];

export const DEFAULT_BILLS: RecurringBill[] = [];

export function getDaysInMonth(monthKey: string): number {
  const match = /^(\d{4})-(\d{2})$/.exec(monthKey);
  if (!match) return 30;
  const year = Number(match[1]);
  const month = Number(match[2]);
  if (!Number.isFinite(year) || !Number.isFinite(month) || month < 1 || month > 12) return 30;
  return new Date(Date.UTC(year, month, 0)).getUTCDate();
}

export function clampDueDay(dueDay: number, monthKey: string): number {
  const maxDay = getDaysInMonth(monthKey);
  const rounded = Math.round(Number(dueDay) || 1);
  return Math.max(1, Math.min(maxDay, rounded));
}

export function computeBillMonthStatus(
  bill: RecurringBill,
  monthKey: string,
  todayIso?: string
): BillMonthStatus {
  const safeAmount = Math.max(0, Math.round(bill.amount || 0));
  const dueDayClamped = clampDueDay(bill.dueDay, monthKey);
  const dueDateIso = `${monthKey}-${String(dueDayClamped).padStart(2, '0')}`;
  const isPaid = Boolean(bill.paidMonths && bill.paidMonths[monthKey]);

  const paidMonthsCount = Object.values(bill.paidMonths || {}).filter(Boolean).length;
  const paidBefore = Math.max(0, Math.round(bill.paidBefore || 0));
  const installmentsTotal =
    bill.kind === 'cicilan' && (bill.totalInstallments || 0) > 0
      ? Math.round(bill.totalInstallments || 0)
      : 0;
  const rawDone = paidBefore + paidMonthsCount;
  const installmentsDone =
    installmentsTotal > 0 ? Math.min(installmentsTotal, rawDone) : rawDone;
  const isFinished = installmentsTotal > 0 && installmentsDone >= installmentsTotal;
  const remainingBalance =
    installmentsTotal > 0
      ? Math.max(0, (installmentsTotal - installmentsDone) * safeAmount)
      : 0;

  let daysUntilDue: number | null = null;
  let status: BillDueStatus = isPaid ? 'paid' : 'upcoming';

  if (todayIso && /^\d{4}-\d{2}-\d{2}$/.test(todayIso)) {
    const dueMs = Date.parse(`${dueDateIso}T00:00:00Z`);
    const todayMs = Date.parse(`${todayIso}T00:00:00Z`);
    if (Number.isFinite(dueMs) && Number.isFinite(todayMs)) {
      daysUntilDue = Math.round((dueMs - todayMs) / 86_400_000);
      if (!isPaid) {
        if (daysUntilDue < 0) status = 'overdue';
        else if (daysUntilDue <= 5) status = 'due_soon';
        else status = 'upcoming';
      }
    }
  }

  return {
    bill,
    isPaid,
    dueDayClamped,
    dueDateIso,
    daysUntilDue,
    status,
    installmentsDone,
    installmentsTotal,
    remainingBalance,
    isFinished,
  };
}

const STATUS_SORT_WEIGHT: Record<BillDueStatus, number> = {
  overdue: 0,
  due_soon: 1,
  upcoming: 2,
  paid: 3,
};

export function summarizeMonthlyBills(
  bills: RecurringBill[],
  monthKey: string,
  todayIso?: string
): MonthlyBillsSummary {
  const items = bills
    .map((bill) => computeBillMonthStatus(bill, monthKey, todayIso))
    .sort((a, b) => {
      const diff = STATUS_SORT_WEIGHT[a.status] - STATUS_SORT_WEIGHT[b.status];
      if (diff !== 0) return diff;
      if (a.dueDayClamped !== b.dueDayClamped) return a.dueDayClamped - b.dueDayClamped;
      return a.bill.title.localeCompare(b.bill.title, 'id');
    });

  let totalDue = 0;
  let totalPaid = 0;
  let unpaidCount = 0;
  let overdueCount = 0;
  let dueSoonCount = 0;

  for (const item of items) {
    const amt = Math.max(0, Math.round(item.bill.amount || 0));
    totalDue += amt;
    if (item.isPaid) {
      totalPaid += amt;
    } else {
      unpaidCount += 1;
      if (item.status === 'overdue') overdueCount += 1;
      if (item.status === 'due_soon') dueSoonCount += 1;
    }
  }

  const totalRemaining = Math.max(0, totalDue - totalPaid);
  const paidPct = totalDue > 0 ? Math.min(100, Math.round((totalPaid / totalDue) * 100)) : 0;

  return {
    totalDue,
    totalPaid,
    totalRemaining,
    paidPct,
    unpaidCount,
    overdueCount,
    dueSoonCount,
    items,
  };
}

