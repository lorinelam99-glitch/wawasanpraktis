import { useState } from 'react';
import { Eye } from 'lucide-react';
import { formatRupiah, type MonthlyTrendPoint } from '../utils/cashflowLogic';
import { CashflowTrendChart } from './CashflowTrendChart';

const DEMO_SCENARIOS = [
  {
    id: 'seimbang',
    label: 'Contoh Keluarga Muda',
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
      { date: '01 Des', title: 'Gaji Bulanan', cat: 'Gaji', amount: 12_000_000, income: true },
      { date: '03 Des', title: 'Belanja Dapur & Listrik', cat: 'Kebutuhan', amount: 3_400_000, income: false },
      { date: '05 Des', title: 'Reksa Dana & Dana Darurat', cat: 'Tabungan & Investasi', amount: 2_400_000, income: false },
      { date: '10 Des', title: 'Makan di Luar & Rekreasi', cat: 'Keinginan', amount: 1_250_000, income: false },
    ],
  },
  {
    id: 'agresif',
    label: 'Contoh Fokus Menabung',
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
      { date: '01 Des', title: 'Gaji & Usaha Sampingan', cat: 'Gaji', amount: 15_000_000, income: true },
      { date: '02 Des', title: 'Cicilan Rumah & Pokok', cat: 'Cicilan', amount: 4_600_000, income: false },
      { date: '04 Des', title: 'Investasi SBN & Reksa Dana', cat: 'Tabungan & Investasi', amount: 4_800_000, income: false },
      { date: '14 Des', title: 'Liburan Akhir Pekan', cat: 'Keinginan', amount: 850_000, income: false },
    ],
  },
];

export function CashflowDemoPreview() {
  const [scenarioIdx, setScenarioIdx] = useState(0);
  const scenario = DEMO_SCENARIOS[scenarioIdx];
  const surplus = scenario.income - scenario.expense;
  const savingsRate = Math.round((scenario.savings / scenario.income) * 100);

  return (
    <div className="space-y-6">
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div className="space-y-1.5">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0F5132] dark:text-[#34D399]">
            <Eye className="w-3.5 h-3.5" />
            <span>Pratinjau Contoh · Data Ilustrasi</span>
          </p>
          <h2 className="font-display text-2xl sm:text-3xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            Lihat Isi Dasbor Sebelum Membeli
          </h2>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg self-start sm:self-auto">
          {DEMO_SCENARIOS.map((item, idx) => (
            <button
              key={item.id}
              type="button"
              onClick={() => setScenarioIdx(idx)}
              className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                scenarioIdx === idx
                  ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {item.label}
            </button>
          ))}
        </div>
      </div>

      {/* Preview Container */}
      <div className="rounded-2xl border border-[#E2E6E3] dark:border-[#1F2D25] bg-[#F1F4F2]/70 dark:bg-[#0D1611] p-5 sm:p-7 space-y-6">
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Pemasukan</p>
            <p className="font-mono text-lg font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
              {formatRupiah(scenario.income)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Pengeluaran</p>
            <p className="font-mono text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
              {formatRupiah(scenario.expense)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Surplus</p>
            <p className="font-mono text-lg font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
              {formatRupiah(surplus)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Rasio Tabungan</p>
            <p className="font-mono text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
              {savingsRate}%
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
          <div className="min-w-0 lg:col-span-7">
            <CashflowTrendChart
              points={scenario.trend}
              title="Contoh Grafik Tren 6 Bulan"
            />
          </div>

          <div className="min-w-0 lg:col-span-5 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-4">
            <h3 className="font-display text-xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Contoh Evaluasi 50/30/20
            </h3>
            {scenario.buckets.map((b) => (
              <div key={b.label} className="space-y-1.5">
                <div className="flex items-baseline justify-between gap-2 text-xs">
                  <span className="font-medium text-[#0F1A14] dark:text-[#F1F5F2]">{b.label}</span>
                  <span className="font-mono tabular-nums text-[#4A5850] dark:text-[#94A39B]">
                    {b.pct}% (target {b.target}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-[#ECF1ED] dark:bg-[#16221B] overflow-hidden">
                  <div
                    className={`h-full rounded-full ${
                      b.pct > b.target + 1
                        ? 'bg-amber-600 dark:bg-amber-400'
                        : 'bg-[#0F5132] dark:bg-[#10B981]'
                    }`}
                    style={{ width: `${Math.min(100, b.pct)}%` }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>

        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
          <div className="overflow-x-auto">
            <table className="w-full text-xs sm:text-sm border-collapse">
              <thead>
                <tr className="bg-[#ECF1ED]/70 dark:bg-[#131F18] border-b border-[#E2E6E3] dark:border-[#1F2D25]">
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">Tanggal</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">Keterangan</th>
                  <th scope="col" className="px-4 py-2.5 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">Kategori</th>
                  <th scope="col" className="px-4 py-2.5 text-right font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">Nominal</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]/70 dark:divide-[#1F2D25]/80">
                {scenario.rows.map((r) => (
                  <tr key={r.title}>
                    <td className="px-4 py-2.5 font-mono text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap">{r.date}</td>
                    <td className="px-4 py-2.5 text-[#0F1A14] dark:text-[#F1F5F2] font-medium">{r.title}</td>
                    <td className="px-4 py-2.5 text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap">{r.cat}</td>
                    <td className={`px-4 py-2.5 text-right font-mono tabular-nums whitespace-nowrap font-medium ${r.income ? 'text-[#0F5132] dark:text-[#34D399]' : 'text-[#0F1A14] dark:text-[#F1F5F2]'}`}>
                      {r.income ? '+' : '-'}{formatRupiah(r.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      </div>
    </div>
  );
}
