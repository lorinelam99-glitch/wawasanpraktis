import { ArrowLeft, Mail } from 'lucide-react';
import type { LegalDocId } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';
import type { SiteLang } from '../utils/i18n';

interface LegalViewProps {
  docId: LegalDocId;
  lang?: SiteLang;
  onSelectDoc: (docId: LegalDocId) => void;
  onBack: () => void;
}

interface LegalSection {
  heading: string;
  paragraphs: string[];
}

interface LegalDocData {
  title: string;
  updatedAt: string;
  intro: string;
  sections: LegalSection[];
}

const LEGAL_CONTENT_ID: Record<LegalDocId, LegalDocData> = {
  privasi: {
    title: 'Kebijakan Privasi',
    updatedAt: '19 Desember 2026',
    intro: `Halaman ini menjelaskan bagaimana ${SITE_INFO.brandName} (${SITE_INFO.domain}) mengumpulkan, menggunakan, dan melindungi informasi Anda saat membaca artikel, berkomentar, atau menggunakan layanan Buku Keuangan.`,
    sections: [
      {
        heading: '1. Informasi yang Kami Kumpulkan',
        paragraphs: [
          'Saat Anda masuk menggunakan akun Google, kami menerima nama tampilan, alamat email terverifikasi, dan pengenal akun dari Google Authentication untuk keperluan komentar, daftar simpanan artikel, dan lisensi akses Buku Keuangan.',
          'Jika Anda menggunakan alat Buku Keuangan, data pemasukan, pengeluaran, kategori, dan catatan keuangan yang Anda input disimpan secara privat di database khusus akun Anda.',
        ],
      },
      {
        heading: '2. Cara Kami Menggunakan Data',
        paragraphs: [
          'Data Anda digunakan semata-mata untuk menjalankan fitur aplikasi: menampilkan komentar yang Anda kirim, menjaga status lisensi alat berbayar, memproses pembayaran melalui mitra resmi (Midtrans), serta mengirimkan informasi penting terkait akses akun Anda.',
          'Kami tidak pernah menjual, menyewakan, atau membagikan catatan keuangan pribadi Anda kepada pihak ketiga untuk keperluan iklan.',
        ],
      },
      {
        heading: '3. Keamanan & Pemrosesan Pembayaran',
        paragraphs: [
          'Seluruh transaksi pembayaran online diproses melalui payment gateway berlisensi (Midtrans). Kami tidak pernah melihat atau menyimpan nomor kartu kredit, CVV, PIN, maupun kredensial perbankan Anda di server kami.',
          'Akses data Buku Keuangan dilindungi oleh aturan keamanan database yang mengisolasi setiap akun sehingga pengguna lain tidak dapat membaca atau mengubah catatan keuangan Anda.',
        ],
      },
      {
        heading: '4. Hak Anda & Penghapusan Data',
        paragraphs: [
          `Anda dapat menghapus komentar atau transaksi keuangan Anda kapan saja langsung di dalam aplikasi. Untuk permintaan penghapusan akun dan seluruh data terkait, silakan kirim email ke ${SITE_INFO.email}.`,
        ],
      },
    ],
  },
  syarat: {
    title: 'Syarat & Ketentuan',
    updatedAt: '19 Desember 2026',
    intro: `Dengan mengakses ${SITE_INFO.domain} dan/atau membeli akses Buku Keuangan, Anda menyetujui syarat dan ketentuan berikut.`,
    sections: [
      {
        heading: '1. Sifat Konten Edukatif',
        paragraphs: [
          `Seluruh artikel, tabel contoh, dan kalkulator gratis di ${SITE_INFO.brandName} bersifat informatif serta edukatif semata. Konten ini bukan merupakan nasihat keuangan, pajak, hukum, atau investasi berlisensi.`,
          'Setiap keputusan finansial sepenuhnya menjadi tanggung jawab pribadi Anda. Disarankan berkonsultasi dengan perencana keuangan atau tenaga profesional berlisensi sesuai kebutuhan.',
        ],
      },
      {
        heading: '2. Akses Produk Digital Buku Keuangan',
        paragraphs: [
          'Alat Buku Keuangan adalah layanan digital berbasis web yang terbuka setelah pembayaran langganan bulanan atau tahunan terverifikasi pada akun Google yang digunakan saat pemesanan.',
          'Lisensi bersifat personal untuk penggunaan rumah tangga sendiri dan tidak diperkenankan untuk diperjualbelikan ulang atau dibagikan akses loginnya secara komersial.',
        ],
      },
      {
        heading: '3. Harga & Pembayaran',
        paragraphs: [
          'Harga yang berlaku tertera secara transparan dalam Rupiah (IDR) pada halaman Keuangan sebelum Anda melakukan pembayaran. Perubahan harga di masa mendatang tidak memengaruhi akun yang sudah aktif.',
          'Pembayaran diproses melalui Midtrans (QRIS, Virtual Account, e-wallet, atau kartu) maupun tautan resmi yang disediakan pemilik situs.',
        ],
      },
      {
        heading: '4. Tanggung Jawab Penggunaan & Ketersediaan',
        paragraphs: [
          'Anda bertanggung jawab menjaga kerahasiaan akun Google Anda dan keakuratan data keuangan yang dicatat. Kami berupaya menjaga layanan tetap stabil serta menyediakan fitur ekspor CSV agar Anda selalu dapat menyimpan cadangan data sendiri.',
        ],
      },
    ],
  },
  refund: {
    title: 'Kebijakan Pengembalian Dana (Refund)',
    updatedAt: '19 Desember 2026',
    intro: `${SITE_INFO.brandName} berkomitmen memastikan setiap pembeli alat Buku Keuangan mendapatkan akses yang semestinya secara jujur dan transparan.`,
    sections: [
      {
        heading: '1. Kondisi yang Memenuhi Syarat Refund',
        paragraphs: [
          'Karena Buku Keuangan adalah produk digital dengan aktivasi langsung, pengembalian dana penuh dapat diajukan dalam waktu 7 hari kalender sejak tanggal pembayaran apabila: (a) terjadi pembayaran ganda pada akun yang sama, (b) dana terpotong namun akses gagal diaktifkan dan tidak dapat kami perbaiki dalam 2x24 jam kerja, atau (c) terdapat kendala teknis serius yang membuat alat tidak dapat digunakan sama sekali.',
        ],
      },
      {
        heading: '2. Kondisi yang Tidak Termasuk Refund',
        paragraphs: [
          'Permintaan pengembalian dana tidak dapat diproses jika hanya disebabkan oleh perubahan pikiran setelah akses digunakan penuh, atau ketidaksesuaian dengan harapan fitur yang tidak pernah dijanjikan pada halaman penawaran. Silakan manfaatkan pratinjau contoh dan kalkulator gratis terlebih dahulu sebelum membeli.',
        ],
      },
      {
        heading: '3. Cara Mengajukan Pengembalian Dana',
        paragraphs: [
          `Kirimkan email ke ${SITE_INFO.email} dengan subjek "Pengajuan Refund Buku Keuangan", sertakan alamat email Google yang digunakan, Order ID Midtrans atau bukti bayar, serta penjelasan singkat kendala Anda.`,
        ],
      },
      {
        heading: '4. Waktu Proses',
        paragraphs: [
          'Kami akan meninjau pengajuan maksimal dalam 2 hari kerja. Jika disetujui, dana akan dikembalikan ke metode pembayaran asal atau rekening yang terverifikasi dalam estimasi 3–7 hari kerja mengikuti ketentuan penyedia pembayaran/bank.',
        ],
      },
    ],
  },
};

