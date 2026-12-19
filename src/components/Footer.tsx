import { Moon, Sun } from 'lucide-react';
import type { ViewRoute } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';

interface FooterProps {
  isDark: boolean;
  isAdmin: boolean;
  onToggleTheme: () => void;
  onNavigate: (view: ViewRoute) => void;
}

export function Footer({ isDark, isAdmin, onToggleTheme, onNavigate }: FooterProps) {
  return (
    <footer className="border-t border-[#E2E6E3] dark:border-[#1B2820] bg-white dark:bg-[#0C1410] mt-24">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-12 flex flex-col md:flex-row md:items-start justify-between gap-10">
        <div className="space-y-2.5 max-w-sm">
          <p className="font-display text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            {SITE_INFO.brandName}
          </p>
          <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
            Catatan keuangan pribadi dan alat pengelolaan arus kas keluarga di {SITE_INFO.domain}. Konten bersifat edukatif dan bukan nasihat keuangan berlisensi.
          </p>
          <p className="text-xs text-[#5C6B63] dark:text-[#8A9991] pt-1">
            Layanan &amp; Bantuan:{' '}
            <a
              href={`mailto:${SITE_INFO.email}`}
              className="text-[#0F5132] dark:text-[#34D399] hover:underline"
            >
              {SITE_INFO.email}
            </a>
          </p>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start gap-x-10 gap-y-6 text-sm text-[#4A5850] dark:text-[#94A39B]">
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Jelajah
            </span>
            <button
              type="button"
              onClick={() => onNavigate('artikel')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Semua Artikel
            </button>
            <button
              type="button"
              onClick={() => onNavigate('arus-kas')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Arus Kas Keluarga
            </button>
            <button
              type="button"
              onClick={() => onNavigate('arsip')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Arsip
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tentang')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Tentang
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Legal &amp; Kebijakan
            </span>
            <button
              type="button"
              onClick={() => onNavigate('privasi')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Kebijakan Privasi
            </button>
            <button
              type="button"
              onClick={() => onNavigate('syarat')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Syarat &amp; Ketentuan
            </button>
            <button
              type="button"
              onClick={() => onNavigate('refund')}
              className="text-left hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
            >
              Kebijakan Refund
            </button>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={isDark ? 'Aktifkan mode terang' : 'Aktifkan mode gelap'}
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:bg-[#F1F4F2] dark:hover:bg-[#16221B] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-[#E2E6E3]/70 dark:border-[#1B2820]/70">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#5C6B63] dark:text-[#8A9991]">
          <span>© 2026 {SITE_INFO.brandName} ({SITE_INFO.domain}). Hak cipta dilindungi.</span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`mailto:${SITE_INFO.email}`}
              className="hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors"
            >
              {SITE_INFO.email}
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('tulis')}
              className="hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors cursor-pointer"
            >
              {isAdmin ? 'Studio Penulis' : 'Akses Penulis'}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
