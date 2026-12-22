import { useState } from 'react';
import { Eye, Lightbulb, Sparkles, TrendingUp } from 'lucide-react';
import type { MonthlyTrendPoint } from '../utils/cashflowLogic';
import { DEFAULT_USD_TO_IDR, formatMoney, getActiveCurrency } from '../utils/currency';
import {
  formatBucketLabel,
  formatCashflowCategory,
  localizeShortMonthLabel,
  type SiteLang,
} from '../utils/i18n';
import { CashflowTrendChart } from './CashflowTrendChart';

const DEMO_SCENARIOS = [
  {
    id: 'seimbang',
    label: 'Contoh Keluarga Muda',
    labelEn: 'Young Family Example',
    income: 12_000_000,
    expense: 9_600_000,
    savings: 2_400_000,
    buckets: [
      { label: 'Kebutuhan & Cicilan', pct: 48, amount: 5_760_000, target: 50 },
      { label: 'Keinginan', pct: 32, amount: 3_840_000, target: 30 },
      { label: 'Tabungan & Investasi', pct: 20, amount: 2_400_000, target: 20 },
    ],
    trend: [
      { monthKey: '2026-07', label: "Jul '26", income: 11_500_000, expense: 9_900_000, net: 1_600_000 },
      { monthKey: '2026-08', label: "Agu '26", income: 11_800_000, expense: 9_400_000, net: 2_400_000 },
      { monthKey: '2026-09', label: "Sep '26", income: 12_000_000, expense: 10_200_000, net: 1_800_000 },
      { monthKey: '2026-10', label: "Okt '26", income: 12_000_000, expense: 9_100_000, net: 2_900_000 },
      { monthKey: '2026-11', label: "Nov '26", income: 12_500_000, expense: 9_700_000, net: 2_800_000 },
      { monthKey: '2026-12', label: "Des '26", income: 12_000_000, expense: 9_600_000, net: 2_400_000 },
    ] as MonthlyTrendPoint[],
    rows: [
      { date: '01 Des', title: 'Gaji Bulanan', titleEn: 'Monthly Salary', cat: 'Gaji', amount: 12_000_000, income: true },
      { date: '03 Des', title: 'Belanja Dapur & Listrik', titleEn: 'Groceries & Electricity', cat: 'Kebutuhan', amount: 3_400_000, income: false },
      { date: '05 Des', title: 'Reksa Dana & Dana Darurat', titleEn: 'Mutual Funds & Emergency Fund', cat: 'Tabungan & Investasi', amount: 2_400_000, income: false },
      { date: '10 Des', title: 'Makan di Luar & Rekreasi', titleEn: 'Dining Out & Leisure', cat: 'Keinginan', amount: 1_250_000, income: false },
    ],
    aiSample: {
      score: 78,
      grade: 'Sehat',
      gradeEn: 'Healthy',
      headline: 'Arus kas positif dengan rasio tabungan 20%, tinggal sedikit merapikan pos keinginan.',
      headlineEn: 'Positive cash flow with a 20% savings rate — trimming wants slightly unlocks extra cushion.',
      insightId: 'Pengeluaran kebutuhan berada aman di 48% (di bawah patokan 50%), sedangkan keinginan sedikit melewati target di 32%.',
      insightEn: 'Essential spending stays safely at 48% (below 50%), while wants sit slightly above target at 32%.',
      tipId: 'Batasi makan di luar dan rekreasi sebesar 5% bulan depan untuk mempercepat target dana darurat.',
      tipEn: 'Dial back dining out and leisure by 5% next month to accelerate your emergency fund target.',
    },
  },
  {
    id: 'agresif',
    label: 'Contoh Fokus Menabung',
    labelEn: 'High-Savings Example',
    income: 15_000_000,
    expense: 10_200_000,
    savings: 4_800_000,
    buckets: [
      { label: 'Kebutuhan & Cicilan', pct: 46, amount: 6_900_000, target: 50 },
      { label: 'Keinginan', pct: 22, amount: 3_300_000, target: 30 },
      { label: 'Tabungan & Investasi', pct: 32, amount: 4_800_000, target: 20 },
    ],
    trend: [
      { monthKey: '2026-07', label: "Jul '26", income: 14_000_000, expense: 10_500_000, net: 3_500_000 },
      { monthKey: '2026-08', label: "Agu '26", income: 14_500_000, expense: 10_100_000, net: 4_400_000 },
      { monthKey: '2026-09', label: "Sep '26", income: 15_000_000, expense: 10_800_000, net: 4_200_000 },
      { monthKey: '2026-10', label: "Okt '26", income: 15_000_000, expense: 9_900_000, net: 5_100_000 },
      { monthKey: '2026-11', label: "Nov '26", income: 15_500_000, expense: 10_400_000, net: 5_100_000 },
      { monthKey: '2026-12', label: "Des '26", income: 15_000_000, expense: 10_200_000, net: 4_800_000 },
    ] as MonthlyTrendPoint[],
    rows: [
      { date: '01 Des', title: 'Gaji & Usaha Sampingan', titleEn: 'Salary & Side Income', cat: 'Gaji', amount: 15_000_000, income: true },
      { date: '02 Des', title: 'Cicilan Rumah & Pokok', titleEn: 'Mortgage & Essentials', cat: 'Cicilan', amount: 4_600_000, income: false },
      { date: '04 Des', title: 'Investasi SBN & Reksa Dana', titleEn: 'Bonds & Mutual Funds', cat: 'Tabungan & Investasi', amount: 4_800_000, income: false },
      { date: '14 Des', title: 'Liburan Akhir Pekan', titleEn: 'Weekend Getaway', cat: 'Keinginan', amount: 850_000, income: false },
    ],
    aiSample: {
      score: 91,
      grade: 'Sangat Sehat',
      gradeEn: 'Excellent',
      headline: 'Disiplin tabungan 32% sangat kuat dengan biaya wajib tetap terkendali di bawah separuh pemasukan.',
      headlineEn: 'A 32% savings rate puts this household ahead of schedule with fixed costs comfortably under half of income.',
      insightId: 'Surplus konsisten dalam 6 bulan terakhir memberi ruang aman untuk memisahkan dana pendidikan dan pensiun.',
      insightEn: 'Consistent monthly surpluses over 6 months leave room to split savings across education and retirement goals.',
      tipId: 'Otomatiskan pemindahan surplus ke instrumen jangka panjang tepat sehari setelah tanggal gajian.',
      tipEn: 'Automate your surplus transfer into long-term investments the day after payday.',
    },
  },
];

