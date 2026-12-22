import { useState } from 'react';
import {
  ArrowLeftRight,
  Banknote,
  Landmark,
  PiggyBank,
  Plus,
  ShieldCheck,
  Smartphone,
  Trash2,
  Wallet,
} from 'lucide-react';
import {
  WALLET_KIND_LABELS,
  computeGoalProgress,
  type CashflowWallet,
  type SavingsGoal,
  type WalletBalanceSummary,
  type WalletKind,
  type WalletTransfer,
} from '../utils/cashflowExtras';
import { formatDateId } from '../utils/blogLogic';
import {
  DEFAULT_USD_TO_IDR,
  formatInputValueFromIdr,
  formatMoney,
  getActiveCurrency,
  getCurrencyUnitLabel,
  parseMoneyInputToIdr,
  sanitizeMoneyInputDisplay,
} from '../utils/currency';
import {
  WALLET_KIND_LABELS_EN,
  formatDateEn,
  localizeDefaultGoalTitle,
  localizeDefaultWalletName,
  type SiteLang,
} from '../utils/i18n';

interface CashflowWalletsAndGoalsProps {
  walletSummaries: WalletBalanceSummary[];
  totalBalance: number;
  goals: SavingsGoal[];
  transfers: WalletTransfer[];
  onAddWallet: (wallet: Omit<CashflowWallet, 'id'>) => void;
  onUpdateWalletInitial: (walletId: string, initialBalance: number) => void;
  onDeleteWallet: (walletId: string) => void;
  onAddTransfer: (transfer: Omit<WalletTransfer, 'id'>) => void;
  onDeleteTransfer: (transferId: string) => void;
  onAddGoal: (goal: Omit<SavingsGoal, 'id'>) => void;
  onAddGoalDeposit: (goalId: string, deltaAmount: number) => void;
  onDeleteGoal: (goalId: string) => void;
  lang?: SiteLang;
  usdToIdr?: number;
}

function WalletIcon({ kind }: { kind: WalletKind }) {
  switch (kind) {
    case 'bank':
      return <Landmark className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />;
    case 'ewallet':
      return <Smartphone className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />;
    case 'tabungan':
      return <PiggyBank className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />;
    default:
      return <Banknote className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />;
  }
}

