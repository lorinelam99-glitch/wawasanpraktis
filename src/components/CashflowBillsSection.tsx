import { useMemo, useState } from 'react';
import {
  AlertCircle,
  CalendarClock,
  Check,
  CheckCircle2,
  Plus,
  Receipt,
  Trash2,
  Undo2,
} from 'lucide-react';
import {
  BILL_KIND_LABELS,
  BILL_PRESETS,
  summarizeMonthlyBills,
  type BillKind,
  type RecurringBill,
} from '../utils/cashflowExtras';
import { getMonthLabelId } from '../utils/cashflowLogic';
import {
  DEFAULT_USD_TO_IDR,
  formatMoney,
  getActiveCurrency,
  getCurrencyUnitLabel,
  parseMoneyInputToIdr,
  sanitizeMoneyInputDisplay,
} from '../utils/currency';
import {
  BILL_KIND_LABELS_EN,
  formatMonthEn,
  localizeDefaultWalletName,
  type SiteLang,
} from '../utils/i18n';

interface CashflowBillsSectionProps {
  bills: RecurringBill[];
  monthKey: string;
  selectedWalletName: string;
  onAddBill: (bill: Omit<RecurringBill, 'id' | 'paidMonths'>) => void;
  onTogglePaid: (billId: string, monthKey: string) => void;
  onRecordBillAndMarkPaid: (bill: RecurringBill, monthKey: string, dueDateIso: string) => Promise<void>;
  onDeleteBill: (billId: string) => void;
  lang?: SiteLang;
  usdToIdr?: number;
}

const BILL_PRESET_LABELS_EN: Record<string, string> = {
  'Listrik (PLN)': 'Electricity',
  'Internet Rumah': 'Home Internet',
  'Air (PDAM)': 'Water Utility',
  'BPJS Kesehatan': 'Health Insurance',
  'Iuran Sekolah Anak': 'School Tuition',
  'Cicilan Rumah (KPR)': 'Mortgage Payment',
  'Cicilan Kendaraan': 'Auto Loan',
};

function formatDueHint(
  isPaid: boolean,
  dueDay: number,
  daysUntilDue: number | null,
  lang: SiteLang
): string {
  if (lang === 'en') {
    if (isPaid) return `Day ${dueDay} · Paid`;
    if (daysUntilDue === null) return `Due day ${dueDay}`;
    if (daysUntilDue < 0) return `Day ${dueDay} · ${Math.abs(daysUntilDue)}d overdue`;
    if (daysUntilDue === 0) return `Day ${dueDay} · Due today`;
    if (daysUntilDue <= 5) return `Day ${dueDay} · Due in ${daysUntilDue}d`;
    return `Due day ${dueDay}`;
  }
  if (isPaid) return `Tgl ${dueDay} · Lunas`;
  if (daysUntilDue === null) return `Jatuh tempo tgl ${dueDay}`;
  if (daysUntilDue < 0) return `Tgl ${dueDay} · Terlambat ${Math.abs(daysUntilDue)} hari`;
  if (daysUntilDue === 0) return `Tgl ${dueDay} · Jatuh tempo hari ini`;
  if (daysUntilDue <= 5) return `Tgl ${dueDay} · H-${daysUntilDue}`;
  return `Jatuh tempo tgl ${dueDay}`;
}

