import { formatRupiah, type MonthlyTrendPoint } from '../utils/cashflowLogic';

interface CashflowTrendChartProps {
  points: MonthlyTrendPoint[];
  title?: string;
}

export function CashflowTrendChart({
  points,
  title = 'Tren Pemasukan vs Pengeluaran (6 Bulan)',
}: CashflowTrendChartProps) {
  const maxVal = Math.max(
    1,
    ...points.flatMap((p) => [p.income, p.expense])
  );
  const hasAnyData = points.some((p) => p.income > 0 || p.expense > 0);

  return (
    <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-5">
      <div className="flex flex-wrap items-baseline justify-between gap-3">
        <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
          {title}
        </h2>
        <div className="flex items-center gap-4 text-xs text-[#4A5850] dark:text-[#94A39B]">
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#0F5132] dark:bg-[#10B981] inline-block" />
            Pemasukan
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="w-2.5 h-2.5 rounded-sm bg-[#9FB0A5] dark:bg-[#4B5F54] inline-block" />
            Pengeluaran
          </span>
        </div>
      </div>

      {!hasAnyData ? (
        <p className="py-8 text-center text-sm text-[#4A5850] dark:text-[#94A39B]">
          Catat transaksi beberapa bulan untuk melihat perbandingan tren arus kas keluarga Anda.
        </p>
      ) : (
        <div className="grid grid-cols-6 gap-2 sm:gap-4 pt-2 items-end h-48">
          {points.map((pt) => {
            const incomePct = pt.income > 0 ? Math.max(4, Math.round((pt.income / maxVal) * 100)) : 0;
            const expensePct = pt.expense > 0 ? Math.max(4, Math.round((pt.expense / maxVal) * 100)) : 0;
            return (
              <div
                key={pt.monthKey}
                className="flex flex-col items-center gap-2 h-full justify-end min-w-0"
                title={`${pt.label}: Masuk ${formatRupiah(pt.income)}, Keluar ${formatRupiah(pt.expense)}`}
              >
                <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-36 border-b border-[#E2E6E3] dark:border-[#1F2D25] pb-1">
                  <div
                    className="w-3 sm:w-5 rounded-t-sm bg-[#0F5132] dark:bg-[#10B981] transition-[height] duration-300"
                    style={{ height: `${incomePct}%` }}
                  />
                  <div
                    className="w-3 sm:w-5 rounded-t-sm bg-[#9FB0A5] dark:bg-[#4B5F54] transition-[height] duration-300"
                    style={{ height: `${expensePct}%` }}
                  />
                </div>
                <span className="font-mono text-[10px] sm:text-xs text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap truncate max-w-full">
                  {pt.label}
                </span>
              </div>
            );
          })}
        </div>
      )}
    </div>
  );
}
