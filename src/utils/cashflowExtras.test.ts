import test from 'node:test';
import assert from 'node:assert/strict';
import {
  DEFAULT_WALLETS,
  clampDueDay,
  computeBillMonthStatus,
  computeGoalProgress,
  computeWalletBalances,
  filterLedgerTransactions,
  summarizeMonthlyBills,
} from './cashflowExtras.ts';
import type { CashflowTransaction } from '../types/blog.ts';

test('computeWalletBalances aggregates income, expense, and initial balances', () => {
  const wallets = [
    { id: 'w1', name: 'Bank BCA', kind: 'bank' as const, initialBalance: 1_000_000 },
    { id: 'w2', name: 'GoPay', kind: 'ewallet' as const, initialBalance: 200_000 },
  ];
  const txs: CashflowTransaction[] = [
    {
      id: 't1',
      userId: 'u1',
      type: 'income',
      category: 'Gaji',
      title: 'Gaji',
      amount: 5_000_000,
      date: '2026-12-01',
      monthKey: '2026-12',
    },
    {
      id: 't2',
      userId: 'u1',
      type: 'expense',
      category: 'Kebutuhan',
      title: 'Makan',
      amount: 50_000,
      date: '2026-12-02',
      monthKey: '2026-12',
    },
    {
      id: 't3',
      userId: 'u1',
      type: 'expense',
      category: 'Kebutuhan',
      title: 'Listrik',
      amount: 300_000,
      date: '2026-12-03',
      monthKey: '2026-12',
    },
  ];
  const map = { t1: 'w1', t2: 'w2' }; // t3 falls back to first wallet (w1)
  const result = computeWalletBalances(wallets, txs, map);

  assert.equal(result.items[0].currentBalance, 5_700_000);
  assert.equal(result.items[0].txCount, 2);
  assert.equal(result.items[1].currentBalance, 150_000);
  assert.equal(result.items[1].txCount, 1);
  assert.equal(result.totalBalance, 5_850_000);
});

test('computeWalletBalances falls back to DEFAULT_WALLETS when list is empty', () => {
  const result = computeWalletBalances([], [], {});
  assert.equal(result.items.length, DEFAULT_WALLETS.length);
  assert.equal(result.totalBalance, 0);
});

test('computeGoalProgress computes pct, remaining, and monthsToTarget', () => {
  const progress = computeGoalProgress({
    id: 'g1',
    title: 'Dana Darurat',
    targetAmount: 30_000_000,
    currentAmount: 10_000_000,
    monthlyTarget: 2_000_000,
  });
  assert.equal(progress.pct, 33);
  assert.equal(progress.remaining, 20_000_000);
  assert.equal(progress.reached, false);
  assert.equal(progress.monthsToTarget, 10);
});

test('computeGoalProgress handles reached and zero target safely', () => {
  const done = computeGoalProgress({
    id: 'g2',
    title: 'Kurikulum Anak',
    targetAmount: 5_000_000,
    currentAmount: 6_000_000,
    monthlyTarget: 500_000,
  });
  assert.equal(done.pct, 100);
  assert.equal(done.remaining, 0);
  assert.equal(done.reached, true);
  assert.equal(done.monthsToTarget, 0);

  const empty = computeGoalProgress({
    id: 'g3',
    title: 'Belum diatur',
    targetAmount: 0,
    currentAmount: 100_000,
    monthlyTarget: 0,
  });
  assert.equal(empty.pct, 0);
  assert.equal(empty.monthsToTarget, null);
});

test('clampDueDay handles short months and leap years accurately', () => {
  assert.equal(clampDueDay(31, '2026-02'), 28);
  assert.equal(clampDueDay(31, '2024-02'), 29);
  assert.equal(clampDueDay(31, '2026-04'), 30);
  assert.equal(clampDueDay(0, '2026-12'), 1);
  assert.equal(clampDueDay(15, '2026-12'), 15);
});

test('computeBillMonthStatus calculates overdue, due_soon, and installment balance', () => {
  const status = computeBillMonthStatus(
    {
      id: 'b1',
      title: 'Cicilan Motor',
      kind: 'cicilan',
      amount: 1_000_000,
      dueDay: 10,
      paidMonths: { '2026-10': true, '2026-11': true },
      totalInstallments: 12,
      paidBefore: 3,
    },
    '2026-12',
    '2026-12-15'
  );
  assert.equal(status.status, 'overdue');
  assert.equal(status.daysUntilDue, -5);
  assert.equal(status.installmentsDone, 5);
  assert.equal(status.installmentsTotal, 12);
  assert.equal(status.remainingBalance, 7_000_000);
  assert.equal(status.isFinished, false);
});

