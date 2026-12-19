import test from 'node:test';
import assert from 'node:assert/strict';
import {
  formatRupiah,
  parseRupiahInput,
  shiftMonthKey,
  getMonthLabelId,
  isValidPaymentUrl,
  validateCashflowInput,
  summarizeMonthCashflow,
  compute503020Breakdown,
  buildCashflowCsv,
} from './cashflowLogic';
import type { CashflowTransaction } from '../types/blog';

const sampleTxs: CashflowTransaction[] = [
  {
    id: '1',
    userId: 'u1',
    type: 'income',
    category: 'Gaji',
    title: 'Gaji Bulanan',
    amount: 10_000_000,
    date: '2026-12-01',
    monthKey: '2026-12',
  },
  {
    id: '2',
    userId: 'u1',
    type: 'expense',
    category: 'Kebutuhan',
    title: 'Belanja Dapur',
    amount: 3_000_000,
    date: '2026-12-05',
    monthKey: '2026-12',
  },
  {
    id: '3',
    userId: 'u1',
    type: 'expense',
    category: 'Cicilan',
    title: 'Cicilan Rumah',
    amount: 2_000_000,
    date: '2026-12-06',
    monthKey: '2026-12',
  },
  {
    id: '4',
    userId: 'u1',
    type: 'expense',
    category: 'Keinginan',
    title: 'Makan di Luar',
    amount: 2_500_000,
    date: '2026-12-08',
    monthKey: '2026-12',
  },
  {
    id: '5',
    userId: 'u1',
    type: 'expense',
    category: 'Tabungan & Investasi',
    title: 'Reksa Dana',
    amount: 2_000_000,
    date: '2026-12-10',
    monthKey: '2026-12',
  },
];

test('formatRupiah and parseRupiahInput handle Indonesian currency cleanly', () => {
  assert.equal(formatRupiah(1500000), 'Rp1.500.000');
  assert.equal(formatRupiah(-250000), '-Rp250.000');
  assert.equal(parseRupiahInput('Rp 1.250.000'), 1250000);
  assert.equal(parseRupiahInput('abc'), 0);
});

test('shiftMonthKey and getMonthLabelId work across year boundaries', () => {
  assert.equal(shiftMonthKey('2026-12', 1), '2027-01');
  assert.equal(shiftMonthKey('2026-01', -1), '2025-12');
  assert.equal(getMonthLabelId('2026-12'), 'Desember 2026');
});

test('validateCashflowInput enforces category-type match and limits', () => {
  const bad = validateCashflowInput({
    type: 'income',
    category: 'Kebutuhan',
    title: 'A',
    amountInput: '0',
    date: 'bad',
  });
  assert.equal(bad.valid, false);
  assert.ok(bad.errors.title);
  assert.ok(bad.errors.amountInput);
  assert.ok(bad.errors.date);
  assert.ok(bad.errors.category);

  const good = validateCashflowInput({
    type: 'expense',
    category: 'Kebutuhan',
    title: 'Listrik & Air',
    amountInput: '450.000',
    date: '2026-12-15',
  });
  assert.equal(good.valid, true);
  assert.equal(good.sanitized?.amount, 450000);
  assert.equal(good.sanitized?.monthKey, '2026-12');
});

test('summarizeMonthCashflow and compute503020Breakdown calculate surplus and 50/30/20 accurately', () => {
  const summary = summarizeMonthCashflow(sampleTxs);
  assert.equal(summary.totalIncome, 10_000_000);
  assert.equal(summary.totalExpense, 9_500_000);
  assert.equal(summary.netCashflow, 500_000);
  assert.equal(summary.savingsRatePct, 20);

  const buckets = compute503020Breakdown(summary.totalIncome, summary.byExpenseCategory);
  assert.equal(buckets[0].actualPct, 50); // 3M + 2M cicilan = 5M / 10M
  assert.equal(buckets[1].actualPct, 25); // 2.5M / 10M
  assert.equal(buckets[2].actualPct, 20); // 2M / 10M
  assert.equal(buckets[2].status, 'aman');
});

test('isValidPaymentUrl restricts to https URLs and buildCashflowCsv guards spreadsheet formulas', () => {
  assert.equal(isValidPaymentUrl('https://mayar.id/wawasanpraktis'), true);
  assert.equal(isValidPaymentUrl('javascript:alert(1)'), false);
  assert.equal(isValidPaymentUrl(''), true);

  const csv = buildCashflowCsv([
    {
      ...sampleTxs[0],
      title: '=SUM(A1:A2)',
    },
  ]);
  assert.ok(csv.includes('"\'=SUM(A1:A2)"'));
});
