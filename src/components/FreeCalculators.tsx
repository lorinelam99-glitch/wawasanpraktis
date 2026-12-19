import { useMemo, useState } from 'react';
import { formatRupiah, parseRupiahInput } from '../utils/cashflowLogic';
import {
  calculateCompoundInterest,
  calculateEmergencyFund,
  type HouseholdStatus,
} from '../utils/calculators';

type CalcTab = '503020' | 'darurat' | 'majemuk';

function formatNumericInput(n: number): string {
  return n > 0 ? Math.round(n).toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '';
}

export function FreeCalculators() {
  const [tab, setTab] = useState<CalcTab>('503020');

  // 50/30/20 state
  const [simIncomeRaw, setSimIncomeRaw] = useState('10.000.000');

  // Emergency Fund state
  const [efExpenseRaw, setEfExpenseRaw] = useState('6.000.000');
  const [efStatus, setEfStatus] = useState<HouseholdStatus>('berkeluarga');
  const [efSavedRaw, setEfSavedRaw] = useState('12.000.000');
  const [efMonthlyRaw, setEfMonthlyRaw] = useState('2.000.000');

  // Compound Interest state
  const [ciInitialRaw, setCiInitialRaw] = useState('10.000.000');
  const [ciMonthlyRaw, setCiMonthlyRaw] = useState('1.000.000');
  const [ciRate, setCiRate] = useState('8');
  const [ciYears, setCiYears] = useState('10');

  const simIncome = parseRupiahInput(simIncomeRaw);

  const efResult = useMemo(
    () =>
      calculateEmergencyFund(
        parseRupiahInput(efExpenseRaw),
        efStatus,
        parseRupiahInput(efSavedRaw),
        parseRupiahInput(efMonthlyRaw)
      ),
    [efExpenseRaw, efStatus, efSavedRaw, efMonthlyRaw]
  );

  const ciYearsNum = Math.max(1, Math.min(40, Number(ciYears) || 1));
  const ciRateNum = Math.max(0, Math.min(50, Number(ciRate.replace(',', '.')) || 0));
  const ciResult = useMemo(
    () =>
      calculateCompoundInterest(
        parseRupiahInput(ciInitialRaw),
        parseRupiahInput(ciMonthlyRaw),
        ciRateNum,
        ciYearsNum
      ),
    [ciInitialRaw, ciMonthlyRaw, ciRateNum, ciYearsNum]
  );

  // Build simple SVG points for compound interest growth chart
  const chartSvg = useMemo(() => {
    const width = 640;
    const height = 200;
    const padX = 16;
    const padY = 16;
    const maxVal = Math.max(1, ciResult.finalBalance);
    const totalPts = ciResult.points.length;

    const toX = (idx: number) =>
      totalPts <= 1
        ? padX
        : padX + (idx / (totalPts - 1)) * (width - padX * 2);
    const toY = (val: number) => height - padY - (val / maxVal) * (height - padY * 2);

    const balanceLine = ciResult.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(pt.endBalance).toFixed(1)}`)
      .join(' ');
    const modalLine = ciResult.points
      .map((pt, i) => `${i === 0 ? 'M' : 'L'} ${toX(i).toFixed(1)} ${toY(pt.totalContributed).toFixed(1)}`)
      .join(' ');
    const areaPath = `${balanceLine} L ${toX(totalPts - 1).toFixed(1)} ${(height - padY).toFixed(1)} L ${toX(0).toFixed(1)} ${(height - padY).toFixed(1)} Z`;

    return { width, height, balanceLine, modalLine, areaPath };
  }, [ciResult]);

  return (
    <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 sm:p-10 space-y-7">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#0F5132] dark:text-[#34D399]">
            Coba Gratis · Kalkulator Keuangan
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            {tab === '503020'
              ? 'Kalkulator Pembagian 50/30/20 Keluarga'
              : tab === 'darurat'
                ? 'Kalkulator Target Dana Darurat'
                : 'Simulasi Pertumbuhan Bunga Majemuk'}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label="Pilih kalkulator keuangan"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg self-start lg:self-auto"
        >
          {(
            [
              { id: '503020', label: '50/30/20' },
              { id: 'darurat', label: 'Dana Darurat' },
              { id: 'majemuk', label: 'Bunga Majemuk' },
            ] as const
          ).map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => setTab(item.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                tab === item.id
                  ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {tab === '503020' && (
        <div className="space-y-6">
          <div className="max-w-xs space-y-1.5">
            <label htmlFor="sim-income" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Total penghasilan bulanan (Rp)
            </label>
            <input
              id="sim-income"
              type="text"
              inputMode="numeric"
              value={simIncomeRaw}
              onChange={(e) => setSimIncomeRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
            {[
              {
                pct: '50%',
                label: 'Kebutuhan & Cicilan',
                desc: 'Belanja pokok, listrik, sekolah, dan cicilan rutin.',
                val: simIncome * 0.5,
              },
              {
                pct: '30%',
                label: 'Keinginan',
                desc: 'Hiburan keluarga, makan di luar, dan belanja non-pokok.',
                val: simIncome * 0.3,
              },
              {
                pct: '20%',
                label: 'Tabungan & Investasi',
                desc: 'Dana darurat, reksa dana, obligasi, dan tujuan jangka panjang.',
                val: simIncome * 0.2,
              },
            ].map((item) => (
              <div key={item.label} className="space-y-1.5">
                <span className="font-mono text-xs text-[#0F5132] dark:text-[#34D399] tabular-nums">
                  {item.pct}
                </span>
                <p className="font-display text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  {item.label}
                </p>
                <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
                  {formatRupiah(item.val)}
                </p>
                <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                  {item.desc}
                </p>
              </div>
            ))}
          </div>
        </div>
      )}

      {tab === 'darurat' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ef-expense" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Pengeluaran wajib / bulan (Rp)
              </label>
              <input
                id="ef-expense"
                type="text"
                inputMode="numeric"
                value={efExpenseRaw}
                onChange={(e) => setEfExpenseRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-status" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Status tanggungan
              </label>
              <select
                id="ef-status"
                value={efStatus}
                onChange={(e) => setEfStatus(e.target.value as HouseholdStatus)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              >
                <option value="lajang">Lajang (6 bulan)</option>
                <option value="menikah">Menikah tanpa anak (9 bulan)</option>
                <option value="berkeluarga">Berkeluarga / ada tanggungan (12 bulan)</option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-saved" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Dana terkumpul saat ini (Rp)
              </label>
              <input
                id="ef-saved"
                type="text"
                inputMode="numeric"
                value={efSavedRaw}
                onChange={(e) => setEfSavedRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-monthly" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Setoran rutin / bulan (Rp)
              </label>
              <input
                id="ef-monthly"
                type="text"
                inputMode="numeric"
                value={efMonthlyRaw}
                onChange={(e) => setEfMonthlyRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                Target Ideal ({efResult.targetMonths} bulan)
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
                {formatRupiah(efResult.targetAmount)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">Sisa Kekurangan</p>
              <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
                {formatRupiah(efResult.currentGap)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">Estimasi Tercapai</p>
              <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
                {efResult.monthsToTarget === 0
                  ? 'Sudah tercapai'
                  : efResult.monthsToTarget === null
                    ? 'Isi setoran bulanan'
                    : `${efResult.monthsToTarget} bulan`}
              </p>
            </div>
          </div>
        </div>
      )}

      {tab === 'majemuk' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="space-y-1.5">
              <label htmlFor="ci-initial" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Modal awal (Rp)
              </label>
              <input
                id="ci-initial"
                type="text"
                inputMode="numeric"
                value={ciInitialRaw}
                onChange={(e) => setCiInitialRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-monthly" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Investasi rutin / bulan (Rp)
              </label>
              <input
                id="ci-monthly"
                type="text"
                inputMode="numeric"
                value={ciMonthlyRaw}
                onChange={(e) => setCiMonthlyRaw(formatNumericInput(parseRupiahInput(e.target.value)))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-rate" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Estimasi imbal hasil / tahun (%)
              </label>
              <input
                id="ci-rate"
                type="text"
                inputMode="decimal"
                value={ciRate}
                onChange={(e) => setCiRate(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-years" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Durasi (tahun, 1–40)
              </label>
              <input
                id="ci-years"
                type="number"
                min={1}
                max={40}
                value={ciYears}
                onChange={(e) => setCiYears(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                Nilai Akhir ({ciYearsNum} tahun)
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
                {formatRupiah(ciResult.finalBalance)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">Total Modal Disetor</p>
              <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
                {formatRupiah(ciResult.totalContributed)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">Hasil Bunga Majemuk</p>
              <p className="font-mono text-2xl font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
                +{formatRupiah(ciResult.totalInterest)}
              </p>
            </div>
          </div>

          {/* Crisp SVG growth curve */}
          <div className="rounded-xl bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
              <span>Grafik pertumbuhan portofolio per tahun</span>
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#0F5132] dark:bg-[#10B981] inline-block" />
                  Nilai akhir
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#94A39B] inline-block" />
                  Modal disetor
                </span>
              </div>
            </div>
            <svg
              viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
              role="img"
              aria-label={`Grafik simulasi bunga majemuk selama ${ciYearsNum} tahun`}
              className="w-full h-44"
            >
              <path
                d={chartSvg.areaPath}
                className="fill-[#0F5132]/10 dark:fill-[#10B981]/15"
              />
              <path
                d={chartSvg.modalLine}
                fill="none"
                stroke="#94A39B"
                strokeWidth="2"
                strokeDasharray="5 4"
              />
              <path
                d={chartSvg.balanceLine}
                fill="none"
                className="stroke-[#0F5132] dark:stroke-[#10B981]"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
