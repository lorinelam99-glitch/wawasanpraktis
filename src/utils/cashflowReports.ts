import type { CashflowCategory, CashflowTransaction } from '../types/blog';
import { shiftMonthKey, summarizeMonthCashflow, filterTransactionsByMonth } from './cashflowLogic';

const MONTHS_SHORT_ID = [
  'Jan', 'Feb', 'Mar', 'Apr', 'Mei', 'Jun',
  'Jul', 'Agu', 'Sep', 'Okt', 'Nov', 'Des',
];

export interface CategoryShiftItem {
  category: CashflowCategory;
  currentAmount: number;
  previousAmount: number;
  delta: number;
  deltaPct: number | null;
}

export interface MonthComparisonReport {
  currentMonthKey: string;
  previousMonthKey: string;
  currentIncome: number;
  previousIncome: number;
  incomeDelta: number;
  incomeDeltaPct: number | null;
  currentExpense: number;
  previousExpense: number;
  expenseDelta: number;
  expenseDeltaPct: number | null;
  currentNet: number;
  previousNet: number;
  netDelta: number;
  currentSavingsRatePct: number;
  previousSavingsRatePct: number;
  savingsRateDeltaPct: number;
  currentTxCount: number;
  previousTxCount: number;
  topCategoryShifts: CategoryShiftItem[];
}

export interface AnnualMonthRow {
  monthKey: string;
  monthIndex: number; // 0..11
  labelShort: string;
  income: number;
  expense: number;
  netCashflow: number;
  savingsRatePct: number;
  txCount: number;
}

export interface AnnualCategoryTotal {
  category: CashflowCategory;
  amount: number;
  sharePct: number;
}

export interface AnnualSummaryReport {
  year: number;
  months: AnnualMonthRow[];
  activeMonthsCount: number;
  totalIncome: number;
  totalExpense: number;
  totalNet: number;
  averageIncomePerActiveMonth: number;
  averageExpensePerActiveMonth: number;
  averageSavingsRatePct: number;
  bestMonth: AnnualMonthRow | null;
  highestExpenseMonth: AnnualMonthRow | null;
  topExpenseCategories: AnnualCategoryTotal[];
  totalTxCount: number;
}

function computeDeltaPct(current: number, previous: number): number | null {
  if (previous <= 0) return null;
  return Math.round(((current - previous) / previous) * 100);
}

export function computeMonthComparison(
  transactions: CashflowTransaction[],
  currentMonthKey: string
): MonthComparisonReport {
  const previousMonthKey = shiftMonthKey(currentMonthKey, -1);
  const currentTxs = filterTransactionsByMonth(transactions, currentMonthKey);
  const previousTxs = filterTransactionsByMonth(transactions, previousMonthKey);

  const cur = summarizeMonthCashflow(currentTxs);
  const prev = summarizeMonthCashflow(previousTxs);

  const allCats = new Set<CashflowCategory>();
  for (const tx of currentTxs) {
    if (tx.type === 'expense') allCats.add(tx.category);
  }
  for (const tx of previousTxs) {
    if (tx.type === 'expense') allCats.add(tx.category);
  }

  const shifts: CategoryShiftItem[] = Array.from(allCats)
    .map((category) => {
      const currentAmount = currentTxs
        .filter((tx) => tx.type === 'expense' && tx.category === category)
        .reduce((sum, tx) => sum + tx.amount, 0);
      const previousAmount = previousTxs
        .filter((tx) => tx.type === 'expense' && tx.category === category)
        .reduce((sum, tx) => sum + tx.amount, 0);
      const delta = currentAmount - previousAmount;
      return {
        category,
        currentAmount,
        previousAmount,
        delta,
        deltaPct: computeDeltaPct(currentAmount, previousAmount),
      };
    })
    .filter((item) => item.delta !== 0 || item.currentAmount > 0)
    .sort((a, b) => Math.abs(b.delta) - Math.abs(a.delta))
    .slice(0, 4);

  return {
    currentMonthKey,
    previousMonthKey,
    currentIncome: cur.totalIncome,
    previousIncome: prev.totalIncome,
    incomeDelta: cur.totalIncome - prev.totalIncome,
    incomeDeltaPct: computeDeltaPct(cur.totalIncome, prev.totalIncome),
    currentExpense: cur.totalExpense,
    previousExpense: prev.totalExpense,
    expenseDelta: cur.totalExpense - prev.totalExpense,
    expenseDeltaPct: computeDeltaPct(cur.totalExpense, prev.totalExpense),
    currentNet: cur.netCashflow,
    previousNet: prev.netCashflow,
    netDelta: cur.netCashflow - prev.netCashflow,
    currentSavingsRatePct: cur.savingsRatePct,
    previousSavingsRatePct: prev.savingsRatePct,
    savingsRateDeltaPct: cur.savingsRatePct - prev.savingsRatePct,
    currentTxCount: currentTxs.length,
    previousTxCount: previousTxs.length,
    topCategoryShifts: shifts,
  };
}

