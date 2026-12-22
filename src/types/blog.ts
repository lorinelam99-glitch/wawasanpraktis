export type BlogCategory =
  | 'Arus Kas'
  | 'Investasi'
  | 'Perencanaan'
  | 'Pajak & Proteksi';

export const BLOG_CATEGORIES: BlogCategory[] = [
  'Arus Kas',
  'Investasi',
  'Perencanaan',
  'Pajak & Proteksi',
];

export type PostStatus = 'draft' | 'published';

export type SortOption = 'terbaru' | 'terlama' | 'terpopuler';

export type LegalDocId = 'privasi' | 'syarat' | 'refund';

export type ViewRoute =
  | 'beranda'
  | 'artikel'
  | 'kategori'
  | 'arus-kas'
  | 'arsip'
  | 'tentang'
  | 'tulis'
  | 'baca'
  | 'not-found'
  | LegalDocId;

export interface BlogPost {
  id: string;
  title: string;
  slug: string;
  excerpt: string;
  content: string;
  category: BlogCategory;
  coverImage: string;
  tags: string[];
  readMinutes: number;
  status: PostStatus;
  featured: boolean;
  authorId: string;
  authorName: string;
  publishedAt: string; // YYYY-MM-DD
  likesCount: number;
  source: 'cloud' | 'local';
}

export interface BlogComment {
  id: string;
  postId: string;
  authorId: string;
  authorName: string;
  body: string;
  createdAtLabel: string;
}

export interface PostDraftInput {
  title: string;
  excerpt: string;
  content: string;
  category: BlogCategory;
  coverImage: string;
  tagsInput: string;
  status: PostStatus;
  featured: boolean;
  publishedAt: string;
  authorName: string;
}

export interface PostValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof PostDraftInput, string>>;
  sanitized?: {
    title: string;
    slug: string;
    excerpt: string;
    content: string;
    category: BlogCategory;
    coverImage: string;
    tags: string[];
    readMinutes: number;
    status: PostStatus;
    featured: boolean;
    publishedAt: string;
    authorName: string;
  };
}

// Family Cash Flow Tool types
export type CashflowTxType = 'income' | 'expense';

export type IncomeCategory = 'Gaji' | 'Usaha & Sampingan' | 'Pendapatan Lain';
export type ExpenseCategory = 'Kebutuhan' | 'Keinginan' | 'Tabungan & Investasi' | 'Cicilan';
export type CashflowCategory = IncomeCategory | ExpenseCategory;

export const INCOME_CATEGORIES: IncomeCategory[] = [
  'Gaji',
  'Usaha & Sampingan',
  'Pendapatan Lain',
];

export const EXPENSE_CATEGORIES: ExpenseCategory[] = [
  'Kebutuhan',
  'Keinginan',
  'Tabungan & Investasi',
  'Cicilan',
];

export const ALL_CASHFLOW_CATEGORIES: CashflowCategory[] = [
  ...INCOME_CATEGORIES,
  ...EXPENSE_CATEGORIES,
];

export interface CashflowTransaction {
  id: string;
  userId: string;
  type: CashflowTxType;
  category: CashflowCategory;
  title: string;
  amount: number; // integer IDR >= 1
  date: string; // YYYY-MM-DD
  monthKey: string; // YYYY-MM
  notes?: string;
}

export interface CashflowInput {
  type: CashflowTxType;
  category: CashflowCategory;
  title: string;
  amountInput: string;
  date: string;
  notes?: string;
}

export interface CashflowValidationResult {
  valid: boolean;
  errors: Partial<Record<keyof CashflowInput, string>>;
  sanitized?: {
    type: CashflowTxType;
    category: CashflowCategory;
    title: string;
    amount: number;
    date: string;
    monthKey: string;
    notes: string;
  };
}

export type SubscriptionPlanId = 'monthly' | 'annual';

export interface ToolSettings {
  priceLabel: string;
  priceAmount: number;
  billingLabel: string;
  monthlyPriceAmount: number;
  monthlyPriceLabel: string;
  annualPriceAmount: number;
  annualPriceLabel: string;
  paymentUrl: string;
  paymentNote: string;
}

export interface AccessRequest {
  userId: string;
  email: string;
  displayName: string;
  note: string;
  status: 'pending' | 'approved' | 'rejected';
  createdAtLabel: string;
}

export interface ToolAccessRecord {
  userId: string;
  email: string;
  active: boolean;
  planLabel: string;
  planId?: SubscriptionPlanId | 'lifetime';
  expiresAtIso?: string;
  expiresAtLabel?: string;
  updatedAtLabel: string;
}
