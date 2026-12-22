import { Moon, Sun } from 'lucide-react';
import type { ViewRoute } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';
import type { SiteLang } from '../utils/i18n';

interface FooterProps {
  isDark: boolean;
  isAdmin: boolean;
  flushTop?: boolean;
  lang?: SiteLang;
  onToggleTheme: () => void;
  onNavigate: (view: ViewRoute) => void;
}

export function Footer({
  isDark,
  isAdmin,
  flushTop = false,
  lang = 'id',
  onToggleTheme,
  onNavigate,
}: FooterProps) {
  const isEn = lang === 'en';
  return (
    <footer className={`bg-[#F2F6F9] dark:bg-[#091420] print:hidden ${flushTop ? 'mt-0' : 'mt-24 border-t border-[#D5DFE8] dark:border-[#1A2D40]'}`}>
      <div className="max-w-6xl mx-auto px-5 sm:px-8 py-14 flex flex-col md:flex-row md:items-start justify-between gap-10">
        <div className="space-y-4 max-w-sm">
          <div className="flex items-center gap-3.5">
            <button
              type="button"
              onClick={() => onNavigate('beranda')}
              className="w-16 h-16 rounded-sm overflow-hidden bg-transparent dark:bg-[#EFF4F8] dark:rounded-[4px] border border-[#D5DFE8]/80 dark:border-[#233C54] shrink-0 cursor-pointer hover:opacity-90 transition-opacity"
              aria-label={
                isEn
                  ? `Back to ${SITE_INFO.brandName} home`
                  : `Kembali ke beranda ${SITE_INFO.brandName}`
              }
            >
              <picture className="block w-full h-full">
                <source srcSet="/assets/logo-128.webp" type="image/webp" />
                <img
                  src="/assets/logo-128.jpg"
                  alt="Logo Wawasan Praktis"
                  width={64}
                  height={64}
                  loading="lazy"
                  decoding="async"
                  className="w-full h-full object-cover mix-blend-multiply dark:mix-blend-normal"
                />
              </picture>
            </button>
            <div className="min-w-0">
              <p className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                {SITE_INFO.brandName}
              </p>
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] tracking-wide">
                {isEn ? 'Clear Insight · Practical Steps' : 'Wawasan Jelas · Langkah Nyata'}
              </p>
            </div>
          </div>
          <p className="text-[13.5px] text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
            {isEn
              ? `Personal finance notes and the Finance Book tool on ${SITE_INFO.domain}. Content is educational and not licensed financial advice.`
              : `Catatan keuangan pribadi dan alat Buku Keuangan di ${SITE_INFO.domain}. Konten bersifat edukatif dan bukan nasihat keuangan berlisensi.`}
          </p>
          <div className="space-y-1.5 pt-1 text-xs text-[#475D70] dark:text-[#96AFC4]">
            <p>
              {isEn ? 'Support & Contact: ' : 'Layanan & Bantuan: '}
              <a
                href={`mailto:${SITE_INFO.email}`}
                className="text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline"
              >
                {SITE_INFO.email}
              </a>
            </p>
            <p>
              <a
                href={SITE_INFO.instagramUrl}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline"
              >
                <svg
                  className="w-3.5 h-3.5 shrink-0"
                  viewBox="0 0 24 24"
                  fill="none"
                  stroke="currentColor"
                  strokeWidth="2"
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  aria-hidden="true"
                >
                  <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                  <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                  <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
                </svg>
                <span>Instagram {SITE_INFO.instagramHandle}</span>
              </a>
            </p>
          </div>
        </div>

        <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-start gap-x-10 gap-y-6 text-sm text-[#4A6073] dark:text-[#8DA3B6]">
          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Explore' : 'Jelajah'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('artikel')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'All Articles' : 'Semua Artikel'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('arus-kas')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'Finance Book' : 'Buku Keuangan'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('arsip')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'Archive' : 'Arsip'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('tentang')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'About' : 'Tentang'}
            </button>
          </div>

          <div className="flex flex-col gap-2.5">
            <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Legal & Policies' : 'Legal & Kebijakan'}
            </span>
            <button
              type="button"
              onClick={() => onNavigate('privasi')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'Privacy Policy' : 'Kebijakan Privasi'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('syarat')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'Terms & Conditions' : 'Syarat & Ketentuan'}
            </button>
            <button
              type="button"
              onClick={() => onNavigate('refund')}
              className="text-left hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
            >
              {isEn ? 'Refund Policy' : 'Kebijakan Refund'}
            </button>
          </div>

          <div className="col-span-2 sm:col-span-1">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={
                isEn
                  ? isDark
                    ? 'Enable light mode'
                    : 'Enable dark mode'
                  : isDark
                    ? 'Aktifkan mode terang'
                    : 'Aktifkan mode gelap'
              }
              className="inline-flex items-center gap-2 px-3 py-1.5 rounded-lg border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#F0F5F9] dark:hover:bg-[#162B40] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {isDark ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              <span>{isEn ? (isDark ? 'Light Mode' : 'Dark Mode') : isDark ? 'Mode Terang' : 'Mode Gelap'}</span>
            </button>
          </div>
        </div>
      </div>

      <div className="border-t border-[#DCE5EC]/70 dark:border-[#1B2F42]/70">
        <div className="max-w-6xl mx-auto px-5 sm:px-8 py-5 flex flex-col sm:flex-row sm:items-center justify-between gap-2 text-xs text-[#475D70] dark:text-[#96AFC4]">
          <span>
            {isEn
              ? `© 2026 ${SITE_INFO.brandName} (${SITE_INFO.domain}). All rights reserved.`
              : `© 2026 ${SITE_INFO.brandName} (${SITE_INFO.domain}). Hak cipta dilindungi.`}
          </span>
          <div className="flex flex-wrap items-center gap-4">
            <a
              href={`mailto:${SITE_INFO.email}`}
              className="hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors"
            >
              {SITE_INFO.email}
            </a>
            <span aria-hidden="true">·</span>
            <a
              href={SITE_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1 hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors"
            >
              <svg
                className="w-3.5 h-3.5 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>{SITE_INFO.instagramHandle}</span>
            </a>
            <span aria-hidden="true">·</span>
            <button
              type="button"
              onClick={() => onNavigate('tulis')}
              className="hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
            >
              {isEn
                ? isAdmin
                  ? 'Author Studio'
                  : 'Author Access'
                : isAdmin
                  ? 'Studio Penulis'
                  : 'Akses Penulis'}
            </button>
          </div>
        </div>
      </div>
    </footer>
  );
}
