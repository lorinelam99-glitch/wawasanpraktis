import { useEffect, useState } from 'react';
import { Lightbulb, Loader2, RefreshCw, Sparkles, TrendingUp } from 'lucide-react';
import type { CashflowTransaction } from '../types/blog';
import type { CurrencyCode } from '../utils/currency';
import type { SiteLang } from '../utils/i18n';

export interface CashflowAiAnalysisData {
  healthScore: number;
  grade: string;
  headline: string;
  insights: string[];
  savingsTips: string[];
  topOpportunity: string;
}

interface CashflowAiInsightsProps {
  monthKey: string;
  monthLabel: string;
  lang: SiteLang;
  currency: CurrencyCode;
  usdToIdr: number;
  totalIncome: number;
  totalExpense: number;
  netCashflow: number;
  savingsRatePct: number;
  prevMonthExpense: number;
  byExpenseCategory: Record<string, number>;
  budgets: Record<string, number>;
  transactions: CashflowTransaction[];
  goalsCount: number;
  unpaidBillsCount: number;
}

export function CashflowAiInsights({
  monthKey,
  monthLabel,
  lang,
  currency,
  usdToIdr,
  totalIncome,
  totalExpense,
  netCashflow,
  savingsRatePct,
  prevMonthExpense,
  byExpenseCategory,
  budgets,
  transactions,
  goalsCount,
  unpaidBillsCount,
}: CashflowAiInsightsProps) {
  const isEn = lang === 'en';
  const [analysis, setAnalysis] = useState<CashflowAiAnalysisData | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  // Reset displayed analysis when switching month, language, or currency
  useEffect(() => {
    setAnalysis(null);
    setError('');
  }, [monthKey, lang, currency]);

  const hasData = totalIncome > 0 || totalExpense > 0 || transactions.length > 0;

  const runAnalysis = async (refresh = false) => {
    if (!hasData) return;
    setLoading(true);
    setError('');
    try {
      const topTransactions = [...transactions]
        .sort((a, b) => b.amount - a.amount)
        .slice(0, 10)
        .map((tx) => ({
          title: tx.title,
          category: tx.category,
          type: tx.type,
          amountIdr: tx.amount,
        }));

      const resp = await fetch('/api/cashflow/analyze', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          monthKey,
          monthLabel,
          lang,
          currency,
          usdToIdr,
          totalIncome,
          totalExpense,
          netCashflow,
          savingsRatePct,
          prevMonthExpense,
          byExpenseCategory,
          budgets,
          topTransactions,
          goalsCount,
          unpaidBillsCount,
          refresh,
        }),
      });

      const json = (await resp.json().catch(() => ({}))) as {
        analysis?: CashflowAiAnalysisData;
        error?: string;
      };

      if (!resp.ok || !json.analysis) {
        throw new Error(
          json.error ||
            (isEn
              ? 'Could not generate financial analysis right now.'
              : 'Gagal membuat analisis keuangan saat ini.')
        );
      }

      setAnalysis(json.analysis);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Could not connect to AI analysis service.'
            : 'Gagal terhubung ke layanan analisis AI.'
      );
    } finally {
      setLoading(false);
    }
  };

  const scoreBarColor = !analysis
    ? 'bg-[#0B4F7A] dark:bg-[#14B8A6]'
    : analysis.healthScore >= 80
      ? 'bg-emerald-600 dark:bg-emerald-400'
      : analysis.healthScore >= 60
        ? 'bg-[#0B4F7A] dark:bg-[#14B8A6]'
        : analysis.healthScore >= 40
          ? 'bg-amber-600 dark:bg-amber-400'
          : 'bg-red-600 dark:bg-red-400';

  return (
    <section
      aria-label={isEn ? 'AI Monthly Financial Analysis' : 'Analisis Keuangan Bulanan AI'}
      className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-7 space-y-5 print:hidden"
    >
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div className="space-y-1">
          <p className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
            <Sparkles className="w-3.5 h-3.5" aria-hidden="true" />
            <span>
              {isEn ? 'Smart Monthly Analysis' : 'Analisis Pintar Bulanan'} · {monthLabel}
            </span>
          </p>
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn
              ? 'AI Financial Checkup & Savings Tips'
              : 'Evaluasi Keuangan & Saran Hemat AI'}
          </h2>
        </div>

        <button
          type="button"
          disabled={!hasData || loading}
          onClick={() => void runAnalysis(Boolean(analysis))}
          className="inline-flex items-center justify-center gap-2 px-4 py-2.5 text-xs font-semibold text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer whitespace-nowrap self-start sm:self-auto"
        >
          {loading ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
              <span>{isEn ? 'Analyzing...' : 'Menganalisis...'}</span>
            </>
          ) : analysis ? (
            <>
              <RefreshCw className="w-3.5 h-3.5" />
              <span>{isEn ? 'Refresh Analysis' : 'Perbarui Analisis'}</span>
            </>
          ) : (
            <>
              <Sparkles className="w-3.5 h-3.5" />
              <span>{isEn ? 'Analyze This Month' : 'Analisis Bulan Ini'}</span>
            </>
          )}
        </button>
      </div>

      {!hasData && (
        <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
          {isEn
            ? 'Record at least one income or expense transaction in this month to unlock personalized AI insights and savings ideas.'
            : 'Catat minimal satu transaksi pemasukan atau pengeluaran di bulan ini untuk mendapatkan evaluasi dan saran hemat pribadi.'}
        </p>
      )}

      {error && (
        <p className="text-xs text-red-700 dark:text-red-400" role="alert">
          {error}
        </p>
      )}

      {hasData && !analysis && !loading && !error && (
        <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed max-w-2xl">
          {isEn
            ? 'Review your spending ratio, compare against last month, spot budget overruns, and get 3 practical savings steps tailored to your numbers.'
            : 'Evaluasi rasio pengeluaran Anda, bandingkan dengan bulan sebelumnya, temukan pos yang membengkak, dan dapatkan 3 langkah hemat konkret sesuai angka Anda.'}
        </p>
      )}

      {analysis && (
        <div className="space-y-6 pt-2 border-t border-[#DCE5EC] dark:border-[#1E344A]">
          {/* Score & Headline */}
          <div className="grid grid-cols-1 md:grid-cols-12 gap-5 items-center">
            <div className="md:col-span-4 space-y-2">
              <div className="flex items-baseline justify-between gap-2">
                <span className="text-xs font-medium text-[#5E7385] dark:text-[#8DA3B6]">
                  {isEn ? 'Cash Flow Health' : 'Skor Kesehatan Arus Kas'}
                </span>
                <span className="text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
                  {analysis.grade}
                </span>
              </div>
              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-semibold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {analysis.healthScore}
                </span>
                <span className="font-mono text-xs text-[#5E7385] dark:text-[#8DA3B6]">/ 100</span>
              </div>
              <div className="h-2 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                <div
                  className={`h-full rounded-full transition-[width] duration-500 ${scoreBarColor}`}
                  style={{ width: `${Math.min(100, Math.max(0, analysis.healthScore))}%` }}
                />
              </div>
            </div>

            <div className="md:col-span-8 md:pl-5 md:border-l border-[#DCE5EC] dark:border-[#1E344A]">
              <p className="font-display text-lg sm:text-xl font-medium text-[#0B1B2B] dark:text-[#F0F6FA] leading-snug">
                {analysis.headline}
              </p>
            </div>
          </div>

          {/* Insights & Savings Tips */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <div className="space-y-2.5">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#0B4F7A] dark:text-[#2DD4BF]">
                <TrendingUp className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Key Observations' : 'Temuan Utama'}</span>
              </h3>
              <ul className="space-y-2 text-sm text-[#263B4F] dark:text-[#C4D4E2] leading-relaxed">
                {analysis.insights.map((item, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="font-mono text-xs text-[#5E7385] dark:text-[#8DA3B6] mt-0.5 shrink-0">
                      0{idx + 1}.
                    </span>
                    <span>{item}</span>
                  </li>
                ))}
              </ul>
            </div>

            <div className="space-y-2.5">
              <h3 className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-[#0B4F7A] dark:text-[#2DD4BF]">
                <Lightbulb className="w-3.5 h-3.5" aria-hidden="true" />
                <span>{isEn ? 'Actionable Savings Tips' : 'Saran Hemat Praktis'}</span>
              </h3>
              <ul className="space-y-2 text-sm text-[#263B4F] dark:text-[#C4D4E2] leading-relaxed">
                {analysis.savingsTips.map((tip, idx) => (
                  <li key={idx} className="flex items-start gap-2.5">
                    <span className="w-1.5 h-1.5 rounded-full bg-[#0B4F7A] dark:bg-[#2DD4BF] mt-2 shrink-0" />
                    <span>{tip}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>

          {/* Top Opportunity */}
          <div className="rounded-xl bg-[#EDF4F8]/80 dark:bg-[#132638] border border-[#0B4F7A]/15 dark:border-[#2DD4BF]/20 px-4 py-3.5">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-[#0B4F7A] dark:text-[#2DD4BF] mb-1">
              {isEn ? 'Highest-Impact Next Move' : 'Langkah Paling Berdampak Bulan Depan'}
            </p>
            <p className="text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA] leading-relaxed">
              {analysis.topOpportunity}
            </p>
          </div>

          <p className="text-[11px] text-[#5E7385] dark:text-[#8298AC]">
            {isEn
              ? 'Educational estimate based on your recorded figures; not licensed financial advice.'
              : 'Analisis bersifat edukatif berdasarkan catatan Anda; bukan nasihat keuangan berlisensi.'}
          </p>
        </div>
      )}
    </section>
  );
}
