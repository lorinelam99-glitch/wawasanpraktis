import { useEffect, useMemo, useState } from 'react';
import {
  DEFAULT_USD_TO_IDR,
  formatInputValueFromIdr,
  formatMoney,
  getActiveCurrency,
  getCurrencyUnitLabel,
  getFxRateLabel,
  parseMoneyInputToIdr,
  sanitizeMoneyInputDisplay,
  type CurrencyCode,
} from '../utils/currency';
import {
  calculateCompoundInterest,
  calculateEmergencyFund,
  type HouseholdStatus,
} from '../utils/calculators';
import type { SiteLang } from '../utils/i18n';

type CalcTab = '503020' | 'darurat' | 'majemuk';

interface MoneyInputProps {
  id: string;
  valueIdr: number;
  currency: CurrencyCode;
  usdToIdr: number;
  onChangeIdr: (nextIdr: number) => void;
}

function MoneyInput({ id, valueIdr, currency, usdToIdr, onChangeIdr }: MoneyInputProps) {
  const [focused, setFocused] = useState(false);
  const [draft, setDraft] = useState(() => formatInputValueFromIdr(valueIdr, currency, usdToIdr));

  useEffect(() => {
    if (!focused) {
      setDraft(formatInputValueFromIdr(valueIdr, currency, usdToIdr));
    }
  }, [valueIdr, currency, usdToIdr, focused]);

  return (
    <input
      id={id}
      type="text"
      inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
      value={draft}
      onFocus={() => setFocused(true)}
      onBlur={() => {
        setFocused(false);
        const parsed = parseMoneyInputToIdr(draft, currency, usdToIdr);
        onChangeIdr(parsed);
        setDraft(formatInputValueFromIdr(parsed, currency, usdToIdr));
      }}
      onChange={(e) => {
        const cleaned = sanitizeMoneyInputDisplay(e.target.value, currency);
        setDraft(cleaned);
        onChangeIdr(parseMoneyInputToIdr(cleaned, currency, usdToIdr));
      }}
      className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
    />
  );
}