export function computeAnnualSummary(
  transactions: CashflowTransaction[],
  year: number
): AnnualSummaryReport {
  const yearPrefix = `${year}-`;
  const yearTxs = transactions.filter((tx) => tx.date.startsWith(yearPrefix));

  const months: AnnualMonthRow[] = Array.from({ length: 12 }, (_, idx) => {
    const monthKey = `${year}-${String(idx + 1).padStart(2, '0')}`;
    const mTxs = filterTransactionsByMonth(yearTxs, monthKey);
    const sum = summarizeMonthCashflow(mTxs);
    return {
      monthKey,
      monthIndex: idx,
      labelShort: MONTHS_SHORT_ID[idx],
      income: sum.totalIncome,
      expense: sum.totalExpense,
      netCashflow: sum.netCashflow,
      savingsRatePct: sum.savingsRatePct,
      txCount: mTxs.length,
    };
  });

  const activeMonths = months.filter((m) => m.txCount > 0);
  const activeMonthsCount = activeMonths.length;

  const totalIncome = months.reduce((s, m) => s + m.income, 0);
  const totalExpense = months.reduce((s, m) => s + m.expense, 0);
  const totalNet = totalIncome - totalExpense;

  const divisor = activeMonthsCount || 1;
  const averageIncomePerActiveMonth = activeMonthsCount > 0 ? Math.round(totalIncome / divisor) : 0;
  const averageExpensePerActiveMonth = activeMonthsCount > 0 ? Math.round(totalExpense / divisor) : 0;
  const averageSavingsRatePct =
    totalIncome > 0 ? Math.round((totalNet / totalIncome) * 100) : 0;

  const bestMonth =
    activeMonths.length > 0
      ? [...activeMonths].sort((a, b) => b.netCashflow - a.netCashflow)[0]
      : null;

  const expenseMonths = activeMonths.filter((m) => m.expense > 0);
  const highestExpenseMonth =
    expenseMonths.length > 0
      ? [...expenseMonths].sort((a, b) => b.expense - a.expense)[0]
      : null;

  const categoryMap = new Map<CashflowCategory, number>();
  for (const tx of yearTxs) {
    if (tx.type !== 'expense') continue;
    categoryMap.set(tx.category, (categoryMap.get(tx.category) ?? 0) + tx.amount);
  }

  const topExpenseCategories: AnnualCategoryTotal[] = Array.from(categoryMap.entries())
    .map(([category, amount]) => ({
      category,
      amount,
      sharePct: totalExpense > 0 ? Math.round((amount / totalExpense) * 100) : 0,
    }))
    .sort((a, b) => b.amount - a.amount);

  return {
    year,
    months,
    activeMonthsCount,
    totalIncome,
    totalExpense,
    totalNet,
    averageIncomePerActiveMonth,
    averageExpensePerActiveMonth,
    averageSavingsRatePct,
    bestMonth,
    highestExpenseMonth,
    topExpenseCategories,
    totalTxCount: yearTxs.length,
  };
}

export function getAvailableYears(
  transactions: Pick<CashflowTransaction, 'date'>[],
  fallbackYear: number = new Date().getFullYear()
): number[] {
  const years = new Set<number>([fallbackYear]);
  for (const tx of transactions) {
    const m = /^(\d{4})-/.exec(tx.date);
    if (m) {
      const y = Number(m[1]);
      if (y >= 1990 && y <= 2100) years.add(y);
    }
  }
  return Array.from(years).sort((a, b) => b - a);
}
