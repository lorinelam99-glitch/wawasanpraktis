import { useEffect, useMemo, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  LogIn,
  Plus,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type AccessRequest,
  type CashflowCategory,
  type CashflowInput,
  type CashflowTransaction,
  type CashflowTxType,
  type ToolSettings,
} from '../types/blog';
import {
  buildCashflowCsv,
  compute503020Breakdown,
  computeMonthlyTrend,
  filterTransactionsByMonth,
  formatRupiah,
  getCurrentMonthKey,
  getMonthLabelId,
  isValidPaymentUrl,
  parseRupiahInput,
  shiftMonthKey,
  summarizeMonthCashflow,
  validateCashflowInput,
} from '../utils/cashflowLogic';
import { formatDateId } from '../utils/blogLogic';
import {
  checkCashflowAccess,
  deleteCashflowTransaction,
  fetchCashflowTransactions,
  fetchOwnAccessRequest,
  fetchToolSettings,
  saveCashflowTransaction,
  submitAccessRequest,
} from '../lib/firebase';
import {
  createMidtransTransaction,
  fetchMidtransConfig,
  isValidMidtransRedirectUrl,
  loadMidtransSnapScript,
  verifyMidtransOrder,
  type MidtransPublicConfig,
} from '../lib/midtransClient';
import { SITE_INFO } from '../data/seedPosts';
import { FreeCalculators } from './FreeCalculators';
import { CashflowDemoPreview } from './CashflowDemoPreview';
import { CashflowTrendChart } from './CashflowTrendChart';

interface CashflowViewProps {
  user: User | null;
  isAdmin: boolean;
  onSignIn: () => Promise<void>;
}

const DEFAULT_EXPENSE_CAT: CashflowCategory = 'Kebutuhan';
const DEFAULT_INCOME_CAT: CashflowCategory = 'Gaji';

