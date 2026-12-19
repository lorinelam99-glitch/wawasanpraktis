export type HouseholdStatus = 'lajang' | 'menikah' | 'berkeluarga';

export interface EmergencyFundResult {
  targetMonths: number;
  targetAmount: number;
  currentGap: number;
  monthsToTarget: number | null;
}

export function calculateEmergencyFund(
  monthlyExpense: number,
  status: HouseholdStatus,
  currentSaved = 0,
  monthlySaving = 0
): EmergencyFundResult {
  const safeExpense = Math.max(0, Number.isFinite(monthlyExpense) ? monthlyExpense : 0);
  const safeSaved = Math.max(0, Number.isFinite(currentSaved) ? currentSaved : 0);
  const safeSaving = Math.max(0, Number.isFinite(monthlySaving) ? monthlySaving : 0);

  const targetMonths = status === 'lajang' ? 6 : status === 'menikah' ? 9 : 12;
  const targetAmount = Math.round(safeExpense * targetMonths);
  const currentGap = Math.max(0, targetAmount - safeSaved);
  const monthsToTarget =
    currentGap === 0
      ? 0
      : safeSaving > 0
        ? Math.ceil(currentGap / safeSaving)
        : null;

  return {
    targetMonths,
    targetAmount,
    currentGap,
    monthsToTarget,
  };
}

export interface CompoundYearPoint {
  year: number;
  totalContributed: number;
  totalInterest: number;
  endBalance: number;
}

export interface CompoundInterestResult {
  finalBalance: number;
  totalContributed: number;
  totalInterest: number;
  points: CompoundYearPoint[];
}

export function calculateCompoundInterest(
  initialPrincipal: number,
  monthlyContribution: number,
  annualRatePct: number,
  years: number
): CompoundInterestResult {
  const safePrincipal = Math.max(0, Number.isFinite(initialPrincipal) ? initialPrincipal : 0);
  const safeMonthly = Math.max(0, Number.isFinite(monthlyContribution) ? monthlyContribution : 0);
  const safeRate = Math.max(0, Math.min(50, Number.isFinite(annualRatePct) ? annualRatePct : 0));
  const safeYears = Math.max(1, Math.min(40, Math.round(Number.isFinite(years) ? years : 1)));

  const monthlyRate = safeRate / 100 / 12;
  let balance = safePrincipal;
  let contributed = safePrincipal;
  const points: CompoundYearPoint[] = [];

  for (let y = 1; y <= safeYears; y++) {
    for (let m = 0; m < 12; m++) {
      balance = (balance + safeMonthly) * (1 + monthlyRate);
      contributed += safeMonthly;
    }
    const roundedBalance = Math.round(balance);
    const roundedContributed = Math.round(contributed);
    points.push({
      year: y,
      totalContributed: roundedContributed,
      totalInterest: Math.max(0, roundedBalance - roundedContributed),
      endBalance: roundedBalance,
    });
  }

  const last = points[points.length - 1];
  return {
    finalBalance: last.endBalance,
    totalContributed: last.totalContributed,
    totalInterest: last.totalInterest,
    points,
  };
}
