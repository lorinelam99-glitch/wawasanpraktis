import {
  EXPENSE_CATEGORIES,
  INCOME_CATEGORIES,
  type CashflowCategory,
  type CashflowTransaction,
  type CashflowTxType,
} from '../types/blog';

export type CsvDelimiter = ',' | ';' | '\t';

export interface CsvColumnMapping {
  date: number; // -1 means unmapped
  title: number;
  amount: number;
  debit: number;
  credit: number;
  type: number;
  category: number;
  notes: number;
}

export interface ParsedCsvTable {
  delimiter: CsvDelimiter;
  headers: string[];
  rows: string[][];
}

export interface ParsedCsvImportRow {
  rowIndex: number; // 1-based data row index
  date: string; // YYYY-MM-DD or raw fallback
  title: string;
  type: CashflowTxType;
  amount: number;
  category: CashflowCategory;
  notes: string;
  status: 'valid' | 'duplicate' | 'invalid';
  reason?: string;
}

export interface CsvImportPreviewResult {
  rows: ParsedCsvImportRow[];
  validCount: number;
  duplicateCount: number;
  invalidCount: number;
  truncatedCount: number;
}

const MAX_IMPORT_ROWS_DEFAULT = 500;

export function detectDelimiter(text: string): CsvDelimiter {
  const sampleLines = text
    .replace(/^\uFEFF/, '')
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter(Boolean)
    .slice(0, 5);

  if (sampleLines.length === 0) return ',';

  const countOutsideQuotes = (line: string, delim: string): number => {
    let inQuotes = false;
    let count = 0;
    for (let i = 0; i < line.length; i += 1) {
      const ch = line[i];
      if (ch === '"') {
        if (inQuotes && line[i + 1] === '"') {
          i += 1;
        } else {
          inQuotes = !inQuotes;
        }
      } else if (!inQuotes && ch === delim) {
        count += 1;
      }
    }
    return count;
  };

  const candidates: CsvDelimiter[] = [',', ';', '\t'];
  let best: CsvDelimiter = ',';
  let bestScore = -1;

  for (const delim of candidates) {
    const score = sampleLines.reduce((sum, line) => sum + countOutsideQuotes(line, delim), 0);
    if (score > bestScore) {
      bestScore = score;
      best = delim;
    }
  }

  return best;
}

export function parseCsvText(rawText: string, explicitDelimiter?: CsvDelimiter): ParsedCsvTable {
  const cleaned = rawText.replace(/^\uFEFF/, '');
  const delimiter = explicitDelimiter ?? detectDelimiter(cleaned);

  const rawRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < cleaned.length; i += 1) {
    const ch = cleaned[i];
    const next = cleaned[i + 1];

    if (inQuotes) {
      if (ch === '"') {
        if (next === '"') {
          field += '"';
          i += 1;
        } else {
          inQuotes = false;
        }
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r') {
      if (next === '\n') i += 1;
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rawRows.push(row);
      }
      row = [];
      field = '';
    } else if (ch === '\n') {
      row.push(field.trim());
      if (row.some((cell) => cell !== '')) {
        rawRows.push(row);
      }
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((cell) => cell !== '')) {
    rawRows.push(row);
  }

  if (rawRows.length === 0) {
    return { delimiter, headers: [], rows: [] };
  }

  const maxCols = rawRows.reduce((m, r) => Math.max(m, r.length), 0);
  const normalizeRow = (r: string[]): string[] => {
    if (r.length >= maxCols) return r;
    return [...r, ...Array.from({ length: maxCols - r.length }, () => '')];
  };

  const headers = normalizeRow(rawRows[0]).map((h, idx) => h || `Kolom ${idx + 1}`);
  const rows = rawRows.slice(1).map(normalizeRow);

  return { delimiter, headers, rows };
}