export function CashflowBillsSection({
  bills,
  monthKey,
  selectedWalletName,
  onAddBill,
  onTogglePaid,
  onRecordBillAndMarkPaid,
  onDeleteBill,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: CashflowBillsSectionProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const unitLabel = getCurrencyUnitLabel(currency);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const [showForm, setShowForm] = useState(false);
  const [kind, setKind] = useState<BillKind>('tagihan');
  const [title, setTitle] = useState('');
  const [amountInput, setAmountInput] = useState('');
  const [dueDay, setDueDay] = useState('15');
  const [totalInstallments, setTotalInstallments] = useState('');
  const [paidBefore, setPaidBefore] = useState('');
  const [recordingId, setRecordingId] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');

  const todayIso = useMemo(() => new Date().toISOString().slice(0, 10), []);
  const summary = useMemo(
    () => summarizeMonthlyBills(bills, monthKey, todayIso),
    [bills, monthKey, todayIso]
  );
  const monthLabel = isEn ? formatMonthEn(monthKey) : getMonthLabelId(monthKey);
  const displayWalletName = localizeDefaultWalletName(selectedWalletName, lang);

  const getPresetLabel = (rawTitle: string) =>
    isEn ? BILL_PRESET_LABELS_EN[rawTitle] || rawTitle : rawTitle;
  const getBillKindLabel = (k: BillKind) =>
    isEn ? BILL_KIND_LABELS_EN[k] || BILL_KIND_LABELS[k] : BILL_KIND_LABELS[k];

  const handleApplyPreset = (preset: { title: string; kind: BillKind; dueDay: number }) => {
    setShowForm(true);
    setTitle(getPresetLabel(preset.title));
    setKind(preset.kind);
    setDueDay(String(preset.dueDay));
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = title.trim();
    const amount = parseMoneyInputToIdr(amountInput, currency, usdToIdr);
    const parsedDay = Math.max(1, Math.min(31, Math.round(Number(dueDay) || 1)));
    if (!cleanTitle || amount <= 0) return;

    const totalTenor =
      kind === 'cicilan' ? Math.max(0, Math.round(Number(totalInstallments) || 0)) : 0;
    const priorPaid =
      kind === 'cicilan' ? Math.max(0, Math.round(Number(paidBefore) || 0)) : 0;

    onAddBill({
      title: cleanTitle.slice(0, 60),
      kind,
      amount,
      dueDay: parsedDay,
      ...(totalTenor > 0 ? { totalInstallments: totalTenor } : {}),
      ...(priorPaid > 0 ? { paidBefore: priorPaid } : {}),
    });

    setTitle('');
    setAmountInput('');
    setTotalInstallments('');
    setPaidBefore('');
    setShowForm(false);
    setFeedback(isEn ? 'Bill schedule added.' : 'Jadwal tagihan berhasil ditambahkan.');
    window.setTimeout(() => setFeedback(''), 2500);
  };

  const handleRecordAndPay = async (bill: RecurringBill, dueDateIso: string) => {
    setRecordingId(bill.id);
    setFeedback('');
    try {
      await onRecordBillAndMarkPaid(bill, monthKey, dueDateIso);
      setFeedback(
        isEn
          ? `${bill.title} recorded to cash flow (${displayWalletName}) & marked paid.`
          : `${bill.title} dicatat ke arus kas (${displayWalletName}) & ditandai lunas.`
      );
      window.setTimeout(() => setFeedback(''), 3000);
    } catch {
      setFeedback(
        isEn
          ? 'Failed to record payment to cash flow.'
          : 'Gagal mencatat pembayaran ke arus kas.'
      );
    } finally {
      setRecordingId(null);
    }
  };

  return (
    <section
      aria-label={isEn ? 'Recurring bills and installments' : 'Tagihan jatuh tempo dan cicilan rumah tangga'}
      className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5"
    >
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="space-y-1">
          <div className="flex items-center gap-2 text-[#0B4F7A] dark:text-[#2DD4BF]">
            <CalendarClock className="w-4 h-4 shrink-0" aria-hidden="true" />
            <h2 className="font-display text-xl sm:text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Bills & Installments' : 'Tagihan & Cicilan'}
            </h2>
          </div>
          <p className="text-xs sm:text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            {isEn
              ? `Track monthly due dates, remaining installment terms, and record payments straight into ${monthLabel}.`
              : `Pantau jatuh tempo bulanan, sisa tenor cicilan, dan catat pembayaran langsung ke arus kas ${monthLabel}.`}
          </p>
        </div>

        <button
          type="button"
          onClick={() => setShowForm((v) => !v)}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer print:hidden"
        >
          <Plus className="w-3.5 h-3.5" aria-hidden="true" />
          <span>
            {showForm
              ? isEn
                ? 'Close Form'
                : 'Tutup Form'
              : isEn
                ? 'Add Schedule'
                : 'Tambah Jadwal'}
          </span>
        </button>
      </div>

      {/* Quick summary metrics */}
      {bills.length > 0 && (
        <div className="space-y-3 pt-1">
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
            <div className="rounded-xl bg-[#F4F8FB] dark:bg-[#132436] border border-[#E2EAF0] dark:border-[#1E344A] px-4 py-3">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Total This Month' : 'Total Bulan Ini'}
              </p>
              <p className="font-mono text-base font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums mt-0.5">
                {fmtMoney(summary.totalDue)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F4F8FB] dark:bg-[#132436] border border-[#E2EAF0] dark:border-[#1E344A] px-4 py-3">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Paid' : 'Sudah Dibayar'}
              </p>
              <p className="font-mono text-base font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums mt-0.5">
                {fmtMoney(summary.totalPaid)}
              </p>
            </div>
            <div className="rounded-xl bg-[#F4F8FB] dark:bg-[#132436] border border-[#E2EAF0] dark:border-[#1E344A] px-4 py-3">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn
                  ? `Unpaid (${summary.unpaidCount})${summary.overdueCount > 0 ? ` · ${summary.overdueCount} overdue` : ''}`
                  : `Belum Lunas (${summary.unpaidCount})${summary.overdueCount > 0 ? ` · ${summary.overdueCount} terlambat` : ''}`}
              </p>
              <p
                className={`font-mono text-base font-semibold tabular-nums mt-0.5 ${
                  summary.overdueCount > 0
                    ? 'text-[#B91C1C] dark:text-[#F87171]'
                    : 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                }`}
              >
                {fmtMoney(summary.totalRemaining)}
              </p>
            </div>
          </div>

          <div className="space-y-1">
            <div className="flex items-center justify-between text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              <span>
                {isEn ? `${monthLabel} payment progress` : `Progres pembayaran ${monthLabel}`}
              </span>
              <span className="font-mono tabular-nums font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                {summary.paidPct}%
              </span>
            </div>
            <div className="h-2 rounded-full bg-[#E6EEF4] dark:bg-[#182B3E] overflow-hidden">
              <div
                className="h-full rounded-full bg-[#0B4F7A] dark:bg-[#14B8A6] transition-all duration-300"
                style={{ width: `${summary.paidPct}%` }}
              />
            </div>
          </div>
        </div>
      )}

      {/* Add bill / installment form */}
      {showForm && (
        <form
          onSubmit={handleSubmit}
          className="rounded-xl border border-[#D4E2EC] dark:border-[#24405B] bg-[#F7FAFC] dark:bg-[#112233] p-4 sm:p-5 space-y-4 print:hidden"
        >
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div className="inline-flex p-0.5 bg-[#E6EEF4] dark:bg-[#0B1B2B] rounded-lg">
              {(['tagihan', 'cicilan'] as BillKind[]).map((item) => (
                <button
                  key={item}
                  type="button"
                  onClick={() => setKind(item)}
                  className={`px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                    kind === item
                      ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                      : 'text-[#4A6073] dark:text-[#8DA3B6]'
                  }`}
                >
                  {getBillKindLabel(item)}
                </button>
              ))}
            </div>

            <div className="flex flex-wrap gap-1.5">
              {BILL_PRESETS.map((preset) => (
                <button
                  key={preset.title}
                  type="button"
                  onClick={() => handleApplyPreset(preset)}
                  className="text-xs px-2 py-1 rounded-md border border-[#DCE5EC] dark:border-[#24405B] text-[#263B4F] dark:text-[#C4D4E2] hover:bg-white dark:hover:bg-[#193047] transition-colors cursor-pointer"
                >
                  {getPresetLabel(preset.title)}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
            <div className="sm:col-span-5 space-y-1">
              <label className="text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Bill / Installment Name' : 'Nama Tagihan / Cicilan'}
              </label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={
                  isEn
                    ? kind === 'cicilan'
                      ? 'e.g. Home Mortgage'
                      : 'e.g. Electricity'
                    : kind === 'cicilan'
                      ? 'Mis. Cicilan Rumah (KPR)'
                      : 'Mis. Listrik (PLN)'
                }
                maxLength={60}
                required
                className="w-full px-3 py-2 text-sm rounded-lg border border-[#CFDCE6] dark:border-[#25405A] bg-white dark:bg-[#0B1B2B] text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:ring-2 focus:ring-[#0B4F7A]/30 dark:focus:ring-[#2DD4BF]/30"
              />
            </div>

            <div className="sm:col-span-4 space-y-1">
              <label className="text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? `Monthly Amount (${unitLabel})` : `Nominal per Bulan (${unitLabel})`}
              </label>
              <input
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={amountInput}
                onChange={(e) => setAmountInput(sanitizeMoneyInputDisplay(e.target.value, currency))}
                placeholder={isEn ? '35' : '500.000'}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#CFDCE6] dark:border-[#25405A] bg-white dark:bg-[#0B1B2B] text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:ring-2 focus:ring-[#0B4F7A]/30 dark:focus:ring-[#2DD4BF]/30"
              />
            </div>

            <div className="sm:col-span-3 space-y-1">
              <label className="text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Due Day (1–31)' : 'Jatuh Tempo (Tgl 1–31)'}
              </label>
              <input
                type="number"
                min={1}
                max={31}
                value={dueDay}
                onChange={(e) => setDueDay(e.target.value)}
                required
                className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#CFDCE6] dark:border-[#25405A] bg-white dark:bg-[#0B1B2B] text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:ring-2 focus:ring-[#0B4F7A]/30 dark:focus:ring-[#2DD4BF]/30"
              />
            </div>
          </div>

          {kind === 'cicilan' && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Total Term (months, optional)' : 'Total Tenor (bulan, opsional)'}
                </label>
                <input
                  type="number"
                  min={1}
                  max={360}
                  value={totalInstallments}
                  onChange={(e) => setTotalInstallments(e.target.value)}
                  placeholder={isEn ? 'e.g. 12 or 60' : 'Mis. 12 atau 60'}
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#CFDCE6] dark:border-[#25405A] bg-white dark:bg-[#0B1B2B] text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:ring-2 focus:ring-[#0B4F7A]/30 dark:focus:ring-[#2DD4BF]/30"
                />
              </div>
              <div className="space-y-1">
                <label className="text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Already Paid Before (count)' : 'Sudah Terbayar Sebelumnya (kali)'}
                </label>
                <input
                  type="number"
                  min={0}
                  max={359}
                  value={paidBefore}
                  onChange={(e) => setPaidBefore(e.target.value)}
                  placeholder="0"
                  className="w-full px-3 py-2 text-sm font-mono tabular-nums rounded-lg border border-[#CFDCE6] dark:border-[#25405A] bg-white dark:bg-[#0B1B2B] text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:ring-2 focus:ring-[#0B4F7A]/30 dark:focus:ring-[#2DD4BF]/30"
                />
              </div>
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-1">
            <button
              type="button"
              onClick={() => setShowForm(false)}
              className="px-3.5 py-2 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="submit"
              className="px-4 py-2 text-xs font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-lg transition-colors cursor-pointer"
            >
              {isEn ? 'Save Schedule' : 'Simpan Jadwal'}
            </button>
          </div>
        </form>
      )}

      {feedback && (
        <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]" role="status">
          {feedback}
        </p>
      )}

      {/* List or calm empty state */}
      {bills.length === 0 ? (
        <div className="rounded-xl border border-dashed border-[#CBD8E2] dark:border-[#24405B] px-5 py-7 text-center space-y-3">
          <Receipt className="w-6 h-6 mx-auto text-[#4A6073] dark:text-[#8DA3B6] opacity-70" aria-hidden="true" />
          <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] max-w-md mx-auto">
            {isEn
              ? 'No bills or installments scheduled yet. Add recurring payments to stay ahead of due dates and remaining loan terms.'
              : 'Belum ada jadwal tagihan atau cicilan. Tambahkan tagihan rutin agar tanggal jatuh tempo dan sisa tenor rumah tangga selalu terpantau.'}
          </p>
          <div className="flex flex-wrap justify-center gap-2 pt-1 print:hidden">
            {BILL_PRESETS.slice(0, 4).map((preset) => (
              <button
                key={preset.title}
                type="button"
                onClick={() => handleApplyPreset(preset)}
                className="text-xs font-medium px-3 py-1.5 rounded-lg border border-[#DCE5EC] dark:border-[#24405B] text-[#0B4F7A] dark:text-[#2DD4BF] hover:bg-[#F0F6FA] dark:hover:bg-[#16293C] transition-colors cursor-pointer"
              >
                + {getPresetLabel(preset.title)}
              </button>
            ))}
          </div>
        </div>
      ) : (
        <div className="divide-y divide-[#E6EEF4] dark:divide-[#1E344A] border border-[#E6EEF4] dark:border-[#1E344A] rounded-xl overflow-hidden">
          {summary.items.map((item) => {
            const { bill, isPaid, dueDayClamped, dueDateIso, daysUntilDue, status, installmentsDone, installmentsTotal, remainingBalance, isFinished } = item;
            const dueHint = formatDueHint(isPaid, dueDayClamped, daysUntilDue, lang);
            const installmentPct =
              installmentsTotal > 0 ? Math.min(100, Math.round((installmentsDone / installmentsTotal) * 100)) : 0;

            return (
              <div
                key={bill.id}
                className={`p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 transition-colors ${
                  isPaid ? 'bg-[#F8FBFD] dark:bg-[#0C1927]/70' : 'bg-white dark:bg-[#0F1E2E]'
                }`}
              >
                <div className="min-w-0 flex-1 space-y-1.5">
                  <div className="flex flex-wrap items-center gap-2">
                    {status === 'overdue' ? (
                      <AlertCircle className="w-4 h-4 text-[#B91C1C] dark:text-[#F87171] shrink-0" aria-hidden="true" />
                    ) : isPaid ? (
                      <CheckCircle2 className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" aria-hidden="true" />
                    ) : (
                      <CalendarClock className="w-4 h-4 text-[#4A6073] dark:text-[#8DA3B6] shrink-0" aria-hidden="true" />
                    )}
                    <span
                      className={`text-sm font-medium ${
                        isPaid
                          ? 'line-through text-[#647A8E] dark:text-[#7890A4]'
                          : 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                      }`}
                    >
                      {bill.title}
                    </span>
                    <span className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                      · {getBillKindLabel(bill.kind)}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-xs">
                    <span
                      className={`font-mono tabular-nums ${
                        status === 'overdue'
                          ? 'font-medium text-[#B91C1C] dark:text-[#F87171]'
                          : status === 'due_soon'
                          ? 'font-medium text-[#0B4F7A] dark:text-[#2DD4BF]'
                          : 'text-[#4A6073] dark:text-[#8DA3B6]'
                      }`}
                    >
                      {dueHint}
                    </span>
                    {installmentsTotal > 0 && (
                      <span className="font-mono tabular-nums text-[#4A6073] dark:text-[#8DA3B6]">
                        {isFinished
                          ? isEn
                            ? `Paid off (${installmentsTotal}/${installmentsTotal})`
                            : `Cicilan lunas (${installmentsTotal}/${installmentsTotal})`
                          : isEn
                            ? `Term ${installmentsDone}/${installmentsTotal} · Bal. ${fmtMoney(remainingBalance)}`
                            : `Tenor ${installmentsDone}/${installmentsTotal} · Sisa ${fmtMoney(remainingBalance)}`}
                      </span>
                    )}
                  </div>

                  {installmentsTotal > 0 && (
                    <div className="max-w-xs h-1.5 rounded-full bg-[#E6EEF4] dark:bg-[#182B3E] overflow-hidden">
                      <div
                        className="h-full rounded-full bg-[#0B4F7A] dark:bg-[#2DD4BF] transition-all"
                        style={{ width: `${installmentPct}%` }}
                      />
                    </div>
                  )}
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center justify-between sm:justify-end gap-2 shrink-0">
                  <span className="font-mono text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums mr-1">
                    {fmtMoney(bill.amount)}
                  </span>

                  <div className="flex items-center gap-1.5 print:hidden">
                    {!isPaid ? (
                      <>
                        <button
                          type="button"
                          disabled={recordingId === bill.id}
                          onClick={() => void handleRecordAndPay(bill, dueDateIso)}
                          title={
                            isEn
                              ? `Record as expense in ${displayWalletName} & mark paid`
                              : `Catat sebagai pengeluaran di ${displayWalletName} & tandai lunas`
                          }
                          className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-lg transition-colors disabled:opacity-50 whitespace-nowrap cursor-pointer"
                        >
                          <Check className="w-3.5 h-3.5" aria-hidden="true" />
                          <span>
                            {recordingId === bill.id
                              ? isEn
                                ? 'Saving...'
                                : 'Menyimpan...'
                              : isEn
                                ? 'Record & Paid'
                                : 'Catat & Lunas'}
                          </span>
                        </button>
                        <button
                          type="button"
                          onClick={() => onTogglePaid(bill.id, monthKey)}
                          className="px-2.5 py-1.5 text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2] border border-[#DCE5EC] dark:border-[#24405B] hover:bg-[#F0F6FA] dark:hover:bg-[#16293C] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                        >
                          {isEn ? 'Paid' : 'Lunas'}
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => onTogglePaid(bill.id, monthKey)}
                        className="inline-flex items-center gap-1 px-2.5 py-1.5 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] border border-[#DCE5EC] dark:border-[#24405B] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
                      >
                        <Undo2 className="w-3 h-3" aria-hidden="true" />
                        <span>{isEn ? 'Undo' : 'Batal'}</span>
                      </button>
                    )}

                    <button
                      type="button"
                      onClick={() => onDeleteBill(bill.id)}
                      aria-label={isEn ? `Delete ${bill.title}` : `Hapus ${bill.title}`}
                      className="p-1.5 text-[#647A8E] hover:text-[#B91C1C] dark:hover:text-[#F87171] transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-4 h-4" aria-hidden="true" />
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
