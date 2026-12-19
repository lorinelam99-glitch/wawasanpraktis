import { ArrowLeft, Mail } from 'lucide-react';
import type { LegalDocId } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';

interface LegalViewProps {
  docId: LegalDocId;
  onSelectDoc: (docId: LegalDocId) => void;
  onBack: () => void;
}

interface LegalSection {
  heading: string;
  paragraphs: string[];
}

const LEGAL_CONTENT: Record<
  LegalDocId,
  { title: string; updatedAt: string; intro: string; sections: LegalSection[] }
> = {
  privasi: {
    title: 'Kebijakan Privasi',
    updatedAt: '19 Desember 2026',
    intro: `Halaman ini menjelaskan bagaimana ${SITE_INFO.brandName} (${SITE_INFO.domain}) mengumpulkan, menggunakan, dan melindungi informasi Anda saat membaca artikel, berkomentar, atau menggunakan layanan Arus Kas Keluarga.`,
    sections: [
      {
        heading: '1. Informasi yang Kami Kumpulkan',
        paragraphs: [
          'Saat Anda masuk menggunakan akun Google, kami menerima nama tampilan, alamat email terverifikasi, dan pengenal akun dari Google Authentication untuk keperluan komentar, daftar simpanan artikel, dan lisensi akses Arus Kas Keluarga.',
          'Jika Anda menggunakan alat Arus Kas Keluarga, data pemasukan, pengeluaran, kategori, dan catatan keuangan yang Anda input disimpan secara privat di database khusus akun Anda.',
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
          'Akses data Arus Kas Keluarga dilindungi oleh aturan keamanan database yang mengisolasi setiap akun sehingga pengguna lain tidak dapat membaca atau mengubah catatan keuangan Anda.',
        ],
      },
      {
        heading: '4. Hak Anda & Penghapusan Data',
        paragraphs: [
          `Anda dapat menghapus komentar atau transaksi arus kas Anda kapan saja langsung di dalam aplikasi. Untuk permintaan penghapusan akun dan seluruh data terkait, silakan kirim email ke ${SITE_INFO.email}.`,
        ],
      },
    ],
  },
  syarat: {
    title: 'Syarat & Ketentuan',
    updatedAt: '19 Desember 2026',
    intro: `Dengan mengakses ${SITE_INFO.domain} dan/atau membeli akses Arus Kas Keluarga, Anda menyetujui syarat dan ketentuan berikut.`,
    sections: [
      {
        heading: '1. Sifat Konten Edukatif',
        paragraphs: [
          `Seluruh artikel, tabel contoh, dan kalkulator gratis di ${SITE_INFO.brandName} bersifat informatif serta edukatif semata. Konten ini bukan merupakan nasihat keuangan, pajak, hukum, atau investasi berlisensi.`,
          'Setiap keputusan finansial sepenuhnya menjadi tanggung jawab pribadi Anda. Disarankan berkonsultasi dengan perencana keuangan atau tenaga profesional berlisensi sesuai kebutuhan.',
        ],
      },
      {
        heading: '2. Akses Produk Digital Arus Kas Keluarga',
        paragraphs: [
          'Alat Arus Kas Keluarga adalah layanan digital berbasis web yang terbuka setelah pembayaran sekali bayar terverifikasi pada akun Google yang digunakan saat pemesanan.',
          'Lisensi bersifat personal untuk penggunaan rumah tangga sendiri dan tidak diperkenankan untuk diperjualbelikan ulang atau dibagikan akses loginnya secara komersial.',
        ],
      },
      {
        heading: '3. Harga & Pembayaran',
        paragraphs: [
          'Harga yang berlaku tertera secara transparan dalam Rupiah (IDR) pada halaman Arus Kas sebelum Anda melakukan pembayaran. Perubahan harga di masa mendatang tidak memengaruhi akun yang sudah aktif.',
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
    intro: `${SITE_INFO.brandName} berkomitmen memastikan setiap pembeli alat Arus Kas Keluarga mendapatkan akses yang semestinya secara jujur dan transparan.`,
    sections: [
      {
        heading: '1. Kondisi yang Memenuhi Syarat Refund',
        paragraphs: [
          'Karena Arus Kas Keluarga adalah produk digital dengan aktivasi langsung, pengembalian dana penuh dapat diajukan dalam waktu 7 hari kalender sejak tanggal pembayaran apabila: (a) terjadi pembayaran ganda pada akun yang sama, (b) dana terpotong namun akses gagal diaktifkan dan tidak dapat kami perbaiki dalam 2x24 jam kerja, atau (c) terdapat kendala teknis serius yang membuat alat tidak dapat digunakan sama sekali.',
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
          `Kirimkan email ke ${SITE_INFO.email} dengan subjek "Pengajuan Refund Arus Kas", sertakan alamat email Google yang digunakan, Order ID Midtrans atau bukti bayar, serta penjelasan singkat kendala Anda.`,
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

export function LegalView({ docId, onSelectDoc, onBack }: LegalViewProps) {
  const doc = LEGAL_CONTENT[docId];

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-20 space-y-10">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <button
          type="button"
          onClick={onBack}
          className="inline-flex items-center gap-2 text-sm font-medium text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
        >
          <ArrowLeft className="w-4 h-4" />
          <span>Kembali ke Beranda</span>
        </button>

        <div
          role="tablist"
          aria-label="Dokumen legal"
          className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg"
        >
          {(
            [
              { id: 'privasi', label: 'Privasi' },
              { id: 'syarat', label: 'Syarat & Ketentuan' },
              { id: 'refund', label: 'Kebijakan Refund' },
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
                  ? 'bg-white dark:bg-[#1C2C23] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                  : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>
      </div>

      <article className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-7 sm:p-10 space-y-8">
        <header className="pb-6 border-b border-[#E2E6E3] dark:border-[#1F2D25] space-y-3">
          <p className="font-mono text-xs text-[#0F5132] dark:text-[#34D399]">
            {SITE_INFO.domain} · Diperbarui {doc.updatedAt}
          </p>
          <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
            {doc.title}
          </h1>
          <p className="text-base text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
            {doc.intro}
          </p>
        </header>

        <div className="space-y-7">
          {doc.sections.map((sec) => (
            <section key={sec.heading} className="space-y-2.5">
              <h2 className="font-display text-xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                {sec.heading}
              </h2>
              {sec.paragraphs.map((p, idx) => (
                <p
                  key={idx}
                  className="text-sm sm:text-[15px] text-[#2D3B33] dark:text-[#C5D1CA] leading-relaxed"
                >
                  {p}
                </p>
              ))}
            </section>
          ))}
        </div>

        <footer className="pt-6 border-t border-[#E2E6E3] dark:border-[#1F2D25] flex flex-col sm:flex-row sm:items-center justify-between gap-4 text-sm">
          <div className="space-y-0.5">
            <p className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Kontak Resmi {SITE_INFO.brandName}
            </p>
            <p className="text-xs text-[#4A5850] dark:text-[#94A39B]">
              Pengelola situs · {SITE_INFO.location}
            </p>
          </div>
          <a
            href={`mailto:${SITE_INFO.email}`}
            className="inline-flex items-center gap-2 px-4 py-2 text-xs font-medium bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] border border-[#0F5132]/25 dark:border-[#34D399]/25 rounded-lg hover:bg-[#DCE6DF] dark:hover:bg-[#1A2B21] transition-colors self-start sm:self-auto"
          >
            <Mail className="w-3.5 h-3.5" />
            <span>{SITE_INFO.email}</span>
          </a>
        </footer>
      </article>
    </section>
  );
}
