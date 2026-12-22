import type { TranslatedCardText } from '../utils/i18n';

/**
 * Instant English titles & excerpts for built-in starter articles so US/English
 * visitors render English cards on first paint without waiting for /api/translate.
 */
export const STARTER_ARTICLES_EN: Record<string, TranslatedCardText> = {
  'menata-arus-kas-keluarga-50-30-20': {
    title: 'Organizing Family Cash Flow With the 50/30/20 Rule Without Feeling Restricted',
    excerpt:
      'Simple steps to divide household income across essentials, wants, and future savings so the end of every month stays calm.',
  },
  'strategi-mengatur-tagihan-jatuh-tempo-dan-cicilan': {
    title: 'Smart Ways to Manage Due Dates and Installments Without Piling Up Debt',
    excerpt:
      'How to organize a monthly bill calendar, keep your debt ratio healthy, and avoid late fees before payday.',
  },
  'panduan-investasi-bertahap-untuk-keluarga': {
    title: 'Step-by-Step Investing for Families: Start With Goals, Not Trends',
    excerpt:
      'How to match investment choices to your family timeline so you avoid emotional decisions and unnecessary risk.',
  },
  'ideal-dana-darurat-keluarga-dan-cara-mengumpulkan': {
    title: 'How Much Family Emergency Fund You Need and How to Build It Faster',
    excerpt:
      'Practical benchmarks based on household dependents along with realistic strategies to reach your target without squeezing daily life.',
  },
  'daftar-periksa-pajak-dan-proteksi-dasar-keluarga': {
    title: 'Annual Tax Checklist and Essential Protection Every Family Should Have',
    excerpt:
      'A clear workflow for preparing personal tax records and evaluating health and life insurance needs to protect family assets.',
  },
  'cara-menyusun-dana-pendidikan-anak-dan-dana-pensiun': {
    title: 'Planning Children’s Education Savings Without Sacrificing Retirement',
    excerpt:
      'Practical steps to estimate tuition milestones, choose suitable savings accounts, and keep parents’ priorities balanced.',
  },
};