export function FreeCalculators({
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: {
  lang?: SiteLang;
  usdToIdr?: number;
}) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const unitLabel = getCurrencyUnitLabel(currency);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const [tab, setTab] = useState<CalcTab>('503020');

  // 50/30/20 state (stored internally in exact IDR)
  const [simIncomeIdr, setSimIncomeIdr] = useState(10_000_000);

  // Emergency Fund state (stored internally in exact IDR)
  const [efExpenseIdr, setEfExpenseIdr] = useState(6_000_000);
  const [efStatus, setEfStatus] = useState<HouseholdStatus>('berkeluarga');
  const [efSavedIdr, setEfSavedIdr] = useState(12_000_000);
  const [efMonthlyIdr, setEfMonthlyIdr] = useState(2_000_000);

  // Compound Interest state (stored internally in exact IDR)
  const [ciInitialIdr, setCiInitialIdr] = useState(10_000_000);
  const [ciMonthlyIdr, setCiMonthlyIdr] = useState(1_000_000);
  const [ciRate, setCiRate] = useState('8');
  const [ciYears, setCiYears] = useState('10');

  const simIncome = simIncomeIdr;

  const efResult = useMemo(
    () => calculateEmergencyFund(efExpenseIdr, efStatus, efSavedIdr, efMonthlyIdr),
    [efExpenseIdr, efStatus, efSavedIdr, efMonthlyIdr]
  );

  const ciYearsNum = Math.max(1, Math.min(40, Number(ciYears) || 1));
  const ciRateNum = Math.max(0, Math.min(50, Number(ciRate.replace(',', '.')) || 0));
  const ciResult = useMemo(
    () => calculateCompoundInterest(ciInitialIdr, ciMonthlyIdr, ciRateNum, ciYearsNum),
    [ciInitialIdr, ciMonthlyIdr, ciRateNum, ciYearsNum]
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
    <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-10 space-y-7">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-5">
        <div className="space-y-1.5">
          <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
            {isEn ? `Try Free · Financial Calculators (${getFxRateLabel(usdToIdr)})` : 'Coba Gratis · Kalkulator Keuangan'}
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn
              ? tab === '503020'
                ? 'Family 50/30/20 Budget Calculator'
                : tab === 'darurat'
                  ? 'Emergency Fund Target Calculator'
                  : 'Compound Interest Growth Simulator'
              : tab === '503020'
                ? 'Kalkulator Pembagian 50/30/20 Keluarga'
                : tab === 'darurat'
                  ? 'Kalkulator Target Dana Darurat'
                  : 'Simulasi Pertumbuhan Bunga Majemuk'}
          </h2>
        </div>

        <div
          role="tablist"
          aria-label={isEn ? 'Choose a financial calculator' : 'Pilih kalkulator keuangan'}
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg self-start lg:self-auto"
        >
          {(
            [
              { id: '503020', label: '50/30/20' },
              { id: 'darurat', label: isEn ? 'Emergency Fund' : 'Dana Darurat' },
              { id: 'majemuk', label: isEn ? 'Compound Interest' : 'Bunga Majemuk' },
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
                  ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                  : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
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
            <label htmlFor="sim-income" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              {isEn ? `Total monthly income (${unitLabel})` : `Total penghasilan bulanan (${unitLabel})`}
            </label>
            <MoneyInput
              id="sim-income"
              valueIdr={simIncomeIdr}
              currency={currency}
              usdToIdr={usdToIdr}
              onChangeIdr={setSimIncomeIdr}
            />
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#DCE5EC] dark:border-[#1E344A]">
            {[
              {
                pct: '50%',
                label: isEn ? 'Needs & Debt' : 'Kebutuhan & Cicilan',
                desc: isEn
                  ? 'Groceries, utilities, tuition, and regular debt payments.'
                  : 'Belanja pokok, listrik, sekolah, dan cicilan rutin.',
                val: simIncome * 0.5,
              },
              {
                pct: '30%',
                label: isEn ? 'Wants' : 'Keinginan',
                desc: isEn
                  ? 'Family entertainment, dining out, and non-essential spending.'
                  : 'Hiburan keluarga, makan di luar, dan belanja non-pokok.',
                val: simIncome * 0.3,
              },
              {
                pct: '20%',
                label: isEn ? 'Savings & Investing' : 'Tabungan & Investasi',
                desc: isEn
                  ? 'Emergency fund, mutual funds, bonds, and long-term goals.'
                  : 'Dana darurat, reksa dana, obligasi, dan tujuan jangka panjang.',
                val: simIncome * 0.2,
              },
            ].map((item) => (
              <div key={item.pct} className="space-y-1.5">
                <span className="font-mono text-xs text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
                  {item.pct}
                </span>
                <p className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {item.label}
                </p>
                <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                  {fmtMoney(item.val)}
                </p>
                <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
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
              <label htmlFor="ef-expense" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Essential expenses / month (${unitLabel})` : `Pengeluaran wajib / bulan (${unitLabel})`}
              </label>
              <MoneyInput
                id="ef-expense"
                valueIdr={efExpenseIdr}
                currency={currency}
                usdToIdr={usdToIdr}
                onChangeIdr={setEfExpenseIdr}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-status" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Household status' : 'Status tanggungan'}
              </label>
              <select
                id="ef-status"
                value={efStatus}
                onChange={(e) => setEfStatus(e.target.value as HouseholdStatus)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              >
                <option value="lajang">{isEn ? 'Single (6 months)' : 'Lajang (6 bulan)'}</option>
                <option value="menikah">{isEn ? 'Married, no kids (9 months)' : 'Menikah tanpa anak (9 bulan)'}</option>
                <option value="berkeluarga">
                  {isEn ? 'Family / dependents (12 months)' : 'Berkeluarga / ada tanggungan (12 bulan)'}
                </option>
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-saved" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Current savings (${unitLabel})` : `Dana terkumpul saat ini (${unitLabel})`}
              </label>
              <MoneyInput
                id="ef-saved"
                valueIdr={efSavedIdr}
                currency={currency}
                usdToIdr={usdToIdr}
                onChangeIdr={setEfSavedIdr}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ef-monthly" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Monthly contribution (${unitLabel})` : `Setoran rutin / bulan (${unitLabel})`}
              </label>
              <MoneyInput
                id="ef-monthly"
                valueIdr={efMonthlyIdr}
                currency={currency}
                usdToIdr={usdToIdr}
                onChangeIdr={setEfMonthlyIdr}
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#DCE5EC] dark:border-[#1E344A]">
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn
                  ? `Ideal Target (${efResult.targetMonths} months)`
                  : `Target Ideal (${efResult.targetMonths} bulan)`}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
                {fmtMoney(efResult.targetAmount)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Remaining Gap' : 'Sisa Kekurangan'}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                {fmtMoney(efResult.currentGap)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Estimated Completion' : 'Estimasi Tercapai'}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                {efResult.monthsToTarget === 0
                  ? isEn
                    ? 'Goal reached'
                    : 'Sudah tercapai'
                  : efResult.monthsToTarget === null
                    ? isEn
                      ? 'Enter monthly deposit'
                      : 'Isi setoran bulanan'
                    : isEn
                      ? `${efResult.monthsToTarget} months`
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
              <label htmlFor="ci-initial" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Initial principal (${unitLabel})` : `Modal awal (${unitLabel})`}
              </label>
              <MoneyInput
                id="ci-initial"
                valueIdr={ciInitialIdr}
                currency={currency}
                usdToIdr={usdToIdr}
                onChangeIdr={setCiInitialIdr}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-monthly" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Monthly investment (${unitLabel})` : `Investasi rutin / bulan (${unitLabel})`}
              </label>
              <MoneyInput
                id="ci-monthly"
                valueIdr={ciMonthlyIdr}
                currency={currency}
                usdToIdr={usdToIdr}
                onChangeIdr={setCiMonthlyIdr}
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-rate" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Est. annual return (%)' : 'Estimasi imbal hasil / tahun (%)'}
              </label>
              <input
                id="ci-rate"
                type="text"
                inputMode="decimal"
                value={ciRate}
                onChange={(e) => setCiRate(e.target.value.replace(/[^0-9.,]/g, '').slice(0, 5))}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              />
            </div>

            <div className="space-y-1.5">
              <label htmlFor="ci-years" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Duration (years, 1–40)' : 'Durasi (tahun, 1–40)'}
              </label>
              <input
                id="ci-years"
                type="number"
                min={1}
                max={40}
                value={ciYears}
                onChange={(e) => setCiYears(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-6 pt-5 border-t border-[#DCE5EC] dark:border-[#1E344A]">
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn
                  ? `Final Value (${ciYearsNum} ${ciYearsNum === 1 ? 'year' : 'years'})`
                  : `Nilai Akhir (${ciYearsNum} tahun)`}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
                {fmtMoney(ciResult.finalBalance)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Total Contributed' : 'Total Modal Disetor'}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                {fmtMoney(ciResult.totalContributed)}
              </p>
            </div>
            <div className="space-y-1">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Compound Interest Earned' : 'Hasil Bunga Majemuk'}
              </p>
              <p className="font-mono text-2xl font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
                +{fmtMoney(ciResult.totalInterest)}
              </p>
            </div>
          </div>

          {/* Crisp SVG growth curve */}
          <div className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-2">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              <span>
                {isEn
                  ? 'Portfolio growth curve by year'
                  : 'Grafik pertumbuhan portofolio per tahun'}
              </span>
              <div className="flex items-center gap-4">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#0B4F7A] dark:bg-[#14B8A6] inline-block" />
                  {isEn ? 'Final value' : 'Nilai akhir'}
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2.5 h-0.5 bg-[#8DA3B6] inline-block" />
                  {isEn ? 'Contributed' : 'Modal disetor'}
                </span>
              </div>
            </div>
            <svg
              viewBox={`0 0 ${chartSvg.width} ${chartSvg.height}`}
              role="img"
              aria-label={
                isEn
                  ? `Compound interest growth chart over ${ciYearsNum} years`
                  : `Grafik simulasi bunga majemuk selama ${ciYearsNum} tahun`
              }
              className="w-full h-44"
            >
              <path
                d={chartSvg.areaPath}
                className="fill-[#0B4F7A]/10 dark:fill-[#14B8A6]/15"
              />
              <path
                d={chartSvg.modalLine}
                fill="none"
                stroke="#8DA3B6"
                strokeWidth="2"
                strokeDasharray="5 4"
              />
              <path
                d={chartSvg.balanceLine}
                fill="none"
                className="stroke-[#0B4F7A] dark:stroke-[#14B8A6]"
                strokeWidth="2.5"
              />
            </svg>
          </div>
        </div>
      )}
    </div>
  );
}
