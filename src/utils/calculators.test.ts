import test from 'node:test';
import assert from 'node:assert/strict';
import { calculateCompoundInterest, calculateEmergencyFund } from './calculators.ts';

test('calculateEmergencyFund computes target months by household status and saving timeline', () => {
  const single = calculateEmergencyFund(5_000_000, 'lajang', 10_000_000, 2_000_000);
  assert.equal(single.targetMonths, 6);
  assert.equal(single.targetAmount, 30_000_000);
  assert.equal(single.currentGap, 20_000_000);
  assert.equal(single.monthsToTarget, 10);

  const family = calculateEmergencyFund(8_000_000, 'berkeluarga', 100_000_000, 1_000_000);
  assert.equal(family.targetMonths, 12);
  assert.equal(family.targetAmount, 96_000_000);
  assert.equal(family.currentGap, 0);
  assert.equal(family.monthsToTarget, 0);

  const noSaving = calculateEmergencyFund(6_000_000, 'menikah', 0, 0);
  assert.equal(noSaving.targetMonths, 9);
  assert.equal(noSaving.monthsToTarget, null);
});

test('calculateCompoundInterest compounds monthly accurately and tracks modal vs interest', () => {
  const zeroRate = calculateCompoundInterest(10_000_000, 1_000_000, 0, 5);
  assert.equal(zeroRate.totalContributed, 70_000_000);
  assert.equal(zeroRate.totalInterest, 0);
  assert.equal(zeroRate.finalBalance, 70_000_000);
  assert.equal(zeroRate.points.length, 5);

  const invested = calculateCompoundInterest(10_000_000, 1_000_000, 10, 10);
  assert.equal(invested.totalContributed, 130_000_000);
  assert.ok(invested.finalBalance > invested.totalContributed);
  assert.equal(invested.totalInterest, invested.finalBalance - invested.totalContributed);
});
