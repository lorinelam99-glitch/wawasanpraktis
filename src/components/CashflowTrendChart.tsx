import type { MonthlyTrendPoint } from '../utils/cashflowLogic';
import { DEFAULT_USD_TO_IDR, formatMoney, getActiveCurrency } from '../utils/currency';
import { localizeShortMonthLabel, type SiteLang } from '../utils/i18n';

interface CashflowTrendChartProps {
  points: MonthlyTrendPoint[];
  title?: string;
  lang?: SiteLang;
  usdToIdr?: number;
}

export function CashflowTrendChart({
  points,
  title,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: CashflowTrendChartProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const resolvedTitle =
    title ??
    (isEn
      ? 'Income vs Expense Trend (6 Months)'
      : 'Tren Pemasukan vs Pengeluaran (6 Bulan)');
  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.income, p.expense])
  );
  const hasAnyData = points.some((p) => p.income > 0 || p.expense > 0);

  return (
    <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
          {resolvedTitle}
        </h2>
        <div className="flex items-center gap-4 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0B4F7A] dark:bg-[#14B8A6] inline-block" />
            {isEn ? 'Income' : 'Pemasukan'}
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#94AABF] dark:bg-[#486075] inline-block" />
            {isEn ? 'Expense' : 'Pengeluaran'}
          </span>
        </div>
      </div>

      {!hasAnyData ? (
        <p className="py-8 text-center text-sm text-[#4A6073] dark:text-[#8DA3B6]">
          {isEn
            ? 'Record transactions across a few months to see your household cash flow trend.'
            : 'Catat transaksi beberapa bulan untuk melihat perbandingan tren arus kas keluarga Anda.'}
        </p>
      ) : (
        <div className="grid grid-cols-6 gap-2 sm:gap-4 pt-2 items-end h-48">
          {points.map((pt) => {
            const incomePct = pt.income > 0 ? Math.max(4, Math.round((pt.income / maxVal) * 100)) : 0;
            const expensePct = pt.expense > 0 ? Math.max(4, Math.round((pt.expense / maxVal) * 100)) : 0;
            const label = localizeShortMonthLabel(pt.label, lang);
            return (
              <div
                key={pt.monthKey}
                className="flex flex-col items-center gap-2 h-full justify-end min-w-0"
                title={
                  isEn
                    ? `${label}: Income ${fmtMoney(pt.income)}, Expense ${fmtMoney(pt.expense)}`
                    : `${label}: Masuk ${fmtMoney(pt.income)}, Keluar ${fmtMoney(pt.expense)}`
                }
              >
                <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-36 border-b border-[#DCE5EC] dark:border-[#1E344A] pb-1">
                  <div
                    className="w-3 sm:w-5 rounded-t-sm bg-[#0B4F7A] dark:bg-[#14B8A6] transition-[height] duration-300"
                    style={{ height: `${incomePct}%` }}
                  />
                  <div
                    className="w-3 sm:w-5 rounded-t-sm bg-[#94AABF] dark:bg-[#486075] transition-[height] duration-300"
                    style={{ height: `${expensePct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] sm:text-xs text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap truncate max-w-full">
                  {label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
