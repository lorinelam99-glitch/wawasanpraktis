import { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  CopyCheck,
  Download,
  FileSpreadsheet,
  Upload,
  X,
} from 'lucide-react';
import type { CashflowTransaction } from '../types/blog';
import type { CashflowWallet } from '../utils/cashflowExtras';
import { DEFAULT_USD_TO_IDR, formatMoney, getActiveCurrency } from '../utils/currency';
import {
  buildCsvImportPreview,
  buildCsvTemplate,
  guessCsvColumnMapping,
  parseCsvText,
  type CsvColumnMapping,
  type ParsedCsvImportRow,
} from '../utils/csvImport';

import {
  formatCashflowCategory,
  localizeCsvReason,
  localizeDefaultWalletName,
  type SiteLang,
} from '../utils/i18n';

interface CashflowCsvImportModalProps {
  open: boolean;
  onClose: () => void;
  wallets: CashflowWallet[];
  defaultWalletId: string;
  existingTransactions: CashflowTransaction[];
  onImportBatch: (
    validRows: ParsedCsvImportRow[],
    walletId: string,
    onProgress: (done: number, total: number) => void
  ) => Promise<{ saved: number; failed: number }>;
  lang?: SiteLang;
  usdToIdr?: number;
}

const COLUMN_FIELDS: Array<{
  key: keyof CsvColumnMapping;
  label: string;
  labelEn: string;
  required?: boolean;
}> = [
  { key: 'date', label: 'Tanggal', labelEn: 'Date', required: true },
  { key: 'title', label: 'Keterangan', labelEn: 'Description', required: true },
  { key: 'amount', label: 'Nominal (1 kolom)', labelEn: 'Amount (1 column)' },
  { key: 'debit', label: 'Debit / Keluar', labelEn: 'Debit / Out' },
  { key: 'credit', label: 'Kredit / Masuk', labelEn: 'Credit / In' },
  { key: 'type', label: 'Jenis (Masuk/Keluar)', labelEn: 'Type (In/Out)' },
  { key: 'category', label: 'Kategori', labelEn: 'Category' },
  { key: 'notes', label: 'Catatan', labelEn: 'Notes' },
];