export function CashflowWalletsAndGoals({
  walletSummaries,
  totalBalance,
  goals,
  transfers,
  onAddWallet,
  onUpdateWalletInitial,
  onDeleteWallet,
  onAddTransfer,
  onDeleteTransfer,
  onAddGoal,
  onAddGoalDeposit,
  onDeleteGoal,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: CashflowWalletsAndGoalsProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const unitLabel = getCurrencyUnitLabel(currency);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const [showWalletForm, setShowWalletForm] = useState(false);
  const [walletName, setWalletName] = useState('');
  const [walletKind, setWalletKind] = useState<WalletKind>('bank');
  const [walletInitial, setWalletInitial] = useState('');
  const [editingWalletId, setEditingWalletId] = useState<string | null>(null);

  const [showTransferForm, setShowTransferForm] = useState(false);
  const [transferFromId, setTransferFromId] = useState<string>(walletSummaries[0]?.id || '');
  const [transferToId, setTransferToId] = useState<string>(walletSummaries[1]?.id || '');
  const [transferAmount, setTransferAmount] = useState('');
  const [transferDate, setTransferDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [transferNotes, setTransferNotes] = useState('');
  const [transferError, setTransferError] = useState('');

  const [showGoalForm, setShowGoalForm] = useState(false);
  const [goalTitle, setGoalTitle] = useState('');
  const [goalTarget, setGoalTarget] = useState('');
  const [goalCurrent, setGoalCurrent] = useState('');
  const [goalMonthly, setGoalMonthly] = useState('');
  const [depositInputs, setDepositInputs] = useState<Record<string, string>>({});

  const openTransferForm = () => {
    setShowWalletForm(false);
    setTransferError('');
    setTransferFromId((prev) =>
      walletSummaries.some((w) => w.id === prev) ? prev : walletSummaries[0]?.id || ''
    );
    setTransferToId((prev) => {
      if (walletSummaries.some((w) => w.id === prev) && prev !== walletSummaries[0]?.id) {
        return prev;
      }
      return walletSummaries[1]?.id || walletSummaries[0]?.id || '';
    });
    setShowTransferForm((v) => !v);
  };

  const submitTransfer = (e: React.FormEvent) => {
    e.preventDefault();
    const amount = parseMoneyInputToIdr(transferAmount, currency, usdToIdr);
    if (!transferFromId || !transferToId) {
      setTransferError(
        isEn ? 'Select source and destination wallets.' : 'Pilih dompet asal dan tujuan.'
      );
      return;
    }
    if (transferFromId === transferToId) {
      setTransferError(
        isEn
          ? 'Source and destination wallets must be different.'
          : 'Dompet asal dan tujuan harus berbeda.'
      );
      return;
    }
    if (amount <= 0) {
      setTransferError(
        isEn
          ? 'Enter a transfer amount greater than $0.'
          : 'Masukkan nominal transfer lebih dari Rp 0.'
      );
      return;
    }
    setTransferError('');
    onAddTransfer({
      fromWalletId: transferFromId,
      toWalletId: transferToId,
      amount,
      date: transferDate || new Date().toISOString().slice(0, 10),
      notes: transferNotes.trim().slice(0, 80) || undefined,
    });
    setTransferAmount('');
    setTransferNotes('');
    setShowTransferForm(false);
  };

  const walletNameMap = new Map(
    walletSummaries.map((w) => [w.id, localizeDefaultWalletName(w.name, lang)])
  );
  const recentTransfers = [...transfers]
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.id.localeCompare(a.id))
    .slice(0, 5);

  const submitWallet = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = walletName.trim();
    if (!cleanName) return;
    onAddWallet({
      name: cleanName.slice(0, 40),
      kind: walletKind,
      initialBalance: parseMoneyInputToIdr(walletInitial, currency, usdToIdr),
    });
    setWalletName('');
    setWalletInitial('');
    setShowWalletForm(false);
  };

  const submitGoal = (e: React.FormEvent) => {
    e.preventDefault();
    const cleanTitle = goalTitle.trim();
    const targetAmount = parseMoneyInputToIdr(goalTarget, currency, usdToIdr);
    if (!cleanTitle || targetAmount <= 0) return;
    onAddGoal({
      title: cleanTitle.slice(0, 60),
      targetAmount,
      currentAmount: parseMoneyInputToIdr(goalCurrent, currency, usdToIdr),
      monthlyTarget: parseMoneyInputToIdr(goalMonthly, currency, usdToIdr),
    });
    setGoalTitle('');
    setGoalTarget('');
    setGoalCurrent('');
    setGoalMonthly('');
    setShowGoalForm(false);
  };

  const handleDeposit = (goalId: string) => {
    const amount = parseMoneyInputToIdr(depositInputs[goalId] || '', currency, usdToIdr);
    if (amount <= 0) return;
    onAddGoalDeposit(goalId, amount);
    setDepositInputs((prev) => ({ ...prev, [goalId]: '' }));
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start print:break-inside-avoid">
      {/* Separate Wallets & Accounts */}
      <div className="min-w-0 lg:col-span-6 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#0B4F7A] dark:text-[#2DD4BF] mb-1">
              <Wallet className="w-4 h-4" />
              <span className="text-xs font-medium">
                {isEn ? 'Separate Accounts' : 'Rekening Terpisah'}
              </span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Wallets & Accounts' : 'Dompet & Rekening'}
            </h2>
          </div>
          <div className="text-right">
            <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
              {isEn ? 'Combined Balance' : 'Total Saldo Gabungan'}
            </p>
            <p className="font-mono text-lg font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(totalBalance)}
            </p>
          </div>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
          {walletSummaries.map((w) => {
            const isEditing = editingWalletId === w.id;
            const displayWalletName = localizeDefaultWalletName(w.name, lang);
            const displayKind = isEn ? WALLET_KIND_LABELS_EN[w.kind] || WALLET_KIND_LABELS[w.kind] : WALLET_KIND_LABELS[w.kind];
            return (
              <div
                key={w.id}
                className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-2.5"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <WalletIcon kind={w.kind} />
                    <div className="min-w-0">
                      <p className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] truncate">
                        {displayWalletName}
                      </p>
                      <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
                        {displayKind} · {w.txCount} {isEn ? (w.txCount === 1 ? 'tx' : 'txs') : 'transaksi'}
                      </p>
                    </div>
                  </div>
                  {walletSummaries.length > 1 && (
                    <button
                      type="button"
                      onClick={() => onDeleteWallet(w.id)}
                      aria-label={isEn ? `Delete wallet ${displayWalletName}` : `Hapus dompet ${displayWalletName}`}
                      className="p-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 cursor-pointer print:hidden"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <p className="font-mono text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                  {fmtMoney(w.currentBalance)}
                </p>

                <div className="flex items-center justify-between gap-2 text-[11px] text-[#5E7385] dark:text-[#8DA3B6] print:hidden">
                  {isEditing ? (
                    <input
                      type="text"
                      inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                      aria-label={isEn ? `Opening balance ${displayWalletName}` : `Saldo awal ${displayWalletName}`}
                      autoFocus
                      defaultValue={formatInputValueFromIdr(w.initialBalance, currency, usdToIdr)}
                      placeholder={isEn ? `Opening balance (${unitLabel})` : `Saldo awal (${unitLabel})`}
                      onBlur={(e) => {
                        onUpdateWalletInitial(w.id, parseMoneyInputToIdr(e.target.value, currency, usdToIdr));
                        setEditingWalletId(null);
                      }}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter') {
                          onUpdateWalletInitial(
                            w.id,
                            parseMoneyInputToIdr((e.target as HTMLInputElement).value, currency, usdToIdr)
                          );
                          setEditingWalletId(null);
                        }
                      }}
                      className="w-full px-2 py-1 text-xs font-mono tabular-nums bg-white dark:bg-[#0F1E2E] border border-[#0B4F7A] rounded text-[#0B1B2B] dark:text-[#F0F6FA]"
                    />
                  ) : (
                    <>
                      <span className="font-mono tabular-nums truncate">
                        {isEn ? 'Opening: ' : 'Awal: '}{fmtMoney(w.initialBalance)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEditingWalletId(w.id)}
                        className="text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline shrink-0 cursor-pointer"
                      >
                        {isEn ? 'Edit' : 'Ubah'}
                      </button>
                    </>
                  )}
                </div>
              </div>
            );
          })}
        </div>

        <div className="space-y-4 print:hidden">
          {showWalletForm ? (
            <form onSubmit={submitWallet} className="rounded-xl bg-[#EDF4F8]/70 dark:bg-[#132638] p-4 space-y-3">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  value={walletName}
                  onChange={(e) => setWalletName(e.target.value)}
                  placeholder={isEn ? 'e.g. Checking Account / GoPay' : 'Mis. BCA Tabungan / DANA'}
                  className="px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                />
                <select
                  value={walletKind}
                  onChange={(e) => setWalletKind(e.target.value as WalletKind)}
                  className="px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                >
                  <option value="bank">{isEn ? 'Bank' : 'Bank'}</option>
                  <option value="ewallet">{isEn ? 'E-Wallet' : 'E-Wallet'}</option>
                  <option value="tunai">{isEn ? 'Cash' : 'Tunai'}</option>
                  <option value="tabungan">{isEn ? 'Savings' : 'Tabungan'}</option>
                </select>
              </div>
              <input
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={walletInitial}
                onChange={(e) => setWalletInitial(sanitizeMoneyInputDisplay(e.target.value, currency))}
                placeholder={isEn ? `Current opening balance (optional, ${unitLabel})` : `Saldo awal saat ini (opsional, ${unitLabel})`}
                className="w-full px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              />
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setShowWalletForm(false)}
                  className="px-3 py-1.5 text-xs text-[#4A6073] dark:text-[#8DA3B6] cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] rounded-lg cursor-pointer"
                >
                  {isEn ? 'Save Wallet' : 'Simpan Dompet'}
                </button>
              </div>
            </form>
          ) : showTransferForm ? (
            <form onSubmit={submitTransfer} className="rounded-xl bg-[#EDF4F8]/70 dark:bg-[#132638] p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? 'Transfer Between Wallets' : 'Pindah Saldo Antar Dompet'}
                </p>
                <span className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
                  {isEn ? 'Excluded from income/expense totals' : 'Tidak ubah total masuk/keluar'}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="space-y-1">
                  <span className="block text-[11px] text-[#4A6073] dark:text-[#8DA3B6]">
                    {isEn ? 'From Wallet' : 'Dari Dompet'}
                  </span>
                  <select
                    value={transferFromId}
                    onChange={(e) => {
                      setTransferFromId(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                  >
                    {walletSummaries.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localizeDefaultWalletName(w.name, lang)}
                      </option>
                    ))}
                  </select>
                </label>
                <label className="space-y-1">
                  <span className="block text-[11px] text-[#4A6073] dark:text-[#8DA3B6]">
                    {isEn ? 'To Wallet' : 'Ke Dompet'}
                  </span>
                  <select
                    value={transferToId}
                    onChange={(e) => {
                      setTransferToId(e.target.value);
                      if (transferError) setTransferError('');
                    }}
                    className="w-full px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                  >
                    {walletSummaries.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localizeDefaultWalletName(w.name, lang)}
                      </option>
                    ))}
                  </select>
                </label>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <input
                  type="text"
                  inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                  aria-label={isEn ? 'Transfer amount' : 'Nominal transfer saldo'}
                  value={transferAmount}
                  onChange={(e) => {
                    setTransferAmount(sanitizeMoneyInputDisplay(e.target.value, currency));
                    if (transferError) setTransferError('');
                  }}
                  placeholder={isEn ? `Amount (${unitLabel})` : `Nominal (${unitLabel})`}
                  className="px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                />
                <input
                  type="date"
                  aria-label={isEn ? 'Transfer date' : 'Tanggal transfer saldo'}
                  value={transferDate}
                  onChange={(e) => setTransferDate(e.target.value)}
                  className="px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                />
              </div>
              <input
                type="text"
                value={transferNotes}
                onChange={(e) => setTransferNotes(e.target.value)}
                placeholder={isEn ? 'Note (optional, e.g. Wallet top-up / ATM)' : 'Catatan (opsional, mis. Top up GoPay / tarik tunai)'}
                className="w-full px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              />
              {transferError && (
                <p className="text-[11px] text-red-700 dark:text-red-400" role="alert">
                  {transferError}
                </p>
              )}
              <div className="flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowTransferForm(false);
                    setTransferError('');
                  }}
                  className="px-3 py-1.5 text-xs text-[#4A6073] dark:text-[#8DA3B6] cursor-pointer"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
                <button
                  type="submit"
                  className="px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] rounded-lg cursor-pointer"
                >
                  {isEn ? 'Save Transfer' : 'Simpan Transfer'}
                </button>
              </div>
            </form>
          ) : (
            <div className="flex flex-wrap items-center gap-4">
              <button
                type="button"
                onClick={() => {
                  setShowTransferForm(false);
                  setShowWalletForm(true);
                }}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>{isEn ? 'Add Wallet or Account' : 'Tambah Dompet atau Rekening'}</span>
              </button>
              {walletSummaries.length >= 2 && (
                <button
                  type="button"
                  onClick={openTransferForm}
                  className="inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  <ArrowLeftRight className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Transfer Balance' : 'Pindah Saldo'}</span>
                </button>
              )}
            </div>
          )}

          {recentTransfers.length > 0 && (
            <div className="pt-4 border-t border-[#DCE5EC] dark:border-[#1E344A] space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <p className="text-[11px] font-medium text-[#4A6073] dark:text-[#8DA3B6]">
                  {isEn ? `Recent Transfers (${transfers.length})` : `Riwayat Transfer Terbaru (${transfers.length})`}
                </p>
                <span className="text-[11px] text-[#5E7385] dark:text-[#8298AC]">
                  {isEn ? 'Does not affect cash flow totals' : 'Tidak masuk hitungan masuk/keluar'}
                </span>
              </div>
              <ul className="divide-y divide-[#DCE5EC]/70 dark:divide-[#1E344A]/80">
                {recentTransfers.map((tr) => (
                  <li key={tr.id} className="py-2 flex items-center justify-between gap-3 text-xs">
                    <div className="min-w-0">
                      <p className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA] truncate">
                        {walletNameMap.get(tr.fromWalletId) || (isEn ? 'Wallet' : 'Dompet')} &rarr;{' '}
                        {walletNameMap.get(tr.toWalletId) || (isEn ? 'Wallet' : 'Dompet')}
                      </p>
                      <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6] truncate">
                        <span className="font-mono tabular-nums">
                          {isEn ? formatDateEn(tr.date, 'short') : formatDateId(tr.date, 'short')}
                        </span>
                        {tr.notes ? ` · ${tr.notes}` : ''}
                      </p>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="font-mono tabular-nums font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                        {fmtMoney(tr.amount)}
                      </span>
                      <button
                        type="button"
                        onClick={() => onDeleteTransfer(tr.id)}
                        aria-label={isEn ? 'Delete transfer record' : 'Hapus riwayat transfer'}
                        className="p-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </div>
      </div>

      {/* Savings Goals & Emergency Fund Progress */}
      <div className="min-w-0 lg:col-span-6 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5">
        <div className="flex items-start justify-between gap-3">
          <div>
            <div className="flex items-center gap-2 text-[#0B4F7A] dark:text-[#2DD4BF] mb-1">
              <ShieldCheck className="w-4 h-4" />
              <span className="text-xs font-medium">
                {isEn ? 'Emergency Fund & Plans' : 'Dana Darurat & Rencana'}
              </span>
            </div>
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Savings Goals' : 'Target Tabungan'}
            </h2>
          </div>
          <button
            type="button"
            onClick={() => setShowGoalForm((v) => !v)}
            className="inline-flex items-center gap-1 px-3 py-1.5 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] rounded-lg cursor-pointer print:hidden shrink-0"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>{isEn ? 'New Goal' : 'Target Baru'}</span>
          </button>
        </div>

        {showGoalForm && (
          <form onSubmit={submitGoal} className="rounded-xl bg-[#EDF4F8]/70 dark:bg-[#132638] p-4 space-y-3 print:hidden">
            <input
              type="text"
              value={goalTitle}
              onChange={(e) => setGoalTitle(e.target.value)}
              placeholder={isEn ? 'e.g. Kids Education Fund / Family Vacation' : 'Mis. Dana Pendidikan Anak / Liburan Keluarga'}
              className="w-full px-3 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
            />
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <input
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={goalTarget}
                onChange={(e) => setGoalTarget(sanitizeMoneyInputDisplay(e.target.value, currency))}
                placeholder={`Target (${unitLabel})`}
                className="px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA]"
              />
              <input
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={goalCurrent}
                onChange={(e) => setGoalCurrent(sanitizeMoneyInputDisplay(e.target.value, currency))}
                placeholder={isEn ? `Saved (${unitLabel})` : `Terkumpul (${unitLabel})`}
                className="px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA]"
              />
              <input
                type="text"
                inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                value={goalMonthly}
                onChange={(e) => setGoalMonthly(sanitizeMoneyInputDisplay(e.target.value, currency))}
                placeholder={isEn ? `Monthly (${unitLabel})` : `Setor/bln (${unitLabel})`}
                className="px-3 py-2 text-xs font-mono tabular-nums bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA]"
              />
            </div>
            <div className="flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setShowGoalForm(false)}
                className="px-3 py-1.5 text-xs text-[#4A6073] dark:text-[#8DA3B6] cursor-pointer"
              >
                {isEn ? 'Cancel' : 'Batal'}
              </button>
              <button
                type="submit"
                className="px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] rounded-lg cursor-pointer"
              >
                {isEn ? 'Save Goal' : 'Simpan Target'}
              </button>
            </div>
          </form>
        )}

        <div className="space-y-4">
          {goals.map((goal) => {
            const prog = computeGoalProgress(goal);
            const displayGoalTitle = localizeDefaultGoalTitle(goal.title, lang);
            return (
              <div
                key={goal.id}
                className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-3"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] flex items-center gap-1.5">
                      <span>{displayGoalTitle}</span>
                    </p>
                    <p className="text-xs font-mono text-[#4A6073] dark:text-[#8DA3B6] tabular-nums mt-0.5">
                      {fmtMoney(goal.currentAmount)} / {fmtMoney(goal.targetAmount)} · {prog.pct}%
                    </p>
                  </div>
                  {!goal.isEmergencyFund && (
                    <button
                      type="button"
                      onClick={() => onDeleteGoal(goal.id)}
                      aria-label={isEn ? `Delete goal ${displayGoalTitle}` : `Hapus target ${displayGoalTitle}`}
                      className="p-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 cursor-pointer print:hidden"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                <div className="h-2.5 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                  <div
                    className={`h-full rounded-full transition-[width] duration-300 ${
                      prog.reached ? 'bg-teal-600 dark:bg-teal-400' : 'bg-[#0B4F7A] dark:bg-[#14B8A6]'
                    }`}
                    style={{ width: `${prog.pct}%` }}
                  />
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
                  <span>
                    {prog.reached
                      ? isEn
                        ? 'Goal reached! Keep it up.'
                        : 'Target tercapai! Pertahankan.'
                      : isEn
                        ? `${fmtMoney(prog.remaining)} remaining${
                            prog.monthsToTarget ? ` · ~${prog.monthsToTarget} mo left` : ''
                          }`
                        : `Kurang ${fmtMoney(prog.remaining)}${
                            prog.monthsToTarget ? ` · ±${prog.monthsToTarget} bulan lagi` : ''
                          }`}
                  </span>

                  <div className="flex items-center gap-1.5 print:hidden">
                    <input
                      type="text"
                      inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                      aria-label={isEn ? `Add deposit for ${displayGoalTitle}` : `Tambah dana untuk ${displayGoalTitle}`}
                      value={depositInputs[goal.id] || ''}
                      onChange={(e) => {
                        setDepositInputs((prev) => ({
                          ...prev,
                          [goal.id]: sanitizeMoneyInputDisplay(e.target.value, currency),
                        }));
                      }}
                      placeholder={isEn ? 'Amount' : 'Nominal'}
                      className="w-24 px-2 py-1 text-[11px] font-mono tabular-nums bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded text-[#0B1B2B] dark:text-[#F0F6FA]"
                    />
                    <button
                      type="button"
                      onClick={() => handleDeposit(goal.id)}
                      className="px-2.5 py-1 text-[11px] font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] rounded cursor-pointer whitespace-nowrap"
                    >
                      {isEn ? '+ Add' : '+ Tambah'}
                    </button>
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}
