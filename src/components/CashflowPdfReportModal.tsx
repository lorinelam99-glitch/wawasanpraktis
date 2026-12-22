import { useEffect, useState } from 'react';
import { FileText, Printer, X } from 'lucide-react';
import { EXPENSE_CATEGORIES, type CashflowTransaction } from '../types/blog';
import type { AllocationBucket, MonthCashflowSummary } from '../utils/cashflowLogic';
import type { SavingsGoal, WalletBalanceSummary } from '../utils/cashflowExtras';
import { formatMoney, getActiveCurrency, type CurrencyCode } from '../utils/currency';
import { formatDateId } from '../utils/blogLogic';
import { SITE_INFO } from '../data/seedPosts';
import {
  formatBucketLabel,
  formatCashflowCategory,
  formatDateEn,
  localizeDefaultWalletName,
  type SiteLang,
} from '../utils/i18n';

interface CashflowPdfReportModalProps {
  open: boolean;
  onClose: () => void;
  monthLabel: string;
  userEmail: string;
  summary: MonthCashflowSummary;
  buckets: AllocationBucket[];
  budgets: Record<string, number>;
  walletSummaries: WalletBalanceSummary[];
  totalWalletBalance: number;
  goals: SavingsGoal[];
  monthTxs: CashflowTransaction[];
  txWalletMap: Record<string, string>;
  lang?: SiteLang;
  usdToIdr: number;
}