test('summarizeMonthlyBills totals paid vs remaining and sorts by urgency', () => {
  const summary = summarizeMonthlyBills(
    [
      { id: 'u', title: 'Listrik', kind: 'tagihan', amount: 400_000, dueDay: 28, paidMonths: {} },
      { id: 'p', title: 'Internet', kind: 'tagihan', amount: 300_000, dueDay: 5, paidMonths: { '2026-12': true } },
      { id: 's', title: 'BPJS', kind: 'tagihan', amount: 200_000, dueDay: 18, paidMonths: {} },
      { id: 'o', title: 'KPR', kind: 'cicilan', amount: 3_100_000, dueDay: 10, paidMonths: {}, totalInstallments: 60 },
    ],
    '2026-12',
    '2026-12-15'
  );
  assert.equal(summary.totalDue, 4_000_000);
  assert.equal(summary.totalPaid, 300_000);
  assert.equal(summary.totalRemaining, 3_700_000);
  assert.equal(summary.paidPct, 8);
  assert.equal(summary.unpaidCount, 3);
  assert.equal(summary.overdueCount, 1);
  assert.equal(summary.dueSoonCount, 1);
  assert.deepEqual(
    summary.items.map((i) => i.bill.id),
    ['o', 's', 'u', 'p']
  );
});

test('computeWalletBalances applies internal transfers without changing income/expense or totalBalance', () => {
  const wallets = [
    { id: 'w1', name: 'Bank Gaji', kind: 'bank' as const, initialBalance: 5_000_000 },
    { id: 'w2', name: 'E-Wallet', kind: 'ewallet' as const, initialBalance: 100_000 },
  ];
  const transfers = [
    { id: 'tr1', fromWalletId: 'w1', toWalletId: 'w2', amount: 750_000, date: '2026-12-05', notes: 'Top up' },
    { id: 'tr2', fromWalletId: 'w1', toWalletId: 'w1', amount: 500_000, date: '2026-12-06' }, // ignored self-transfer
    { id: 'tr3', fromWalletId: 'w1', toWalletId: 'w2', amount: -100, date: '2026-12-07' }, // ignored negative
  ];
  const result = computeWalletBalances(wallets, [], {}, transfers);
  assert.equal(result.items[0].currentBalance, 4_250_000);
  assert.equal(result.items[1].currentBalance, 850_000);
  assert.equal(result.items[0].expenseTotal, 0);
  assert.equal(result.items[1].incomeTotal, 0);
  assert.equal(result.totalBalance, 5_100_000);
});

test('filterLedgerTransactions filters by type, category, wallet, and search query', () => {
  const txs: CashflowTransaction[] = [
    {
      id: 't1',
      userId: 'u1',
      type: 'income',
      category: 'Gaji',
      title: 'Gaji Bulanan',
      amount: 10_000_000,
      date: '2026-12-01',
      monthKey: '2026-12',
    },
    {
      id: 't2',
      userId: 'u1',
      type: 'expense',
      category: 'Kebutuhan',
      title: 'Belanja Dapur',
      amount: 450_000,
      date: '2026-12-03',
      monthKey: '2026-12',
      notes: 'Sayur dan beras di pasar',
    },
    {
      id: 't3',
      userId: 'u1',
      type: 'expense',
      category: 'Keinginan',
      title: 'Kopi Akhir Pekan',
      amount: 95_000,
      date: '2026-12-06',
      monthKey: '2026-12',
    },
  ];
  const opts = {
    type: 'all' as const,
    category: 'all',
    walletId: 'all',
    query: '',
    txWalletMap: { t1: 'bank', t2: 'ewallet', t3: 'ewallet' },
    fallbackWalletId: 'bank',
    walletNames: { bank: 'Bank BCA', ewallet: 'GoPay' },
  };
  assert.equal(filterLedgerTransactions(txs, { ...opts, walletId: 'ewallet' }).length, 2);
  assert.equal(filterLedgerTransactions(txs, { ...opts, category: 'Kebutuhan' }).length, 1);
  assert.equal(filterLedgerTransactions(txs, { ...opts, query: 'beras' })[0]?.id, 't2');
  assert.equal(
    filterLedgerTransactions(txs, { ...opts, type: 'expense', walletId: 'ewallet', query: 'kopi' })[0]?.id,
    't3'
  );
  assert.equal(filterLedgerTransactions(txs, { ...opts, query: 'gopay' }).length, 2);
});
