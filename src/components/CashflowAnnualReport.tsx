import { useMemo, useState } from 'react';
import {
  ArrowDownRight,
  ArrowUpRight,
  CalendarRange,
  ChevronLeft,
  ChevronRight,
  Minus,
} from 'lucide-react';
import type { CashflowTransaction } from '../types/blog';
import { getMonthLabelId } from '../utils/cashflowLogic';
import { DEFAULT_USD_TO_IDR, formatMoney, getActiveCurrency } from '../utils/currency';
import {
  computeAnnualSummary,
  computeMonthComparison,
  getAvailableYears,
} from '../utils/cashflowReports';
import {
  formatCashflowCategory,
  formatMonthEn,
  localizeShortMonthLabel,
  type SiteLang,
} from '../utils/i18n';

interface CashflowAnnualReportProps {
  transactions: CashflowTransaction[];
  monthKey: string;
  lang?: SiteLang;
  usdToIdr?: number;
}

function DeltaIndicator({
  delta,
  deltaPct,
  positiveIsGood,
  suffix = '',
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: {
  delta: number;
  deltaPct?: number | null;
  positiveIsGood: boolean;
  suffix?: string;
  lang?: SiteLang;
  usdToIdr?: number;
}) {
  if (delta === 0) {
    return (
      <span className="inline-flex items-center gap-1 font-mono text-[11px] text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
        <Minus className="w-3 h-3" />
        <span>{lang === 'en' ? 'Same' : 'Sama'}{suffix}</span>
      </span>
    );
  }

  const isUp = delta > 0;
  const isGood = isUp ? positiveIsGood : !positiveIsGood;
  const colorClass = isGood
    ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
    : 'text-amber-700 dark:text-amber-400';

  const Icon = isUp ? ArrowUpRight : ArrowDownRight;

  return (
    <span className={`inline-flex items-center gap-0.5 font-mono text-[11px] font-medium tabular-nums ${colorClass}`}>
      <Icon className="w-3 h-3 shrink-0" />
      <span>
        {isUp ? '+' : '-'}
        {deltaPct !== undefined && deltaPct !== null
          ? `${Math.abs(deltaPct)}%`
          : formatMoney(Math.abs(delta), getActiveCurrency(lang), usdToIdr)}
        {suffix}
      </span>
    </span>
  );
}

export function CashflowAnnualReport({
  transactions,
  monthKey,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: CashflowAnnualReportProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const activeYearFromMonth = Number(monthKey.slice(0, 4)) || new Date().getFullYear();
  const [selectedYear, setSelectedYear] = useState<number>(activeYearFromMonth);
  const [showTable, setShowTable] = useState(false);

  const availableYears = useMemo(
    () => getAvailableYears(transactions, activeYearFromMonth),
    [transactions, activeYearFromMonth]
  );

  const minYear = Math.min(...availableYears, selectedYear - 1);
  const maxYear = Math.max(...availableYears, activeYearFromMonth);

  const comparison = useMemo(
    () => computeMonthComparison(transactions, monthKey),
    [transactions, monthKey]
  );

  const annual = useMemo(
    () => computeAnnualSummary(transactions, selectedYear),
    [transactions, selectedYear]
  );

  const chartMax = useMemo(() => {
    const m = annual.months.reduce(
      (acc, row) => Math.max(acc, row.income, row.expense),
      0
    );
    return m > 0 ? m : 1;
  }, [annual.months]);

  const currentLabel = isEn
    ? formatMonthEn(comparison.currentMonthKey)
    : getMonthLabelId(comparison.currentMonthKey);
  const prevLabel = isEn
    ? formatMonthEn(comparison.previousMonthKey)
    : getMonthLabelId(comparison.previousMonthKey);

  return (
    <div className="space-y-8 print:break-before-page">
      {/* Month-over-Month Comparison */}
      <section className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-baseline justify-between gap-2 pb-4 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <div>
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Month-over-Month Comparison' : 'Perbandingan Antar Bulan'}
            </h2>
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] mt-1">
              {isEn
                ? `${currentLabel} compared to ${prevLabel}.`
                : `${currentLabel} dibandingkan dengan ${prevLabel}.`}
            </p>
          </div>
          <span className="font-mono text-[11px] text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
            {comparison.currentTxCount} vs {comparison.previousTxCount}{' '}
            {isEn ? 'transactions' : 'transaksi'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="space-y-1.5 pb-3 border-b sm:border-b-0 sm:border-r border-[#DCE5EC] dark:border-[#1E344A] sm:pr-4">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Income' : 'Pemasukan'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(comparison.currentIncome)}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
                {isEn ? 'Prev: ' : 'Lalu: '}{fmtMoney(comparison.previousIncome)}
              </span>
              <DeltaIndicator
                delta={comparison.incomeDelta}
                deltaPct={comparison.incomeDeltaPct}
                positiveIsGood={true}
                lang={lang}
                usdToIdr={usdToIdr}
              />
            </div>
          </div>

          <div className="space-y-1.5 pb-3 border-b lg:border-b-0 lg:border-r border-[#DCE5EC] dark:border-[#1E344A] lg:pr-4">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Expenses' : 'Pengeluaran'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {fmtMoney(comparison.currentExpense)}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
                {isEn ? 'Prev: ' : 'Lalu: '}{fmtMoney(comparison.previousExpense)}
              </span>
              <DeltaIndicator
                delta={comparison.expenseDelta}
                deltaPct={comparison.expenseDeltaPct}
                positiveIsGood={false}
                lang={lang}
                usdToIdr={usdToIdr}
              />
            </div>
          </div>

          <div className="space-y-1.5 pb-3 border-b sm:border-b-0 sm:border-r border-[#DCE5EC] dark:border-[#1E344A] sm:pr-4">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Net Surplus' : 'Sisa Dana (Surplus)'}
            </p>
            <p
              className={`font-mono text-lg font-semibold tabular-nums ${
                comparison.currentNet >= 0
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {fmtMoney(comparison.currentNet)}
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
                {isEn ? 'Prev: ' : 'Lalu: '}{fmtMoney(comparison.previousNet)}
              </span>
              <DeltaIndicator
                delta={comparison.netDelta}
                positiveIsGood={true}
                lang={lang}
                usdToIdr={usdToIdr}
              />
            </div>
          </div>

          <div className="space-y-1.5">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Savings Rate' : 'Rasio Tabungan'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {comparison.currentSavingsRatePct}%
            </p>
            <div className="flex items-center justify-between gap-2">
              <span className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
                {isEn ? 'Prev: ' : 'Lalu: '}{comparison.previousSavingsRatePct}%
              </span>
              <DeltaIndicator
                delta={comparison.savingsRateDeltaPct}
                deltaPct={Math.abs(comparison.savingsRateDeltaPct)}
                positiveIsGood={true}
                suffix={isEn ? ' pts' : ' poin'}
                lang={lang}
                usdToIdr={usdToIdr}
              />
            </div>
          </div>
        </div>

        {comparison.topCategoryShifts.length > 0 && (
          <div className="pt-4 border-t border-[#DCE5EC] dark:border-[#1E344A] space-y-2.5">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Largest Expense Category Shifts' : 'Perubahan Pos Pengeluaran Terbesar'}
            </p>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
              {comparison.topCategoryShifts.map((shift) => (
                <div
                  key={shift.category}
                  className="flex items-baseline justify-between gap-2 px-3 py-2.5 rounded-lg bg-[#F7FAFC] dark:bg-[#091522] border border-[#DCE5EC] dark:border-[#1A2D40]"
                >
                  <div className="min-w-0">
                    <p className="text-xs font-medium text-[#0B1B2B] dark:text-[#F0F6FA] truncate">
                      {formatCashflowCategory(shift.category, lang)}
                    </p>
                    <p className="font-mono text-[11px] text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
                      {fmtMoney(shift.currentAmount)}
                    </p>
                  </div>
                  <DeltaIndicator
                    delta={shift.delta}
                    deltaPct={shift.deltaPct}
                    positiveIsGood={false}
                    lang={lang}
                    usdToIdr={usdToIdr}
                  />
                </div>
              ))}
            </div>
          </div>
        )}
      </section>

      {/* Annual Summary Section */}
      <section className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-7 space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4 pb-4 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <div className="flex items-center gap-3">
            <CalendarRange className="w-5 h-5 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" />
            <div>
              <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                {isEn ? `Annual Summary ${selectedYear}` : `Ringkasan Tahunan ${selectedYear}`}
              </h2>
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {annual.activeMonthsCount > 0
                  ? isEn
                    ? `${annual.totalTxCount} transactions recorded across ${annual.activeMonthsCount} active months.`
                    : `${annual.totalTxCount} transaksi tercatat pada ${annual.activeMonthsCount} bulan aktif.`
                  : isEn
                    ? `No transactions recorded in ${selectedYear} yet.`
                    : `Belum ada transaksi tercatat pada tahun ${selectedYear}.`}
              </p>
            </div>
          </div>

          <div className="inline-flex items-center bg-[#F7FAFC] dark:bg-[#091522] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg overflow-hidden print:hidden">
            <button
              type="button"
              onClick={() => setSelectedYear((y) => Math.max(minYear, y - 1))}
              aria-label={isEn ? 'Previous year' : 'Tahun sebelumnya'}
              className="p-2 text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] cursor-pointer"
            >
              <ChevronLeft className="w-4 h-4" />
            </button>
            <span className="px-3.5 py-1.5 font-mono text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {selectedYear}
            </span>
            <button
              type="button"
              onClick={() => setSelectedYear((y) => Math.min(maxYear + 1, y + 1))}
              aria-label={isEn ? 'Next year' : 'Tahun berikutnya'}
              className="p-2 text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] cursor-pointer"
            >
              <ChevronRight className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Yearly KPI Strip */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="space-y-1">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Total Annual Income' : 'Total Pemasukan Setahun'}
            </p>
            <p className="font-mono text-xl font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(annual.totalIncome)}
            </p>
            <p className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
              {isEn
                ? `Avg ${fmtMoney(annual.averageIncomePerActiveMonth)}/mo`
                : `Rata-rata ${fmtMoney(annual.averageIncomePerActiveMonth)}/bln`}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Total Annual Expenses' : 'Total Pengeluaran Setahun'}
            </p>
            <p className="font-mono text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {fmtMoney(annual.totalExpense)}
            </p>
            <p className="font-mono text-[11px] text-[#647A8D] dark:text-[#7C93A6] tabular-nums">
              {isEn
                ? `Avg ${fmtMoney(annual.averageExpensePerActiveMonth)}/mo`
                : `Rata-rata ${fmtMoney(annual.averageExpensePerActiveMonth)}/bln`}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Annual Surplus' : 'Surplus Tahunan'}
            </p>
            <p
              className={`font-mono text-xl font-semibold tabular-nums ${
                annual.totalNet >= 0
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {fmtMoney(annual.totalNet)}
            </p>
            <p className="text-[11px] text-[#647A8D] dark:text-[#7C93A6]">
              {annual.bestMonth
                ? isEn
                  ? `Best: ${localizeShortMonthLabel(annual.bestMonth.labelShort, lang)} (${fmtMoney(annual.bestMonth.netCashflow)})`
                  : `Terbaik: ${annual.bestMonth.labelShort} (${fmtMoney(annual.bestMonth.netCashflow)})`
                : isEn
                  ? 'No monthly data yet'
                  : 'Belum ada data bulan'}
            </p>
          </div>
          <div className="space-y-1">
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Annual Savings Rate' : 'Rasio Tabungan Tahunan'}
            </p>
            <p className="font-mono text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {annual.averageSavingsRatePct}%
            </p>
            <p className="text-[11px] text-[#647A8D] dark:text-[#7C93A6]">
              {annual.highestExpenseMonth
                ? isEn
                  ? `Highest spend: ${localizeShortMonthLabel(annual.highestExpenseMonth.labelShort, lang)}`
                  : `Belanja tertinggi: ${annual.highestExpenseMonth.labelShort}`
                : isEn
                  ? 'No expenses yet'
                  : 'Belum ada pengeluaran'}
            </p>
          </div>
        </div>

        {/* 12-Month Paired Bar Chart */}
        <div className="space-y-3 pt-2">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn
                ? `Income & Expense Chart Jan–Dec ${selectedYear}`
                : `Grafik Pemasukan & Pengeluaran Jan–Des ${selectedYear}`}
            </p>
            <div className="flex items-center gap-4 text-[11px] text-[#4A6073] dark:text-[#8DA3B6]">
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#0B4F7A] dark:bg-[#2DD4BF]" />
                {isEn ? 'Income' : 'Pemasukan'}
              </span>
              <span className="inline-flex items-center gap-1.5">
                <span className="w-2.5 h-2.5 rounded-[2px] bg-[#94A3B8] dark:bg-[#475569]" />
                {isEn ? 'Expense' : 'Pengeluaran'}
              </span>
            </div>
          </div>

          <div className="overflow-x-auto pb-2">
            <div className="grid grid-cols-12 gap-2 min-w-[540px] h-40 items-end pt-4 border-b border-[#DCE5EC] dark:border-[#1E344A]">
              {annual.months.map((m) => {
                const incomePct = m.income > 0 ? Math.max(4, Math.round((m.income / chartMax) * 100)) : 0;
                const expensePct = m.expense > 0 ? Math.max(4, Math.round((m.expense / chartMax) * 100)) : 0;
                const shortLbl = localizeShortMonthLabel(m.labelShort, lang);
                return (
                  <div key={m.monthKey} className="flex flex-col items-center h-full justify-end gap-1.5 group">
                    <div
                      className="flex items-end justify-center gap-1 w-full h-full px-0.5"
                      title={
                        isEn
                          ? `${shortLbl} ${selectedYear} — Income: ${fmtMoney(m.income)} · Expense: ${fmtMoney(m.expense)}`
                          : `${shortLbl} ${selectedYear} — Masuk: ${fmtMoney(m.income)} · Keluar: ${fmtMoney(m.expense)}`
                      }
                    >
                      <div
                        className="w-2.5 sm:w-3 rounded-t-[2px] bg-[#0B4F7A] dark:bg-[#2DD4BF] transition-all duration-300 group-hover:opacity-85"
                        style={{ height: `${incomePct}%` }}
                      />
                      <div
                        className="w-2.5 sm:w-3 rounded-t-[2px] bg-[#94A3B8] dark:bg-[#475569] transition-all duration-300 group-hover:opacity-85"
                        style={{ height: `${expensePct}%` }}
                      />
                    </div>
                  </div>
                );
              })}
            </div>
            <div className="grid grid-cols-12 gap-2 min-w-[540px] pt-2">
              {annual.months.map((m) => (
                <span
                  key={`label-${m.monthKey}`}
                  className={`text-center font-mono text-[10.5px] ${
                    m.monthKey === monthKey
                      ? 'font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]'
                      : 'text-[#5E7385] dark:text-[#8DA3B6]'
                  }`}
                >
                  {localizeShortMonthLabel(m.labelShort, lang)}
                </span>
              ))}
            </div>
          </div>
        </div>

        {/* Top Expense Categories & Monthly Ledger Toggle */}
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 pt-4 border-t border-[#DCE5EC] dark:border-[#1E344A]">
          <div className="lg:col-span-5 space-y-3">
            <h3 className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? `Expense Breakdown ${selectedYear}` : `Distribusi Pengeluaran ${selectedYear}`}
            </h3>
            {annual.topExpenseCategories.length === 0 ? (
              <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                {isEn
                  ? 'No expenses recorded this year yet.'
                  : 'Belum ada pengeluaran tercatat pada tahun ini.'}
              </p>
            ) : (
              <div className="space-y-3">
                {annual.topExpenseCategories.map((cat) => (
                  <div key={cat.category} className="space-y-1">
                    <div className="flex items-baseline justify-between text-xs gap-2">
                      <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                        {formatCashflowCategory(cat.category, lang)}
                      </span>
                      <span className="font-mono text-[#4A6073] dark:text-[#8DA3B6] tabular-nums">
                        {fmtMoney(cat.amount)} · {cat.sharePct}%
                      </span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-[#E6EEF4] dark:bg-[#132638] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0B4F7A] dark:bg-[#2DD4BF]"
                        style={{ width: `${Math.max(2, cat.sharePct)}%` }}
                      />
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div className="lg:col-span-7 space-y-3">
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                {isEn ? '12-Month Summary Table' : 'Tabel Rekap 12 Bulan'}
              </h3>
              <button
                type="button"
                onClick={() => setShowTable((prev) => !prev)}
                className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer print:hidden"
              >
                {showTable
                  ? isEn
                    ? 'Hide Table'
                    : 'Sembunyikan Tabel'
                  : isEn
                    ? 'View Full Table'
                    : 'Lihat Rekap Lengkap'}
              </button>
            </div>

            <div className={`${showTable ? 'block' : 'hidden print:block'} overflow-x-auto border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl`}>
              <table className="w-full text-left text-xs">
                <thead className="bg-[#F2F6FA] dark:bg-[#0B1724] text-[#4A6073] dark:text-[#8DA3B6] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                  <tr>
                    <th className="py-2 px-3 font-medium">{isEn ? 'Month' : 'Bulan'}</th>
                    <th className="py-2 px-3 font-medium text-right">{isEn ? 'In' : 'Masuk'}</th>
                    <th className="py-2 px-3 font-medium text-right">{isEn ? 'Out' : 'Keluar'}</th>
                    <th className="py-2 px-3 font-medium text-right">{isEn ? 'Net' : 'Sisa'}</th>
                    <th className="py-2 px-3 font-medium text-right">{isEn ? 'Rate' : 'Rasio'}</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#DCE5EC] dark:divide-[#1A2D40] font-mono tabular-nums">
                  {annual.months.map((m) => (
                    <tr
                      key={`tbl-${m.monthKey}`}
                      className={m.txCount === 0 ? 'text-[#8FA0AF] dark:text-[#52677B]' : 'text-[#0B1B2B] dark:text-[#F0F6FA]'}
                    >
                      <td className="py-2 px-3 font-sans font-medium">
                        {localizeShortMonthLabel(m.labelShort, lang)}
                      </td>
                      <td className="py-2 px-3 text-right">{fmtMoney(m.income)}</td>
                      <td className="py-2 px-3 text-right">{fmtMoney(m.expense)}</td>
                      <td
                        className={`py-2 px-3 text-right ${
                          m.netCashflow < 0 ? 'text-red-700 dark:text-red-400' : ''
                        }`}
                      >
                        {fmtMoney(m.netCashflow)}
                      </td>
                      <td className="py-2 px-3 text-right">{m.savingsRatePct}%</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>

            {!showTable && (
              <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6] print:hidden">
                {isEn ? (
                  <>
                    Click <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">View Full Table</span> to inspect monthly income, expenses, net surplus, and savings rate from January to December. This table prints automatically with PDF export.
                  </>
                ) : (
                  <>
                    Klik <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">Lihat Rekap Lengkap</span> untuk memeriksa angka pemasukan, pengeluaran, surplus, dan rasio tabungan dari Januari sampai Desember. Tabel ikut tercetak otomatis saat Ekspor PDF.
                  </>
                )}
              </p>
            )}
          </div>
        </div>
      </section>
    </div>
  );
}
