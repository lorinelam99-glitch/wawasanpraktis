import React, { useRef, useState } from 'react';
import {
  Camera,
  Check,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import type { CashflowCategory, CashflowTxType } from '../types/blog';
import type { CashflowWallet } from '../utils/cashflowExtras';
import { formatMoney, type CurrencyCode } from '../utils/currency';
import { formatCashflowCategory, type SiteLang } from '../utils/i18n';

export interface QuickParsedTxDraft {
  type: CashflowTxType;
  category: CashflowCategory;
  title: string;
  amountIdr: number;
  date: string;
  walletHint: string;
  notes: string;
}

interface CashflowQuickAiInputProps {
  lang: SiteLang;
  currency: CurrencyCode;
  usdToIdr: number;
  wallets: CashflowWallet[];
  defaultWalletId: string;
  onFillForm: (draft: QuickParsedTxDraft, matchedWalletId: string) => void;
  onSaveBatch: (
    items: Array<{ draft: QuickParsedTxDraft; walletId: string }>
  ) => Promise<{ saved: number; failed: number }>;
}

function matchWalletId(
  hint: string,
  wallets: CashflowWallet[],
  fallbackId: string
): string {
  const clean = hint.trim().toLowerCase();
  if (!clean || wallets.length === 0) return fallbackId;
  const exact = wallets.find((w) => w.name.toLowerCase() === clean);
  if (exact) return exact.id;
  const partial = wallets.find(
    (w) =>
      w.name.toLowerCase().includes(clean) || clean.includes(w.name.toLowerCase())
  );
  return partial ? partial.id : fallbackId;
}

async function compressReceiptFileToBase64(
  file: File
): Promise<{ base64: string; mimeType: 'image/jpeg'; previewUrl: string }> {
  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Gagal membaca gambar'));
      el.src = objectUrl;
    });

    const maxDim = 1280;
    const scale = Math.min(1, maxDim / Math.max(img.naturalWidth || 1, img.naturalHeight || 1));
    const width = Math.max(1, Math.round((img.naturalWidth || 800) * scale));
    const height = Math.max(1, Math.round((img.naturalHeight || 800) * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas tidak tersedia');
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const dataUrl = canvas.toDataURL('image/jpeg', 0.78);
    const base64 = dataUrl.replace(/^data:image\/jpeg;base64,/, '');
    return { base64, mimeType: 'image/jpeg', previewUrl: dataUrl };
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

export const CashflowQuickAiInput: React.FC<CashflowQuickAiInputProps> = ({
  lang,
  currency,
  usdToIdr,
  wallets,
  defaultWalletId,
  onFillForm,
  onSaveBatch,
}) => {
  const isEn = lang === 'en';
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const [inputText, setInputText] = useState('');
  const [receiptData, setReceiptData] = useState<{
    base64: string;
    mimeType: 'image/jpeg';
    previewUrl: string;
    fileName: string;
  } | null>(null);
  const [parsing, setParsing] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [summary, setSummary] = useState<string>('');
  const [drafts, setDrafts] = useState<
    Array<{ draft: QuickParsedTxDraft; walletId: string }>
  >([]);

  const handleFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    if (!/^image\/(jpeg|png|webp)$/i.test(file.type)) {
      setError(
        isEn
          ? 'Please select a JPG, PNG, or WebP receipt photo.'
          : 'Pilih foto struk berformat JPG, PNG, atau WebP.'
      );
      return;
    }

    setError(null);
    try {
      const compressed = await compressReceiptFileToBase64(file);
      setReceiptData({
        ...compressed,
        fileName: file.name,
      });
    } catch {
      setError(
        isEn
          ? 'Unable to read this image. Please try another photo.'
          : 'Foto struk tidak bisa dibaca. Coba pilih foto lain.'
      );
    }
  };

  const handleParse = async () => {
    if (!inputText.trim() && !receiptData) {
      setError(
        isEn
          ? 'Type a sentence (e.g. "Lunch $12 cash") or attach a receipt photo.'
          : 'Ketik kalimat transaksi (mis. "Makan siang 35rb pakai GoPay") atau unggah foto struk.'
      );
      return;
    }

    setError(null);
    setParsing(true);
    try {
      const todayIso = new Date().toISOString().slice(0, 10);
      const resp = await fetch('/api/cashflow/quick-parse', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          text: inputText.trim(),
          imageBase64: receiptData?.base64 || '',
          imageMimeType: receiptData?.mimeType || '',
          currency,
          usdToIdr,
          lang,
          wallets: wallets.map((w) => w.name),
          todayIso,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        transactions?: QuickParsedTxDraft[];
        summary?: string;
        error?: string;
      };

      if (!resp.ok || !Array.isArray(data.transactions) || data.transactions.length === 0) {
        setError(
          data.error ||
            (isEn
              ? 'Could not detect a clear transaction. Please try again.'
              : 'Belum ada transaksi yang terdeteksi jelas. Silakan coba lagi.')
        );
        return;
      }

      const fallbackWallet = defaultWalletId || wallets[0]?.id || 'bank-utama';
      setDrafts(
        data.transactions.map((draft) => ({
          draft,
          walletId: matchWalletId(draft.walletHint, wallets, fallbackWallet),
        }))
      );
      setSummary(data.summary || '');
    } catch {
      setError(
        isEn
          ? 'Network error while connecting to AI quick entry.'
          : 'Koneksi terputus saat memproses catat cepat AI.'
      );
    } finally {
      setParsing(false);
    }
  };

  const handleSaveAll = async () => {
    if (drafts.length === 0 || saving) return;
    setSaving(true);
    setError(null);
    try {
      const res = await onSaveBatch(drafts);
      if (res.saved > 0) {
        setDrafts([]);
        setSummary('');
        setInputText('');
        setReceiptData(null);
      }
      if (res.failed > 0) {
        setError(
          isEn
            ? `${res.failed} item(s) could not be saved.`
            : `${res.failed} transaksi gagal disimpan.`
        );
      }
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="rounded-xl border border-[#B5D0E2] dark:border-[#1E4460] bg-[#F2F7FB] dark:bg-[#0B1C2C] p-4 space-y-3">
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-center gap-2">
          <Sparkles className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" aria-hidden="true" />
          <div>
            <h3 className="text-xs font-semibold uppercase tracking-wider text-[#0B4F7A] dark:text-[#2DD4BF]">
              {isEn ? 'AI Quick Entry (Text / Receipt)' : 'Catat Cepat AI (Ketik / Foto Struk)'}
            </h3>
            <p className="text-[11px] text-[#475D70] dark:text-[#96AFC4]">
              {isEn
                ? 'Type naturally or upload a receipt photo to auto-fill transactions.'
                : 'Ketik santai atau foto struk belanja untuk isi transaksi otomatis.'}
            </p>
          </div>
        </div>
      </div>

      <div className="space-y-2">
        <label htmlFor="cf-quick-ai-input" className="sr-only">
          {isEn ? 'Describe transaction in plain language' : 'Tulis transaksi dalam kalimat bebas'}
        </label>
        <textarea
          id="cf-quick-ai-input"
          rows={2}
          value={inputText}
          onChange={(e) => setInputText(e.target.value)}
          onKeyDown={(e) => {
            if (e.key === 'Enter' && !e.shiftKey) {
              e.preventDefault();
              void handleParse();
            }
          }}
          placeholder={
            isEn
              ? 'e.g. "Groceries $42 with main bank, coffee $5.50 cash"'
              : 'Mis. "Makan siang warteg 35rb pakai GoPay, beli kopi 28rb"'
          }
          className="w-full px-3 py-2 text-xs sm:text-sm bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#6B8094] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF] resize-none"
        />

        {receiptData && (
          <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A]">
            <div className="flex items-center gap-2 min-w-0">
              <img
                src={receiptData.previewUrl}
                alt={isEn ? 'Receipt preview' : 'Pratinjau foto struk'}
                className="w-8 h-8 rounded object-cover border border-[#DCE5EC] dark:border-[#1E344A] shrink-0"
              />
              <span className="text-xs text-[#263B4F] dark:text-[#C4D4E2] truncate">
                {receiptData.fileName}
              </span>
            </div>
            <button
              type="button"
              onClick={() => setReceiptData(null)}
              aria-label={isEn ? 'Remove receipt photo' : 'Hapus foto struk'}
              className="p-1 text-[#475D70] hover:text-red-600 dark:text-[#96AFC4] dark:hover:text-red-400 cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        )}

        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <input
              ref={fileInputRef}
              type="file"
              accept="image/jpeg,image/png,image/webp"
              onChange={(e) => void handleFileChange(e)}
              className="hidden"
            />
            <button
              type="button"
              onClick={() => fileInputRef.current?.click()}
              disabled={parsing || saving}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg bg-white dark:bg-[#102234] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Camera className="w-3.5 h-3.5" />
              <span>{isEn ? 'Receipt Photo' : 'Foto Struk'}</span>
            </button>
          </div>

          <button
            type="button"
            onClick={() => void handleParse()}
            disabled={parsing || saving || (!inputText.trim() && !receiptData)}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-[#0B4F7A] hover:bg-[#093D5E] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-[#041824] disabled:opacity-50 transition-colors cursor-pointer"
          >
            {parsing ? (
              <Loader2 className="w-3.5 h-3.5 animate-spin" />
            ) : (
              <Send className="w-3.5 h-3.5" />
            )}
            <span>
              {parsing
                ? isEn
                  ? 'Parsing...'
                  : 'Memindai...'
                : isEn
                  ? 'Parse with AI'
                  : 'Deteksi AI'}
            </span>
          </button>
        </div>
      </div>

      {error && (
        <p role="alert" className="text-xs text-red-700 dark:text-red-400">
          {error}
        </p>
      )}

      {drafts.length > 0 && (
        <div className="space-y-2.5 pt-2.5 border-t border-[#DCE5EC] dark:border-[#1E344A]">
          {summary && (
            <p className="text-xs text-[#263B4F] dark:text-[#C4D4E2] font-medium">{summary}</p>
          )}

          <div className="space-y-2 max-h-64 overflow-y-auto pr-0.5">
            {drafts.map((item, idx) => (
              <div
                key={`${item.draft.title}-${idx}`}
                className="p-2.5 rounded-lg bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] space-y-2"
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-1.5 mb-0.5">
                      <span
                        className={`text-[10px] font-semibold px-1.5 py-0.5 rounded ${
                          item.draft.type === 'income'
                            ? 'bg-emerald-50 dark:bg-emerald-950/40 text-emerald-700 dark:text-emerald-300'
                            : 'bg-rose-50 dark:bg-rose-950/40 text-rose-700 dark:text-rose-300'
                        }`}
                      >
                        {item.draft.type === 'income'
                          ? isEn
                            ? 'Income'
                            : 'Masuk'
                          : isEn
                            ? 'Expense'
                            : 'Keluar'}
                      </span>
                      <span className="text-[11px] text-[#475D70] dark:text-[#96AFC4]">
                        {formatCashflowCategory(item.draft.category, lang)} · {item.draft.date}
                      </span>
                    </div>
                    <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] truncate">
                      {item.draft.title}
                    </p>
                    {item.draft.notes && (
                      <p className="text-[11px] text-[#475D70] dark:text-[#96AFC4] truncate">
                        {item.draft.notes}
                      </p>
                    )}
                  </div>
                  <span className="text-xs font-mono font-semibold tabular-nums text-[#0B1B2B] dark:text-[#F0F6FA] shrink-0">
                    {formatMoney(item.draft.amountIdr, currency, usdToIdr)}
                  </span>
                </div>

                <div className="flex flex-wrap items-center justify-between gap-2">
                  {wallets.length > 0 && (
                    <select
                      aria-label={isEn ? 'Select wallet' : 'Pilih dompet'}
                      value={item.walletId}
                      onChange={(e) => {
                        const nextId = e.target.value;
                        setDrafts((prev) =>
                          prev.map((entry, j) =>
                            j === idx ? { ...entry, walletId: nextId } : entry
                          )
                        );
                      }}
                      className="px-2 py-1 text-[11px] bg-[#F7FAFC] dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded text-[#263B4F] dark:text-[#C4D4E2]"
                    >
                      {wallets.map((w) => (
                        <option key={w.id} value={w.id}>
                          {w.name}
                        </option>
                      ))}
                    </select>
                  )}

                  <div className="flex items-center gap-2 ml-auto">
                    <button
                      type="button"
                      onClick={() => {
                        onFillForm(item.draft, item.walletId);
                        setDrafts((prev) => prev.filter((_, j) => j !== idx));
                      }}
                      className="text-[11px] font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                    >
                      {isEn ? 'Edit in Form' : 'Isi ke Form'}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDrafts((prev) => prev.filter((_, j) => j !== idx))}
                      aria-label={isEn ? 'Dismiss item' : 'Hapus item'}
                      className="text-[11px] text-[#475D70] dark:text-[#96AFC4] hover:text-red-600 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            ))}
          </div>

          <div className="flex items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => {
                setDrafts([]);
                setSummary('');
              }}
              className="text-xs text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer"
            >
              {isEn ? 'Clear' : 'Batal'}
            </button>
            <button
              type="button"
              onClick={() => void handleSaveAll()}
              disabled={saving}
              className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-semibold rounded-lg bg-emerald-700 hover:bg-emerald-800 dark:bg-emerald-500 dark:hover:bg-emerald-400 text-white dark:text-[#041824] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {saving ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Check className="w-3.5 h-3.5" />
              )}
              <span>
                {drafts.length > 1
                  ? isEn
                    ? `Save All (${drafts.length})`
                    : `Simpan Semua (${drafts.length})`
                  : isEn
                    ? 'Save Transaction'
                    : 'Simpan Langsung'}
              </span>
            </button>
          </div>
        </div>
      )}
    </div>
  );
};
