import type { BlogCategory } from '../types/blog';

export const SITE_INFO = {
  brandName: 'Wawasan Praktis',
  domain: 'wawasanpraktis.com',
  tagline: 'Jurnal Keuangan Pribadi',
  email: 'halo@wawasanpraktis.com',
  location: 'Indonesia',
  heroImage: '/src/assets/images/finance_hero_editorial_1797667772667.jpg',
  aboutImage: '/src/assets/images/finance_planning_still_1797667771431.jpg',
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
    label: 'Buku Kas & Kalkulator',
    url: '/src/assets/images/finance_hero_editorial_1797667772667.jpg',
  },
  {
    label: 'Ruang Perencanaan',
    url: '/src/assets/images/finance_planning_still_1797667771431.jpg',
  },
  {
    label: 'Tanpa Foto (Tipografi)',
    url: '',
  },
];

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