export function CashflowDemoPreview({
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: {
  lang?: SiteLang;
  usdToIdr?: number;
}) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const scenario = DEMO_SCENARIOS[scenarioIdx];
  const surplus = scenario.income - scenario.expense;
  const savingsRate = Math.round((scenario.savings / scenario.income) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
            <Eye className="w-3.5 h-3.5" />
            <span>
              {isEn ? 'Live Preview · Sample Data' : 'Pratinjau Contoh · Data Ilustrasi'}
            </span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn ? 'Explore the Dashboard Before Subscribing' : 'Lihat Isi Dasbor Sebelum Membeli'}
          </h2>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg self-start sm:self-auto">
          {DEMO_SCENARIOS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScenarioIdx(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scenarioIdx === idx
                  ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                  : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
              }`}
            >
              {isEn ? item.labelEn : item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Preview Container */}
      <div className="rounded-2xl border border-[#DCE5EC] dark:border-[#1E344A] bg-[#F0F5F9]/70 dark:bg-[#0C1826] p-5 sm:p-7 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
              {isEn ? 'Income' : 'Pemasukan'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(scenario.income)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
              {isEn ? 'Expenses' : 'Pengeluaran'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {fmtMoney(scenario.expense)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
              {isEn ? 'Surplus' : 'Surplus'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(surplus)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
              {isEn ? 'Savings Rate' : 'Rasio Tabungan'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {savingsRate}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="min-w-0 lg:col-span-7">
            <CashflowTrendChart
              points={scenario.trend}
              title={isEn ? 'Sample 6-Month Trend Chart' : 'Contoh Grafik Tren 6 Bulan'}
              lang={lang}
              usdToIdr={usdToIdr}
            />
          </div>

          <div className="min-w-0 lg:col-span-5 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Sample 50/30/20 Breakdown' : 'Contoh Evaluasi 50/30/20'}
            </h3>
            {scenario.buckets.map((b) => (
              <div key={b.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                    {formatBucketLabel(b.label, lang)}
                  </span>
                  <span className="font-mono tabular-nums text-[#4A6073] dark:text-[#8DA3B6]">
                    {b.pct}% ({isEn ? 'target' : 'target'} {b.target}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      b.pct > b.target + 1
                        ? 'bg-amber-600 dark:bg-amber-400'
                        : 'bg-[#0B4F7A] dark:bg-[#14B8A6]'
                    }`}
                    style={{ width: `${Math.min(100, b.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#EDF4F8]/70 dark:bg-[#132638] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    {isEn ? 'Date' : 'Tanggal'}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    {isEn ? 'Description' : 'Keterangan'}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    {isEn ? 'Category' : 'Kategori'}
                  </th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    {isEn ? 'Amount' : 'Nominal'}
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE5EC]/70 dark:divide-[#1E344A]/80">
                {scenario.rows.map((r) => (
                  <tr key={r.title}>
                    <td className="px-4 py-2.5 font-mono text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap">
                      {localizeShortMonthLabel(r.date, lang)}
                    </td>
                    <td className="px-4 py-2.5 text-[#0B1B2B] dark:text-[#F0F6FA] font-medium">
                      {isEn ? r.titleEn : r.title}
                    </td>
                    <td className="px-4 py-2.5 text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap">
                      {formatCashflowCategory(r.cat, lang)}
                    </td>
                    <td className={`px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap font-medium ${r.income ? 'text-[#0B4F7A] dark:text-[#2DD4BF]' : 'text-[#0B1B2B] dark:text-[#F0F6FA]'}`}>
                      {r.income ? '+' : '-'}{fmtMoney(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        {/* Sample AI Financial Checkup Preview */}
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-5 sm:p-6 space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="flex items-center gap-2">
              <Sparkles className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
              <h3 className="font-display text-lg sm:text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                {isEn ? 'Sample AI Financial Checkup' : 'Contoh Analisis Keuangan AI'}
              </h3>
            </div>
            <span className="font-mono text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {scenario.aiSample.score}/100 · {isEn ? scenario.aiSample.gradeEn : scenario.aiSample.grade}
            </span>
          </div>

          <p className="font-display text-base sm:text-lg text-[#0B1B2B] dark:text-[#F0F6FA] leading-snug">
            {isEn ? scenario.aiSample.headlineEn : scenario.aiSample.headline}
          </p>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-[#DCE5EC]/80 dark:border-[#1E344A]/80 text-xs sm:text-sm text-[#263B4F] dark:text-[#C4D4E2]">
            <div className="flex items-start gap-2.5">
              <TrendingUp className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                {isEn ? scenario.aiSample.insightEn : scenario.aiSample.insightId}
              </p>
            </div>
            <div className="flex items-start gap-2.5">
              <Lightbulb className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0 mt-0.5" aria-hidden="true" />
              <p className="leading-relaxed">
                {isEn ? scenario.aiSample.tipEn : scenario.aiSample.tipId}
              </p>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
