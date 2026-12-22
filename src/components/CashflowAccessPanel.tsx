import { useEffect, useState } from 'react';
import { Check, Copy, RefreshCw, Save, X } from 'lucide-react';
import type { User } from 'firebase/auth';
import type { AccessRequest, ToolAccessRecord, ToolSettings } from '../types/blog';
import {
  DEFAULT_TOOL_SETTINGS,
  formatRupiah,
  isValidPaymentUrl,
  parseRupiahInput,
} from '../utils/cashflowLogic';
import { formatDateId } from '../utils/blogLogic';
import {
  decideAccessRequest,
  fetchAllAccessRequests,
  fetchAllToolAccess,
  fetchToolSettings,
  saveToolSettings,
  setToolAccessStatus,
} from '../lib/firebase';
import {
  fetchMidtransConfig,
  fetchMidtransOrders,
  type MidtransOrderItem,
  type MidtransPublicConfig,
} from '../lib/midtransClient';

interface CashflowAccessPanelProps {
  user: User | null;
}

function orderStatusLabel(status: string): string {
  switch (status) {
    case 'paid':
      return 'Lunas';
    case 'expired':
      return 'Kedaluwarsa';
    case 'refunded':
      return 'Refund';
    case 'failed':
      return 'Gagal';
    default:
      return 'Menunggu';
  }
}

