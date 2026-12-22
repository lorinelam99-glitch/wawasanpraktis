import test from 'node:test';
import assert from 'node:assert/strict';
import {
  buildCashflowAnalysisCacheKey,
  formatAmountForPrompt,
  parseCashflowAnalysisOutput,
  validateCashflowAnalysisRequest,
} from './cashflowAiLogic';

test('validateCashflowAnalysisRequest accepts valid ID and EN payloads', () => {
  const res = validateCashflowAnalysisRequest({
    monthKey: '2026-12',
    monthLabel: 'December 2026',
    lang: 'en',
    currency: 'USD',
    usdToIdr: 16200,
    totalIncome: 12_000_000,
    totalExpense: 9_600_000,
    byExpenseCategory: { Kebutuhan: 5_000_000, Keinginan: 2_600_000 },
    budgets: { Keinginan: 2_000_000 },
    topTransactions: [
      { title: 'Groceries', category: 'Kebutuhan', type: 'expense', amountIdr: 3_000_000 },
    ],
    goalsCount: 2,
    unpaidBillsCount: 1,
  });
  assert.equal(res.ok, true);
  if (res.ok) {
    assert.equal(res.data.lang, 'en');
    assert.equal(res.data.currency, 'USD');
    assert.equal(res.data.netCashflow, 2_400_000);
    assert.equal(res.data.savingsRatePct, 20);
  }
});

test('validateCashflowAnalysisRequest rejects empty months and bad monthKey', () => {
  assert.equal(validateCashflowAnalysisRequest(null).ok, false);
  assert.equal(
    validateCashflowAnalysisRequest({ monthKey: '2026/12', totalIncome: 1000 }).ok,
    false
  );
  assert.equal(
    validateCashflowAnalysisRequest({
      monthKey: '2026-12',
      totalIncome: 0,
      totalExpense: 0,
      topTransactions: [],
    }).ok,
    false
  );
});

test('buildCashflowAnalysisCacheKey changes when lang, currency, or totals change', () => {
  const base = validateCashflowAnalysisRequest({
    monthKey: '2026-12',
    lang: 'id',
    currency: 'IDR',
    totalIncome: 10_000_000,
    totalExpense: 7_000_000,
  });
  const en = validateCashflowAnalysisRequest({
    monthKey: '2026-12',
    lang: 'en',
    currency: 'USD',
    totalIncome: 10_000_000,
    totalExpense: 7_000_000,
  });
  assert.equal(base.ok, true);
  assert.equal(en.ok, true);
  if (base.ok && en.ok) {
    assert.notEqual(
      buildCashflowAnalysisCacheKey(base.data),
      buildCashflowAnalysisCacheKey(en.data)
    );
  }
});

test('parseCashflowAnalysisOutput handles fenced JSON and clamps score', () => {
  const raw = [
    '```json',
    JSON.stringify({
      healthScore: 120,
      grade: 'Healthy',
      headline: 'Solid surplus with room to trim dining out.',
      insights: ['Savings hit 20% of income.', 'Wants exceeded your cap by 10%.'],
      savingsTips: ['Move $150 to savings on payday.', 'Cap weekend dining.'],
      topOpportunity: 'Trimming wants by 15% frees roughly $60 each month.',
    }),
    '```',
  ].join('\n');

  const parsed = parseCashflowAnalysisOutput(raw);
  assert.ok(parsed);
  assert.equal(parsed.healthScore, 100);
  assert.equal(parsed.grade, 'Healthy');
  assert.equal(parsed.insights.length, 2);
  assert.equal(parsed.savingsTips.length, 2);
  assert.equal(parseCashflowAnalysisOutput('not json'), null);
});

test('formatAmountForPrompt formats IDR and USD accurately', () => {
  assert.equal(formatAmountForPrompt(12_000_000, 'IDR', 16200), 'Rp12.000.000');
  assert.equal(formatAmountForPrompt(16_200_000, 'USD', 16200), '$1,000');
});
