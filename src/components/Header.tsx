import { useState } from 'react';
import { Bookmark, Globe, Menu, Moon, Sun, X } from 'lucide-react';
import type { ViewRoute } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';
import { NAV_LABELS, type SiteLang } from '../utils/i18n';
import { getViewPath } from '../utils/seo';

interface HeaderProps {
  currentView: ViewRoute;
  isAdmin: boolean;
  isDark: boolean;
  lang: SiteLang;
  bookmarkedCount: number;
  bookmarksActive: boolean;
  onToggleTheme: () => void;
  onToggleLang: () => void;
  onOpenBookmarks: () => void;
  onNavigate: (view: ViewRoute) => void;
}

const NAV_IDS: ViewRoute[] = [
  'beranda',
  'artikel',
  'kategori',
  'arus-kas',
  'arsip',
  'tentang',
];

export function Header({
  currentView,
  isAdmin,
  isDark,
  lang,
  bookmarkedCount,
  bookmarksActive,
  onToggleTheme,
  onToggleLang,
  onOpenBookmarks,
  onNavigate,
}: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const labels = NAV_LABELS[lang];

  const handleSelect = (view: ViewRoute) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  const handleSelectBookmarks = () => {
    setMobileOpen(false);
    onOpenBookmarks();
  };

  const bookmarkAriaLabel =
    lang === 'en'
      ? `Saved reading list (${bookmarkedCount})`
      : `Daftar bacaan tersimpan (${bookmarkedCount})`;

  return (
    <header className="sticky top-0 z-40 bg-[#F7FAFC] dark:bg-[#07111B] border-b border-[#D5DFE8] dark:border-[#1A2D40] print:hidden">
      <div className="max-w-6xl mx-auto px-4 sm:px-8 h-16 flex items-center justify-between gap-2 sm:gap-4 md:gap-8">
        {/* Zone 1: Brand mark + wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleSelect('beranda');
          }}
          className="inline-flex items-center gap-2 sm:gap-2.5 whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B4F7A] rounded-sm"
        >
          <span className="relative w-9 sm:w-10 h-6 overflow-hidden bg-transparent dark:bg-[#EFF4F8] dark:rounded-[3px] shrink-0">
            <picture className="block w-full h-full">
              <source srcSet="/assets/logo-128.webp" type="image/webp" />
              <img
                src="/assets/logo-128.jpg"
                alt="Logo Wawasan Praktis"
                width={40}
                height={24}
                decoding="sync"
                fetchPriority="high"
                className="w-full h-full object-cover scale-[1.95] translate-y-[21%] -translate-x-[2.5%] mix-blend-multiply dark:mix-blend-normal select-none pointer-events-none"
              />
            </picture>
          </span>
          <span className="font-display text-[1.06rem] sm:text-[1.22rem] font-semibold tracking-[-0.025em] text-[#0B1B2B] dark:text-[#F0F6FA]">
            {SITE_INFO.brandName}
          </span>
        </a>

        {/* Zone 2: Clean single-line editorial navigation links */}
        <nav aria-label={lang === 'en' ? 'Main navigation' : 'Navigasi utama'} className="hidden md:flex items-center gap-7">
          {NAV_IDS.map((id) => {
            const active =
              (currentView === id && !(id === 'artikel' && bookmarksActive)) ||
              (currentView === 'baca' && id === 'artikel');
            return (
              <a
                key={id}
                href={getViewPath(id)}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`nav-link-motion text-[13.5px] font-medium whitespace-nowrap shrink-0 transition-colors duration-200 pb-1.5 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0B4F7A] ${
                  active
                    ? 'text-[#0B1B2B] dark:text-[#F0F6FA]'
                    : 'text-[#4A6073] dark:text-[#93A8BA] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                }`}
              >
                {labels[id]}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Saved reading list + Language toggle + Theme toggle + Admin-only Tulis action + mobile menu button */}
        <div className="flex items-center gap-0.5 sm:gap-2 shrink-0">
          <button
            type="button"
            onClick={handleSelectBookmarks}
            aria-label={bookmarkAriaLabel}
            aria-pressed={bookmarksActive}
            title={bookmarkAriaLabel}
            className={`btn-press relative inline-flex items-center gap-1 p-1.5 sm:p-2 rounded-md transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4F7A] ${
              bookmarksActive
                ? 'bg-[#E4ECF2] dark:bg-[#1B2F42] text-[#0B4F7A] dark:text-[#2DD4BF]'
                : 'text-[#4A6073] dark:text-[#93A8BA] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] hover:bg-[#E4ECF2] dark:hover:bg-[#1B2F42]'
            }`}
          >
            <Bookmark
              className="w-[18px] h-[18px] shrink-0"
              fill={bookmarksActive || bookmarkedCount > 0 ? 'currentColor' : 'none'}
              aria-hidden="true"
            />
            {bookmarkedCount > 0 && (
              <span className="font-mono text-[11px] font-semibold tabular-nums text-[#0B4F7A] dark:text-[#2DD4BF]">
                {bookmarkedCount}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={onToggleLang}
            aria-label={lang === 'en' ? 'Switch language to Bahasa Indonesia' : 'Terjemahkan ke Bahasa Inggris'}
            title={lang === 'en' ? 'Bahasa Indonesia' : 'English'}
            className="btn-press inline-flex items-center gap-1 sm:gap-1.5 px-1.5 sm:px-2.5 py-1.5 rounded-md text-xs font-semibold text-[#4A6073] dark:text-[#93A8BA] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] hover:bg-[#E4ECF2] dark:hover:bg-[#1B2F42] transition-colors cursor-pointer whitespace-nowrap focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4F7A]"
          >
            <Globe className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span className="font-mono tracking-wide">{lang === 'en' ? 'EN' : 'ID'}</span>
          </button>

          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={
              lang === 'en'
                ? isDark
                  ? 'Enable light mode'
                  : 'Enable dark mode'
                : isDark
                  ? 'Aktifkan mode terang'
                  : 'Aktifkan mode gelap'
            }
            title={lang === 'en' ? (isDark ? 'Light Mode' : 'Dark Mode') : isDark ? 'Mode Terang' : 'Mode Gelap'}
            className="btn-press p-1.5 sm:p-2 rounded-md text-[#4A6073] dark:text-[#93A8BA] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] hover:bg-[#E4ECF2] dark:hover:bg-[#1B2F42] transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4F7A]"
          >
            {isDark ? <Sun className="w-[18px] h-[18px]" /> : <Moon className="w-[18px] h-[18px]" />}
          </button>

          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelect('tulis')}
              className={`btn-press px-2.5 sm:px-4 py-1.5 text-[12px] sm:text-[13px] font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4F7A] ${
                currentView === 'tulis'
                  ? 'bg-[#083A5B] text-white dark:bg-[#14B8A6] dark:text-[#04252C]'
                  : 'bg-[#0B4F7A] hover:bg-[#083A5B] text-white dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C]'
              }`}
            >
              {labels.tulis}
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={
              lang === 'en'
                ? mobileOpen
                  ? 'Close navigation menu'
                  : 'Open navigation menu'
                : mobileOpen
                  ? 'Tutup menu navigasi'
                  : 'Buka menu navigasi'
            }
            aria-expanded={mobileOpen}
            className="md:hidden p-1.5 sm:p-2 rounded-md text-[#0B1B2B] dark:text-[#F0F6FA] hover:bg-[#E4ECF2] dark:hover:bg-[#1B2F42] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label={lang === 'en' ? 'Mobile navigation' : 'Navigasi seluler'}
          className="mobile-menu-enter md:hidden border-t border-[#DCE5EC] dark:border-[#1B2F42] bg-[#F7FAFC] dark:bg-[#07111B] px-5 py-4 space-y-1"
        >
          {NAV_IDS.map((id) => {
            const active = currentView === id && !(id === 'artikel' && bookmarksActive);
            return (
              <a
                key={id}
                href={getViewPath(id)}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(id);
                }}
                className={`block py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#E8F0F6] dark:bg-[#112233] text-[#0B4F7A] dark:text-[#2DD4BF]'
                    : 'text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#E8F0F6]/60 dark:hover:bg-[#112233]'
                }`}
              >
                {labels[id]}
              </a>
            );
          })}
          <button
            type="button"
            onClick={handleSelectBookmarks}
            className={`w-full flex items-center justify-between py-2.5 px-3 rounded-lg text-sm font-medium transition-colors cursor-pointer ${
              bookmarksActive
                ? 'bg-[#E8F0F6] dark:bg-[#112233] text-[#0B4F7A] dark:text-[#2DD4BF]'
                : 'text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#E8F0F6]/60 dark:hover:bg-[#112233]'
            }`}
          >
            <span className="inline-flex items-center gap-2">
              <Bookmark className="w-4 h-4" aria-hidden="true" />
              <span>{lang === 'en' ? 'Saved Reading List' : 'Daftar Bacaan Tersimpan'}</span>
            </span>
            {bookmarkedCount > 0 && (
              <span className="font-mono text-xs tabular-nums">{bookmarkedCount}</span>
            )}
          </button>
        </nav>
      )}
    </header>
  );
}