const LEGAL_CONTENT_EN: Record<LegalDocId, LegalDocData> = {
  privasi: {
    title: 'Privacy Policy',
    updatedAt: 'December 19, 2026',
    intro: `This page explains how ${SITE_INFO.brandName} (${SITE_INFO.domain}) collects, uses, and protects your information when reading articles, posting comments, or using the Finance Book tool.`,
    sections: [
      {
        heading: '1. Information We Collect',
        paragraphs: [
          'When you sign in with Google, we receive your display name, verified email address, and account identifier from Google Authentication for comments, saved bookmarks, and Finance Book licensing.',
          'If you use the Finance Book tool, the income, expense, category, and note records you enter are stored privately in an account-isolated database.',
        ],
      },
      {
        heading: '2. How We Use Your Data',
        paragraphs: [
          'Your data is used strictly to operate application features: displaying comments you submit, maintaining active subscription access, processing payments via our licensed partner (Midtrans), and sending essential account-related updates.',
          'We never sell, rent, or share your personal financial ledger with third parties for advertising purposes.',
        ],
      },
      {
        heading: '3. Security & Payment Processing',
        paragraphs: [
          'All online payments are processed through a licensed payment gateway (Midtrans). We never see or store your credit card number, CVV, PIN, or banking credentials on our servers.',
          'Finance Book data is protected by strict database security rules that isolate each user account so no one else can read or modify your financial records.',
        ],
      },
      {
        heading: '4. Your Rights & Data Deletion',
        paragraphs: [
          `You can delete your comments or financial transactions anytime directly inside the app. To request complete account and data deletion, email ${SITE_INFO.email}.`,
        ],
      },
    ],
  },
  syarat: {
    title: 'Terms & Conditions',
    updatedAt: 'December 19, 2026',
    intro: `By accessing ${SITE_INFO.domain} and/or subscribing to the Finance Book tool, you agree to the following terms and conditions.`,
    sections: [
      {
        heading: '1. Educational Content Only',
        paragraphs: [
          `All articles, sample tables, and free calculators on ${SITE_INFO.brandName} are provided for informational and educational purposes only. They do not constitute licensed financial, tax, legal, or investment advice.`,
          'Every financial decision remains solely your responsibility. Please consult a licensed financial planner or professional advisor when needed.',
        ],
      },
      {
        heading: '2. Digital Access to Finance Book',
        paragraphs: [
          'The Finance Book is a web-based digital tool unlocked after a monthly or annual subscription payment is verified for the Google account used at checkout.',
          'Licenses are personal for individual or household use and may not be resold or commercially shared.',
        ],
      },
      {
        heading: '3. Pricing & Payments',
        paragraphs: [
          'Applicable prices are displayed transparently in Indonesian Rupiah (IDR) on the Finance page before checkout. Future price adjustments do not affect already active billing periods.',
          'Payments are processed via Midtrans (QRIS, Virtual Account, e-wallets, or cards) or the official link provided by the site owner.',
        ],
      },
      {
        heading: '4. User Responsibility & Availability',
        paragraphs: [
          'You are responsible for safeguarding your Google account and verifying the accuracy of the records you enter. We strive to keep the service reliable and offer CSV export so you can maintain personal backups anytime.',
        ],
      },
    ],
  },
  refund: {
    title: 'Refund Policy',
    updatedAt: 'December 19, 2026',
    intro: `${SITE_INFO.brandName} is committed to ensuring every Finance Book subscriber receives reliable, transparent access.`,
    sections: [
      {
        heading: '1. Eligible Refund Conditions',
        paragraphs: [
          'Because the Finance Book is an immediately activated digital product, a full refund may be requested within 7 calendar days of payment if: (a) you were accidentally double-charged on the same account, (b) payment was deducted but access failed to activate and could not be fixed within 48 business hours, or (c) a critical technical issue prevents use of the tool entirely.',
        ],
      },
      {
        heading: '2. Non-Eligible Conditions',
        paragraphs: [
          'Refunds cannot be issued solely due to a change of mind after full use of the tool or expectations for features never advertised on the offer page. Please explore the free calculators and interactive dashboard preview before subscribing.',
        ],
      },
      {
        heading: '3. How to Request a Refund',
        paragraphs: [
          `Send an email to ${SITE_INFO.email} with the subject "Finance Book Refund Request", including the Google account email used, your Midtrans Order ID or payment receipt, and a brief explanation of the issue.`,
        ],
      },
      {
        heading: '4. Processing Time',
        paragraphs: [
          'We review requests within 2 business days. If approved, refunds are returned to the original payment method or a verified bank account within an estimated 3–7 business days depending on the payment provider or bank.',
        ],
      },
    ],
  },
};