export function CashflowAccessPanel({ user }: CashflowAccessPanelProps) {
  const [settings, setSettings] = useState<ToolSettings>(DEFAULT_TOOL_SETTINGS);
  const [requests, setRequests] = useState<AccessRequest[]>([]);
  const [accessList, setAccessList] = useState<ToolAccessRecord[]>([]);
  const [midtransCfg, setMidtransCfg] = useState<MidtransPublicConfig | null>(null);
  const [orders, setOrders] = useState<MidtransOrderItem[]>([]);
  const [copiedWebhook, setCopiedWebhook] = useState(false);
  const [loading, setLoading] = useState(true);
  const [savingSettings, setSavingSettings] = useState(false);
  const [busyUid, setBusyUid] = useState<string | null>(null);
  const [feedback, setFeedback] = useState('');
  const [feedbackKind, setFeedbackKind] = useState<'ok' | 'error'>('ok');

  const loadAll = async () => {
    setLoading(true);
    try {
      const [cfg, reqs, acc, mtCfg, mtOrders] = await Promise.all([
        fetchToolSettings(),
        fetchAllAccessRequests(),
        fetchAllToolAccess(),
        fetchMidtransConfig(),
        user ? fetchMidtransOrders(user) : Promise.resolve({ orders: [], adminWriteReady: false }),
      ]);
      setSettings(cfg);
      setRequests(reqs);
      setAccessList(acc);
      setMidtransCfg(mtCfg);
      setOrders(mtOrders.orders);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user?.uid]);

  const showFeedback = (msg: string, kind: 'ok' | 'error' = 'ok') => {
    setFeedback(msg);
    setFeedbackKind(kind);
    window.setTimeout(() => {
      setFeedback((curr) => (curr === msg ? '' : curr));
    }, 3500);
  };

  const handleCopyWebhook = async () => {
    if (!midtransCfg?.webhookUrl) return;
    try {
      await navigator.clipboard.writeText(midtransCfg.webhookUrl);
      setCopiedWebhook(true);
      window.setTimeout(() => setCopiedWebhook(false), 2000);
    } catch {
      showFeedback('Salin manual URL webhook dari kolom di bawah.', 'error');
    }
  };

  const handleSaveSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanUrl = settings.paymentUrl.trim();
    if (!isValidPaymentUrl(cleanUrl)) {
      showFeedback('Link pembayaran harus diawali https:// atau dikosongkan.', 'error');
      return;
    }
    setSavingSettings(true);
    try {
      const saved = await saveToolSettings({
        ...settings,
        paymentUrl: cleanUrl,
      });
      setSettings(saved);
      showFeedback('Pengaturan harga dan link pembayaran berhasil disimpan.');
    } catch (err) {
      showFeedback(
        err instanceof Error ? err.message : 'Gagal menyimpan pengaturan.',
        'error'
      );
    } finally {
      setSavingSettings(false);
    }
  };

  const handleDecide = async (
    reqItem: AccessRequest,
    approve: boolean,
    planId: 'monthly' | 'annual' = 'annual'
  ) => {
    setBusyUid(reqItem.userId);
    const label =
      planId === 'monthly'
        ? `${settings.monthlyPriceLabel}/bln`
        : `${settings.annualPriceLabel}/thn`;
    try {
      await decideAccessRequest(reqItem, approve, label, planId);
      setRequests((prev) =>
        prev.map((r) =>
          r.userId === reqItem.userId
            ? { ...r, status: approve ? 'approved' : 'rejected' }
            : r
        )
      );
      setAccessList((prev) => {
        const exists = prev.some((a) => a.userId === reqItem.userId);
        if (exists) {
          return prev.map((a) =>
            a.userId === reqItem.userId
              ? { ...a, active: approve, planLabel: label, planId }
              : a
          );
        }
        return [
          {
            userId: reqItem.userId,
            email: reqItem.email,
            active: approve,
            planLabel: label,
            planId,
            updatedAtLabel: 'Baru saja',
          },
          ...prev,
        ];
      });
      showFeedback(
        approve
          ? `Akses ${planId === 'annual' ? 'Tahunan' : 'Bulanan'} untuk ${reqItem.email} telah diaktifkan.`
          : `Permintaan dari ${reqItem.email} ditolak.`
      );
    } catch (err) {
      showFeedback(
        err instanceof Error ? err.message : 'Gagal memproses permintaan.',
        'error'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const handleToggleAccess = async (record: ToolAccessRecord) => {
    const nextActive = !record.active;
    setBusyUid(record.userId);
    try {
      await setToolAccessStatus(record.userId, record.email, nextActive, record.planLabel);
      setAccessList((prev) =>
        prev.map((a) =>
          a.userId === record.userId
            ? { ...a, active: nextActive, updatedAtLabel: 'Baru saja' }
            : a
        )
      );
      showFeedback(
        nextActive
          ? `Akses untuk ${record.email} diaktifkan kembali.`
          : `Akses untuk ${record.email} telah dicabut.`
      );
    } catch (err) {
      showFeedback(
        err instanceof Error ? err.message : 'Gagal mengubah status akses.',
        'error'
      );
    } finally {
      setBusyUid(null);
    }
  };

  const pendingRequests = requests.filter((r) => r.status === 'pending');

  return (
    <div className="space-y-8">
      {feedback && (
        <div
          role={feedbackKind === 'error' ? 'alert' : 'status'}
          className={`px-4 py-3 rounded-xl text-sm border ${
            feedbackKind === 'error'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300'
              : 'bg-[#EDF4F8] dark:bg-[#132638] border-[#B5D0E2] dark:border-[#1A4F66] text-[#0B4F7A] dark:text-[#5EEAD4]'
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Midtrans Automatic Payment Status & Webhook URL */}
      <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Pembayaran Otomatis Midtrans
            </h2>
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
              Saat terhubung, pembeli dapat langsung membayar via QRIS, Virtual Account, atau e-wallet dan akses Arus Kas terbuka otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">Kunci Midtrans</p>
            <p
              className={`text-sm font-semibold ${
                midtransCfg?.configured
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {midtransCfg?.configured ? 'Terhubung' : 'Belum diatur di Secrets'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">Aktivasi Server Otomatis</p>
            <p
              className={`text-sm font-semibold ${
                midtransCfg?.adminWriteReady
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {midtransCfg?.adminWriteReady ? 'Siap' : 'Perlu Service Account JSON'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4 space-y-1">
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">Mode</p>
            <p className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {midtransCfg?.isProduction ? 'Production (Asli)' : 'Sandbox (Uji Coba)'}
            </p>
          </div>
        </div>

        {midtransCfg?.webhookUrl && (
          <div className="space-y-1.5">
            <label htmlFor="mt-webhook-url" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              Payment Notification URL (tempel di Dashboard Midtrans → Settings → Configuration)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="mt-webhook-url"
                type="text"
                readOnly
                value={midtransCfg.webhookUrl}
                className="flex-1 min-w-0 px-3.5 py-2 text-xs font-mono bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA]"
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/25 rounded-lg cursor-pointer shrink-0"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
          </div>
        )}

        {(!midtransCfg?.configured || !midtransCfg?.adminWriteReady) && (
          <div className="rounded-xl bg-[#EDF4F8]/60 dark:bg-[#132638] border border-[#DCE5EC] dark:border-[#1E344A] p-4 text-xs text-[#263B4F] dark:text-[#C4D4E2] space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Variabel yang perlu ditambahkan di menu Settings → Secrets:
            </p>
            <p className="font-mono">
              MIDTRANS_SERVER_KEY · MIDTRANS_CLIENT_KEY · MIDTRANS_IS_PRODUCTION · FIREBASE_SERVICE_ACCOUNT_JSON
            </p>
          </div>
        )}
      </div>

      {/* Pricing & Manual Payment Link Settings */}
      <form
        onSubmit={(e) => void handleSaveSettings(e)}
        className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            Pengaturan Langganan Bulanan &amp; Tahunan
          </h2>
          <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            Nominal harga ini digunakan otomatis saat membuat transaksi langganan Midtrans. Tautan cadangan dipakai bila Midtrans belum aktif.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="cf-monthly-label" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              Label Bulanan
            </label>
            <input
              id="cf-monthly-label"
              type="text"
              value={settings.monthlyPriceLabel}
              onChange={(e) => setSettings((s) => ({ ...s, monthlyPriceLabel: e.target.value }))}
              placeholder="Rp15.000"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cf-monthly-num" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              Nominal Bulanan (Rp)
            </label>
            <input
              id="cf-monthly-num"
              type="text"
              inputMode="numeric"
              value={settings.monthlyPriceAmount ? settings.monthlyPriceAmount.toString() : ''}
              onChange={(e) =>
                setSettings((s) => ({ ...s, monthlyPriceAmount: parseRupiahInput(e.target.value) }))
              }
              placeholder="15000"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cf-annual-label" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              Label Tahunan
            </label>
            <input
              id="cf-annual-label"
              type="text"
              value={settings.annualPriceLabel}
              onChange={(e) =>
                setSettings((s) => ({ ...s, annualPriceLabel: e.target.value, priceLabel: e.target.value }))
              }
              placeholder="Rp99.000"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cf-annual-num" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              Nominal Tahunan (Rp)
            </label>
            <input
              id="cf-annual-num"
              type="text"
              inputMode="numeric"
              value={settings.annualPriceAmount ? settings.annualPriceAmount.toString() : ''}
              onChange={(e) => {
                const v = parseRupiahInput(e.target.value);
                setSettings((s) => ({ ...s, annualPriceAmount: v, priceAmount: v }));
              }}
              placeholder="99000"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-billing" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
            Keterangan Singkat Langganan
          </label>
          <input
            id="cf-billing"
            type="text"
            value={settings.billingLabel}
            onChange={(e) => setSettings((s) => ({ ...s, billingLabel: e.target.value }))}
            placeholder="Langganan fleksibel · Batalkan kapan saja"
            className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-pay-url" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
            Link Pembayaran Cadangan (HTTPS, opsional)
          </label>
          <input
            id="cf-pay-url"
            type="url"
            value={settings.paymentUrl}
            onChange={(e) => setSettings((s) => ({ ...s, paymentUrl: e.target.value }))}
            placeholder="https://lynk.id/nama-anda/arus-kas-keluarga atau https://mayar.to/..."
            className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-pay-note" className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]">
            Instruksi Konfirmasi Pembeli
          </label>
          <textarea
            id="cf-pay-note"
            rows={2}
            value={settings.paymentNote}
            onChange={(e) => setSettings((s) => ({ ...s, paymentNote: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      {/* Midtrans Order History */}
      {orders.length > 0 && (
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#DCE5EC] dark:border-[#1E344A]">
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Riwayat Transaksi Midtrans ({orders.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#EDF4F8]/70 dark:bg-[#132638] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    Tanggal
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    Order ID &amp; Pembeli
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    Nominal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE5EC]/70 dark:divide-[#1E344A]/80">
                {orders.map((ord) => (
                  <tr key={ord.orderId}>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap">
                      {ord.createdAtIso ? formatDateId(ord.createdAtIso.slice(0, 10), 'short') : '-'}
                    </td>
                    <td className="px-4 py-3 min-w-0">
                      <p className="font-mono text-xs text-[#0B1B2B] dark:text-[#F0F6FA] break-all">
                        {ord.orderId}
                      </p>
                      <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6] break-all">
                        {ord.email} {ord.paymentType ? `· ${ord.paymentType}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          ord.status === 'paid'
                            ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                            : ord.status === 'failed' || ord.status === 'refunded'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {orderStatusLabel(ord.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[#0B1B2B] dark:text-[#F0F6FA]">
                      {formatRupiah(ord.amount)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Pending Manual Access Requests */}
      <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            Permintaan Aktivasi Manual ({pendingRequests.length} menunggu)
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-[#4A6073] dark:text-[#8DA3B6]">Memuat data...</p>
        ) : requests.length === 0 ? (
          <p className="p-8 text-sm text-center text-[#4A6073] dark:text-[#8DA3B6]">
            Belum ada pembaca yang mengirim permintaan aktivasi manual.
          </p>
        ) : (
          <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A]">
            {requests.map((reqItem) => {
              const isBusy = busyUid === reqItem.userId;
              return (
                <div
                  key={reqItem.userId}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs">
                      <span
                        className={
                          reqItem.status === 'approved'
                            ? 'font-medium text-[#0B4F7A] dark:text-[#2DD4BF]'
                            : reqItem.status === 'rejected'
                              ? 'font-medium text-red-700 dark:text-red-400'
                              : 'font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        {reqItem.status === 'approved'
                          ? 'Disetujui'
                          : reqItem.status === 'rejected'
                            ? 'Ditolak'
                            : 'Menunggu'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono text-[#5E7385] dark:text-[#8DA3B6]">
                        {reqItem.createdAtLabel}
                      </span>
                    </div>
                    <p className="font-medium text-sm text-[#0B1B2B] dark:text-[#F0F6FA] break-all">
                      {reqItem.displayName} — <span className="font-mono text-xs">{reqItem.email}</span>
                    </p>
                    {reqItem.note && (
                      <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                        Catatan: {reqItem.note}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || reqItem.status === 'approved'}
                      onClick={() => void handleDecide(reqItem, true, 'monthly')}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/25 text-[#0B4F7A] dark:text-[#2DD4BF] disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Bulanan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || reqItem.status === 'approved'}
                      onClick={() => void handleDecide(reqItem, true, 'annual')}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Tahunan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || reqItem.status === 'rejected'}
                      onClick={() => void handleDecide(reqItem, false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* Active/Historical Access Records */}
      <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            Daftar Akses Pembaca ({accessList.filter((a) => a.active).length} aktif)
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-[#4A6073] dark:text-[#8DA3B6]">Memuat data...</p>
        ) : accessList.length === 0 ? (
          <p className="p-8 text-sm text-center text-[#4A6073] dark:text-[#8DA3B6]">
            Belum ada akun pembaca yang diaktifkan.
          </p>
        ) : (
          <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A]">
            {accessList.map((rec) => {
              const isBusy = busyUid === rec.userId;
              return (
                <div
                  key={rec.userId}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-sm text-[#0B1B2B] dark:text-[#F0F6FA] break-all">
                      {rec.email}
                    </p>
                    <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                      <span
                        className={
                          rec.active
                            ? 'font-medium text-[#0B4F7A] dark:text-[#2DD4BF]'
                            : 'font-medium text-[#5E7385] dark:text-[#8DA3B6]'
                        }
                      >
                        {rec.active ? 'Aktif' : 'Nonaktif'}
                      </span>{' '}
                      · {rec.planLabel}
                      {rec.expiresAtLabel ? ` · Berlaku s/d ${rec.expiresAtLabel}` : ''} · Diperbarui {rec.updatedAtLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleAccess(rec)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-50 shrink-0 ${
                      rec.active
                        ? 'bg-white dark:bg-[#0F1E2E] border-[#DCE5EC] dark:border-[#1E344A] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                        : 'bg-[#EDF4F8] dark:bg-[#132638] border-[#0B4F7A]/30 dark:border-[#2DD4BF]/30 text-[#0B4F7A] dark:text-[#2DD4BF]'
                    }`}
                  >
                    {rec.active ? 'Cabut' : 'Aktifkan Kembali'}
                  </button>
                </div>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
}