export function CashflowView({ user, isAdmin, onSignIn }: CashflowViewProps) {
  const [settings, setSettings] = useState<ToolSettings | null>(null);
  const [hasAccess, setHasAccess] = useState(false);
  const [accessChecked, setAccessChecked] = useState(false);
  const [ownRequest, setOwnRequest] = useState<AccessRequest | null>(null);

  // Per-user monthly budget caps (saved locally per account)
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [editingBudgets, setEditingBudgets] = useState(false);

  // Activation request form
  const [requestNote, setRequestNote] = useState('');
  const [requestSending, setRequestSending] = useState(false);
  const [requestMessage, setRequestMessage] = useState('');

  // Midtrans Snap state
  const [midtransCfg, setMidtransCfg] = useState<MidtransPublicConfig | null>(null);
  const [midtransBusy, setMidtransBusy] = useState(false);
  const [midtransOrderId, setMidtransOrderId] = useState<string>(() => {
    try {
      return sessionStorage.getItem('wp_cf_last_order') || '';
    } catch {
      return '';
    }
  });
  const [midtransStatus, setMidtransStatus] = useState('');
  const [showManualFallback, setShowManualFallback] = useState(false);

  // Full unlocked family cashflow tracker state
  const [transactions, setTransactions] = useState<CashflowTransaction[]>([]);
  const [monthKey, setMonthKey] = useState<string>(() => getCurrentMonthKey());
  const [filterType, setFilterType] = useState<'all' | CashflowTxType>('all');
  const [txForm, setTxForm] = useState<CashflowInput>({
    type: 'expense',
    category: DEFAULT_EXPENSE_CAT,
    title: '',
    amountInput: '',
    date: new Date().toISOString().slice(0, 10),
    notes: '',
  });
  const [txErrors, setTxErrors] = useState<Partial<Record<keyof CashflowInput, string>>>({});
  const [txSubmitting, setTxSubmitting] = useState(false);
  const [txStatus, setTxStatus] = useState('');

  useEffect(() => {
    void fetchToolSettings().then(setSettings);
    void fetchMidtransConfig().then(setMidtransCfg);
  }, []);

  useEffect(() => {
    if (!user) {
      setBudgets({});
      return;
    }
    try {
      const raw = localStorage.getItem(`wp_cf_budget_${user.uid}`);
      setBudgets(raw ? (JSON.parse(raw) as Record<string, number>) : {});
    } catch {
      setBudgets({});
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const loadAccess = async () => {
      if (!user) {
        if (active) {
          setHasAccess(false);
          setOwnRequest(null);
          setTransactions([]);
          setAccessChecked(true);
        }
        return;
      }
      if (isAdmin) {
        if (active) {
          setHasAccess(true);
          setAccessChecked(true);
        }
        const txs = await fetchCashflowTransactions(user.uid);
        if (active) setTransactions(txs);
        return;
      }
      const [allowed, req] = await Promise.all([
        checkCashflowAccess(user.uid),
        fetchOwnAccessRequest(user.uid),
      ]);
      if (!active) return;
      setHasAccess(allowed);
      setOwnRequest(req);
      setAccessChecked(true);
      if (allowed) {
        const txs = await fetchCashflowTransactions(user.uid);
        if (active) setTransactions(txs);
      }
    };
    void loadAccess();
    return () => {
      active = false;
    };
  }, [user, isAdmin]);

  const monthTxs = useMemo(
    () => filterTransactionsByMonth(transactions, monthKey),
    [transactions, monthKey]
  );

  const visibleTxs = useMemo(
    () => (filterType === 'all' ? monthTxs : monthTxs.filter((t) => t.type === filterType)),
    [monthTxs, filterType]
  );

  const summary = useMemo(() => summarizeMonthCashflow(monthTxs), [monthTxs]);
  const buckets = useMemo(
    () => compute503020Breakdown(summary.totalIncome, summary.byExpenseCategory),
    [summary]
  );
  const trendPoints = useMemo(
    () => computeMonthlyTrend(transactions, monthKey, 6),
    [transactions, monthKey]
  );

  const updateBudgetCap = (category: string, raw: string) => {
    const num = parseRupiahInput(raw);
    const next = { ...budgets, [category]: num };
    setBudgets(next);
    if (user) {
      try {
        localStorage.setItem(`wp_cf_budget_${user.uid}`, JSON.stringify(next));
      } catch {
        // ignore storage errors
      }
    }
  };

  const handleRequestSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      await onSignIn();
      return;
    }
    setRequestSending(true);
    setRequestMessage('');
    try {
      const created = await submitAccessRequest(user, requestNote);
      setOwnRequest(created);
      setRequestNote('');
      setRequestMessage(
        'Permintaan aktivasi terkirim. Pemilik akan mengaktifkan akses akun Anda setelah pembayaran terkonfirmasi.'
      );
    } catch (err) {
      setRequestMessage(
        err instanceof Error ? err.message : 'Gagal mengirim permintaan aktivasi.'
      );
    } finally {
      setRequestSending(false);
    }
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const validation = validateCashflowInput(txForm);
    if (!validation.valid) {
      setTxErrors(validation.errors);
      return;
    }
    setTxErrors({});
    setTxSubmitting(true);
    setTxStatus('');
    try {
      const saved = await saveCashflowTransaction(user.uid, txForm);
      setTransactions((prev) => [saved, ...prev]);
      setMonthKey(saved.monthKey);
      setTxForm((f) => ({
        ...f,
        title: '',
        amountInput: '',
        notes: '',
      }));
      setTxStatus('Transaksi berhasil disimpan.');
      window.setTimeout(() => setTxStatus(''), 2500);
    } catch (err) {
      setTxStatus(err instanceof Error ? err.message : 'Gagal menyimpan transaksi.');
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleDeleteTx = async (tx: CashflowTransaction) => {
    if (!user) return;
    try {
      await deleteCashflowTransaction(user.uid, tx.id);
      setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
    } catch {
      setTxStatus('Gagal menghapus transaksi.');
    }
  };

  const handleExportCsv = () => {
    const csv = buildCashflowCsv(monthTxs);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `arus-kas-keluarga-${monthKey}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleRefreshAccess = async () => {
    if (!user) return;
    const [allowed, req] = await Promise.all([
      isAdmin ? Promise.resolve(true) : checkCashflowAccess(user.uid),
      fetchOwnAccessRequest(user.uid),
    ]);
    setHasAccess(allowed);
    setOwnRequest(req);
    if (allowed) {
      const txs = await fetchCashflowTransactions(user.uid);
      setTransactions(txs);
    }
  };

  const rememberOrderId = (orderId: string) => {
    setMidtransOrderId(orderId);
    try {
      if (orderId) {
        sessionStorage.setItem('wp_cf_last_order', orderId);
      } else {
        sessionStorage.removeItem('wp_cf_last_order');
      }
    } catch {
      // ignore storage errors
    }
  };

  const handleVerifyOrder = async (targetOrderId?: string) => {
    if (!user) return;
    const oid = targetOrderId || midtransOrderId;
    if (!oid) return;
    setMidtransBusy(true);
    setMidtransStatus('Memeriksa status pembayaran...');
    try {
      const result = await verifyMidtransOrder(user, oid);
      if (result.activated || result.status === 'paid') {
        rememberOrderId('');
        setMidtransStatus('Pembayaran lunas! Mengaktifkan Arus Kas Keluarga...');
        await handleRefreshAccess();
      } else if (result.status === 'pending') {
        setMidtransStatus('Pembayaran masih menunggu diselesaikan. Silakan selesaikan di aplikasi pembayaran Anda lalu cek kembali.');
      } else if (result.status === 'expired') {
        rememberOrderId('');
        setMidtransStatus('Waktu pembayaran sudah berakhir. Silakan buat transaksi baru.');
      } else {
        rememberOrderId('');
        setMidtransStatus('Pembayaran belum berhasil atau dibatalkan.');
      }
    } catch (err) {
      setMidtransStatus(
        err instanceof Error ? err.message : 'Gagal memeriksa status pembayaran.'
      );
    } finally {
      setMidtransBusy(false);
    }
  };

  const handleMidtransPay = async () => {
    if (!user) {
      await onSignIn();
      return;
    }
    if (!midtransCfg?.configured || !midtransCfg.adminWriteReady) return;
    setMidtransBusy(true);
    setMidtransStatus('');
    try {
      const [created, snapLoaded] = await Promise.all([
        createMidtransTransaction(user),
        loadMidtransSnapScript(midtransCfg.snapJsUrl, midtransCfg.clientKey),
      ]);
      rememberOrderId(created.orderId);

      if (snapLoaded && window.snap) {
        window.snap.pay(created.token, {
          onSuccess: () => {
            void handleVerifyOrder(created.orderId);
          },
          onPending: () => {
            setMidtransStatus(
              'Transaksi dibuat dan menunggu pembayaran. Setelah membayar, klik Periksa Status Pembayaran.'
            );
            setMidtransBusy(false);
          },
          onError: () => {
            setMidtransStatus('Pembayaran gagal diproses. Silakan coba kembali.');
            setMidtransBusy(false);
          },
          onClose: () => {
            setMidtransBusy(false);
            void handleVerifyOrder(created.orderId);
          },
        });
        return;
      }

      if (isValidMidtransRedirectUrl(created.redirectUrl)) {
        window.location.assign(created.redirectUrl);
        return;
      }

      setMidtransStatus(
        'Jendela pembayaran Midtrans gagal dimuat. Pastikan koneksi stabil dan coba lagi.'
      );
    } catch (err) {
      setMidtransStatus(
        err instanceof Error ? err.message : 'Gagal memulai pembayaran Midtrans.'
      );
    } finally {
      setMidtransBusy(false);
    }
  };

  // Unlocked full family cash flow workspace
  if (hasAccess && user) {
    return (
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-16 space-y-10">
        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
          <div>
            <p className="font-mono text-xs text-[#0F5132] dark:text-[#34D399] mb-2">
              Data Privat · Hanya Akun Anda ({user.email})
            </p>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
              Arus Kas Keluarga
            </h1>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B] mt-2">
              Catat pemasukan dan pengeluaran rumah tangga setiap bulan serta pantau rasio 50/30/20 secara otomatis.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <div className="inline-flex items-center bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                aria-label="Bulan sebelumnya"
                className="p-2.5 text-[#4A5850] dark:text-[#94A39B] hover:bg-[#ECF1ED] dark:hover:bg-[#16221B] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-4 py-2 text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2] min-w-[140px] text-center whitespace-nowrap">
                {getMonthLabelId(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                aria-label="Bulan berikutnya"
                className="p-2.5 text-[#4A5850] dark:text-[#94A39B] hover:bg-[#ECF1ED] dark:hover:bg-[#16221B] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={monthTxs.length === 0}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] dark:hover:border-[#34D399] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>Ekspor CSV</span>
            </button>
          </div>
        </div>

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5">
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-2">
            <p className="text-xs font-medium text-[#4A5850] dark:text-[#94A39B]">Total Pemasukan</p>
            <p className="font-mono text-2xl font-semibold text-[#0F5132] dark:text-[#34D399] tabular-nums">
              {formatRupiah(summary.totalIncome)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-2">
            <p className="text-xs font-medium text-[#4A5850] dark:text-[#94A39B]">Total Pengeluaran</p>
            <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
              {formatRupiah(summary.totalExpense)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-2">
            <p className="text-xs font-medium text-[#4A5850] dark:text-[#94A39B]">
              {summary.netCashflow >= 0 ? 'Sisa Arus Kas (Surplus)' : 'Defisit Bulan Ini'}
            </p>
            <p
              className={`font-mono text-2xl font-semibold tabular-nums ${
                summary.netCashflow >= 0
                  ? 'text-[#0F5132] dark:text-[#34D399]'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {formatRupiah(summary.netCashflow)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-2">
            <p className="text-xs font-medium text-[#4A5850] dark:text-[#94A39B]">Rasio Tabungan</p>
            <p className="font-mono text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
              {summary.savingsRatePct}%
            </p>
          </div>
        </div>

        <CashflowTrendChart points={trendPoints} />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
          {/* Transaction Form */}
          <form
            onSubmit={(e) => void handleTxSubmit(e)}
            noValidate
            className="min-w-0 lg:col-span-5 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-5"
          >
            <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Catat Transaksi
            </h2>

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg">
              <button
                type="button"
                onClick={() =>
                  setTxForm((f) => ({ ...f, type: 'expense', category: DEFAULT_EXPENSE_CAT }))
                }
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  txForm.type === 'expense'
                    ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#4A5850] dark:text-[#94A39B]'
                }`}
              >
                Pengeluaran
              </button>
              <button
                type="button"
                onClick={() =>
                  setTxForm((f) => ({ ...f, type: 'income', category: DEFAULT_INCOME_CAT }))
                }
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  txForm.type === 'income'
                    ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                    : 'text-[#4A5850] dark:text-[#94A39B]'
                }`}
              >
                Pemasukan
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-title" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Keterangan
              </label>
              <input
                id="tx-title"
                type="text"
                value={txForm.title}
                onChange={(e) => {
                  setTxForm((f) => ({ ...f, title: e.target.value }));
                  if (txErrors.title) setTxErrors((er) => ({ ...er, title: undefined }));
                }}
                placeholder={txForm.type === 'income' ? 'Mis. Gaji bulanan' : 'Mis. Belanja dapur & sayur'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
              />
              {txErrors.title && <p className="text-xs text-red-700 dark:text-red-400">{txErrors.title}</p>}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="tx-amount" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                  Nominal (Rp)
                </label>
                <input
                  id="tx-amount"
                  type="text"
                  inputMode="numeric"
                  value={txForm.amountInput}
                  onChange={(e) => {
                    const num = parseRupiahInput(e.target.value);
                    setTxForm((f) => ({
                      ...f,
                      amountInput: num > 0 ? num.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : '',
                    }));
                    if (txErrors.amountInput) setTxErrors((er) => ({ ...er, amountInput: undefined }));
                  }}
                  placeholder="500.000"
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
                />
                {txErrors.amountInput && (
                  <p className="text-xs text-red-700 dark:text-red-400">{txErrors.amountInput}</p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tx-date" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                  Tanggal
                </label>
                <input
                  id="tx-date"
                  type="date"
                  value={txForm.date}
                  onChange={(e) => setTxForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-category" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Kategori
              </label>
              <select
                id="tx-category"
                value={txForm.category}
                onChange={(e) =>
                  setTxForm((f) => ({ ...f, category: e.target.value as CashflowCategory }))
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              >
                {(txForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                  <option key={cat} value={cat}>
                    {cat}
                  </option>
                ))}
              </select>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-notes" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                Catatan (opsional)
              </label>
              <input
                id="tx-notes"
                type="text"
                value={txForm.notes || ''}
                onChange={(e) => setTxForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder="Mis. Transfer rekening bersama"
                className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
              />
            </div>

            {txStatus && (
              <p className="text-xs text-[#0F5132] dark:text-[#34D399]" role="status">
                {txStatus}
              </p>
            )}

            <button
              type="submit"
              disabled={txSubmitting}
              className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>{txSubmitting ? 'Menyimpan...' : 'Simpan Transaksi'}</span>
            </button>
          </form>

          {/* 50/30/20 Breakdown */}
          <div className="min-w-0 lg:col-span-7 space-y-6">
            <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-5">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  Evaluasi Rasio 50/30/20
                </h2>
                <span className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                  Berdasarkan pemasukan bulan ini
                </span>
              </div>

              <div className="space-y-5">
                {buckets.map((bucket) => {
                  const barWidth = Math.min(100, Math.max(0, bucket.actualPct));
                  const barColor =
                    bucket.status === 'melebihi'
                      ? 'bg-red-600 dark:bg-red-400'
                      : bucket.status === 'mendekati'
                        ? 'bg-amber-600 dark:bg-amber-400'
                        : 'bg-[#0F5132] dark:bg-[#10B981]';
                  return (
                    <div key={bucket.id} className="space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                          {bucket.label}{' '}
                          <span className="text-xs text-[#5C6B63] dark:text-[#94A39B]">
                            (target {bucket.targetPct}%)
                          </span>
                        </span>
                        <span className="font-mono text-xs text-[#2D3B33] dark:text-[#C5D1CA] tabular-nums">
                          {formatRupiah(bucket.actualAmount)} · {bucket.actualPct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#ECF1ED] dark:bg-[#16221B] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#5C6B63] dark:text-[#94A39B] font-mono tabular-nums">
                        Acuan nominal: {formatRupiah(bucket.targetAmount)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Category Budget Caps */}
            <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  Batas Anggaran per Kategori
                </h2>
                <button
                  type="button"
                  onClick={() => setEditingBudgets((v) => !v)}
                  className="text-xs font-medium text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  {editingBudgets ? 'Selesai Atur' : 'Atur Target'}
                </button>
              </div>
              <div className="space-y-3.5">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const spent = summary.byExpenseCategory[cat] || 0;
                  const cap = budgets[cat] || 0;
                  const pct = cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
                  const over = cap > 0 && spent > cap;
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#0F1A14] dark:text-[#F1F5F2]">{cat}</span>
                        {editingBudgets ? (
                          <input
                            type="text"
                            inputMode="numeric"
                            aria-label={`Target anggaran ${cat}`}
                            value={cap > 0 ? cap.toString().replace(/\B(?=(\d{3})+(?!\d))/g, '.') : ''}
                            onChange={(e) => updateBudgetCap(cat, e.target.value)}
                            placeholder="Contoh: 3.000.000"
                            className="w-36 px-2.5 py-1 text-right font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-md text-[#0F1A14] dark:text-[#F1F5F2]"
                          />
                        ) : (
                          <span className={`font-mono tabular-nums ${over ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-[#4A5850] dark:text-[#94A39B]'}`}>
                            {formatRupiah(spent)} {cap > 0 ? `/ ${formatRupiah(cap)}` : '· belum diatur'}
                          </span>
                        )}
                      </div>
                      {cap > 0 && (
                        <div className="h-1.5 rounded-full bg-[#ECF1ED] dark:bg-[#16221B] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${over ? 'bg-red-600 dark:bg-red-400' : 'bg-[#0F5132] dark:bg-[#10B981]'}`}
                            style={{ width: `${pct}%` }}
                          />
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Ledger Table */}
            <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-[#E2E6E3] dark:border-[#1F2D25] flex flex-wrap items-center justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  Buku Kas ({visibleTxs.length})
                </h2>
                <div className="inline-flex items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg text-xs">
                  {(
                    [
                      { id: 'all', label: 'Semua' },
                      { id: 'income', label: 'Masuk' },
                      { id: 'expense', label: 'Keluar' },
                    ] as const
                  ).map((opt) => (
                    <button
                      key={opt.id}
                      type="button"
                      onClick={() => setFilterType(opt.id)}
                      className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                        filterType === opt.id
                          ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                          : 'text-[#4A5850] dark:text-[#94A39B]'
                      }`}
                    >
                      {opt.label}
                    </button>
                  ))}
                </div>
              </div>

              {visibleTxs.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#4A5850] dark:text-[#94A39B]">
                  Belum ada transaksi untuk {getMonthLabelId(monthKey)}. Mulai catat di formulir sebelah kiri.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#ECF1ED]/70 dark:bg-[#131F18] border-b border-[#E2E6E3] dark:border-[#1F2D25]">
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                          Tanggal
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                          Keterangan
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                          Kategori
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                          Nominal
                        </th>
                        <th scope="col" className="px-3 py-3 w-10" aria-label="Aksi" />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#E2E6E3]/70 dark:divide-[#1F2D25]/80">
                      {visibleTxs.map((tx) => (
                        <tr key={tx.id} className="hover:bg-[#F8F9F8] dark:hover:bg-[#142019] transition-colors">
                          <td className="px-4 py-3 font-mono text-xs text-[#4A5850] dark:text-[#94A39B] tabular-nums whitespace-nowrap">
                            {formatDateId(tx.date, 'short')}
                          </td>
                          <td className="px-4 py-3 text-[#0F1A14] dark:text-[#F1F5F2]">
                            <p className="font-medium">{tx.title}</p>
                            {tx.notes && (
                              <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">{tx.notes}</p>
                            )}
                          </td>
                          <td className="px-4 py-3 text-xs text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap">
                            {tx.category}
                          </td>
                          <td
                            className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap font-medium ${
                              tx.type === 'income'
                                ? 'text-[#0F5132] dark:text-[#34D399]'
                                : 'text-[#0F1A14] dark:text-[#F1F5F2]'
                            }`}
                          >
                            {tx.type === 'income' ? '+' : '-'}
                            {formatRupiah(tx.amount)}
                          </td>
                          <td className="px-3 py-3 text-right">
                            <button
                              type="button"
                              onClick={() => void handleDeleteTx(tx)}
                              aria-label={`Hapus transaksi ${tx.title}`}
                              className="p-1 text-[#5C6B63] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
      </section>
    );
  }

  // Public Showcase + Affordable Unlock Gate + Free 50/30/20 Teaser Calculator
  const activeSettings = settings || {
    priceLabel: 'Rp29.000',
    priceAmount: 29000,
    billingLabel: 'Sekali bayar · Akses selamanya',
    paymentUrl: '',
    paymentNote:
      'Setelah pembayaran dikonfirmasi oleh pemilik, akses Arus Kas Keluarga langsung diaktifkan untuk akun Google Anda.',
  };

  const safePaymentUrl =
    activeSettings.paymentUrl && isValidPaymentUrl(activeSettings.paymentUrl)
      ? activeSettings.paymentUrl
      : '';

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-20 space-y-16">
      {/* Split header with Pricing Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="min-w-0 lg:col-span-7 space-y-5">
          <p className="font-mono text-xs text-[#0F5132] dark:text-[#34D399]">
            {SITE_INFO.domain} · Alat Keuangan Keluarga
          </p>
          <h1 className="font-display text-[clamp(2.1rem,3.6vw,3.1rem)] font-semibold leading-[1.14] tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
            Kelola Arus Kas Keluarga Lebih Tenang dan Terukur
          </h1>
          <p className="text-base sm:text-lg text-[#4A5850] dark:text-[#94A39B] leading-relaxed max-w-xl">
            Catat pemasukan dan pengeluaran bulanan rumah tangga, pantau porsi kebutuhan, keinginan, cicilan, serta tabungan secara otomatis dalam satu ruang yang privat untuk akun Anda sendiri.
          </p>

          <ul className="space-y-3 pt-2 text-sm text-[#2D3B33] dark:text-[#C5D1CA]">
            {[
              'Data 100% privat per akun Google—tidak dapat dilihat pengguna lain.',
              'Evaluasi rasio 50/30/20 dan surplus/defisit bulanan secara otomatis.',
              'Arsip bulanan rapi dengan fitur ekspor CSV ke Excel atau Google Sheets.',
              'Akses terjangkau tanpa biaya langganan mahal.',
            ].map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#0F5132] dark:text-[#34D399] shrink-0 mt-0.5" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Access / Unlock Card */}
        <div className="min-w-0 lg:col-span-5 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-1 pb-5 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
            <p className="text-xs font-medium text-[#0F5132] dark:text-[#34D399]">
              Akses Penuh Arus Kas Keluarga
            </p>
            <p className="font-mono text-3xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
              {activeSettings.priceLabel}
            </p>
            <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
              {activeSettings.billingLabel}
            </p>
          </div>

          {!accessChecked ? (
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">Memeriksa status akses...</p>
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                Masuk dengan akun Google Anda terlebih dahulu untuk membuka atau mengajukan aktivasi alat Arus Kas Keluarga.
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk dengan Google</span>
              </button>
            </div>
          ) : ownRequest?.status === 'pending' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#ECF1ED]/70 dark:bg-[#131F18] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 space-y-1.5">
                <p className="text-sm font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  Menunggu Konfirmasi Pembayaran
                </p>
                <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                  Permintaan aktivasi untuk <span className="font-mono">{user.email}</span> sudah diterima pada {ownRequest.createdAtLabel}.
                </p>
              </div>
              {safePaymentUrl && (
                <a
                  href={safePaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors"
                >
                  <span>Lanjutkan ke Pembayaran</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleRefreshAccess()}
                className="w-full px-4 py-2 text-xs font-medium bg-white dark:bg-[#17241D] border border-[#E2E6E3] dark:border-[#24362C] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] rounded-lg cursor-pointer"
              >
                Periksa Status Aktivasi
              </button>
            </div>
          ) : midtransCfg?.configured && midtransCfg.adminWriteReady ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
                <span className="inline-flex items-center gap-1.5">
                  <Lock className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#34D399]" />
                  <span className="truncate">{user.email}</span>
                </span>
                {!midtransCfg.isProduction && (
                  <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400 shrink-0">
                    Sandbox
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={midtransBusy}
                onClick={() => void handleMidtransPay()}
                className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {midtransBusy
                    ? 'Membuka Pembayaran...'
                    : `Bayar Instan ${activeSettings.priceLabel}`}
                </span>
              </button>

              <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                Mendukung QRIS, Virtual Account bank, GoPay, ShopeePay, dan kartu. Akses terbuka otomatis setelah pembayaran terverifikasi.
              </p>

              {midtransOrderId && (
                <button
                  type="button"
                  disabled={midtransBusy}
                  onClick={() => void handleVerifyOrder()}
                  className="w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] border border-[#0F5132]/25 dark:border-[#34D399]/25 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${midtransBusy ? 'animate-spin' : ''}`} />
                  <span>Periksa Status Pembayaran</span>
                </button>
              )}

              {midtransStatus && (
                <p className="text-xs text-[#0F5132] dark:text-[#34D399] leading-relaxed" role="status">
                  {midtransStatus}
                </p>
              )}

              <div className="pt-3 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
                <button
                  type="button"
                  onClick={() => setShowManualFallback((v) => !v)}
                  className="text-xs text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F5132] dark:hover:text-[#34D399] underline underline-offset-4 cursor-pointer"
                >
                  {showManualFallback ? 'Tutup opsi konfirmasi manual' : 'Sudah transfer manual? Ajukan aktivasi'}
                </button>
                {showManualFallback && (
                  <form onSubmit={(e) => void handleRequestSubmit(e)} className="mt-3 space-y-3">
                    <input
                      id="req-note"
                      type="text"
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder="Catatan bukti bayar (opsional)"
                      className="w-full px-3.5 py-2 text-xs bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
                    />
                    {requestMessage && (
                      <p className="text-xs text-[#0F5132] dark:text-[#34D399]" role="status">
                        {requestMessage}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={requestSending}
                      className="w-full px-4 py-2 text-xs font-medium bg-white dark:bg-[#17241D] border border-[#E2E6E3] dark:border-[#24362C] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] rounded-lg cursor-pointer"
                    >
                      {requestSending ? 'Mengirim...' : 'Minta Aktivasi Manual'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-4">
              <div className="flex items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
                <Lock className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#34D399]" />
                <span>Masuk sebagai {user.email}</span>
              </div>

              <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                {activeSettings.paymentNote}
              </p>

              {safePaymentUrl && (
                <a
                  href={safePaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors"
                >
                  <span>Bayar {activeSettings.priceLabel}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <div className="space-y-1.5">
                <label htmlFor="req-note" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
                  Catatan bukti bayar (opsional)
                </label>
                <input
                  id="req-note"
                  type="text"
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder="Mis. Sudah bayar via QRIS atas nama..."
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
                />
              </div>

              {requestMessage && (
                <p className="text-xs text-[#0F5132] dark:text-[#34D399]" role="status">
                  {requestMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={requestSending}
                className="w-full px-5 py-2.5 text-sm font-medium bg-[#ECF1ED] dark:bg-[#131F18] hover:bg-[#DCE6DF] dark:hover:bg-[#1A2B21] text-[#0F5132] dark:text-[#34D399] border border-[#0F5132]/25 dark:border-[#34D399]/25 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {requestSending ? 'Mengirim...' : 'Minta Aktivasi Akses'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Free Interactive Calculators (50/30/20, Dana Darurat, Bunga Majemuk) */}
      <FreeCalculators />

      {/* Read-only Interactive Dashboard Preview */}
      <CashflowDemoPreview />
    </section>
  );
}