export function CashflowPdfReportModal({
  open,
  onClose,
  monthLabel,
  userEmail,
  summary,
  buckets,
  budgets,
  walletSummaries,
  totalWalletBalance,
  goals,
  monthTxs,
  txWalletMap,
  lang = 'id',
  usdToIdr,
}: CashflowPdfReportModalProps) {
  const isEn = lang === 'en';
  const currency: CurrencyCode = getActiveCurrency(lang);
  const fmtMoney = (idr: number) => formatMoney(idr, currency, usdToIdr);
  const fmtDate = (iso: string) => (isEn ? formatDateEn(iso, 'short') : formatDateId(iso, 'short'));

  const [includeBudgets, setIncludeBudgets] = useState(true);
  const [includeWalletsGoals, setIncludeWalletsGoals] = useState(true);
  const [includeTransactions, setIncludeTransactions] = useState(true);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open) return null;

  const walletNameById = new Map(
    walletSummaries.map((w) => [w.id, localizeDefaultWalletName(w.name, lang)])
  );
  const fallbackWallet = walletSummaries[0]
    ? localizeDefaultWalletName(walletSummaries[0].name, lang)
    : isEn
      ? 'Main Bank'
      : 'Bank Utama';

  const printedDate = fmtDate(new Date().toISOString().slice(0, 10));

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="pdf-report-modal-title"
      className="fixed inset-0 z-50 bg-[#07111B]/70 backdrop-blur-[2px] flex items-start justify-center overflow-y-auto p-4 sm:p-6 print:static print:inset-auto print:bg-white print:p-0 print:block print:overflow-visible"
    >
      <div className="w-full max-w-4xl bg-[#F4F7FA] dark:bg-[#0B1724] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl shadow-2xl overflow-hidden my-auto print:max-w-none print:bg-white print:border-0 print:rounded-none print:shadow-none">
        {/* Modal Control Toolbar (hidden when printing) */}
        <div className="px-5 sm:px-6 py-4 bg-white dark:bg-[#0F1E2E] border-b border-[#DCE5EC] dark:border-[#1E344A] flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex items-center gap-2.5 min-w-0">
            <FileText className="w-5 h-5 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="pdf-report-modal-title"
                className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] truncate"
              >
                {isEn ? `Monthly PDF Report — ${monthLabel}` : `Pratinjau Laporan PDF — ${monthLabel}`}
              </h2>
              <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                {isEn
                  ? 'Select sections to include, then choose "Save as PDF" in your print dialog.'
                  : 'Pilih bagian yang ingin ditampilkan, lalu pilih "Simpan sebagai PDF" pada jendela cetak.'}
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => window.print()}
              className="btn-press inline-flex items-center gap-1.5 px-4 py-2 text-xs font-semibold text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" aria-hidden="true" />
              <span>{isEn ? 'Print / Save PDF' : 'Cetak / Simpan PDF'}</span>
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label={isEn ? 'Close PDF report preview' : 'Tutup pratinjau laporan PDF'}
              className="p-2 rounded-lg text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#172D42] cursor-pointer"
            >
              <X className="w-4 h-4" aria-hidden="true" />
            </button>
          </div>
        </div>

        {/* Section Checkboxes (hidden when printing) */}
        <div className="px-5 sm:px-6 py-3 bg-[#EDF4F8]/70 dark:bg-[#0D1C2B] border-b border-[#DCE5EC] dark:border-[#1E344A] flex flex-wrap items-center gap-x-5 gap-y-2 text-xs text-[#263B4F] dark:text-[#C4D4E2] print:hidden">
          <span className="font-medium text-[#4A6073] dark:text-[#8DA3B6]">
            {isEn ? 'Include:' : 'Sertakan:'}
          </span>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeBudgets}
              onChange={(e) => setIncludeBudgets(e.target.checked)}
              className="rounded border-[#C6D4E0] text-[#0B4F7A]"
            />
            <span>{isEn ? 'Category Budgets' : 'Anggaran Kategori'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeWalletsGoals}
              onChange={(e) => setIncludeWalletsGoals(e.target.checked)}
              className="rounded border-[#C6D4E0] text-[#0B4F7A]"
            />
            <span>{isEn ? 'Wallets & Goals' : 'Dompet & Target'}</span>
          </label>
          <label className="inline-flex items-center gap-1.5 cursor-pointer">
            <input
              type="checkbox"
              checked={includeTransactions}
              onChange={(e) => setIncludeTransactions(e.target.checked)}
              className="rounded border-[#C6D4E0] text-[#0B4F7A]"
            />
            <span>
              {isEn
                ? `Transactions (${monthTxs.length})`
                : `Rincian Transaksi (${monthTxs.length})`}
            </span>
          </label>
        </div>

        {/* Printable A4 Sheet */}
        <div className="p-4 sm:p-8 print:p-0">
          <div className="bg-white text-[#0B1B2B] rounded-xl border border-[#DCE5EC] p-6 sm:p-10 space-y-8 shadow-sm print:shadow-none print:border-0 print:rounded-none print:p-0">
            {/* Editorial Statement Header */}
            <header className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 pb-5 border-b-2 border-[#0B4F7A]">
              <div className="flex items-center gap-3">
                <img
                  src="/assets/logo-128.jpg"
                  alt="Logo Wawasan Praktis"
                  width={44}
                  height={44}
                  className="w-11 h-11 rounded-lg object-cover border border-[#DCE5EC]"
                />
                <div>
                  <p className="font-mono text-[10.5px] uppercase tracking-wider text-[#0B4F7A]">
                    Wawasan Praktis · {SITE_INFO.domain}
                  </p>
                  <h3 className="font-display text-2xl font-bold text-[#0B1B2B] leading-tight">
                    {isEn ? 'Monthly Financial Statement' : 'Laporan Keuangan Bulanan'}
                  </h3>
                </div>
              </div>
              <div className="text-left sm:text-right text-xs text-[#4A6073] space-y-0.5">
                <p className="font-semibold text-[#0B1B2B]">
                  {isEn ? 'Period' : 'Periode'}: {monthLabel}
                </p>
                <p className="font-mono text-[11px]">{userEmail}</p>
                <p>
                  {isEn ? 'Generated' : 'Dicetak'}: {printedDate}
                </p>
              </div>
            </header>

            {/* 4 Key Financial Metrics */}
            <section aria-label={isEn ? 'Monthly summary' : 'Ringkasan bulanan'}>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                <div className="rounded-lg border border-[#DCE5EC] bg-[#F7FAFC] p-3.5">
                  <p className="text-[11px] text-[#4A6073]">{isEn ? 'Total Income' : 'Total Pemasukan'}</p>
                  <p className="font-mono text-base font-bold text-[#0B4F7A] tabular-nums mt-1">
                    {fmtMoney(summary.totalIncome)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#DCE5EC] bg-[#F7FAFC] p-3.5">
                  <p className="text-[11px] text-[#4A6073]">{isEn ? 'Total Expenses' : 'Total Pengeluaran'}</p>
                  <p className="font-mono text-base font-bold text-[#0B1B2B] tabular-nums mt-1">
                    {fmtMoney(summary.totalExpense)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#DCE5EC] bg-[#F7FAFC] p-3.5">
                  <p className="text-[11px] text-[#4A6073]">
                    {summary.netCashflow >= 0
                      ? isEn
                        ? 'Net Surplus'
                        : 'Surplus Bersih'
                      : isEn
                        ? 'Net Deficit'
                        : 'Defisit Bersih'}
                  </p>
                  <p
                    className={`font-mono text-base font-bold tabular-nums mt-1 ${
                      summary.netCashflow >= 0 ? 'text-[#0B4F7A]' : 'text-red-700'
                    }`}
                  >
                    {fmtMoney(summary.netCashflow)}
                  </p>
                </div>
                <div className="rounded-lg border border-[#DCE5EC] bg-[#F7FAFC] p-3.5">
                  <p className="text-[11px] text-[#4A6073]">{isEn ? 'Savings Rate' : 'Rasio Tabungan'}</p>
                  <p className="font-mono text-base font-bold text-[#0B1B2B] tabular-nums mt-1">
                    {summary.savingsRatePct}%
                  </p>
                </div>
              </div>
            </section>

            {/* 50/30/20 Ratio Evaluation */}
            <section className="space-y-3 break-inside-avoid">
              <h4 className="font-display text-base font-semibold text-[#0B1B2B] border-b border-[#DCE5EC] pb-1.5">
                {isEn ? '50/30/20 Ratio Evaluation' : 'Evaluasi Rasio 50/30/20'}
              </h4>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                {buckets.map((b) => (
                  <div key={b.id} className="rounded-lg border border-[#DCE5EC] p-3 space-y-1.5">
                    <div className="flex items-baseline justify-between gap-2 text-xs">
                      <span className="font-semibold text-[#0B1B2B]">
                        {formatBucketLabel(b.label, lang, b.id)}
                      </span>
                      <span className="font-mono text-[11px] text-[#4A6073] tabular-nums">
                        {b.actualPct}% / {b.targetPct}%
                      </span>
                    </div>
                    <div className="h-1.5 rounded-full bg-[#EDF4F8] overflow-hidden">
                      <div
                        className={`h-full rounded-full ${
                          b.status === 'melebihi'
                            ? 'bg-red-600'
                            : b.status === 'mendekati'
                              ? 'bg-amber-500'
                              : 'bg-[#0B4F7A]'
                        }`}
                        style={{ width: `${Math.min(100, Math.max(0, b.actualPct))}%` }}
                      />
                    </div>
                    <p className="font-mono text-xs text-[#263B4F] tabular-nums">
                      {fmtMoney(b.actualAmount)}{' '}
                      <span className="text-[10.5px] text-[#5E7385]">
                        ({isEn ? 'target' : 'acuan'} {fmtMoney(b.targetAmount)})
                      </span>
                    </p>
                  </div>
                ))}
              </div>
            </section>

            {/* Category Breakdown vs Budgets */}
            {includeBudgets && (
              <section className="space-y-3 break-inside-avoid">
                <h4 className="font-display text-base font-semibold text-[#0B1B2B] border-b border-[#DCE5EC] pb-1.5">
                  {isEn ? 'Expense Breakdown vs Budget' : 'Realisasi Pengeluaran per Kategori'}
                </h4>
                <table className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="bg-[#F4F8FB] border-b border-[#DCE5EC]">
                      <th scope="col" className="px-3 py-2 text-left font-semibold text-[#0B1B2B]">
                        {isEn ? 'Category' : 'Kategori'}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold text-[#0B1B2B]">
                        {isEn ? 'Actual' : 'Realisasi'}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold text-[#0B1B2B]">
                        {isEn ? 'Budget Cap' : 'Batas Anggaran'}
                      </th>
                      <th scope="col" className="px-3 py-2 text-right font-semibold text-[#0B1B2B]">
                        {isEn ? 'Status' : 'Status'}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#E6EEF4]">
                    {EXPENSE_CATEGORIES.map((cat) => {
                      const spent = summary.byExpenseCategory[cat] || 0;
                      const cap = budgets[cat] || 0;
                      const over = cap > 0 && spent > cap;
                      return (
                        <tr key={cat}>
                          <td className="px-3 py-2 font-medium text-[#0B1B2B]">
                            {formatCashflowCategory(cat, lang)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums">
                            {fmtMoney(spent)}
                          </td>
                          <td className="px-3 py-2 text-right font-mono tabular-nums text-[#4A6073]">
                            {cap > 0 ? fmtMoney(cap) : '—'}
                          </td>
                          <td
                            className={`px-3 py-2 text-right font-medium ${
                              over ? 'text-red-700' : 'text-[#0B4F7A]'
                            }`}
                          >
                            {cap > 0
                              ? over
                                ? isEn
                                  ? 'Over budget'
                                  : 'Melebihi batas'
                                : `${Math.round((spent / cap) * 100)}%`
                              : isEn
                                ? 'No cap'
                                : 'Belum diatur'}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </section>
            )}

            {/* Wallets & Savings Goals */}
            {includeWalletsGoals && (walletSummaries.length > 0 || goals.length > 0) && (
              <section className="grid grid-cols-1 sm:grid-cols-2 gap-6 break-inside-avoid">
                <div className="space-y-2.5">
                  <div className="flex items-baseline justify-between border-b border-[#DCE5EC] pb-1.5">
                    <h4 className="font-display text-base font-semibold text-[#0B1B2B]">
                      {isEn ? 'Wallet Balances' : 'Saldo Dompet & Rekening'}
                    </h4>
                    <span className="font-mono text-xs font-semibold text-[#0B4F7A] tabular-nums">
                      {fmtMoney(totalWalletBalance)}
                    </span>
                  </div>
                  <ul className="divide-y divide-[#E6EEF4] text-xs">
                    {walletSummaries.map((item) => (
                      <li key={item.id} className="py-1.5 flex items-center justify-between gap-2">
                        <span className="text-[#263B4F]">
                          {localizeDefaultWalletName(item.name, lang)}
                        </span>
                        <span className="font-mono font-medium text-[#0B1B2B] tabular-nums">
                          {fmtMoney(item.currentBalance)}
                        </span>
                      </li>
                    ))}
                  </ul>
                </div>

                <div className="space-y-2.5">
                  <h4 className="font-display text-base font-semibold text-[#0B1B2B] border-b border-[#DCE5EC] pb-1.5">
                    {isEn ? 'Savings Goals' : 'Target Tabungan'}
                  </h4>
                  {goals.length === 0 ? (
                    <p className="text-xs text-[#5E7385]">
                      {isEn ? 'No active savings goals.' : 'Belum ada target tabungan.'}
                    </p>
                  ) : (
                    <ul className="divide-y divide-[#E6EEF4] text-xs">
                      {goals.map((g) => {
                        const pct =
                          g.targetAmount > 0
                            ? Math.min(100, Math.round((g.currentAmount / g.targetAmount) * 100))
                            : 0;
                        return (
                          <li key={g.id} className="py-1.5 flex items-center justify-between gap-2">
                            <span className="text-[#263B4F] truncate">{g.title}</span>
                            <span className="font-mono text-[11px] text-[#0B1B2B] tabular-nums shrink-0">
                              {fmtMoney(g.currentAmount)} / {fmtMoney(g.targetAmount)} ({pct}%)
                            </span>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </div>
              </section>
            )}

            {/* Itemized Transactions */}
            {includeTransactions && (
              <section className="space-y-3">
                <h4 className="font-display text-base font-semibold text-[#0B1B2B] border-b border-[#DCE5EC] pb-1.5">
                  {isEn
                    ? `Itemized Transactions (${monthTxs.length})`
                    : `Rincian Transaksi Bulan Ini (${monthTxs.length})`}
                </h4>
                {monthTxs.length === 0 ? (
                  <p className="text-xs text-[#5E7385]">
                    {isEn
                      ? `No recorded transactions for ${monthLabel}.`
                      : `Belum ada transaksi tercatat pada ${monthLabel}.`}
                  </p>
                ) : (
                  <table className="w-full text-xs border-collapse">
                    <thead>
                      <tr className="bg-[#F4F8FB] border-b border-[#DCE5EC]">
                        <th scope="col" className="px-2.5 py-2 text-left font-semibold text-[#0B1B2B]">
                          {isEn ? 'Date' : 'Tanggal'}
                        </th>
                        <th scope="col" className="px-2.5 py-2 text-left font-semibold text-[#0B1B2B]">
                          {isEn ? 'Description' : 'Keterangan'}
                        </th>
                        <th scope="col" className="px-2.5 py-2 text-left font-semibold text-[#0B1B2B]">
                          {isEn ? 'Category & Wallet' : 'Kategori & Dompet'}
                        </th>
                        <th scope="col" className="px-2.5 py-2 text-right font-semibold text-[#0B1B2B]">
                          {isEn ? 'Amount' : 'Nominal'}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E6EEF4]">
                      {monthTxs.map((tx) => (
                        <tr key={tx.id}>
                          <td className="px-2.5 py-2 font-mono text-[11px] text-[#4A6073] whitespace-nowrap tabular-nums">
                            {fmtDate(tx.date)}
                          </td>
                          <td className="px-2.5 py-2 text-[#0B1B2B]">
                            <p className="font-medium">{tx.title}</p>
                            {tx.notes && <p className="text-[10.5px] text-[#5E7385]">{tx.notes}</p>}
                          </td>
                          <td className="px-2.5 py-2 text-[#4A6073] whitespace-nowrap">
                            {formatCashflowCategory(tx.category, lang)} ·{' '}
                            {walletNameById.get(txWalletMap[tx.id]) || fallbackWallet}
                          </td>
                          <td
                            className={`px-2.5 py-2 text-right font-mono font-medium whitespace-nowrap tabular-nums ${
                              tx.type === 'income' ? 'text-[#0B4F7A]' : 'text-[#0B1B2B]'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {fmtMoney(tx.amount)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
              </section>
            )}

            <footer className="pt-4 border-t border-[#DCE5EC] flex flex-wrap items-center justify-between gap-2 text-[10.5px] text-[#5E7385]">
              <span>
                {isEn
                  ? 'Generated privately from Wawasan Praktis Finance Book.'
                  : 'Dibuat secara privat dari Buku Keuangan Wawasan Praktis.'}
              </span>
              <span className="font-mono">{SITE_INFO.domain}</span>
            </footer>
          </div>
        </div>
      </div>
    </div>
  );
}