export function CashflowCsvImportModal({
  open,
  onClose,
  wallets,
  defaultWalletId,
  existingTransactions,
  onImportBatch,
  lang = 'id',
  usdToIdr = DEFAULT_USD_TO_IDR,
}: CashflowCsvImportModalProps) {
  const isEn = lang === 'en';
  const currency = getActiveCurrency(lang);
  const fmtMoney = (amountIdr: number) => formatMoney(amountIdr, currency, usdToIdr);
  const [inputMode, setInputMode] = useState<'upload' | 'paste'>('upload');
  const [rawText, setRawText] = useState('');
  const [fileName, setFileName] = useState('');
  const [mapping, setMapping] = useState<CsvColumnMapping>({
    date: -1,
    title: -1,
    amount: -1,
    debit: -1,
    credit: -1,
    type: -1,
    category: -1,
    notes: -1,
  });
  const [targetWalletId, setTargetWalletId] = useState(defaultWalletId);
  const [importing, setImporting] = useState(false);
  const [progress, setProgress] = useState<{ done: number; total: number }>({
    done: 0,
    total: 0,
  });
  const [importError, setImportError] = useState('');
  const [fileError, setFileError] = useState('');
  const [showAllRows, setShowAllRows] = useState(false);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  useEffect(() => {
    if (open) {
      setTargetWalletId(defaultWalletId || wallets[0]?.id || 'bank-utama');
      setImportError('');
      setFileError('');
    }
  }, [open, defaultWalletId, wallets]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !importing) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, importing, onClose]);

  const parsedTable = useMemo(() => {
    if (!rawText.trim()) return { delimiter: ',' as const, headers: [] as string[], rows: [] as string[][] };
    return parseCsvText(rawText);
  }, [rawText]);

  useEffect(() => {
    if (parsedTable.headers.length === 0) return;
    setMapping(guessCsvColumnMapping(parsedTable.headers));
    setShowAllRows(false);
  }, [parsedTable.headers]);

  const preview = useMemo(() => {
    if (parsedTable.rows.length === 0) {
      return {
        rows: [] as ParsedCsvImportRow[],
        validCount: 0,
        duplicateCount: 0,
        invalidCount: 0,
        truncatedCount: 0,
      };
    }
    return buildCsvImportPreview(parsedTable.rows, mapping, existingTransactions, 500);
  }, [parsedTable.rows, mapping, existingTransactions]);

  const validRows = useMemo(
    () => preview.rows.filter((r) => r.status === 'valid'),
    [preview.rows]
  );

  const visiblePreviewRows = showAllRows ? preview.rows : preview.rows.slice(0, 12);

  if (!open) return null;

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileError('');
    setImportError('');
    if (file.size > 2 * 1024 * 1024) {
      setFileError(isEn ? 'Maximum file size is 2 MB.' : 'Ukuran file maksimal 2 MB.');
      e.target.value = '';
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      const content = typeof reader.result === 'string' ? reader.result : '';
      setFileName(file.name);
      setRawText(content);
    };
    reader.onerror = () => {
      setFileError(
        isEn
          ? 'Could not read file. Try re-saving it as UTF-8 CSV.'
          : 'Gagal membaca file. Coba simpan ulang sebagai CSV UTF-8.'
      );
    };
    reader.readAsText(file, 'UTF-8');
  };

  const handleDownloadTemplate = () => {
    const blob = new Blob([`\uFEFF${buildCsvTemplate()}`], {
      type: 'text/csv;charset=utf-8;',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'template-buku-keuangan.csv';
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
  };

  const handleResetSource = () => {
    setRawText('');
    setFileName('');
    setFileError('');
    setImportError('');
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const handleConfirmImport = async () => {
    if (validRows.length === 0 || importing) return;
    setImporting(true);
    setImportError('');
    setProgress({ done: 0, total: validRows.length });

    try {
      const res = await onImportBatch(validRows, targetWalletId, (done, total) => {
        setProgress({ done, total });
      });
      if (res.failed > 0) {
        setImportError(
          isEn
            ? `${res.saved} transactions saved, ${res.failed} rows failed. Check your connection and try again.`
            : `${res.saved} transaksi berhasil disimpan, ${res.failed} baris gagal disimpan. Periksa koneksi lalu coba lagi.`
        );
      } else {
        handleResetSource();
        onClose();
      }
    } catch (err) {
      setImportError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Something went wrong while saving transactions.'
            : 'Terjadi kendala saat menyimpan transaksi.'
      );
    } finally {
      setImporting(false);
    }
  };

  const delimiterLabel =
    parsedTable.delimiter === ';'
      ? isEn
        ? 'Semicolon (;)'
        : 'Titik koma (;)'
      : parsedTable.delimiter === '\t'
        ? 'Tab'
        : isEn
          ? 'Comma (,)'
          : 'Koma (,)';

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-[#06111B]/65 backdrop-blur-[2px] print:hidden"
      role="dialog"
      aria-modal="true"
      aria-labelledby="csv-import-title"
      onClick={() => {
        if (!importing) onClose();
      }}
    >
      <div
        className="w-full max-w-4xl max-h-[90vh] flex flex-col bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Modal Header */}
        <div className="flex items-start justify-between gap-4 px-6 py-5 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <div className="space-y-1">
            <p className="font-mono text-[11px] uppercase tracking-wider text-[#0B4F7A] dark:text-[#2DD4BF]">
              {isEn ? 'Finance Book · Bulk Import' : 'Buku Keuangan · Impor Massal'}
            </p>
            <h2
              id="csv-import-title"
              className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]"
            >
              {isEn
                ? 'Import Transactions from CSV / Spreadsheet'
                : 'Impor Transaksi dari CSV / Spreadsheet'}
            </h2>
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn
                ? 'Columns are detected automatically. Transactions matching an existing date, type, and amount are flagged and skipped.'
                : 'Kolom dikenali otomatis. Transaksi dengan tanggal, jenis, dan nominal yang sama otomatis ditandai dan dilewati.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={importing}
            aria-label={isEn ? 'Close CSV import dialog' : 'Tutup jendela impor CSV'}
            className="p-2 rounded-lg text-[#4A6073] dark:text-[#8DA3B6] hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] disabled:opacity-50 cursor-pointer shrink-0"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Scrollable Body */}
        <div className="flex-1 overflow-y-auto px-6 py-5 space-y-6">
          {/* Source Mode Switcher + Template + Target Wallet */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="inline-flex p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg w-fit">
              <button
                type="button"
                onClick={() => setInputMode('upload')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  inputMode === 'upload'
                    ? 'bg-white dark:bg-[#1F354C] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                    : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                }`}
              >
                <Upload className="w-3.5 h-3.5" />
                <span>{isEn ? 'Upload CSV File' : 'Unggah File CSV'}</span>
              </button>
              <button
                type="button"
                onClick={() => setInputMode('paste')}
                className={`inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
                  inputMode === 'paste'
                    ? 'bg-white dark:bg-[#1F354C] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                    : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                }`}
              >
                <ClipboardPaste className="w-3.5 h-3.5" />
                <span>{isEn ? 'Paste Text' : 'Tempel Teks'}</span>
              </button>
            </div>

            <div className="flex flex-wrap items-center gap-2.5">
              <button
                type="button"
                onClick={handleDownloadTemplate}
                className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/30 hover:bg-[#EDF4F8] dark:hover:bg-[#162B40] rounded-lg transition-colors cursor-pointer"
              >
                <Download className="w-3.5 h-3.5" />
                <span>{isEn ? 'Download CSV Template' : 'Unduh Template CSV'}</span>
              </button>

              {rawText && (
                <button
                  type="button"
                  onClick={handleResetSource}
                  className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                >
                  {isEn ? 'Clear' : 'Bersihkan'}
                </button>
              )}
            </div>
          </div>

          {/* Input Zone */}
          {inputMode === 'upload' ? (
            <div className="rounded-xl border border-dashed border-[#B8CBD9] dark:border-[#2B4660] bg-[#F7FAFC] dark:bg-[#091522] p-6 text-center space-y-3">
              <FileSpreadsheet className="w-8 h-8 mx-auto text-[#0B4F7A] dark:text-[#2DD4BF] opacity-85" />
              <div className="space-y-1">
                <p className="text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {fileName
                    ? fileName
                    : isEn
                      ? 'Select a bank statement or spreadsheet file (.csv, .tsv, .txt)'
                      : 'Pilih file mutasi bank atau spreadsheet (.csv, .tsv, .txt)'}
                </p>
                <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                  {isEn
                    ? 'Supports comma, semicolon, or tab delimiters from Excel / Google Sheets (max 2 MB).'
                    : 'Mendukung pemisah koma, titik koma, maupun tab dari Excel / Google Sheets (maks. 2 MB).'}
                </p>
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
                onChange={handleFileChange}
                className="sr-only"
                id="csv-file-upload"
              />
              <label
                htmlFor="csv-file-upload"
                className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
              >
                <Upload className="w-3.5 h-3.5" />
                <span>
                  {fileName
                    ? isEn
                      ? 'Replace CSV File'
                      : 'Ganti File CSV'
                    : isEn
                      ? 'Choose File from Device'
                      : 'Pilih File dari Perangkat'}
                </span>
              </label>
              {fileError && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {fileError}
                </p>
              )}
            </div>
          ) : (
            <div className="space-y-2">
              <label
                htmlFor="csv-paste-area"
                className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
              >
                {isEn
                  ? 'Paste rows including column headers (from Excel, Google Sheets, or CSV text)'
                  : 'Tempel baris data beserta judul kolom (dari Excel, Google Sheets, atau teks CSV)'}
              </label>
              <textarea
                id="csv-paste-area"
                rows={5}
                value={rawText}
                onChange={(e) => {
                  setFileName('');
                  setRawText(e.target.value);
                }}
                placeholder={
                  isEn
                    ? `Date,Description,Type,Category,Amount\n2026-03-01,Monthly Salary,Income,Salary,12000000\n2026-03-03,Groceries,Expense,Needs,850000`
                    : `Tanggal,Keterangan,Jenis,Kategori,Nominal\n2026-03-01,Gaji Bulanan,Pemasukan,Gaji,12000000\n2026-03-03,Belanja Sembako,Pengeluaran,Kebutuhan,850000`
                }
                className="w-full px-3.5 py-2.5 text-xs font-mono leading-relaxed bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#7D91A2] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
            </div>
          )}

          {/* Column Mapping & Wallet */}
          {parsedTable.headers.length > 0 && (
            <div className="space-y-4 pt-2 border-t border-[#DCE5EC] dark:border-[#1E344A]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div>
                  <h3 className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    {isEn ? 'Column Mapping & Target Wallet' : 'Pemetaan Kolom & Dompet Tujuan'}
                  </h3>
                  <p className="text-[11.5px] text-[#5E7385] dark:text-[#8DA3B6]">
                    {isEn
                      ? `Detected ${parsedTable.headers.length} columns · ${parsedTable.rows.length} rows · Delimiter: ${delimiterLabel}`
                      : `Terdeteksi ${parsedTable.headers.length} kolom · ${parsedTable.rows.length} baris · Pemisah: ${delimiterLabel}`}
                  </p>
                </div>

                <div className="flex items-center gap-2">
                  <label
                    htmlFor="csv-target-wallet"
                    className="text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap"
                  >
                    {isEn ? 'Save to Wallet' : 'Simpan ke Dompet'}
                  </label>
                  <select
                    id="csv-target-wallet"
                    value={targetWalletId}
                    onChange={(e) => setTargetWalletId(e.target.value)}
                    className="px-3 py-1.5 text-xs font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                  >
                    {wallets.map((w) => (
                      <option key={w.id} value={w.id}>
                        {localizeDefaultWalletName(w.name, lang)}
                      </option>
                    ))}
                  </select>
                </div>
              </div>

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                {COLUMN_FIELDS.map((field) => (
                  <div key={field.key} className="space-y-1">
                    <label
                      htmlFor={`map-${field.key}`}
                      className="block text-[11px] font-medium text-[#4A6073] dark:text-[#8DA3B6]"
                    >
                      {isEn ? field.labelEn : field.label}
                      {field.required && <span className="text-red-600 dark:text-red-400"> *</span>}
                    </label>
                    <select
                      id={`map-${field.key}`}
                      value={mapping[field.key]}
                      onChange={(e) =>
                        setMapping((prev) => ({
                          ...prev,
                          [field.key]: Number(e.target.value),
                        }))
                      }
                      className="w-full px-2.5 py-1.5 text-xs bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                    >
                      <option value={-1}>{isEn ? '— Ignore —' : '— Abaikan —'}</option>
                      {parsedTable.headers.map((h, idx) => (
                        <option key={`${field.key}-${idx}`} value={idx}>
                          {h}
                        </option>
                      ))}
                    </select>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Preview Summary & Table */}
          {preview.rows.length > 0 && (
            <div className="space-y-3 pt-2 border-t border-[#DCE5EC] dark:border-[#1E344A]">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex flex-wrap items-center gap-4 text-xs font-medium">
                  <span className="inline-flex items-center gap-1.5 text-[#0B4F7A] dark:text-[#2DD4BF]">
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">{preview.validCount}</span>{' '}
                    {isEn ? 'ready to import' : 'siap diimpor'}
                  </span>
                  <span className="inline-flex items-center gap-1.5 text-amber-700 dark:text-amber-400">
                    <CopyCheck className="w-3.5 h-3.5" />
                    <span className="font-mono tabular-nums">{preview.duplicateCount}</span>{' '}
                    {isEn ? 'duplicates skipped' : 'duplikat dilewati'}
                  </span>
                  {preview.invalidCount > 0 && (
                    <span className="inline-flex items-center gap-1.5 text-red-700 dark:text-red-400">
                      <AlertCircle className="w-3.5 h-3.5" />
                      <span className="font-mono tabular-nums">{preview.invalidCount}</span>{' '}
                      {isEn ? 'invalid' : 'tidak valid'}
                    </span>
                  )}
                </div>

                {preview.truncatedCount > 0 && (
                  <p className="text-[11px] text-amber-700 dark:text-amber-400">
                    {isEn
                      ? `Showing first 500 rows (${preview.truncatedCount} remaining skipped).`
                      : `Menampilkan 500 baris pertama (${preview.truncatedCount} baris sisa dilewati).`}
                  </p>
                )}
              </div>

              <div className="border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl overflow-x-auto">
                <table className="w-full text-left text-xs">
                  <thead className="bg-[#F2F6FA] dark:bg-[#0B1724] text-[#4A6073] dark:text-[#8DA3B6] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                    <tr>
                      <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                        {isEn ? 'Date' : 'Tanggal'}
                      </th>
                      <th className="py-2.5 px-3 font-medium">
                        {isEn ? 'Description' : 'Keterangan'}
                      </th>
                      <th className="py-2.5 px-3 font-medium whitespace-nowrap">
                        {isEn ? 'Category' : 'Kategori'}
                      </th>
                      <th className="py-2.5 px-3 font-medium text-right whitespace-nowrap">
                        {isEn ? 'Amount' : 'Nominal'}
                      </th>
                      <th className="py-2.5 px-3 font-medium whitespace-nowrap">Status</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-[#DCE5EC] dark:divide-[#1A2D40]">
                    {visiblePreviewRows.map((row) => (
                      <tr
                        key={`${row.rowIndex}-${row.date}-${row.title}`}
                        className={
                          row.status === 'duplicate'
                            ? 'bg-amber-50/60 dark:bg-amber-950/20 text-[#5E7385] dark:text-[#8DA3B6]'
                            : row.status === 'invalid'
                              ? 'bg-red-50/60 dark:bg-red-950/20 text-[#5E7385] dark:text-[#8DA3B6]'
                              : 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                        }
                      >
                        <td className="py-2 px-3 font-mono tabular-nums whitespace-nowrap">
                          {row.date}
                        </td>
                        <td className="py-2 px-3 max-w-[220px] truncate">{row.title}</td>
                        <td className="py-2 px-3 whitespace-nowrap text-[#4A6073] dark:text-[#8DA3B6]">
                          {formatCashflowCategory(row.category, lang)}
                        </td>
                        <td
                          className={`py-2 px-3 font-mono tabular-nums text-right whitespace-nowrap font-medium ${
                            row.status !== 'valid'
                              ? ''
                              : row.type === 'income'
                                ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                                : 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                          }`}
                        >
                          {row.amount > 0
                            ? `${row.type === 'income' ? '+' : '-'}${fmtMoney(row.amount)}`
                            : '—'}
                        </td>
                        <td className="py-2 px-3 whitespace-nowrap">
                          {row.status === 'valid' && (
                            <span className="font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                              {isEn ? 'Ready' : 'Siap'}
                            </span>
                          )}
                          {row.status === 'duplicate' && (
                            <span className="font-medium text-amber-700 dark:text-amber-400">
                              {isEn
                                ? `Skip (${localizeCsvReason(row.reason, lang)})`
                                : `Lewati (${row.reason})`}
                            </span>
                          )}
                          {row.status === 'invalid' && (
                            <span className="font-medium text-red-700 dark:text-red-400">
                              {localizeCsvReason(row.reason, lang)}
                            </span>
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              {preview.rows.length > 12 && (
                <button
                  type="button"
                  onClick={() => setShowAllRows((prev) => !prev)}
                  className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {showAllRows
                    ? isEn
                      ? 'Collapse preview (first 12 rows)'
                      : 'Ringkas pratinjau (12 baris pertama)'
                    : isEn
                      ? `Show all ${preview.rows.length} rows`
                      : `Tampilkan semua ${preview.rows.length} baris`}
                </button>
              )}
            </div>
          )}

          {importError && (
            <p
              role="alert"
              className="text-xs text-red-700 dark:text-red-400 bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 rounded-lg px-3.5 py-2.5"
            >
              {importError}
            </p>
          )}
        </div>

        {/* Modal Footer */}
        <div className="flex flex-wrap items-center justify-between gap-3 px-6 py-4 border-t border-[#DCE5EC] dark:border-[#1E344A] bg-[#F7FAFC] dark:bg-[#0B1724]">
          <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] font-mono tabular-nums">
            {importing
              ? isEn
                ? `Saving ${progress.done} of ${progress.total} transactions...`
                : `Menyimpan ${progress.done} dari ${progress.total} transaksi...`
              : validRows.length > 0
                ? isEn
                  ? `${validRows.length} new transactions will be saved`
                  : `${validRows.length} transaksi baru akan disimpan`
                : isEn
                  ? 'No rows ready to import yet'
                  : 'Belum ada baris siap diimpor'}
          </p>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              disabled={importing}
              className="px-4 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] rounded-lg hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] disabled:opacity-50 cursor-pointer"
            >
              {isEn ? 'Cancel' : 'Batal'}
            </button>
            <button
              type="button"
              onClick={() => void handleConfirmImport()}
              disabled={validRows.length === 0 || importing}
              className="px-4 py-2 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-50 rounded-lg transition-colors cursor-pointer"
            >
              {importing
                ? isEn
                  ? 'Importing...'
                  : 'Mengimpor...'
                : isEn
                  ? `Import ${validRows.length} Transactions`
                  : `Impor ${validRows.length} Transaksi`}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
