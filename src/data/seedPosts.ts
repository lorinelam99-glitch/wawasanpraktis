import type { BlogCategory } from '../types/blog';

export const SITE_INFO = {
  brandName: 'Wawasan Praktis',
  domain: 'wawasanpraktis.com',
  tagline: 'Jurnal Keuangan Pribadi',
  email: 'halo@wawasanpraktis.com',
  instagramHandle: '@wawasanpraktis',
  instagramUrl: 'https://www.instagram.com/wawasanpraktis?jplx=emxjMWZ3bW5sZzVk',
  location: 'Indonesia',
  heroImage: '/src/assets/images/hero_finance_navy_1797702033082.jpg',
  aboutImage: '/src/assets/images/planning_editorial_teal_1797702034629.jpg',
};

export const AUTHOR_PROFILE = {
  name: 'Wawasan Praktis',
  role: 'Penulis & Pengelola Jurnal Keuangan',
  location: 'Indonesia',
  email: 'halo@wawasanpraktis.com',
  shortBio:
    'Catatan praktis seputar pengelolaan arus kas, investasi jangka panjang, perencanaan tujuan finansial, dan perlindungan aset keluarga.',
  longBio: [
    'Wawasan Praktis (wawasanpraktis.com) adalah blog pribadi yang didedikasikan untuk membahas keuangan pribadi dengan bahasa yang sederhana, jernih, dan mudah diterapkan sehari-hari.',
    'Tidak ada janji cepat kaya atau istilah teknis yang membingungkan. Setiap tulisan disusun dari prinsip dasar pengelolaan uang: mencatat arus kas secara jujur, menyiapkan dana darurat, berinvestasi secara disiplin, serta melindungi rencana jangka panjang.',
    'Seluruh artikel di situs ini bersifat edukatif dan merupakan catatan pribadi, bukan nasihat keuangan profesional berlisensi. Silakan sesuaikan setiap langkah dengan kondisi finansial Anda masing-masing.',
  ],
};

export const COVER_PRESETS = [
  {
    label: 'Buku Kas Biru Tua',
    url: '/src/assets/images/hero_finance_navy_1797702033082.jpg',
  },
  {
    label: 'Pertumbuhan Investasi Biru',
    url: '/src/assets/images/investasi_editorial_navy_1797703263724.jpg',
  },
  {
    label: 'Ruang Perencanaan Tosca',
    url: '/src/assets/images/planning_editorial_teal_1797702034629.jpg',
  },
  {
    label: 'Arsip & Proteksi Keluarga',
    url: '/src/assets/images/proteksi_editorial_teal_1797703261811.jpg',
  },
  {
    label: 'Ilustrasi Tipografi Biru-Tosca',
    url: '',
  },
];

export const CATEGORY_DISPLAY_LABELS: Record<BlogCategory, string> = {
  'Arus Kas': 'Keuangan Harian',
  Investasi: 'Investasi',
  Perencanaan: 'Perencanaan',
  'Pajak & Proteksi': 'Pajak & Proteksi',
};

export function getCategoryDisplayLabel(category: BlogCategory): string {
  return CATEGORY_DISPLAY_LABELS[category] ?? category;
}

export const CATEGORY_INFO: Record<BlogCategory, { description: string; number: string }> = {
  'Arus Kas': {
    number: '01',
    description: 'Anggaran bulanan, pencatatan pemasukan dan pengeluaran, serta kebiasaan menabung yang konsisten.',
  },
  Investasi: {
    number: '02',
    description: 'Reksa dana, obligasi, saham, emas, diversifikasi portofolio, dan prinsip investasi jangka panjang.',
  },
  Perencanaan: {
    number: '03',
    description: 'Dana darurat, dana pendidikan, persiapan pensiun, pembelian properti, dan pelunasan utang.',
  },
  'Pajak & Proteksi': {
    number: '04',
    description: 'Pemahaman dasar pajak pribadi, pelaporan tahunan, asuransi kesehatan, dan mitigasi risiko keuangan.',
  },
};
