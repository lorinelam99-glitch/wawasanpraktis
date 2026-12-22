import React, { useMemo, useState } from 'react';
import { ArrowRight, Calculator, Wallet } from 'lucide-react';
import type { BlogCategory } from '../types/blog';
import {
  calculateCompoundInterest,
  calculateEmergencyFund,
  type HouseholdStatus,
} from '../utils/calculators';
import {
  DEFAULT_USD_TO_IDR,
  formatMoney,
  getActiveCurrency,
  getCurrencyUnitLabel,
  parseMoneyInputToIdr,
  sanitizeMoneyInputDisplay,
} from '../utils/currency';
import type { SiteLang } from '../utils/i18n';

interface ArticleMiniCalculatorProps {
  category: BlogCategory;
  lang: SiteLang;
  usdToIdr?: number;
  onOpenCashflow?: () => void;
}

export const ArticleMiniCalculator: React.FC<ArticleMiniCalculatorProps> = ({
  category,
  lang,
  usdToIdr = DEFAULT_USD_TO_IDR,
  onOpenCashflow,
}) => {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const unitLabel = getCurrencyUnitLabel(currency);

  // Mode 1: Arus Kas -> Mini 50/30/20 Calculator
  const [incomeInput, setIncomeInput] = useState(isEn ? '2,500' : '8.000.000');

  // Mode 2: Investasi -> Mini Compound Interest Simulator
  const [monthlyInvestInput, setMonthlyInvestInput] = useState(isEn ? '300' : '1.000.000');
  const [years, setYears] = useState(10);
  const [annualRate, setAnnualRate] = useState(9);

  // Mode 3: Perencanaan / Pajak & Proteksi -> Mini Emergency Fund Calculator
  const [expenseInput, setExpenseInput] = useState(isEn ? '1,800' : '5.000.000');
  const [status, setStatus] = useState<HouseholdStatus>('menikah');

  const incomeIdr = useMemo(
    () => parseMoneyInputToIdr(incomeInput, currency, usdToIdr),
    [incomeInput, currency, usdToIdr]
  );

  const investIdr = useMemo(
    () => parseMoneyInputToIdr(monthlyInvestInput, currency, usdToIdr),
    [monthlyInvestInput, currency, usdToIdr]
  );

  const expenseIdr = useMemo(
    () => parseMoneyInputToIdr(expenseInput, currency, usdToIdr),
    [expenseInput, currency, usdToIdr]
  );

  const compound = useMemo(
    () => calculateCompoundInterest(0, investIdr, annualRate, years),
    [investIdr, annualRate, years]
  );

  const emergency = useMemo(
    () => calculateEmergencyFund(expenseIdr, status, 0, 0),
    [expenseIdr, status]
  );

  const mode =
    category === 'Investasi'
      ? 'compound'
      : category === 'Arus Kas'
        ? 'budget503020'
        : 'emergency';

  const headingText =
    mode === 'budget503020'
      ? isEn
        ? 'Try the 50/30/20 Split with Your Own Numbers'
        : 'Simulasikan Pembagian 50/30/20 dari Gaji Anda'
      : mode === 'compound'
        ? isEn
          ? 'Simulate Monthly Compound Growth Right Here'
          : 'Simulasikan Hasil Investasi Rutin Bulanan Anda'
        : isEn
          ? 'Calculate Your Ideal Emergency Fund Target'
          : 'Hitung Target Dana Darurat Ideal Keluarga Anda';

  return (
    <aside
      aria-label={isEn ? 'Interactive article mini calculator' : 'Kalkulator mini interaktif artikel'}
      className="mt-12 rounded-2xl border border-[#B5D0E2] dark:border-[#1E445A] bg-[#EEF4F8] dark:bg-[#0C1B2A] p-6 sm:p-7 space-y-5 print:hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-3">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-[#0B4F7A] dark:text-[#2DD4BF]">
            <Calculator className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
            <span>{isEn ? 'Interactive Practice Tool' : 'Simulasi Praktis Artikel'}</span>
          </p>
          <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] leading-snug">
            {headingText}
          </h2>
        </div>
      </div>

      {mode === 'budget503020' && (
        <div className="space-y-4">
          <div className="max-w-sm space-y-1.5">
            <label
              htmlFor="mini-calc-income"
              className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
            >
              {isEn
                ? `Monthly take-home income (${unitLabel})`
                : `Penghasilan bersih bulanan (${unitLabel})`}
            </label>
            <input
              id="mini-calc-income"
              type="text"
              inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
              value={incomeInput}
              onChange={(e) => setIncomeInput(sanitizeMoneyInputDisplay(e.target.value, currency))}
              className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
            />
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A]">
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Needs (50%)' : 'Kebutuhan Pokok (50%)'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA]">
                {formatMoney(Math.round(incomeIdr * 0.5), currency, usdToIdr)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A]">
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Wants (30%)' : 'Keinginan & Gaya Hidup (30%)'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA]">
                {formatMoney(Math.round(incomeIdr * 0.3), currency, usdToIdr)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#B5D0E2] dark:border-[#1E445A]">
              <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                {isEn ? 'Savings & Investing (20%)' : 'Tabungan & Investasi (20%)'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0B4F7A] dark:text-[#5EEAD4]">
                {formatMoney(Math.round(incomeIdr * 0.2), currency, usdToIdr)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'compound' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="mini-calc-invest"
                className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
              >
                {isEn ? `Monthly deposit (${unitLabel})` : `Setoran rutin / bln (${unitLabel})`}
              </label>
              <input
                id="mini-calc-invest"
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={monthlyInvestInput}
                onChange={(e) =>
                  setMonthlyInvestInput(sanitizeMoneyInputDisplay(e.target.value, currency))
                }
                className="w-full px-3 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mini-calc-years"
                className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
              >
                {isEn ? `Horizon: ${years} yrs` : `Jangka waktu: ${years} tahun`}
              </label>
              <input
                id="mini-calc-years"
                type="range"
                min={3}
                max={30}
                value={years}
                onChange={(e) => setYears(Number(e.target.value))}
                className="w-full accent-[#0B4F7A] dark:accent-[#2DD4BF] mt-2"
              />
            </div>

            <div className="space-y-1.5">
              <label
                htmlFor="mini-calc-rate"
                className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
              >
                {isEn ? `Est. return: ${annualRate}% / yr` : `Estimasi imbal hasil: ${annualRate}% / thn`}
              </label>
              <input
                id="mini-calc-rate"
                type="range"
                min={4}
                max={15}
                value={annualRate}
                onChange={(e) => setAnnualRate(Number(e.target.value))}
                className="w-full accent-[#0B4F7A] dark:accent-[#2DD4BF] mt-2"
              />
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A]">
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Total Principal' : 'Total Modal Disetor'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA]">
                {formatMoney(compound.totalContributed, currency, usdToIdr)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A]">
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Est. Growth' : 'Potensi Imbal Hasil'}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-emerald-700 dark:text-emerald-300">
                +{formatMoney(compound.totalInterest, currency, usdToIdr)}
              </p>
            </div>
            <div className="p-3.5 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#B5D0E2] dark:border-[#1E445A]">
              <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                {isEn ? `Projected Value (${years}y)` : `Estimasi Nilai Akhir (${years} thn)`}
              </p>
              <p className="mt-1 font-mono text-base font-semibold tabular-nums text-[#0B4F7A] dark:text-[#5EEAD4]">
                {formatMoney(compound.finalBalance, currency, usdToIdr)}
              </p>
            </div>
          </div>
        </div>
      )}

      {mode === 'emergency' && (
        <div className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="space-y-1.5">
              <label
                htmlFor="mini-calc-expense"
                className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
              >
                {isEn
                  ? `Essential monthly expenses (${unitLabel})`
                  : `Pengeluaran wajib bulanan (${unitLabel})`}
              </label>
              <input
                id="mini-calc-expense"
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={expenseInput}
                onChange={(e) =>
                  setExpenseInput(sanitizeMoneyInputDisplay(e.target.value, currency))
                }
                className="w-full px-3.5 py-2 text-sm font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
            </div>

            <div className="space-y-1.5">
              <span className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Household profile' : 'Status tanggungan'}
              </span>
              <div className="grid grid-cols-3 gap-1 p-1 bg-white dark:bg-[#07111B] border border-[#C6D5E2] dark:border-[#1E344A] rounded-lg">
                {(
                  [
                    ['lajang', isEn ? 'Single (6m)' : 'Lajang (6 bln)'],
                    ['menikah', isEn ? 'Couple (9m)' : 'Menikah (9 bln)'],
                    ['berkeluarga', isEn ? 'Family (12m)' : 'Anak (12 bln)'],
                  ] as const
                ).map(([key, label]) => (
                  <button
                    key={key}
                    type="button"
                    onClick={() => setStatus(key)}
                    className={`py-1.5 px-1.5 text-[11px] font-medium rounded-md transition-colors cursor-pointer ${
                      status === key
                        ? 'bg-[#0B4F7A] dark:bg-[#14B8A6] text-white dark:text-[#041824]'
                        : 'text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          <div className="p-4 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#B5D0E2] dark:border-[#1E445A] flex flex-col sm:flex-row sm:items-center justify-between gap-2">
            <div>
              <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                {isEn
                  ? `Recommended Buffer (${emergency.targetMonths} months)`
                  : `Target Dana Darurat Ideal (${emergency.targetMonths} bulan pengeluaran)`}
              </p>
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4] mt-0.5">
                {isEn
                  ? 'Keep this in liquid savings or money-market funds.'
                  : 'Simpan di instrumen likuid yang mudah dicairkan kapan saja.'}
              </p>
            </div>
            <p className="font-mono text-xl font-bold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA] shrink-0">
              {formatMoney(emergency.targetAmount, currency, usdToIdr)}
            </p>
          </div>
        </div>
      )}

      {onOpenCashflow && (
        <div className="pt-4 border-t border-[#C6D5E2] dark:border-[#1E344A] flex flex-col sm:flex-row sm:items-center justify-between gap-4">
          <div className="space-y-0.5 min-w-0">
            <p className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
              <Wallet className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
              <span>
                {isEn
                  ? 'Finance Book · Track real numbers & AI insights'
                  : 'Buku Keuangan · Catat realisasi & analisis AI bulanan'}
              </span>
            </p>
            <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
              {isEn
                ? 'Log daily cash flow by text or receipt photo and track savings targets in one private workspace.'
                : 'Catat arus kas harian lewat ketik cepat atau foto struk, pantau dompet, dan evaluasi target tiap bulan.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onOpenCashflow}
            className="btn-press inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs sm:text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isEn ? 'Open Finance Book' : 'Buka Buku Keuangan'}</span>
            <ArrowRight className="w-4 h-4" />
          </button>
        </div>
      )}
    </aside>
  );
};