function normalizeHeader(h: string): string {
  return h
    .toLowerCase()
    .replace(/[^a-z0-9/ ]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
}

export function guessCsvColumnMapping(headers: string[]): CsvColumnMapping {
  const mapping: CsvColumnMapping = {
    date: -1,
    title: -1,
    amount: -1,
    debit: -1,
    credit: -1,
    type: -1,
    category: -1,
    notes: -1,
  };

  const normalized = headers.map(normalizeHeader);

  const findFirst = (patterns: RegExp[], exclude: number[] = []): number => {
    for (let i = 0; i < normalized.length; i += 1) {
      if (exclude.includes(i)) continue;
      const h = normalized[i];
      if (patterns.some((rx) => rx.test(h))) return i;
    }
    return -1;
  };

  mapping.date = findFirst([/\btanggal\b/, /\btgl\b/, /\bdate\b/, /\bwaktu\b/, /\btimestamp\b/]);
  mapping.title = findFirst(
    [/\bketerangan\b/, /\buraian\b/, /\bdeskripsi\b/, /\bdescription\b/, /\btitle\b/, /\bjudul\b/, /\bmemo\b/, /\bmerchant\b/, /\bnama transaksi\b/],
    [mapping.date]
  );
  mapping.debit = findFirst(
    [/\bdebit\b/, /\bdebet\b/, /\bkeluar\b/, /\bpengeluaran\b/, /\btarik\b/, /\bexpense\b/, /\boutflow\b/, /\bdr\b/],
    [mapping.date, mapping.title]
  );
  mapping.credit = findFirst(
    [/\bkredit\b/, /\bcredit\b/, /\bmasuk\b/, /\bpemasukan\b/, /\bsetor\b/, /\bincome\b/, /\binflow\b/, /\bcr\b/],
    [mapping.date, mapping.title, mapping.debit]
  );
  mapping.amount = findFirst(
    [/\bnominal\b/, /\bjumlah\b/, /\bamount\b/, /\bnilai\b/, /\btotal\b/, /\brp\b/, /\brupiah\b/],
    [mapping.date, mapping.title, mapping.debit, mapping.credit]
  );
  mapping.type = findFirst(
    [/\bjenis\b/, /\btipe\b/, /\btype\b/, /\bmutasi\b/, /\bd\/k\b/, /\bdb\/cr\b/, /\barus\b/],
    [mapping.date, mapping.title, mapping.debit, mapping.credit, mapping.amount]
  );
  mapping.category = findFirst(
    [/\bkategori\b/, /\bcategory\b/, /\bpos\b/, /\bkelompok\b/],
    [mapping.date, mapping.title, mapping.debit, mapping.credit, mapping.amount, mapping.type]
  );
  mapping.notes = findFirst(
    [/\bcatatan\b/, /\bnotes?\b/, /\bremark\b/, /\bdetail\b/, /\breferensi\b/],
    [mapping.date, mapping.title, mapping.debit, mapping.credit, mapping.amount, mapping.type, mapping.category]
  );

  // If neither title nor notes found, pick first remaining text-like column not used by date/numbers
  if (mapping.title === -1 && headers.length >= 2) {
    const used = new Set(Object.values(mapping).filter((v) => v >= 0));
    const fallback = headers.findIndex((_, idx) => !used.has(idx));
    if (fallback >= 0) mapping.title = fallback;
  }

  return mapping;
}

function isValidCalendarDate(y: number, m: number, d: number): boolean {
  if (y < 1990 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return false;
  const dt = new Date(Date.UTC(y, m - 1, d));
  return (
    dt.getUTCFullYear() === y &&
    dt.getUTCMonth() === m - 1 &&
    dt.getUTCDate() === d
  );
}

const MONTH_NAME_MAP: Record<string, number> = {
  jan: 1, januari: 1, january: 1,
  feb: 2, februari: 2, february: 2,
  mar: 3, maret: 3, march: 3,
  apr: 4, april: 4,
  mei: 5, may: 5,
  jun: 6, juni: 6, june: 6,
  jul: 7, juli: 7, july: 7,
  agu: 8, agt: 8, agustus: 8, aug: 8, august: 8,
  sep: 9, sept: 9, september: 9,
  okt: 10, oktober: 10, oct: 10, october: 10,
  nov: 11, november: 11,
  des: 12, desember: 12, dec: 12, december: 12,
};

export function parseFlexibleDate(raw: string): string | null {
  const s = raw.trim().replace(/\s+/g, ' ');
  if (!s) return null;

  // Strip trailing time part if present (e.g. "2026-03-14 08:30:00")
  const dateOnly = s.split(/[T ]/)[0];

  // YYYY-MM-DD or YYYY/MM/DD or YYYY.MM.DD
  let m = /^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/.exec(dateOnly);
  if (m) {
    const y = Number(m[1]);
    const mo = Number(m[2]);
    const d = Number(m[3]);
    if (isValidCalendarDate(y, mo, d)) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // DD/MM/YYYY or DD-MM-YYYY or DD/MM/YY
  m = /^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2,4})$/.exec(dateOnly);
  if (m) {
    const d = Number(m[1]);
    const mo = Number(m[2]);
    let y = Number(m[3]);
    if (y < 100) y += y >= 70 ? 1900 : 2000;
    if (isValidCalendarDate(y, mo, d)) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
    return null;
  }

  // "14 Mar 2026" or "14 Maret 2026"
  m = /^(\d{1,2})\s+([A-Za-z]+)\s+(\d{4})$/.exec(s);
  if (m) {
    const d = Number(m[1]);
    const mo = MONTH_NAME_MAP[m[2].toLowerCase()];
    const y = Number(m[3]);
    if (mo && isValidCalendarDate(y, mo, d)) {
      return `${y}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
    }
  }

  return null;
}

export interface ParsedAmountResult {
  amount: number; // positive integer IDR
  isNegative: boolean;
  hintType?: CashflowTxType;
}

export function parseFlexibleAmount(raw: string): ParsedAmountResult | null {
  let s = raw.trim();
  if (!s || s === '-' || s === '—') return null;

  let isNegative = false;
  let hintType: CashflowTxType | undefined;

  // Detect Indonesian bank statement suffixes/prefixes DB/CR
  if (/\b(db|dr|debit|debet)\b/i.test(s)) {
    hintType = 'expense';
    s = s.replace(/\b(db|dr|debit|debet)\b/gi, '');
  } else if (/\b(cr|kredit|credit)\b/i.test(s)) {
    hintType = 'income';
    s = s.replace(/\b(cr|kredit|credit)\b/gi, '');
  }

  // Parentheses denote negative e.g. (150.000)
  if (/^\(.*\)$/.test(s.trim())) {
    isNegative = true;
    s = s.replace(/[()]/g, '');
  }

  // Leading minus sign
  if (s.trim().startsWith('-')) {
    isNegative = true;
  }

  // Strip currency label, spaces, +/- signs
  let numStr = s.replace(/rp\.?|idr/gi, '').replace(/[\s+−–-]/g, '');
  if (!numStr) return null;

  // Handle decimal & thousands separators intelligently
  const hasComma = numStr.includes(',');
  const hasDot = numStr.includes('.');

  if (hasComma && hasDot) {
    const lastComma = numStr.lastIndexOf(',');
    const lastDot = numStr.lastIndexOf('.');
    if (lastComma > lastDot) {
      // Indonesian style: 1.250.000,50
      numStr = numStr.replace(/\./g, '').replace(',', '.');
    } else {
      // US/Excel style: 1,250,000.50
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasComma) {
    const parts = numStr.split(',');
    if (parts.length === 2 && parts[1].length <= 2) {
      // Decimal comma: 150000,00
      numStr = `${parts[0]}.${parts[1]}`;
    } else {
      // Thousands commas: 1,500,000
      numStr = numStr.replace(/,/g, '');
    }
  } else if (hasDot) {
    const parts = numStr.split('.');
    if (parts.length === 2 && parts[1].length <= 2) {
      // Decimal dot: 150000.00
      numStr = `${parts[0]}.${parts[1]}`;
    } else {
      // Thousands dots: 1.500.000
      numStr = numStr.replace(/\./g, '');
    }
  }

  const parsed = Number(numStr);
  if (!Number.isFinite(parsed) || parsed <= 0) return null;

  const amount = Math.min(999_999_999_999, Math.round(parsed));
  if (amount <= 0) return null;

  if (isNegative && !hintType) {
    hintType = 'expense';
  }

  return { amount, isNegative, hintType };
}

export function parseCsvTxType(raw: string): CashflowTxType | null {
  const s = raw.trim().toLowerCase();
  if (!s) return null;

  if (
    s === 'income' ||
    s === 'in' ||
    s === 'masuk' ||
    s === 'pemasukan' ||
    s === 'pendapatan' ||
    s === 'kredit' ||
    s === 'credit' ||
    s === 'cr' ||
    s === 'k' ||
    s === 'setor' ||
    s === 'setoran'
  ) {
    return 'income';
  }

  if (
    s === 'expense' ||
    s === 'out' ||
    s === 'keluar' ||
    s === 'pengeluaran' ||
    s === 'debit' ||
    s === 'debet' ||
    s === 'db' ||
    s === 'dr' ||
    s === 'd' ||
    s === 'tarik' ||
    s === 'tarikan' ||
    s === 'biaya'
  ) {
    return 'expense';
  }

  return null;
}

export function normalizeCsvCategory(raw: string, type: CashflowTxType): CashflowCategory {
  const s = raw.trim().toLowerCase();
  const validList: CashflowCategory[] =
    type === 'income' ? [...INCOME_CATEGORIES] : [...EXPENSE_CATEGORIES];

  if (s) {
    const exact = validList.find((cat) => cat.toLowerCase() === s);
    if (exact) return exact;

    if (type === 'income') {
      if (/(gaji|salary|upah|tunjangan|bonus|thr)/.test(s)) return 'Gaji';
      if (/(usaha|bisnis|freelance|sampingan|jualan|omzet|komisi|proyek)/.test(s)) {
        return 'Usaha & Sampingan';
      }
      return 'Pendapatan Lain';
    }

    if (/(cicilan|kpr|kredit|angsuran|pinjaman|paylater|utang|leasing)/.test(s)) {
      return 'Cicilan';
    }
    if (/(tabung|invest|reksa|saham|emas|obligasi|deposito|darurat)/.test(s)) {
      return 'Tabungan & Investasi';
    }
    if (/(keinginan|hiburan|hobi|liburan|nongkrong|belanja|kopi|nonton|lifestyle|wisata)/.test(s)) {
      return 'Keinginan';
    }
    if (/(kebutuhan|makan|dapur|sembako|listrik|air|pulsa|internet|transport|bensin|sekolah|kesehatan|sewa|kontrakan|rumah)/.test(s)) {
      return 'Kebutuhan';
    }
  }

  return type === 'income' ? 'Pendapatan Lain' : 'Kebutuhan';
}

function buildDuplicateKey(date: string, amount: number, type: CashflowTxType): string {
  return `${date}|${Math.round(amount)}|${type}`;
}

export function buildCsvImportPreview(
  rows: string[][],
  mapping: CsvColumnMapping,
  existingTransactions: Pick<CashflowTransaction, 'date' | 'amount' | 'type'>[],
  maxRows: number = MAX_IMPORT_ROWS_DEFAULT
): CsvImportPreviewResult {
  const existingKeys = new Set(
    existingTransactions.map((tx) => buildDuplicateKey(tx.date, tx.amount, tx.type))
  );
  const seenInBatch = new Set<string>();

  const safeLimit = Math.max(1, Math.min(maxRows, MAX_IMPORT_ROWS_DEFAULT));
  const truncatedCount = Math.max(0, rows.length - safeLimit);
  const targetRows = rows.slice(0, safeLimit);

  const previewRows: ParsedCsvImportRow[] = [];
  let validCount = 0;
  let duplicateCount = 0;
  let invalidCount = 0;

  targetRows.forEach((row, idx) => {
    const rowIndex = idx + 1;
    const rawDate = mapping.date >= 0 ? (row[mapping.date] ?? '') : '';
    const rawTitle = mapping.title >= 0 ? (row[mapping.title] ?? '') : '';
    const rawAmount = mapping.amount >= 0 ? (row[mapping.amount] ?? '') : '';
    const rawDebit = mapping.debit >= 0 ? (row[mapping.debit] ?? '') : '';
    const rawCredit = mapping.credit >= 0 ? (row[mapping.credit] ?? '') : '';
    const rawType = mapping.type >= 0 ? (row[mapping.type] ?? '') : '';
    const rawCategory = mapping.category >= 0 ? (row[mapping.category] ?? '') : '';
    const rawNotes = mapping.notes >= 0 ? (row[mapping.notes] ?? '') : '';

    const parsedDate = parseFlexibleDate(rawDate);
    const title = rawTitle.trim().slice(0, 100);
    const notes = rawNotes.trim().slice(0, 240);

    let resolvedAmount = 0;
    let resolvedType: CashflowTxType = parseCsvTxType(rawType) ?? 'expense';
    let amountParsed = false;

    const useSplitDebitCredit = mapping.debit >= 0 || mapping.credit >= 0;

    if (useSplitDebitCredit) {
      const debitRes = rawDebit.trim() ? parseFlexibleAmount(rawDebit) : null;
      const creditRes = rawCredit.trim() ? parseFlexibleAmount(rawCredit) : null;

      if (creditRes && (!debitRes || creditRes.amount >= debitRes.amount)) {
        resolvedAmount = creditRes.amount;
        resolvedType = 'income';
        amountParsed = true;
      } else if (debitRes) {
        resolvedAmount = debitRes.amount;
        resolvedType = 'expense';
        amountParsed = true;
      }
    }

    if (!amountParsed && mapping.amount >= 0) {
      const amtRes = parseFlexibleAmount(rawAmount);
      if (amtRes) {
        resolvedAmount = amtRes.amount;
        if (!parseCsvTxType(rawType) && amtRes.hintType) {
          resolvedType = amtRes.hintType;
        }
        amountParsed = true;
      }
    }

    const category = normalizeCsvCategory(rawCategory || title, resolvedType);

    if (!parsedDate) {
      invalidCount += 1;
      previewRows.push({
        rowIndex,
        date: rawDate || '—',
        title: title || '—',
        type: resolvedType,
        amount: resolvedAmount,
        category,
        notes,
        status: 'invalid',
        reason: 'Tanggal tidak valid',
      });
      return;
    }

    if (!amountParsed || resolvedAmount <= 0) {
      invalidCount += 1;
      previewRows.push({
        rowIndex,
        date: parsedDate,
        title: title || '—',
        type: resolvedType,
        amount: 0,
        category,
        notes,
        status: 'invalid',
        reason: 'Nominal tidak valid',
      });
      return;
    }

    if (title.length < 2) {
      invalidCount += 1;
      previewRows.push({
        rowIndex,
        date: parsedDate,
        title: title || '—',
        type: resolvedType,
        amount: resolvedAmount,
        category,
        notes,
        status: 'invalid',
        reason: 'Keterangan minimal 2 karakter',
      });
      return;
    }

    const key = buildDuplicateKey(parsedDate, resolvedAmount, resolvedType);
    if (existingKeys.has(key)) {
      duplicateCount += 1;
      previewRows.push({
        rowIndex,
        date: parsedDate,
        title,
        type: resolvedType,
        amount: resolvedAmount,
        category,
        notes,
        status: 'duplicate',
        reason: 'Sudah ada di Buku Kas',
      });
      return;
    }

    if (seenInBatch.has(key)) {
      duplicateCount += 1;
      previewRows.push({
        rowIndex,
        date: parsedDate,
        title,
        type: resolvedType,
        amount: resolvedAmount,
        category,
        notes,
        status: 'duplicate',
        reason: 'Kembar di file impor',
      });
      return;
    }

    seenInBatch.add(key);
    validCount += 1;
    previewRows.push({
      rowIndex,
      date: parsedDate,
      title,
      type: resolvedType,
      amount: resolvedAmount,
      category,
      notes,
      status: 'valid',
    });
  });

  return {
    rows: previewRows,
    validCount,
    duplicateCount,
    invalidCount,
    truncatedCount,
  };
}

export function buildCsvTemplate(): string {
  const header = 'Tanggal,Keterangan,Jenis,Kategori,Nominal,Catatan';
  const samples = [
    '2026-03-01,Gaji Bulanan,Pemasukan,Gaji,12000000,Transfer kantor',
    '2026-03-03,Belanja Sembako,Pengeluaran,Kebutuhan,850000,Supermarket bulanan',
    '2026-03-05,Cicilan KPR,Pengeluaran,Cicilan,3200000,Autodebet bank',
    '2026-03-08,Setor Reksa Dana,Pengeluaran,Tabungan & Investasi,1500000,Investasi rutin',
  ];
  return [header, ...samples].join('\n');
}
