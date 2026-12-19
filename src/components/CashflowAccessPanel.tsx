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

  const handleDecide = async (reqItem: AccessRequest, approve: boolean) => {
    setBusyUid(reqItem.userId);
    try {
      await decideAccessRequest(reqItem, approve, settings.priceLabel || 'Akses Penuh');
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
            a.userId === reqItem.userId ? { ...a, active: approve } : a
          );
        }
        return [
          {
            userId: reqItem.userId,
            email: reqItem.email,
            active: approve,
            planLabel: settings.priceLabel || 'Akses Penuh',
            updatedAtLabel: 'Baru saja',
          },
          ...prev,
        ];
      });
      showFeedback(
        approve
          ? `Akses Arus Kas untuk ${reqItem.email} telah diaktifkan.`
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
              : 'bg-[#ECF1ED] dark:bg-[#131F18] border-[#B6CFC0] dark:border-[#1E4D37] text-[#0F5132] dark:text-[#6EE7B7]'
          }`}
        >
          {feedback}
        </div>
      )}

      {/* Midtrans Automatic Payment Status & Webhook URL */}
      <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 sm:p-8 space-y-5">
        <div className="flex flex-wrap items-start justify-between gap-4">
          <div className="space-y-1">
            <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Pembayaran Otomatis Midtrans
            </h2>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
              Saat terhubung, pembeli dapat langsung membayar via QRIS, Virtual Account, atau e-wallet dan akses Arus Kas terbuka otomatis.
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadAll()}
            disabled={loading}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] rounded-lg cursor-pointer"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>Muat Ulang</span>
          </button>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 pt-1">
          <div className="rounded-xl bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Kunci Midtrans</p>
            <p
              className={`text-sm font-semibold ${
                midtransCfg?.configured
                  ? 'text-[#0F5132] dark:text-[#34D399]'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {midtransCfg?.configured ? 'Terhubung' : 'Belum diatur di Secrets'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Aktivasi Server Otomatis</p>
            <p
              className={`text-sm font-semibold ${
                midtransCfg?.adminWriteReady
                  ? 'text-[#0F5132] dark:text-[#34D399]'
                  : 'text-amber-700 dark:text-amber-400'
              }`}
            >
              {midtransCfg?.adminWriteReady ? 'Siap' : 'Perlu Service Account JSON'}
            </p>
          </div>

          <div className="rounded-xl bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 space-y-1">
            <p className="text-xs text-[#5C6B63] dark:text-[#94A39B]">Mode</p>
            <p className="text-sm font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              {midtransCfg?.isProduction ? 'Production (Asli)' : 'Sandbox (Uji Coba)'}
            </p>
          </div>
        </div>

        {midtransCfg?.webhookUrl && (
          <div className="space-y-1.5">
            <label htmlFor="mt-webhook-url" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Payment Notification URL (tempel di Dashboard Midtrans → Settings → Configuration)
            </label>
            <div className="flex items-center gap-2">
              <input
                id="mt-webhook-url"
                type="text"
                readOnly
                value={midtransCfg.webhookUrl}
                className="flex-1 min-w-0 px-3.5 py-2 text-xs font-mono bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2]"
              />
              <button
                type="button"
                onClick={() => void handleCopyWebhook()}
                className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] border border-[#0F5132]/25 dark:border-[#34D399]/25 rounded-lg cursor-pointer shrink-0"
              >
                {copiedWebhook ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                <span>{copiedWebhook ? 'Tersalin' : 'Salin'}</span>
              </button>
            </div>
          </div>
        )}

        {(!midtransCfg?.configured || !midtransCfg?.adminWriteReady) && (
          <div className="rounded-xl bg-[#ECF1ED]/60 dark:bg-[#131F18] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 text-xs text-[#2D3B33] dark:text-[#C5D1CA] space-y-1.5 leading-relaxed">
            <p className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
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
        className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 sm:p-8 space-y-5"
      >
        <div className="space-y-1">
          <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            Pengaturan Harga &amp; Tautan Cadangan
          </h2>
          <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
            Nominal harga di sini digunakan otomatis saat membuat transaksi Midtrans. Tautan cadangan dipakai bila Midtrans belum aktif.
          </p>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <label htmlFor="cf-price-label" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Label Harga
            </label>
            <input
              id="cf-price-label"
              type="text"
              value={settings.priceLabel}
              onChange={(e) => setSettings((s) => ({ ...s, priceLabel: e.target.value }))}
              placeholder="Rp29.000"
              className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cf-price-num" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Nominal (angka Rp)
            </label>
            <input
              id="cf-price-num"
              type="text"
              inputMode="numeric"
              value={settings.priceAmount ? settings.priceAmount.toString() : ''}
              onChange={(e) =>
                setSettings((s) => ({ ...s, priceAmount: parseRupiahInput(e.target.value) }))
              }
              placeholder="29000"
              className="w-full px-3.5 py-2.5 text-sm font-mono tabular-nums bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
            />
          </div>

          <div className="space-y-1.5">
            <label htmlFor="cf-billing" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Skema Bayar
            </label>
            <input
              id="cf-billing"
              type="text"
              value={settings.billingLabel}
              onChange={(e) => setSettings((s) => ({ ...s, billingLabel: e.target.value }))}
              placeholder="Sekali bayar · Akses selamanya"
              className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
            />
          </div>
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-pay-url" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
            Link Pembayaran Cadangan (HTTPS, opsional)
          </label>
          <input
            id="cf-pay-url"
            type="url"
            value={settings.paymentUrl}
            onChange={(e) => setSettings((s) => ({ ...s, paymentUrl: e.target.value }))}
            placeholder="https://lynk.id/nama-anda/arus-kas-keluarga atau https://mayar.to/..."
            className="w-full px-3.5 py-2.5 text-sm font-mono bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132]"
          />
        </div>

        <div className="space-y-1.5">
          <label htmlFor="cf-pay-note" className="block text-xs font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
            Instruksi Konfirmasi Pembeli
          </label>
          <textarea
            id="cf-pay-note"
            rows={2}
            value={settings.paymentNote}
            onChange={(e) => setSettings((s) => ({ ...s, paymentNote: e.target.value }))}
            className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
          />
        </div>

        <div className="flex justify-end">
          <button
            type="submit"
            disabled={savingSettings}
            className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
          >
            <Save className="w-4 h-4" />
            <span>{savingSettings ? 'Menyimpan...' : 'Simpan Pengaturan'}</span>
          </button>
        </div>
      </form>

      {/* Midtrans Order History */}
      {orders.length > 0 && (
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
          <div className="p-5 sm:p-6 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
            <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Riwayat Transaksi Midtrans ({orders.length})
            </h2>
          </div>
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#ECF1ED]/70 dark:bg-[#131F18] border-b border-[#E2E6E3] dark:border-[#1F2D25]">
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                    Tanggal
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                    Order ID &amp; Pembeli
                  </th>
                  <th scope="col" className="px-4 py-3 text-left font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                    Status
                  </th>
                  <th scope="col" className="px-4 py-3 text-right font-semibold text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap">
                    Nominal
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-[#E2E6E3]/70 dark:divide-[#1F2D25]/80">
                {orders.map((ord) => (
                  <tr key={ord.orderId}>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap">
                      {ord.createdAtIso ? formatDateId(ord.createdAtIso.slice(0, 10), 'short') : '-'}
                    </td>
                    <td className="px-4 py-3 min-w-0">
                      <p className="font-mono text-xs text-[#0F1A14] dark:text-[#F1F5F2] break-all">
                        {ord.orderId}
                      </p>
                      <p className="text-xs text-[#5C6B63] dark:text-[#94A39B] break-all">
                        {ord.email} {ord.paymentType ? `· ${ord.paymentType}` : ''}
                      </p>
                    </td>
                    <td className="px-4 py-3 whitespace-nowrap text-xs font-medium">
                      <span
                        className={
                          ord.status === 'paid'
                            ? 'text-[#0F5132] dark:text-[#34D399]'
                            : ord.status === 'failed' || ord.status === 'refunded'
                              ? 'text-red-700 dark:text-red-400'
                              : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {orderStatusLabel(ord.status)}
                      </span>
                    </td>
                    <td className="px-4 py-3 text-right font-mono tabular-nums whitespace-nowrap text-[#0F1A14] dark:text-[#F1F5F2]">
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
      <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
          <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            Permintaan Aktivasi Manual ({pendingRequests.length} menunggu)
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-[#4A5850] dark:text-[#94A39B]">Memuat data...</p>
        ) : requests.length === 0 ? (
          <p className="p-8 text-sm text-center text-[#4A5850] dark:text-[#94A39B]">
            Belum ada pembaca yang mengirim permintaan aktivasi manual.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6E3] dark:divide-[#1F2D25]">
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
                            ? 'font-medium text-[#0F5132] dark:text-[#34D399]'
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
                      <span className="font-mono text-[#5C6B63] dark:text-[#94A39B]">
                        {reqItem.createdAtLabel}
                      </span>
                    </div>
                    <p className="font-medium text-sm text-[#0F1A14] dark:text-[#F1F5F2] break-all">
                      {reqItem.displayName} — <span className="font-mono text-xs">{reqItem.email}</span>
                    </p>
                    {reqItem.note && (
                      <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                        Catatan: {reqItem.note}
                      </p>
                    )}
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={isBusy || reqItem.status === 'approved'}
                      onClick={() => void handleDecide(reqItem, true)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-45 rounded-lg cursor-pointer"
                    >
                      <Check className="w-3.5 h-3.5" />
                      <span>Aktifkan</span>
                    </button>
                    <button
                      type="button"
                      disabled={isBusy || reqItem.status === 'rejected'}
                      onClick={() => void handleDecide(reqItem, false)}
                      className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 disabled:opacity-45 rounded-lg cursor-pointer"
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
      <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
        <div className="p-5 sm:p-6 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
          <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            Daftar Akses Pembaca ({accessList.filter((a) => a.active).length} aktif)
          </h2>
        </div>

        {loading ? (
          <p className="p-6 text-sm text-[#4A5850] dark:text-[#94A39B]">Memuat data...</p>
        ) : accessList.length === 0 ? (
          <p className="p-8 text-sm text-center text-[#4A5850] dark:text-[#94A39B]">
            Belum ada akun pembaca yang diaktifkan.
          </p>
        ) : (
          <div className="divide-y divide-[#E2E6E3] dark:divide-[#1F2D25]">
            {accessList.map((rec) => {
              const isBusy = busyUid === rec.userId;
              return (
                <div
                  key={rec.userId}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <p className="font-mono text-sm text-[#0F1A14] dark:text-[#F1F5F2] break-all">
                      {rec.email}
                    </p>
                    <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                      <span
                        className={
                          rec.active
                            ? 'font-medium text-[#0F5132] dark:text-[#34D399]'
                            : 'font-medium text-[#5C6B63] dark:text-[#94A39B]'
                        }
                      >
                        {rec.active ? 'Aktif' : 'Nonaktif'}
                      </span>{' '}
                      · {rec.planLabel} · Diperbarui {rec.updatedAtLabel}
                    </p>
                  </div>

                  <button
                    type="button"
                    disabled={isBusy}
                    onClick={() => void handleToggleAccess(rec)}
                    className={`px-3.5 py-1.5 text-xs font-medium rounded-lg border cursor-pointer disabled:opacity-50 shrink-0 ${
                      rec.active
                        ? 'bg-white dark:bg-[#101914] border-[#E2E6E3] dark:border-[#1F2D25] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30'
                        : 'bg-[#ECF1ED] dark:bg-[#131F18] border-[#0F5132]/30 dark:border-[#34D399]/30 text-[#0F5132] dark:text-[#34D399]'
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
