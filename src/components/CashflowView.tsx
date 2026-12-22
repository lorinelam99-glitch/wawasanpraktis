import { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  ChevronLeft,
  ChevronRight,
  CreditCard,
  Download,
  ExternalLink,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Printer,
  RefreshCw,
  Search,
  Trash2,
  Upload,
  X,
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
  type SubscriptionPlanId,
  type ToolSettings,
} from '../types/blog';
import {
  DEFAULT_TOOL_SETTINGS,
  buildCashflowCsv,
  compute503020Breakdown,
  computeMonthlyTrend,
  filterTransactionsByMonth,
  getAnnualSavingsPct,
  getCurrentMonthKey,
  getMonthLabelId,
  isValidPaymentUrl,
  shiftMonthKey,
  summarizeMonthCashflow,
  validateCashflowInput,
} from '../utils/cashflowLogic';
import {
  DEFAULT_USD_TO_IDR,
  formatInputValueFromIdr,
  formatMoney,
  getActiveCurrency,
  getCurrencyUnitLabel,
  getFxRateLabel,
  parseMoneyInputToIdr,
  sanitizeMoneyInputDisplay,
} from '../utils/currency';
import {
  DEFAULT_BILLS,
  DEFAULT_GOALS,
  DEFAULT_TRANSFERS,
  DEFAULT_WALLETS,
  computeWalletBalances,
  filterLedgerTransactions,
  type CashflowWallet,
  type RecurringBill,
  type SavingsGoal,
  type WalletTransfer,
} from '../utils/cashflowExtras';
import { formatDateId } from '../utils/blogLogic';
import {
  checkCashflowAccess,
  deleteCashflowTransaction,
  fetchCashflowTransactions,
  fetchCashflowWorkspace,
  fetchOwnAccessRequest,
  fetchToolSettings,
  saveCashflowTransaction,
  saveCashflowWorkspace,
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
import { CashflowWalletsAndGoals } from './CashflowWalletsAndGoals';
import { CashflowBillsSection } from './CashflowBillsSection';
import { CashflowCsvImportModal } from './CashflowCsvImportModal';
import { CashflowAnnualReport } from './CashflowAnnualReport';
import { CashflowAiInsights } from './CashflowAiInsights';
import { CashflowQuickAiInput, type QuickParsedTxDraft } from './CashflowQuickAiInput';
import { CashflowPdfReportModal } from './CashflowPdfReportModal';
import type { ParsedCsvImportRow } from '../utils/csvImport';
import {
  formatBucketLabel,
  formatCashflowCategory,
  formatDateEn,
  formatMonthEn,
  localizeDefaultWalletName,
  type SiteLang,
} from '../utils/i18n';

interface CashflowViewProps {
  user: User | null;
  isAdmin: boolean;
  lang?: SiteLang;
  usdToIdr?: number;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
}

const DEFAULT_EXPENSE_CAT: CashflowCategory = 'Kebutuhan';
const DEFAULT_INCOME_CAT: CashflowCategory = 'Gaji';

const VALIDATION_ERRORS_EN: Record<string, string> = {
  'Tulis keterangan minimal 2 karakter.': 'Enter a description of at least 2 characters.',
  'Keterangan maksimal 100 karakter.': 'Description must be 100 characters or fewer.',
  'Masukkan nominal lebih dari Rp0.': 'Enter an amount greater than $0.',
  'Nominal terlalu besar.': 'Amount is too large.',
  'Pilih tanggal yang valid.': 'Select a valid date.',
  'Pilih kategori pemasukan yang sesuai.': 'Select a valid income category.',
  'Pilih kategori pengeluaran yang sesuai.': 'Select a valid expense category.',
  'Kategori tidak valid.': 'Invalid category.',
};

export function CashflowView({
  user,
  isAdmin,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
  onSignIn,
  onSignOut,
}: CashflowViewProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const unitLabel = getCurrencyUnitLabel(currency);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const fmtMonth = (mk: string) => (isEn ? formatMonthEn(mk) : getMonthLabelId(mk));
  const fmtDate = (iso: string) => (isEn ? formatDateEn(iso, 'short') : formatDateId(iso, 'short'));
  const fmtWallet = (name: string) => localizeDefaultWalletName(name, lang);
  const fmtTxErr = (msg?: string) => (msg && isEn ? VALIDATION_ERRORS_EN[msg] || msg : msg);
  const [settings, setSettings] = useState<ToolSettings | null>(null);
  const [hasAccess, setHasAccess] = useState(false);
  const [accessChecked, setAccessChecked] = useState(false);
  const [ownRequest, setOwnRequest] = useState<AccessRequest | null>(null);

  // Per-user monthly budget caps, wallets, savings goals & tx-wallet map (localStorage keyed by uid)
  const [budgets, setBudgets] = useState<Record<string, number>>({});
  const [editingBudgets, setEditingBudgets] = useState(false);
  const [budgetDrafts, setBudgetDrafts] = useState<Record<string, string>>({});
  const [wallets, setWallets] = useState<CashflowWallet[]>(DEFAULT_WALLETS);
  const [goals, setGoals] = useState<SavingsGoal[]>(DEFAULT_GOALS);
  const [bills, setBills] = useState<RecurringBill[]>(DEFAULT_BILLS);
  const [transfers, setTransfers] = useState<WalletTransfer[]>(DEFAULT_TRANSFERS);
  const [txWalletMap, setTxWalletMap] = useState<Record<string, string>>({});
  const [selectedWalletId, setSelectedWalletId] = useState<string>(DEFAULT_WALLETS[0].id);
  const [selectedPlan, setSelectedPlan] = useState<SubscriptionPlanId>('annual');
  const [csvImportOpen, setCsvImportOpen] = useState(false);
  const [pdfReportOpen, setPdfReportOpen] = useState(false);
  const [csvNotice, setCsvNotice] = useState('');
  const syncTimerRef = useRef<number | null>(null);
  const workspaceReadyRef = useRef(false);
  const txFormRef = useRef<HTMLFormElement | null>(null);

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
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterWalletId, setFilterWalletId] = useState<string>('all');
  const [txSearch, setTxSearch] = useState<string>('');
  const [editingTxId, setEditingTxId] = useState<string | null>(null);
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
    return () => {
      if (syncTimerRef.current) {
        window.clearTimeout(syncTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (!user) {
      setBudgets({});
      setWallets(DEFAULT_WALLETS);
      setGoals(DEFAULT_GOALS);
      setBills(DEFAULT_BILLS);
      setTransfers(DEFAULT_TRANSFERS);
      setTxWalletMap({});
      setEditingTxId(null);
      return;
    }
    try {
      const rawBudget = localStorage.getItem(`wp_cf_budget_${user.uid}`);
      setBudgets(rawBudget ? (JSON.parse(rawBudget) as Record<string, number>) : {});

      const rawWallets = localStorage.getItem(`wp_cf_wallets_${user.uid}`);
      const parsedWallets = rawWallets ? (JSON.parse(rawWallets) as CashflowWallet[]) : [];
      const activeWallets = Array.isArray(parsedWallets) && parsedWallets.length > 0 ? parsedWallets : DEFAULT_WALLETS;
      setWallets(activeWallets);
      setSelectedWalletId(activeWallets[0].id);

      const rawGoals = localStorage.getItem(`wp_cf_goals_${user.uid}`);
      const parsedGoals = rawGoals ? (JSON.parse(rawGoals) as SavingsGoal[]) : [];
      setGoals(Array.isArray(parsedGoals) && parsedGoals.length > 0 ? parsedGoals : DEFAULT_GOALS);

      const rawBills = localStorage.getItem(`wp_cf_bills_${user.uid}`);
      const parsedBills = rawBills ? (JSON.parse(rawBills) as RecurringBill[]) : [];
      setBills(Array.isArray(parsedBills) ? parsedBills : DEFAULT_BILLS);

      const rawTransfers = localStorage.getItem(`wp_cf_transfers_${user.uid}`);
      const parsedTransfers = rawTransfers ? (JSON.parse(rawTransfers) as WalletTransfer[]) : [];
      setTransfers(Array.isArray(parsedTransfers) ? parsedTransfers : DEFAULT_TRANSFERS);

      const rawMap = localStorage.getItem(`wp_cf_txwallet_${user.uid}`);
      setTxWalletMap(rawMap ? (JSON.parse(rawMap) as Record<string, string>) : {});
    } catch {
      setBudgets({});
      setWallets(DEFAULT_WALLETS);
      setGoals(DEFAULT_GOALS);
      setBills(DEFAULT_BILLS);
      setTransfers(DEFAULT_TRANSFERS);
      setTxWalletMap({});
    }
  }, [user]);

  useEffect(() => {
    let active = true;
    const hydrateWorkspace = async (uid: string) => {
      const cloudWs = await fetchCashflowWorkspace(uid);
      if (!active) return;
      if (cloudWs) {
        const nextWallets = cloudWs.wallets.length > 0 ? cloudWs.wallets : DEFAULT_WALLETS;
        const nextGoals = cloudWs.goals.length > 0 ? cloudWs.goals : DEFAULT_GOALS;
        const nextBills = Array.isArray(cloudWs.bills) ? cloudWs.bills : DEFAULT_BILLS;
        const nextTransfers = Array.isArray(cloudWs.transfers) ? cloudWs.transfers : DEFAULT_TRANSFERS;
        setWallets(nextWallets);
        setSelectedWalletId(nextWallets[0].id);
        setGoals(nextGoals);
        setBills(nextBills);
        setTransfers(nextTransfers);
        setBudgets(cloudWs.budgets);
        setTxWalletMap(cloudWs.txWalletMap);
        try {
          localStorage.setItem(`wp_cf_wallets_${uid}`, JSON.stringify(nextWallets));
          localStorage.setItem(`wp_cf_goals_${uid}`, JSON.stringify(nextGoals));
          localStorage.setItem(`wp_cf_bills_${uid}`, JSON.stringify(nextBills));
          localStorage.setItem(`wp_cf_transfers_${uid}`, JSON.stringify(nextTransfers));
          localStorage.setItem(`wp_cf_budget_${uid}`, JSON.stringify(cloudWs.budgets));
          localStorage.setItem(`wp_cf_txwallet_${uid}`, JSON.stringify(cloudWs.txWalletMap));
        } catch {
          // ignore storage errors
        }
      } else {
        // Migrate existing localStorage workspace up to cloud on first sync
        try {
          const localWalletsRaw = localStorage.getItem(`wp_cf_wallets_${uid}`);
          const localGoalsRaw = localStorage.getItem(`wp_cf_goals_${uid}`);
          const localBillsRaw = localStorage.getItem(`wp_cf_bills_${uid}`);
          const localTransfersRaw = localStorage.getItem(`wp_cf_transfers_${uid}`);
          const localBudgetsRaw = localStorage.getItem(`wp_cf_budget_${uid}`);
          const localMapRaw = localStorage.getItem(`wp_cf_txwallet_${uid}`);
          const parsedW = localWalletsRaw ? (JSON.parse(localWalletsRaw) as CashflowWallet[]) : DEFAULT_WALLETS;
          const parsedG = localGoalsRaw ? (JSON.parse(localGoalsRaw) as SavingsGoal[]) : DEFAULT_GOALS;
          const parsedBills = localBillsRaw ? (JSON.parse(localBillsRaw) as RecurringBill[]) : DEFAULT_BILLS;
          const parsedTransfers = localTransfersRaw ? (JSON.parse(localTransfersRaw) as WalletTransfer[]) : DEFAULT_TRANSFERS;
          const parsedB = localBudgetsRaw ? (JSON.parse(localBudgetsRaw) as Record<string, number>) : {};
          const parsedM = localMapRaw ? (JSON.parse(localMapRaw) as Record<string, string>) : {};
          const hasCustomLocal = Boolean(
            localWalletsRaw ||
              localGoalsRaw ||
              localBillsRaw ||
              localTransfersRaw ||
              localBudgetsRaw ||
              localMapRaw
          );
          if (hasCustomLocal) {
            void saveCashflowWorkspace(uid, {
              wallets: Array.isArray(parsedW) && parsedW.length > 0 ? parsedW : DEFAULT_WALLETS,
              goals: Array.isArray(parsedG) && parsedG.length > 0 ? parsedG : DEFAULT_GOALS,
              bills: Array.isArray(parsedBills) ? parsedBills : DEFAULT_BILLS,
              transfers: Array.isArray(parsedTransfers) ? parsedTransfers : DEFAULT_TRANSFERS,
              budgets: parsedB || {},
              txWalletMap: parsedM || {},
            }).catch(() => {});
          }
        } catch {
          // ignore migration error
        }
      }
      workspaceReadyRef.current = true;
    };

    const loadAccess = async () => {
      workspaceReadyRef.current = false;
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
        const [txs] = await Promise.all([
          fetchCashflowTransactions(user.uid),
          hydrateWorkspace(user.uid),
        ]);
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
        const [txs] = await Promise.all([
          fetchCashflowTransactions(user.uid),
          hydrateWorkspace(user.uid),
        ]);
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

  const walletNameLookup = useMemo(() => {
    const map: Record<string, string> = {};
    for (const w of wallets) map[w.id] = w.name;
    return map;
  }, [wallets]);

  const visibleTxs = useMemo(
    () =>
      filterLedgerTransactions(monthTxs, {
        type: filterType,
        category: filterCategory,
        walletId: filterWalletId,
        query: txSearch,
        txWalletMap,
        fallbackWalletId: wallets[0]?.id || 'bank-utama',
        walletNames: walletNameLookup,
      }),
    [monthTxs, filterType, filterCategory, filterWalletId, txSearch, txWalletMap, wallets, walletNameLookup]
  );

  const summary = useMemo(() => summarizeMonthCashflow(monthTxs), [monthTxs]);
  const prevMonthExpense = useMemo(
    () =>
      summarizeMonthCashflow(filterTransactionsByMonth(transactions, shiftMonthKey(monthKey, -1)))
        .totalExpense,
    [transactions, monthKey]
  );
  const unpaidBillsCount = useMemo(
    () => bills.filter((b) => !b.paidMonths?.[monthKey]).length,
    [bills, monthKey]
  );
  const buckets = useMemo(
    () => compute503020Breakdown(summary.totalIncome, summary.byExpenseCategory),
    [summary]
  );
  const trendPoints = useMemo(
    () => computeMonthlyTrend(transactions, monthKey, 6),
    [transactions, monthKey]
  );
  const walletSummary = useMemo(
    () => computeWalletBalances(wallets, transactions, txWalletMap, transfers),
    [wallets, transactions, txWalletMap, transfers]
  );

  const persistUserJson = (prefix: string, value: unknown) => {
    if (!user) return;
    try {
      localStorage.setItem(`${prefix}_${user.uid}`, JSON.stringify(value));
    } catch {
      // ignore storage errors
    }
  };

  const scheduleCloudWorkspaceSync = (next: {
    wallets?: CashflowWallet[];
    goals?: SavingsGoal[];
    bills?: RecurringBill[];
    transfers?: WalletTransfer[];
    budgets?: Record<string, number>;
    txWalletMap?: Record<string, string>;
  }) => {
    if (!user || !hasAccess || !workspaceReadyRef.current) return;
    const payload = {
      wallets: next.wallets ?? wallets,
      goals: next.goals ?? goals,
      bills: next.bills ?? bills,
      transfers: next.transfers ?? transfers,
      budgets: next.budgets ?? budgets,
      txWalletMap: next.txWalletMap ?? txWalletMap,
    };
    if (syncTimerRef.current) {
      window.clearTimeout(syncTimerRef.current);
    }
    syncTimerRef.current = window.setTimeout(() => {
      void saveCashflowWorkspace(user.uid, payload).catch(() => {});
    }, 350);
  };

  const handleAddWallet = (wallet: Omit<CashflowWallet, 'id'>) => {
    const next: CashflowWallet[] = [
      ...wallets,
      { ...wallet, id: `w_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
    ];
    setWallets(next);
    persistUserJson('wp_cf_wallets', next);
    scheduleCloudWorkspaceSync({ wallets: next });
  };

  const handleUpdateWalletInitial = (walletId: string, initialBalance: number) => {
    const next = wallets.map((w) => (w.id === walletId ? { ...w, initialBalance } : w));
    setWallets(next);
    persistUserJson('wp_cf_wallets', next);
    scheduleCloudWorkspaceSync({ wallets: next });
  };

  const handleDeleteWallet = (walletId: string) => {
    if (wallets.length <= 1) return;
    const next = wallets.filter((w) => w.id !== walletId);
    const nextTransfers = transfers.filter(
      (tr) => tr.fromWalletId !== walletId && tr.toWalletId !== walletId
    );
    setWallets(next);
    setTransfers(nextTransfers);
    if (selectedWalletId === walletId) setSelectedWalletId(next[0].id);
    if (filterWalletId === walletId) setFilterWalletId('all');
    persistUserJson('wp_cf_wallets', next);
    persistUserJson('wp_cf_transfers', nextTransfers);
    scheduleCloudWorkspaceSync({ wallets: next, transfers: nextTransfers });
  };

  const handleAddTransfer = (transfer: Omit<WalletTransfer, 'id'>) => {
    if (transfer.amount <= 0 || transfer.fromWalletId === transfer.toWalletId) return;
    const next: WalletTransfer[] = [
      ...transfers,
      { ...transfer, id: `tr_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
    ].slice(-500);
    setTransfers(next);
    persistUserJson('wp_cf_transfers', next);
    scheduleCloudWorkspaceSync({ transfers: next });
  };

  const handleDeleteTransfer = (transferId: string) => {
    const next = transfers.filter((tr) => tr.id !== transferId);
    setTransfers(next);
    persistUserJson('wp_cf_transfers', next);
    scheduleCloudWorkspaceSync({ transfers: next });
  };

  const handleAddGoal = (goal: Omit<SavingsGoal, 'id'>) => {
    const next: SavingsGoal[] = [
      ...goals,
      { ...goal, id: `g_${Date.now()}_${Math.random().toString(36).slice(2, 5)}` },
    ];
    setGoals(next);
    persistUserJson('wp_cf_goals', next);
    scheduleCloudWorkspaceSync({ goals: next });
  };

  const handleAddGoalDeposit = (goalId: string, deltaAmount: number) => {
    const next = goals.map((g) =>
      g.id === goalId
        ? { ...g, currentAmount: Math.max(0, g.currentAmount + deltaAmount) }
        : g
    );
    setGoals(next);
    persistUserJson('wp_cf_goals', next);
    scheduleCloudWorkspaceSync({ goals: next });
  };

  const handleDeleteGoal = (goalId: string) => {
    const next = goals.filter((g) => g.id !== goalId);
    setGoals(next);
    persistUserJson('wp_cf_goals', next);
    scheduleCloudWorkspaceSync({ goals: next });
  };

  const handleAddBill = (bill: Omit<RecurringBill, 'id' | 'paidMonths'>) => {
    const next: RecurringBill[] = [
      ...bills,
      {
        ...bill,
        id: `b_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`,
        paidMonths: {},
      },
    ];
    setBills(next);
    persistUserJson('wp_cf_bills', next);
    scheduleCloudWorkspaceSync({ bills: next });
  };

  const handleToggleBillPaid = (billId: string, targetMonthKey: string) => {
    const next = bills.map((b) => {
      if (b.id !== billId) return b;
      const paidMonths = { ...(b.paidMonths || {}) };
      if (paidMonths[targetMonthKey]) {
        delete paidMonths[targetMonthKey];
      } else {
        paidMonths[targetMonthKey] = true;
      }
      return { ...b, paidMonths };
    });
    setBills(next);
    persistUserJson('wp_cf_bills', next);
    scheduleCloudWorkspaceSync({ bills: next });
  };

  const handleRecordBillAndMarkPaid = async (
    bill: RecurringBill,
    targetMonthKey: string,
    dueDateIso: string
  ) => {
    if (!user) return;
    const category: CashflowCategory = bill.kind === 'cicilan' ? 'Cicilan' : 'Kebutuhan';
    const saved = await saveCashflowTransaction(user.uid, {
      type: 'expense',
      category,
      title: bill.title.slice(0, 100),
      amountInput: String(Math.round(bill.amount || 0)),
      date: dueDateIso,
      notes: bill.kind === 'cicilan' ? 'Pembayaran cicilan rutin' : 'Pembayaran tagihan bulanan',
    });
    setTransactions((prev) =>
      [saved, ...prev].sort((a, b) => b.date.localeCompare(a.date))
    );

    const nextMap = {
      ...txWalletMap,
      [saved.id]: selectedWalletId || wallets[0]?.id || 'bank-utama',
    };
    setTxWalletMap(nextMap);
    persistUserJson('wp_cf_txwallet', nextMap);

    const nextBills = bills.map((b) => {
      if (b.id !== bill.id) return b;
      return {
        ...b,
        paidMonths: { ...(b.paidMonths || {}), [targetMonthKey]: true },
      };
    });
    setBills(nextBills);
    persistUserJson('wp_cf_bills', nextBills);
    scheduleCloudWorkspaceSync({ bills: nextBills, txWalletMap: nextMap });
  };

  const handleDeleteBill = (billId: string) => {
    const next = bills.filter((b) => b.id !== billId);
    setBills(next);
    persistUserJson('wp_cf_bills', next);
    scheduleCloudWorkspaceSync({ bills: next });
  };

  const handleImportCsvBatch = async (
    validRows: ParsedCsvImportRow[],
    walletId: string,
    onProgress: (done: number, total: number) => void
  ): Promise<{ saved: number; failed: number }> => {
    if (!user) return { saved: 0, failed: validRows.length };
    const savedTxs: CashflowTransaction[] = [];
    let failed = 0;
    const chunkSize = 5;

    for (let i = 0; i < validRows.length; i += chunkSize) {
      const slice = validRows.slice(i, i + chunkSize);
      const results = await Promise.allSettled(
        slice.map((row) =>
          saveCashflowTransaction(user.uid, {
            type: row.type,
            category: row.category,
            title: row.title,
            amountInput: String(row.amount),
            date: row.date,
            notes: row.notes,
          })
        )
      );
      for (const r of results) {
        if (r.status === 'fulfilled') {
          savedTxs.push(r.value);
        } else {
          failed += 1;
        }
      }
      onProgress(Math.min(i + slice.length, validRows.length), validRows.length);
    }

    if (savedTxs.length > 0) {
      setTransactions((prev) =>
        [...savedTxs, ...prev].sort((a, b) => b.date.localeCompare(a.date))
      );
      const resolvedWalletId = walletId || wallets[0]?.id || 'bank-utama';
      const nextMap = { ...txWalletMap };
      for (const tx of savedTxs) {
        nextMap[tx.id] = resolvedWalletId;
      }
      setTxWalletMap(nextMap);
      persistUserJson('wp_cf_txwallet', nextMap);
      scheduleCloudWorkspaceSync({ txWalletMap: nextMap });

      setCsvNotice(
        failed > 0
          ? isEn
            ? `Imported ${savedTxs.length} transactions, ${failed} rows failed to save.`
            : `${savedTxs.length} transaksi diimpor, ${failed} baris gagal disimpan.`
          : isEn
            ? `Successfully imported ${savedTxs.length} transactions into the Ledger.`
            : `${savedTxs.length} transaksi berhasil diimpor ke Buku Kas.`
      );
      window.setTimeout(() => setCsvNotice(''), 6000);
    }

    return { saved: savedTxs.length, failed };
  };

  const handleQuickAiFillForm = (draft: QuickParsedTxDraft, matchedWalletId: string) => {
    setEditingTxId(null);
    setTxForm({
      type: draft.type,
      category: draft.category,
      title: draft.title,
      amountInput: formatInputValueFromIdr(draft.amountIdr, currency, usdToIdr),
      date: draft.date,
      notes: draft.notes,
    });
    if (matchedWalletId) {
      setSelectedWalletId(matchedWalletId);
    }
    setTxErrors({});
  };

  const handleQuickAiSaveBatch = async (
    items: Array<{ draft: QuickParsedTxDraft; walletId: string }>
  ): Promise<{ saved: number; failed: number }> => {
    if (!user || items.length === 0) return { saved: 0, failed: items.length };
    const savedEntries: Array<{ tx: CashflowTransaction; walletId: string }> = [];
    let failed = 0;

    for (const item of items) {
      try {
        const saved = await saveCashflowTransaction(user.uid, {
          type: item.draft.type,
          category: item.draft.category,
          title: item.draft.title,
          amountInput: String(Math.round(item.draft.amountIdr)),
          date: item.draft.date,
          notes: item.draft.notes,
        });
        savedEntries.push({
          tx: saved,
          walletId: item.walletId || selectedWalletId || wallets[0]?.id || 'bank-utama',
        });
      } catch {
        failed += 1;
      }
    }

    if (savedEntries.length > 0) {
      const savedTxs = savedEntries.map((e) => e.tx);
      setTransactions((prev) =>
        [...savedTxs, ...prev].sort((a, b) => b.date.localeCompare(a.date))
      );
      const nextMap = { ...txWalletMap };
      for (const entry of savedEntries) {
        nextMap[entry.tx.id] = entry.walletId;
      }
      setTxWalletMap(nextMap);
      persistUserJson('wp_cf_txwallet', nextMap);
      scheduleCloudWorkspaceSync({ txWalletMap: nextMap });
      setCsvNotice(
        isEn
          ? `${savedEntries.length} transaction(s) recorded via AI Quick Entry.`
          : `${savedEntries.length} transaksi dicatat lewat Catat Cepat AI.`
      );
      window.setTimeout(() => setCsvNotice(''), 5000);
    }

    return { saved: savedEntries.length, failed };
  };

  const updateBudgetCap = (category: string, raw: string) => {
    const cleaned = sanitizeMoneyInputDisplay(raw, currency);
    setBudgetDrafts((prev) => ({ ...prev, [category]: cleaned }));
    const num = parseMoneyInputToIdr(cleaned, currency, usdToIdr);
    const next = { ...budgets, [category]: num };
    setBudgets(next);
    persistUserJson('wp_cf_budget', next);
    scheduleCloudWorkspaceSync({ budgets: next });
  };

  const toggleEditingBudgets = () => {
    setEditingBudgets((prev) => {
      const next = !prev;
      if (next) {
        const drafts: Record<string, string> = {};
        for (const cat of EXPENSE_CATEGORIES) {
          drafts[cat] = formatInputValueFromIdr(budgets[cat] || 0, currency, usdToIdr);
        }
        setBudgetDrafts(drafts);
      }
      return next;
    });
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
        isEn
          ? 'Activation request sent. The owner will unlock your account once payment is confirmed.'
          : 'Permintaan aktivasi terkirim. Pemilik akan mengaktifkan akses akun Anda setelah pembayaran terkonfirmasi.'
      );
    } catch (err) {
      setRequestMessage(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to send activation request.'
            : 'Gagal mengirim permintaan aktivasi.'
      );
    } finally {
      setRequestSending(false);
    }
  };

  const handleStartEditTx = (tx: CashflowTransaction) => {
    const mappedWallet = txWalletMap[tx.id];
    const validWallet = wallets.some((w) => w.id === mappedWallet)
      ? mappedWallet
      : wallets[0]?.id || 'bank-utama';
    setEditingTxId(tx.id);
    setSelectedWalletId(validWallet);
    setTxForm({
      type: tx.type,
      category: tx.category,
      title: tx.title,
      amountInput: formatInputValueFromIdr(tx.amount, currency, usdToIdr),
      date: tx.date,
      notes: tx.notes || '',
    });
    setTxErrors({});
    setTxStatus('');
    txFormRef.current?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  const handleCancelEditTx = () => {
    setEditingTxId(null);
    setTxErrors({});
    setTxStatus('');
    setTxForm({
      type: 'expense',
      category: DEFAULT_EXPENSE_CAT,
      title: '',
      amountInput: '',
      date: new Date().toISOString().slice(0, 10),
      notes: '',
    });
  };

  const handleTxSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) return;
    const normalizedTxForm: CashflowInput =
      currency === 'USD'
        ? {
            ...txForm,
            amountInput: String(parseMoneyInputToIdr(txForm.amountInput, currency, usdToIdr)),
          }
        : txForm;
    const validation = validateCashflowInput(normalizedTxForm);
    if (!validation.valid) {
      setTxErrors(validation.errors);
      return;
    }
    setTxErrors({});
    setTxSubmitting(true);
    setTxStatus('');
    const wasEditing = Boolean(editingTxId);
    try {
      const saved = await saveCashflowTransaction(
        user.uid,
        normalizedTxForm,
        editingTxId || undefined
      );
      setTransactions((prev) =>
        (wasEditing
          ? prev.map((item) => (item.id === saved.id ? saved : item))
          : [saved, ...prev]
        ).sort((a, b) => b.date.localeCompare(a.date))
      );
      const nextMap = { ...txWalletMap, [saved.id]: selectedWalletId || wallets[0]?.id || 'bank-utama' };
      setTxWalletMap(nextMap);
      persistUserJson('wp_cf_txwallet', nextMap);
      scheduleCloudWorkspaceSync({ txWalletMap: nextMap });
      setMonthKey(saved.monthKey);
      setEditingTxId(null);
      setTxForm((f) => ({
        ...f,
        title: '',
        amountInput: '',
        notes: '',
      }));
      setTxStatus(
        wasEditing
          ? isEn
            ? 'Transaction changes saved.'
            : 'Perubahan transaksi berhasil disimpan.'
          : isEn
            ? 'Transaction saved.'
            : 'Transaksi berhasil disimpan.'
      );
      window.setTimeout(() => setTxStatus(''), 2500);
    } catch (err) {
      setTxStatus(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to save transaction.'
            : 'Gagal menyimpan transaksi.'
      );
    } finally {
      setTxSubmitting(false);
    }
  };

  const handleDeleteTx = async (tx: CashflowTransaction) => {
    if (!user) return;
    try {
      await deleteCashflowTransaction(user.uid, tx.id);
      setTransactions((prev) => prev.filter((item) => item.id !== tx.id));
      if (editingTxId === tx.id) {
        handleCancelEditTx();
      }
      if (tx.id in txWalletMap) {
        const nextMap = { ...txWalletMap };
        delete nextMap[tx.id];
        setTxWalletMap(nextMap);
        persistUserJson('wp_cf_txwallet', nextMap);
        scheduleCloudWorkspaceSync({ txWalletMap: nextMap });
      }
    } catch {
      setTxStatus(isEn ? 'Failed to delete transaction.' : 'Gagal menghapus transaksi.');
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

  const handleExportPdf = () => {
    setPdfReportOpen(true);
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
    setMidtransStatus(isEn ? 'Checking payment status...' : 'Memeriksa status pembayaran...');
    try {
      const result = await verifyMidtransOrder(user, oid);
      if (result.activated || result.status === 'paid') {
        rememberOrderId('');
        setMidtransStatus(
          isEn
            ? 'Payment confirmed! Unlocking Finance Book...'
            : 'Pembayaran lunas! Mengaktifkan Buku Keuangan...'
        );
        await handleRefreshAccess();
      } else if (result.status === 'pending') {
        setMidtransStatus(
          isEn
            ? 'Payment is still pending. Please finish it in your payment app and check again.'
            : 'Pembayaran masih menunggu diselesaikan. Silakan selesaikan di aplikasi pembayaran Anda lalu cek kembali.'
        );
      } else if (result.status === 'expired') {
        rememberOrderId('');
        setMidtransStatus(
          isEn
            ? 'Payment window has expired. Please start a new transaction.'
            : 'Waktu pembayaran sudah berakhir. Silakan buat transaksi baru.'
        );
      } else {
        rememberOrderId('');
        setMidtransStatus(
          isEn
            ? 'Payment did not succeed or was canceled.'
            : 'Pembayaran belum berhasil atau dibatalkan.'
        );
      }
    } catch (err) {
      setMidtransStatus(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to check payment status.'
            : 'Gagal memeriksa status pembayaran.'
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
        createMidtransTransaction(user, selectedPlan),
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
              isEn
                ? 'Transaction created and awaiting payment. After paying, click Check Payment Status.'
                : 'Transaksi dibuat dan menunggu pembayaran. Setelah membayar, klik Periksa Status Pembayaran.'
            );
            setMidtransBusy(false);
          },
          onError: () => {
            setMidtransStatus(
              isEn
                ? 'Payment failed to process. Please try again.'
                : 'Pembayaran gagal diproses. Silakan coba kembali.'
            );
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
        isEn
          ? 'Midtrans payment window failed to load. Check your connection and try again.'
          : 'Jendela pembayaran Midtrans gagal dimuat. Pastikan koneksi stabil dan coba lagi.'
      );
    } catch (err) {
      setMidtransStatus(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to start Midtrans payment.'
            : 'Gagal memulai pembayaran Midtrans.'
      );
    } finally {
      setMidtransBusy(false);
    }
  };

  // Unlocked full family cash flow workspace
  if (hasAccess && user) {
    const walletNameById = new Map(wallets.map((w) => [w.id, fmtWallet(w.name)]));
    const fallbackWalletName = fmtWallet(wallets[0]?.name || 'Bank Utama');

    return (
      <>
      <section
        className={`max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-16 space-y-10 print:p-0 print:space-y-6 ${
          pdfReportOpen ? 'print:hidden' : ''
        }`}
      >
        {/* Formal Report Header (visible only in PDF/print) */}
        <div className="hidden print:flex items-center justify-between border-b-2 border-[#0B4F7A] pb-4 mb-2">
          <div className="flex items-center gap-3">
            <img
              src="/assets/logo-128.jpg"
              alt="Logo Wawasan Praktis"
              width={48}
              height={48}
              loading="lazy"
              className="w-12 h-12 rounded-lg object-cover"
            />
            <div>
              <p className="font-display text-lg font-bold text-[#0B1B2B]">
                {isEn ? 'Finance Book Report' : 'Laporan Buku Keuangan'}
              </p>
              <p className="text-xs text-[#4A6073]">Wawasan Praktis · {SITE_INFO.domain}</p>
            </div>
          </div>
          <div className="text-right text-xs text-[#4A6073]">
            <p className="font-semibold text-[#0B1B2B]">
              {isEn ? 'Period' : 'Periode'}: {fmtMonth(monthKey)}
            </p>
            <p>{isEn ? 'Account' : 'Akun'}: {user.email}</p>
            <p>
              {isEn ? 'Printed' : 'Dicetak'}: {fmtDate(new Date().toISOString().slice(0, 10))}
            </p>
          </div>
        </div>

        <div className="flex flex-col md:flex-row md:items-end justify-between gap-6 pb-8 border-b border-[#DCE5EC] dark:border-[#1E344A] print:hidden">
          <div>
            <div className="flex flex-wrap items-center gap-3 mb-2">
              <p className="font-mono text-xs text-[#0B4F7A] dark:text-[#2DD4BF]">
                {isEn ? 'Private Data' : 'Data Privat'} · {user.email}
              </p>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-1 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sign Out' : 'Keluar'}</span>
              </button>
            </div>
            <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Finance Book' : 'Buku Keuangan'}
            </h1>
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] mt-2">
              {isEn
                ? 'Track monthly household income and expenses, separate wallets, monitor emergency funds, and export crisp PDF reports.'
                : 'Catat pemasukan dan pengeluaran rumah tangga setiap bulan, pisahkan dompet, pantau dana darurat, dan ekspor laporan PDF rapi.'}
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2.5">
            <div className="inline-flex items-center bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg overflow-hidden">
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, -1))}
                aria-label={isEn ? 'Previous month' : 'Bulan sebelumnya'}
                className="p-2.5 text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] cursor-pointer"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <span className="px-4 py-2 text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA] min-w-[140px] text-center whitespace-nowrap">
                {fmtMonth(monthKey)}
              </span>
              <button
                type="button"
                onClick={() => setMonthKey((m) => shiftMonthKey(m, 1))}
                aria-label={isEn ? 'Next month' : 'Bulan berikutnya'}
                className="p-2.5 text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] cursor-pointer"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <button
              type="button"
              onClick={() => setCsvImportOpen(true)}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{isEn ? 'Import CSV' : 'Impor CSV'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportCsv}
              disabled={monthTxs.length === 0}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Download className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export CSV' : 'Ekspor CSV'}</span>
            </button>

            <button
              type="button"
              onClick={handleExportPdf}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isEn ? 'Export PDF' : 'Ekspor PDF'}</span>
            </button>
          </div>
        </div>

        {csvNotice && (
          <div
            role="status"
            className="flex items-center justify-between gap-3 px-4 py-3 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#132638] border border-[#0B4F7A]/20 dark:border-[#2DD4BF]/25 rounded-xl print:hidden"
          >
            <span>{csvNotice}</span>
            <button
              type="button"
              onClick={() => setCsvNotice('')}
              aria-label={isEn ? 'Dismiss notice' : 'Tutup pemberitahuan'}
              className="p-0.5 hover:opacity-70 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        {/* 4 Summary Metrics */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-5 print:grid-cols-4 print:gap-3">
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 print:p-4 space-y-2">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Total Income' : 'Total Pemasukan'}
            </p>
            <p className="font-mono text-2xl print:text-lg font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
              {fmtMoney(summary.totalIncome)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 print:p-4 space-y-2">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Total Expenses' : 'Total Pengeluaran'}
            </p>
            <p className="font-mono text-2xl print:text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {fmtMoney(summary.totalExpense)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 print:p-4 space-y-2">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {summary.netCashflow >= 0
                ? isEn
                  ? 'Remaining (Surplus)'
                  : 'Sisa Dana (Surplus)'
                : isEn
                  ? 'Monthly Deficit'
                  : 'Defisit Bulan Ini'}
            </p>
            <p
              className={`font-mono text-2xl print:text-lg font-semibold tabular-nums ${
                summary.netCashflow >= 0
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-red-700 dark:text-red-400'
              }`}
            >
              {fmtMoney(summary.netCashflow)}
            </p>
          </div>
          <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 print:p-4 space-y-2">
            <p className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Savings Rate' : 'Rasio Tabungan'}
            </p>
            <p className="font-mono text-2xl print:text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
              {summary.savingsRatePct}%
            </p>
          </div>
        </div>

        {isEn && (
          <p className="text-[11px] font-mono text-[#5E7385] dark:text-[#8DA3B6] -mt-6 print:hidden">
            Displaying in USD ({getFxRateLabel(usdToIdr)}) · Records saved accurately in IDR.
          </p>
        )}

        <CashflowAiInsights
          monthKey={monthKey}
          monthLabel={fmtMonth(monthKey)}
          lang={lang}
          currency={currency}
          usdToIdr={usdToIdr}
          totalIncome={summary.totalIncome}
          totalExpense={summary.totalExpense}
          netCashflow={summary.netCashflow}
          savingsRatePct={summary.savingsRatePct}
          prevMonthExpense={prevMonthExpense}
          byExpenseCategory={summary.byExpenseCategory}
          budgets={budgets}
          transactions={monthTxs}
          goalsCount={goals.length}
          unpaidBillsCount={unpaidBillsCount}
        />

        <CashflowWalletsAndGoals
          walletSummaries={walletSummary.items}
          totalBalance={walletSummary.totalBalance}
          goals={goals}
          transfers={transfers}
          lang={lang}
          usdToIdr={usdToIdr}
          onAddWallet={handleAddWallet}
          onUpdateWalletInitial={handleUpdateWalletInitial}
          onDeleteWallet={handleDeleteWallet}
          onAddTransfer={handleAddTransfer}
          onDeleteTransfer={handleDeleteTransfer}
          onAddGoal={handleAddGoal}
          onAddGoalDeposit={handleAddGoalDeposit}
          onDeleteGoal={handleDeleteGoal}
        />

        <CashflowBillsSection
          bills={bills}
          monthKey={monthKey}
          selectedWalletName={fmtWallet(
            wallets.find((w) => w.id === selectedWalletId)?.name || wallets[0]?.name || 'Bank Utama'
          )}
          lang={lang}
          usdToIdr={usdToIdr}
          onAddBill={handleAddBill}
          onTogglePaid={handleToggleBillPaid}
          onRecordBillAndMarkPaid={handleRecordBillAndMarkPaid}
          onDeleteBill={handleDeleteBill}
        />

        <div className="print:hidden">
          <CashflowTrendChart points={trendPoints} lang={lang} usdToIdr={usdToIdr} />
        </div>

        <CashflowAnnualReport
          transactions={transactions}
          monthKey={monthKey}
          lang={lang}
          usdToIdr={usdToIdr}
        />

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start print:block print:space-y-6">
          {/* Transaction Form */}
          <form
            ref={txFormRef}
            onSubmit={(e) => void handleTxSubmit(e)}
            noValidate
            className="min-w-0 lg:col-span-5 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5 print:hidden scroll-mt-24"
          >
            <div className="flex items-start justify-between gap-3">
              <div>
                <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {editingTxId
                    ? isEn
                      ? 'Edit Transaction'
                      : 'Edit Transaksi'
                    : isEn
                      ? 'Record Transaction'
                      : 'Catat Transaksi'}
                </h2>
                {editingTxId && (
                  <p className="text-xs text-[#0B4F7A] dark:text-[#2DD4BF] mt-1">
                    {isEn
                      ? 'Update the details, then click Save Changes.'
                      : 'Perbarui detail lalu klik Simpan Perubahan.'}
                  </p>
                )}
              </div>
              {editingTxId && (
                <button
                  type="button"
                  onClick={handleCancelEditTx}
                  className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer shrink-0"
                >
                  {isEn ? 'Cancel' : 'Batal'}
                </button>
              )}
            </div>

            {!editingTxId && (
              <CashflowQuickAiInput
                lang={lang}
                currency={currency}
                usdToIdr={usdToIdr}
                wallets={wallets}
                defaultWalletId={selectedWalletId || wallets[0]?.id || 'bank-utama'}
                onFillForm={handleQuickAiFillForm}
                onSaveBatch={handleQuickAiSaveBatch}
              />
            )}

            <div className="grid grid-cols-2 gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg">
              <button
                type="button"
                onClick={() =>
                  setTxForm((f) => ({ ...f, type: 'expense', category: DEFAULT_EXPENSE_CAT }))
                }
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  txForm.type === 'expense'
                    ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                    : 'text-[#4A6073] dark:text-[#8DA3B6]'
                }`}
              >
                {isEn ? 'Expense' : 'Pengeluaran'}
              </button>
              <button
                type="button"
                onClick={() =>
                  setTxForm((f) => ({ ...f, type: 'income', category: DEFAULT_INCOME_CAT }))
                }
                className={`py-2 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  txForm.type === 'income'
                    ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                    : 'text-[#4A6073] dark:text-[#8DA3B6]'
                }`}
              >
                {isEn ? 'Income' : 'Pemasukan'}
              </button>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-title" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Description' : 'Keterangan'}
              </label>
              <input
                id="tx-title"
                type="text"
                value={txForm.title}
                onChange={(e) => {
                  setTxForm((f) => ({ ...f, title: e.target.value }));
                  if (txErrors.title) setTxErrors((er) => ({ ...er, title: undefined }));
                }}
                placeholder={
                  txForm.type === 'income'
                    ? isEn
                      ? 'e.g. Monthly salary'
                      : 'Mis. Gaji bulanan'
                    : isEn
                      ? 'e.g. Groceries & produce'
                      : 'Mis. Belanja dapur & sayur'
                }
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
              />
              {txErrors.title && (
                <p className="text-xs text-red-700 dark:text-red-400">{fmtTxErr(txErrors.title)}</p>
              )}
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="tx-amount" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? `Amount (${unitLabel})` : `Nominal (${unitLabel})`}
                </label>
                <input
                  id="tx-amount"
                  type="text"
                  inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                  value={txForm.amountInput}
                  onChange={(e) => {
                    const cleaned = sanitizeMoneyInputDisplay(e.target.value, currency);
                    setTxForm((f) => ({
                      ...f,
                      amountInput: cleaned,
                    }));
                    if (txErrors.amountInput) setTxErrors((er) => ({ ...er, amountInput: undefined }));
                  }}
                  placeholder={isEn ? '35' : '500.000'}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
                />
                {txErrors.amountInput && (
                  <p className="text-xs text-red-700 dark:text-red-400">
                    {fmtTxErr(txErrors.amountInput)}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tx-date" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Date' : 'Tanggal'}
                </label>
                <input
                  id="tx-date"
                  type="date"
                  value={txForm.date}
                  onChange={(e) => setTxForm((f) => ({ ...f, date: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                />
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="tx-category" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Category' : 'Kategori'}
                </label>
                <select
                  id="tx-category"
                  value={txForm.category}
                  onChange={(e) =>
                    setTxForm((f) => ({ ...f, category: e.target.value as CashflowCategory }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                >
                  {(txForm.type === 'income' ? INCOME_CATEGORIES : EXPENSE_CATEGORIES).map((cat) => (
                    <option key={cat} value={cat}>
                      {formatCashflowCategory(cat, lang)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="tx-wallet" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Wallet / Account' : 'Dompet / Rekening'}
                </label>
                <select
                  id="tx-wallet"
                  value={selectedWalletId}
                  onChange={(e) => setSelectedWalletId(e.target.value)}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                >
                  {wallets.map((w) => (
                    <option key={w.id} value={w.id}>
                      {fmtWallet(w.name)}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="space-y-1.5">
              <label htmlFor="tx-notes" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                {isEn ? 'Notes (optional)' : 'Catatan (opsional)'}
              </label>
              <input
                id="tx-notes"
                type="text"
                value={txForm.notes || ''}
                onChange={(e) => setTxForm((f) => ({ ...f, notes: e.target.value }))}
                placeholder={isEn ? 'e.g. Shared account transfer' : 'Mis. Transfer rekening bersama'}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
              />
            </div>

            {txStatus && (
              <p className="text-xs text-[#0B4F7A] dark:text-[#2DD4BF]" role="status">
                {txStatus}
              </p>
            )}

            <div className="flex flex-col sm:flex-row gap-2.5">
              <button
                type="submit"
                disabled={txSubmitting}
                className="flex-1 inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {editingTxId ? <Check className="w-4 h-4" /> : <Plus className="w-4 h-4" />}
                <span>
                  {txSubmitting
                    ? isEn
                      ? 'Saving...'
                      : 'Menyimpan...'
                    : editingTxId
                      ? isEn
                        ? 'Save Changes'
                        : 'Simpan Perubahan'
                      : isEn
                        ? 'Save Transaction'
                        : 'Simpan Transaksi'}
                </span>
              </button>
              {editingTxId && (
                <button
                  type="button"
                  onClick={handleCancelEditTx}
                  className="px-4 py-3 text-sm font-medium bg-white dark:bg-[#172D42] border border-[#DCE5EC] dark:border-[#243D56] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg transition-colors cursor-pointer"
                >
                  {isEn ? 'Cancel Edit' : 'Batal Edit'}
                </button>
              )}
            </div>
          </form>

          {/* 50/30/20 Breakdown */}
          <div className="min-w-0 lg:col-span-7 space-y-6">
            <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-5">
              <div className="flex items-baseline justify-between gap-4">
                <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? '50/30/20 Ratio Evaluation' : 'Evaluasi Rasio 50/30/20'}
                </h2>
                <span className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                  {isEn ? 'Based on this month’s income' : 'Berdasarkan pemasukan bulan ini'}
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
                        : 'bg-[#0B4F7A] dark:bg-[#14B8A6]';
                  return (
                    <div key={bucket.id} className="space-y-2">
                      <div className="flex flex-wrap items-baseline justify-between gap-2 text-sm">
                        <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                          {formatBucketLabel(bucket.label, lang, bucket.id)}{' '}
                          <span className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                            (target {bucket.targetPct}%)
                          </span>
                        </span>
                        <span className="font-mono text-xs text-[#263B4F] dark:text-[#C4D4E2] tabular-nums">
                          {fmtMoney(bucket.actualAmount)} · {bucket.actualPct}%
                        </span>
                      </div>
                      <div className="h-2 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                        <div
                          className={`h-full rounded-full transition-[width] duration-300 ${barColor}`}
                          style={{ width: `${barWidth}%` }}
                        />
                      </div>
                      <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6] font-mono tabular-nums">
                        {isEn ? 'Target amount' : 'Acuan nominal'}: {fmtMoney(bucket.targetAmount)}
                      </p>
                    </div>
                  );
                })}
              </div>
            </div>

            {/* Monthly Category Budget Caps */}
            <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 space-y-4">
              <div className="flex flex-wrap items-baseline justify-between gap-3">
                <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? 'Category Budget Caps' : 'Batas Anggaran per Kategori'}
                </h2>
                <button
                  type="button"
                  onClick={toggleEditingBudgets}
                  className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {editingBudgets
                    ? isEn
                      ? 'Done'
                      : 'Selesai Atur'
                    : isEn
                      ? 'Set Targets'
                      : 'Atur Target'}
                </button>
              </div>
              <div className="space-y-3.5">
                {EXPENSE_CATEGORIES.map((cat) => {
                  const spent = summary.byExpenseCategory[cat] || 0;
                  const cap = budgets[cat] || 0;
                  const pct = cap > 0 ? Math.min(100, Math.round((spent / cap) * 100)) : 0;
                  const over = cap > 0 && spent > cap;
                  const catLabel = formatCashflowCategory(cat, lang);
                  return (
                    <div key={cat} className="space-y-1.5">
                      <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                        <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">{catLabel}</span>
                        {editingBudgets ? (
                          <input
                            type="text"
                            inputMode={currency === 'USD' ? 'decimal' : 'numeric'}
                            aria-label={isEn ? `Budget target for ${catLabel}` : `Target anggaran ${catLabel}`}
                            value={budgetDrafts[cat] ?? formatInputValueFromIdr(cap, currency, usdToIdr)}
                            onChange={(e) => updateBudgetCap(cat, e.target.value)}
                            placeholder={isEn ? 'e.g. 200' : 'Contoh: 3.000.000'}
                            className="w-36 px-2.5 py-1 text-right font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-md text-[#0B1B2B] dark:text-[#F0F6FA]"
                          />
                        ) : (
                          <span className={`font-mono tabular-nums ${over ? 'text-red-700 dark:text-red-400 font-semibold' : 'text-[#4A6073] dark:text-[#8DA3B6]'}`}>
                            {fmtMoney(spent)}{' '}
                            {cap > 0 ? `/ ${fmtMoney(cap)}` : isEn ? '· not set' : '· belum diatur'}
                          </span>
                        )}
                      </div>
                      {cap > 0 && (
                        <div className="h-1.5 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                          <div
                            className={`h-full rounded-full ${over ? 'bg-red-600 dark:bg-red-400' : 'bg-[#0B4F7A] dark:bg-[#14B8A6]'}`}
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
            <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-[#DCE5EC] dark:border-[#1E344A] space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-0.5">
                    <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                      {isEn ? 'Cash Ledger' : 'Buku Kas'} ({visibleTxs.length})
                    </h2>
                    {(filterType !== 'all' ||
                      filterCategory !== 'all' ||
                      filterWalletId !== 'all' ||
                      txSearch.trim() !== '') && (
                      <p className="text-[11px] font-mono tabular-nums text-[#5E7385] dark:text-[#8DA3B6]">
                        {isEn
                          ? `Showing ${visibleTxs.length} of ${monthTxs.length} transactions this month`
                          : `Menampilkan ${visibleTxs.length} dari ${monthTxs.length} transaksi bulan ini`}
                      </p>
                    )}
                  </div>
                  <div className="inline-flex items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg text-xs print:hidden">
                    {(
                      [
                        { id: 'all', label: isEn ? 'All' : 'Semua' },
                        { id: 'income', label: isEn ? 'In' : 'Masuk' },
                        { id: 'expense', label: isEn ? 'Out' : 'Keluar' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => setFilterType(opt.id)}
                        className={`px-3 py-1 rounded-md font-medium cursor-pointer ${
                          filterType === opt.id
                            ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                            : 'text-[#4A6073] dark:text-[#8DA3B6]'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Search, Category & Wallet Filter Toolbar */}
                <div className="grid grid-cols-1 sm:grid-cols-12 gap-2.5 print:hidden">
                  <div className="relative sm:col-span-5">
                    <Search className="w-3.5 h-3.5 text-[#5E7385] dark:text-[#8DA3B6] absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                    <input
                      type="text"
                      aria-label={isEn ? 'Search transactions in ledger' : 'Cari transaksi di Buku Kas'}
                      value={txSearch}
                      onChange={(e) => setTxSearch(e.target.value)}
                      placeholder={
                        isEn
                          ? 'Search description, notes, wallet...'
                          : 'Cari keterangan, catatan, dompet...'
                      }
                      className="w-full pl-8 pr-7 py-2 text-xs bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
                    />
                    {txSearch && (
                      <button
                        type="button"
                        onClick={() => setTxSearch('')}
                        aria-label={isEn ? 'Clear search' : 'Bersihkan pencarian'}
                        className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 text-[#5E7385] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    )}
                  </div>

                  <select
                    aria-label={isEn ? 'Filter by category' : 'Filter kategori'}
                    value={filterCategory}
                    onChange={(e) => setFilterCategory(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-2 text-xs bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                  >
                    <option value="all">{isEn ? 'All Categories' : 'Semua Kategori'}</option>
                    <optgroup label={isEn ? 'Expenses' : 'Pengeluaran'}>
                      {EXPENSE_CATEGORIES.map((cat) => (
                        <option key={`exp-${cat}`} value={cat}>
                          {formatCashflowCategory(cat, lang)}
                        </option>
                      ))}
                    </optgroup>
                    <optgroup label={isEn ? 'Income' : 'Pemasukan'}>
                      {INCOME_CATEGORIES.map((cat) => (
                        <option key={`inc-${cat}`} value={cat}>
                          {formatCashflowCategory(cat, lang)}
                        </option>
                      ))}
                    </optgroup>
                  </select>

                  <select
                    aria-label={isEn ? 'Filter by wallet' : 'Filter dompet'}
                    value={filterWalletId}
                    onChange={(e) => setFilterWalletId(e.target.value)}
                    className="sm:col-span-3 px-2.5 py-2 text-xs bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
                  >
                    <option value="all">{isEn ? 'All Wallets' : 'Semua Dompet'}</option>
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {fmtWallet(w.name)}
                      </option>
                    ))}
                  </select>

                  <button
                    type="button"
                    onClick={() => {
                      setFilterType('all');
                      setFilterCategory('all');
                      setFilterWalletId('all');
                      setTxSearch('');
                    }}
                    disabled={
                      filterType === 'all' &&
                      filterCategory === 'all' &&
                      filterWalletId === 'all' &&
                      txSearch.trim() === ''
                    }
                    className="sm:col-span-1 px-2.5 py-2 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] disabled:opacity-40 disabled:cursor-default hover:underline cursor-pointer text-center"
                  >
                    Reset
                  </button>
                </div>
              </div>

              {visibleTxs.length === 0 ? (
                <div className="p-10 text-center text-sm text-[#4A6073] dark:text-[#8DA3B6]">
                  {monthTxs.length === 0
                    ? isEn
                      ? `No transactions yet for ${fmtMonth(monthKey)}. Start recording in the form on the left.`
                      : `Belum ada transaksi untuk ${fmtMonth(monthKey)}. Mulai catat di formulir sebelah kiri.`
                    : isEn
                      ? 'No transactions match your search or active filters.'
                      : 'Tidak ada transaksi yang cocok dengan pencarian atau filter aktif.'}
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-[#EDF4F8]/70 dark:bg-[#132638] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                          {isEn ? 'Date' : 'Tanggal'}
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                          {isEn ? 'Description' : 'Keterangan'}
                        </th>
                        <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                          {isEn ? 'Category' : 'Kategori'}
                        </th>
                        <th scope="col" className="px-4 py-3 text-right font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                          {isEn ? 'Amount' : 'Nominal'}
                        </th>
                        <th scope="col" className="px-3 py-3 w-20 print:hidden" aria-label={isEn ? 'Actions' : 'Aksi'} />
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-[#DCE5EC]/70 dark:divide-[#1E344A]/80">
                      {visibleTxs.map((tx) => {
                        const isEditingRow = editingTxId === tx.id;
                        return (
                          <tr
                            key={tx.id}
                            className={`transition-colors ${
                              isEditingRow
                                ? 'bg-[#EDF4F8]/90 dark:bg-[#162B40]'
                                : 'hover:bg-[#F7FAFC] dark:hover:bg-[#132537]'
                            }`}
                          >
                            <td className="px-4 py-3 font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums whitespace-nowrap">
                              {fmtDate(tx.date)}
                            </td>
                            <td className="px-4 py-3 text-[#0B1B2B] dark:text-[#F0F6FA]">
                              <p className="font-medium">{tx.title}</p>
                              {tx.notes && (
                                <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">{tx.notes}</p>
                              )}
                            </td>
                            <td className="px-4 py-3 text-xs text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap">
                              <p>{formatCashflowCategory(tx.category, lang)}</p>
                              <p className="text-[11px] text-[#5E7385] dark:text-[#8298AC]">
                                {walletNameById.get(txWalletMap[tx.id]) || fallbackWalletName}
                              </p>
                            </td>
                            <td
                              className={`px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap font-medium ${
                                tx.type === 'income'
                                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                                  : 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                              }`}
                            >
                              {tx.type === 'income' ? '+' : '-'}
                              {fmtMoney(tx.amount)}
                            </td>
                            <td className="px-3 py-3 text-right whitespace-nowrap print:hidden">
                              <div className="inline-flex items-center gap-1">
                                <button
                                  type="button"
                                  onClick={() => handleStartEditTx(tx)}
                                  aria-label={isEn ? `Edit transaction ${tx.title}` : `Edit transaksi ${tx.title}`}
                                  className="p-1 text-[#5E7385] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] cursor-pointer"
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteTx(tx)}
                                  aria-label={isEn ? `Delete transaction ${tx.title}` : `Hapus transaksi ${tx.title}`}
                                  className="p-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          </div>
        </div>
        <CashflowCsvImportModal
          open={csvImportOpen}
          onClose={() => setCsvImportOpen(false)}
          wallets={wallets}
          defaultWalletId={selectedWalletId || wallets[0]?.id || 'bank-utama'}
          existingTransactions={transactions}
          lang={lang}
          usdToIdr={usdToIdr}
          onImportBatch={handleImportCsvBatch}
        />
      </section>
      <CashflowPdfReportModal
        open={pdfReportOpen}
        onClose={() => setPdfReportOpen(false)}
        monthLabel={fmtMonth(monthKey)}
        userEmail={user.email || ''}
        summary={summary}
        buckets={buckets}
        budgets={budgets}
        walletSummaries={walletSummary.items}
        totalWalletBalance={walletSummary.totalBalance}
        goals={goals}
        monthTxs={monthTxs}
        txWalletMap={txWalletMap}
        lang={lang}
        usdToIdr={usdToIdr}
      />
      </>
    );
  }

  // Public Showcase + Monthly/Annual Subscription Gate + Free Calculators
  const activeSettings = settings || DEFAULT_TOOL_SETTINGS;
  const monthlyPrice = activeSettings.monthlyPriceAmount || DEFAULT_TOOL_SETTINGS.monthlyPriceAmount;
  const annualPrice = activeSettings.annualPriceAmount || DEFAULT_TOOL_SETTINGS.annualPriceAmount;
  const savingsPct = getAnnualSavingsPct(monthlyPrice, annualPrice);
  const monthlyPriceDisplay = isEn
    ? fmtMoney(monthlyPrice)
    : activeSettings.monthlyPriceLabel || fmtMoney(monthlyPrice);
  const annualPriceDisplay = isEn
    ? fmtMoney(annualPrice)
    : activeSettings.annualPriceLabel || fmtMoney(annualPrice);
  const selectedPriceLabel =
    selectedPlan === 'monthly' ? monthlyPriceDisplay : annualPriceDisplay;
  const selectedPeriodSuffix =
    selectedPlan === 'monthly' ? (isEn ? '/month' : '/bulan') : isEn ? '/year' : '/tahun';
  const displayBillingLabel =
    isEn && activeSettings.billingLabel === DEFAULT_TOOL_SETTINGS.billingLabel
      ? 'Flexible subscription · Cancel anytime'
      : activeSettings.billingLabel;
  const displayPaymentNote =
    isEn && activeSettings.paymentNote === DEFAULT_TOOL_SETTINGS.paymentNote
      ? 'Once payment is confirmed, your Finance Book subscription unlocks immediately for your Google account.'
      : activeSettings.paymentNote;

  const safePaymentUrl =
    activeSettings.paymentUrl && isValidPaymentUrl(activeSettings.paymentUrl)
      ? activeSettings.paymentUrl
      : '';

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-20 space-y-16">
      {/* Split header with Subscription Pricing Card */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
        <div className="min-w-0 lg:col-span-7 space-y-5">
          <p className="font-mono text-xs text-[#0B4F7A] dark:text-[#2DD4BF]">
            {SITE_INFO.domain} · {isEn ? 'Family Finance Tool' : 'Alat Keuangan Keluarga'}
          </p>
          <h1 className="font-display text-[clamp(2.1rem,3.6vw,3.1rem)] font-semibold leading-[1.14] tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn
              ? 'Manage Your Finances With Clarity and Calm'
              : 'Kelola Buku Keuangan Lebih Tenang dan Terukur'}
          </h1>
          <p className="text-base sm:text-lg text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed max-w-xl">
            {isEn
              ? 'Track monthly income and expenses, separate wallets & accounts, monitor emergency fund progress, and export clean PDF reports for family reviews.'
              : 'Catat pemasukan dan pengeluaran bulanan, pisahkan dompet & rekening, pantau progres dana darurat, lalu ekspor laporan keuangan PDF yang rapi untuk evaluasi keluarga.'}
          </p>

          <ul className="space-y-3 pt-2 text-sm text-[#263B4F] dark:text-[#C4D4E2]">
            {(isEn
              ? [
                  'AI monthly financial checkup with health score, spending insights, and 3 actionable savings tips tailored to your numbers.',
                  'Bulk-import transactions via CSV upload or pasted text, complete with column detection and automatic duplicate skipping.',
                  '12-month annual summary and month-over-month comparison to track shifting spending categories.',
                  'Separate wallets and accounts with balance transfers, plus direct edit, search, and filters inside the Ledger.',
                  'Recurring bills & installments, emergency fund goals, clean PDF/CSV exports, and automatic cross-device sync.',
                ]
              : [
                  'Evaluasi keuangan bulanan AI lengkap dengan skor kesehatan arus kas, temuan utama, dan 3 saran hemat praktis.',
                  'Impor transaksi massal lewat unggah CSV atau tempel teks, lengkap dengan deteksi kolom & lewati duplikat otomatis.',
                  'Laporan ringkasan tahunan 12 bulan & perbandingan antar bulan untuk memantau perubahan pos pengeluaran.',
                  'Dompet dan rekening terpisah dengan pindah saldo antar dompet, plus edit/cari/filter langsung di Buku Kas.',
                  'Tagihan jatuh tempo & cicilan, target dana darurat, ekspor PDF/CSV rapi, dan sinkron otomatis antar perangkat.',
                ]
            ).map((point) => (
              <li key={point} className="flex items-start gap-2.5">
                <Check className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0 mt-0.5" />
                <span>{point}</span>
              </li>
            ))}
          </ul>
        </div>

        {/* Subscription Access Card */}
        <div className="min-w-0 lg:col-span-5 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-7 sm:p-8 space-y-6">
          <div className="space-y-4 pb-5 border-b border-[#DCE5EC] dark:border-[#1E344A]">
            <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
              {isEn ? 'Choose Subscription Plan' : 'Pilih Paket Langganan'}
            </p>

            {/* Monthly / Annual Plan Switcher */}
            <div className="grid grid-cols-2 gap-2.5">
              <button
                type="button"
                onClick={() => setSelectedPlan('monthly')}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  selectedPlan === 'monthly'
                    ? 'border-[#0B4F7A] dark:border-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#132638]'
                    : 'border-[#DCE5EC] dark:border-[#1E344A] bg-[#F7FAFC] dark:bg-[#07111B]'
                }`}
              >
                <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? 'Monthly' : 'Bulanan'}
                </p>
                <p className="font-mono text-base font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums mt-1">
                  {monthlyPriceDisplay}
                </p>
                <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
                  {isEn ? 'per 30 days' : 'per 30 hari'}
                </p>
              </button>

              <button
                type="button"
                onClick={() => setSelectedPlan('annual')}
                className={`text-left rounded-xl border p-3.5 transition-colors cursor-pointer ${
                  selectedPlan === 'annual'
                    ? 'border-[#0B4F7A] dark:border-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#132638]'
                    : 'border-[#DCE5EC] dark:border-[#1E344A] bg-[#F7FAFC] dark:bg-[#07111B]'
                }`}
              >
                <div className="flex items-center justify-between gap-1">
                  <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    {isEn ? 'Annual' : 'Tahunan'}
                  </p>
                  {savingsPct > 0 && (
                    <span className="text-[10px] font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
                      -{savingsPct}%
                    </span>
                  )}
                </div>
                <p className="font-mono text-base font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums mt-1">
                  {annualPriceDisplay}
                </p>
                <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
                  ±{fmtMoney(Math.round(annualPrice / 12))}/{isEn ? 'mo' : 'bln'}
                </p>
              </button>
            </div>

            <div className="pt-1">
              <p className="font-mono text-3xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                {selectedPriceLabel}
                <span className="text-sm font-sans font-normal text-[#4A6073] dark:text-[#8DA3B6]">
                  {selectedPeriodSuffix}
                </span>
              </p>
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] mt-1">
                {selectedPlan === 'annual' && savingsPct > 0
                  ? isEn
                    ? `Save ${savingsPct}% vs monthly · ${displayBillingLabel}`
                    : `Hemat ${savingsPct}% dibanding bayar bulanan · ${displayBillingLabel}`
                  : displayBillingLabel}
              </p>
              {isEn && (
                <p className="text-[11px] font-mono text-[#5E7385] dark:text-[#8DA3B6] mt-1">
                  USD estimate · {getFxRateLabel(usdToIdr)}
                </p>
              )}
            </div>
          </div>

          {!accessChecked ? (
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Checking access status...' : 'Memeriksa status akses...'}
            </p>
          ) : !user ? (
            <div className="space-y-4">
              <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                {isEn
                  ? 'Sign in with your Google account first to unlock or request activation for Finance Book.'
                  : 'Masuk dengan akun Google Anda terlebih dahulu untuk membuka atau mengajukan aktivasi Buku Keuangan.'}
              </p>
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="btn-press w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>{isEn ? 'Sign in with Google' : 'Masuk dengan Google'}</span>
              </button>
            </div>
          ) : ownRequest?.status === 'pending' ? (
            <div className="space-y-4">
              <div className="rounded-xl bg-[#EDF4F8]/70 dark:bg-[#132638] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-1.5">
                <p className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? 'Awaiting Payment Confirmation' : 'Menunggu Konfirmasi Pembayaran'}
                </p>
                <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                  {isEn ? (
                    <>
                      Your activation request for <span className="font-mono">{user.email}</span> was received on {ownRequest.createdAtLabel}.
                    </>
                  ) : (
                    <>
                      Permintaan aktivasi untuk <span className="font-mono">{user.email}</span> sudah diterima pada {ownRequest.createdAtLabel}.
                    </>
                  )}
                </p>
              </div>
              {safePaymentUrl && (
                <a
                  href={safePaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="btn-press w-full inline-flex items-center justify-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg"
                >
                  <span>{isEn ? 'Continue to Payment' : 'Lanjutkan ke Pembayaran'}</span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}
              <button
                type="button"
                onClick={() => void handleRefreshAccess()}
                className="btn-press w-full px-4 py-2 text-xs font-medium bg-white dark:bg-[#172D42] border border-[#DCE5EC] dark:border-[#243D56] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg cursor-pointer"
              >
                {isEn ? 'Check Activation Status' : 'Periksa Status Aktivasi'}
              </button>
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="w-full inline-flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{isEn ? 'Sign Out of Account' : 'Keluar dari Akun'}</span>
              </button>
            </div>
          ) : midtransCfg?.configured && midtransCfg.adminWriteReady ? (
            <div className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" />
                  <span className="truncate">{user.email}</span>
                </span>
                <div className="flex items-center gap-2.5 shrink-0">
                  {!midtransCfg.isProduction && (
                    <span className="font-mono text-[11px] text-amber-700 dark:text-amber-400">
                      Sandbox
                    </span>
                  )}
                  <button
                    type="button"
                    onClick={() => void onSignOut()}
                    className="inline-flex items-center gap-1 font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                  >
                    <LogOut className="w-3.5 h-3.5" />
                    <span>{isEn ? 'Sign Out' : 'Keluar'}</span>
                  </button>
                </div>
              </div>

              <button
                type="button"
                disabled={midtransBusy}
                onClick={() => void handleMidtransPay()}
                className="btn-press w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-60 rounded-lg cursor-pointer"
              >
                <CreditCard className="w-4 h-4" />
                <span>
                  {midtransBusy
                    ? isEn
                      ? 'Opening Checkout...'
                      : 'Membuka Pembayaran...'
                    : isEn
                      ? `Subscribe ${selectedPlan === 'monthly' ? 'Monthly' : 'Annual'} ${selectedPriceLabel}`
                      : `Langganan ${selectedPlan === 'monthly' ? 'Bulanan' : 'Tahunan'} ${selectedPriceLabel}`}
                </span>
              </button>

              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                {isEn
                  ? 'Supports QRIS, bank Virtual Accounts, GoPay, ShopeePay, and cards. Access unlocks automatically once payment is verified.'
                  : 'Mendukung QRIS, Virtual Account bank, GoPay, ShopeePay, dan kartu. Akses terbuka otomatis setelah pembayaran terverifikasi.'}
              </p>

              {midtransOrderId && (
                <button
                  type="button"
                  disabled={midtransBusy}
                  onClick={() => void handleVerifyOrder()}
                  className="btn-press w-full inline-flex items-center justify-center gap-2 px-4 py-2 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/25 rounded-lg cursor-pointer disabled:opacity-60"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${midtransBusy ? 'animate-spin' : ''}`} />
                  <span>{isEn ? 'Check Payment Status' : 'Periksa Status Pembayaran'}</span>
                </button>
              )}

              {midtransStatus && (
                <p className="text-xs text-[#0B4F7A] dark:text-[#2DD4BF] leading-relaxed" role="status">
                  {midtransStatus}
                </p>
              )}

              <div className="pt-3 border-t border-[#DCE5EC] dark:border-[#1E344A]">
                <button
                  type="button"
                  onClick={() => setShowManualFallback((v) => !v)}
                  className="text-xs text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] underline underline-offset-4 cursor-pointer"
                >
                  {showManualFallback
                    ? isEn
                      ? 'Hide manual confirmation option'
                      : 'Tutup opsi konfirmasi manual'
                    : isEn
                      ? 'Already transferred manually? Request activation'
                      : 'Sudah transfer manual? Ajukan aktivasi'}
                </button>
                {showManualFallback && (
                  <form onSubmit={(e) => void handleRequestSubmit(e)} className="mt-3 space-y-3">
                    <input
                      id="req-note"
                      type="text"
                      value={requestNote}
                      onChange={(e) => setRequestNote(e.target.value)}
                      placeholder={isEn ? 'Payment note (optional)' : 'Catatan bukti bayar (opsional)'}
                      className="w-full px-3.5 py-2 text-xs bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
                    />
                    {requestMessage && (
                      <p className="text-xs text-[#0B4F7A] dark:text-[#2DD4BF]" role="status">
                        {requestMessage}
                      </p>
                    )}
                    <button
                      type="submit"
                      disabled={requestSending}
                      className="btn-press w-full px-4 py-2 text-xs font-medium bg-white dark:bg-[#172D42] border border-[#DCE5EC] dark:border-[#243D56] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg cursor-pointer"
                    >
                      {requestSending
                        ? isEn
                          ? 'Sending...'
                          : 'Mengirim...'
                        : isEn
                          ? 'Request Manual Activation'
                          : 'Minta Aktivasi Manual'}
                    </button>
                  </form>
                )}
              </div>
            </div>
          ) : (
            <form onSubmit={(e) => void handleRequestSubmit(e)} className="space-y-4">
              <div className="flex items-center justify-between gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                <span className="inline-flex items-center gap-1.5 min-w-0">
                  <Lock className="w-3.5 h-3.5 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" />
                  <span className="truncate">{user.email}</span>
                </span>
                <button
                  type="button"
                  onClick={() => void onSignOut()}
                  className="inline-flex items-center gap-1 font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 transition-colors shrink-0 cursor-pointer"
                >
                  <LogOut className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Sign Out' : 'Keluar'}</span>
                </button>
              </div>

              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                {displayPaymentNote}
              </p>

              {safePaymentUrl && (
                <a
                  href={safePaymentUrl}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="w-full inline-flex items-center justify-center gap-2 px-5 py-3 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors"
                >
                  <span>
                    {isEn ? 'Pay' : 'Bayar'} {selectedPriceLabel}
                    {selectedPeriodSuffix}
                  </span>
                  <ExternalLink className="w-4 h-4" />
                </a>
              )}

              <div className="space-y-1.5">
                <label htmlFor="req-note" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
                  {isEn ? 'Payment note (optional)' : 'Catatan bukti bayar (opsional)'}
                </label>
                <input
                  id="req-note"
                  type="text"
                  value={requestNote}
                  onChange={(e) => setRequestNote(e.target.value)}
                  placeholder={
                    isEn ? 'e.g. Paid via QRIS under name...' : 'Mis. Sudah bayar via QRIS atas nama...'
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
                />
              </div>

              {requestMessage && (
                <p className="text-xs text-[#0B4F7A] dark:text-[#2DD4BF]" role="status">
                  {requestMessage}
                </p>
              )}

              <button
                type="submit"
                disabled={requestSending}
                className="w-full px-5 py-2.5 text-sm font-medium bg-[#EDF4F8] dark:bg-[#132638] hover:bg-[#DCEAF2] dark:hover:bg-[#1B344B] text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/25 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {requestSending
                  ? isEn
                    ? 'Sending...'
                    : 'Mengirim...'
                  : isEn
                    ? 'Request Access Activation'
                    : 'Minta Aktivasi Akses'}
              </button>
            </form>
          )}
        </div>
      </div>

      {/* Free Interactive Calculators (50/30/20, Dana Darurat, Bunga Majemuk) */}
      <FreeCalculators lang={lang} usdToIdr={usdToIdr} />

      {/* Read-only Interactive Dashboard Preview */}
      <CashflowDemoPreview lang={lang} usdToIdr={usdToIdr} />
    </section>
  );
}