export function LegalView({ docId, lang = 'id', onSelectDoc, onBack }: LegalViewProps) {
  const isEn = lang === 'en';
  const doc = (isEn ? LEGAL_CONTENT_EN : LEGAL_CONTENT_ID)[docId];

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-20 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>{isEn ? 'Back to Home' : 'Kembali ke Beranda'}</span>
        </button>

        <div
          role="tablist"
          aria-label={isEn ? 'Legal documents' : 'Dokumen legal'}
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg"
        >
          {(
            [
              { id: 'privasi', label: isEn ? 'Privacy' : 'Privasi' },
              { id: 'syarat', label: isEn ? 'Terms & Conditions' : 'Syarat & Ketentuan' },
              { id: 'refund', label: isEn ? 'Refund Policy' : 'Kebijakan Refund' },
            ] as const
          ).map((tab) => (
            <button
              key={tab.id}
              type="button"
              role="tab"
              aria-selected={docId === tab.id}
              onClick={() => onSelectDoc(tab.id)}
              className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap cursor-pointer ${
                docId === tab.id
                  ? 'bg-white dark:bg-[#1D364E] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                  : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <article className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-7 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-[#DCE5EC] dark:border-[#1E344A] space-y-3">
          <p className="font-mono text-xs text-[#0B4F7A] dark:text-[#2DD4BF]">
            {SITE_INFO.domain} · {isEn ? 'Updated ' : 'Diperbarui '}
            {doc.updatedAt}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
            {doc.title}
          </h1>
          <p className="text-base text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
            {doc.intro}
          </p>
        </header>

        <div className="space-y-7">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="text-sm sm:text-[15px] text-[#263B4F] dark:text-[#C4D4E2] leading-relaxed"
                >
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <footer className="pt-6 border-t border-[#DCE5EC] dark:border-[#1E344A] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? `Official Contact — ${SITE_INFO.brandName}` : `Kontak Resmi ${SITE_INFO.brandName}`}
            </p>
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn ? 'Site operator' : 'Pengelola situs'} · {SITE_INFO.location}
            </p>
          </div>
          <a
            href={`mailto:${SITE_INFO.email}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/25 dark:border-[#2DD4BF]/25 rounded-lg hover:bg-[#DCEAF2] dark:hover:bg-[#1B344B] transition-colors self-start sm:self-auto"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{SITE_INFO.email}</span>
          </a>
        </footer>
      </article>
    </section>
  );
}
