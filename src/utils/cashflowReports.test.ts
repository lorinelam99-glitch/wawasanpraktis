import assert from 'node:assert/strict';
import { describe, it } from 'node:test';
import type { CashflowTransaction } from '../types/blog';
import {
  computeAnnualSummary,
  computeMonthComparison,
  getAvailableYears,
} from './cashflowReports';

function makeTx(partial: Partial<CashflowTransaction> & { id: string; date: string; amount: number }): CashflowTransaction {
  return {
    userId: 'u1',
    type: 'expense',
    category: 'Kebutuhan',
    title: 'Transaksi Uji',
    notes: '',
    monthKey: partial.date.slice(0, 7),
    ...partial,
  };
}

describe('cashflowReports', () => {
  it('compares month-over-month across year boundary', () => {
    const txs: CashflowTransaction[] = [
      makeTx({ id: '1', date: '2025-12-01', type: 'income', category: 'Gaji', amount: 10000000 }),
      makeTx({ id: '2', date: '2025-12-10', type: 'expense', category: 'Kebutuhan', amount: 4000000 }),
      makeTx({ id: '3', date: '2025-12-15', type: 'expense', category: 'Keinginan', amount: 1000000 }),
      makeTx({ id: '4', date: '2026-01-01', type: 'income', category: 'Gaji', amount: 12000000 }),
      makeTx({ id: '5', date: '2026-01-05', type: 'expense', category: 'Kebutuhan', amount: 5000000 }),
      makeTx({ id: '6', date: '2026-01-12', type: 'expense', category: 'Cicilan', amount: 2000000 }),
    ];

    const report = computeMonthComparison(txs, '2026-01');
    assert.equal(report.previousMonthKey, '2025-12');
    assert.equal(report.incomeDelta, 2000000);
    assert.equal(report.incomeDeltaPct, 20);
    assert.equal(report.expenseDelta, 2000000);
    assert.equal(report.expenseDeltaPct, 40);
    assert.equal(report.currentNet, 5000000);
    assert.equal(report.previousNet, 5000000);
    assert.equal(report.netDelta, 0);
    assert.equal(report.topCategoryShifts[0].category, 'Cicilan');
    assert.equal(report.topCategoryShifts[0].deltaPct, null); // previous was 0
  });

  it('handles zero-baseline months cleanly', () => {
    const report = computeMonthComparison([], '2026-03');
    assert.equal(report.incomeDeltaPct, null);
    assert.equal(report.expenseDeltaPct, null);
    assert.equal(report.currentNet, 0);
    assert.equal(report.topCategoryShifts.length, 0);
  });

  it('computes annual summary totals, active averages, best/highest month, and categories', () => {
    const txs: CashflowTransaction[] = [
      makeTx({ id: '1', date: '2026-01-02', type: 'income', category: 'Gaji', amount: 10000000 }),
      makeTx({ id: '2', date: '2026-01-10', type: 'expense', category: 'Kebutuhan', amount: 4000000 }),
      makeTx({ id: '3', date: '2026-02-02', type: 'income', category: 'Gaji', amount: 14000000 }),
      makeTx({ id: '4', date: '2026-02-08', type: 'expense', category: 'Kebutuhan', amount: 3000000 }),
      makeTx({ id: '5', date: '2026-02-20', type: 'expense', category: 'Cicilan', amount: 3000000 }),
      makeTx({ id: '6', date: '2025-11-01', type: 'income', category: 'Gaji', amount: 9000000 }),
    ];

    const summary = computeAnnualSummary(txs, 2026);
    assert.equal(summary.months.length, 12);
    assert.equal(summary.activeMonthsCount, 2);
    assert.equal(summary.totalIncome, 24000000);
    assert.equal(summary.totalExpense, 10000000);
    assert.equal(summary.totalNet, 14000000);
    assert.equal(summary.averageIncomePerActiveMonth, 12000000);
    assert.equal(summary.averageExpensePerActiveMonth, 5000000);
    assert.equal(summary.averageSavingsRatePct, 58);
    assert.equal(summary.bestMonth?.monthKey, '2026-02');
    assert.equal(summary.highestExpenseMonth?.monthKey, '2026-02');
    assert.equal(summary.topExpenseCategories[0].category, 'Kebutuhan');
    assert.equal(summary.topExpenseCategories[0].sharePct, 70);
    assert.equal(summary.topExpenseCategories[1].category, 'Cicilan');
    assert.equal(summary.topExpenseCategories[1].sharePct, 30);

    const years = getAvailableYears(txs, 2026);
    assert.deepEqual(years, [2026, 2025]);
  });
});
