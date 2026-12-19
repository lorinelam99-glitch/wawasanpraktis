import { useState } from 'react';
import { Menu, X } from 'lucide-react';
import type { ViewRoute } from '../types/blog';
import { SITE_INFO } from '../data/seedPosts';

interface HeaderProps {
  currentView: ViewRoute;
  isAdmin: boolean;
  onNavigate: (view: ViewRoute) => void;
}

const NAV_ITEMS: { id: ViewRoute; label: string }[] = [
  { id: 'beranda', label: 'Beranda' },
  { id: 'artikel', label: 'Artikel' },
  { id: 'kategori', label: 'Topik' },
  { id: 'arus-kas', label: 'Arus Kas' },
  { id: 'arsip', label: 'Arsip' },
  { id: 'tentang', label: 'Tentang' },
];

export function Header({ currentView, isAdmin, onNavigate }: HeaderProps) {
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleSelect = (view: ViewRoute) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  return (
    <header className="sticky top-0 z-40 bg-[#F8F9F8]/95 dark:bg-[#090F0C]/95 backdrop-blur-md border-b border-[#E2E6E3] dark:border-[#1B2820]">
      <div className="max-w-6xl mx-auto px-5 sm:px-8 h-16 flex items-center justify-between gap-8">
        {/* Zone 1: Single-element brand wordmark */}
        <a
          href="#beranda"
          onClick={(e) => {
            e.preventDefault();
            handleSelect('beranda');
          }}
          className="font-display text-xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] whitespace-nowrap shrink-0 focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5132] rounded"
        >
          {SITE_INFO.brandName}
        </a>

        {/* Zone 2: 5 concise single-line navigation links */}
        <nav aria-label="Navigasi utama" className="hidden md:flex items-center gap-7">
          {NAV_ITEMS.map((item) => {
            const active =
              currentView === item.id ||
              (currentView === 'baca' && item.id === 'artikel');
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                aria-current={active ? 'page' : undefined}
                className={`text-sm font-medium whitespace-nowrap shrink-0 transition-colors pb-0.5 border-b focus-visible:outline-2 focus-visible:outline-offset-4 focus-visible:outline-[#0F5132] ${
                  active
                    ? 'text-[#0F1A14] dark:text-[#F1F5F2] border-[#0F5132] dark:border-[#34D399]'
                    : 'text-[#4A5850] dark:text-[#94A39B] border-transparent hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: Admin-only Tulis action + mobile menu button */}
        <div className="flex items-center gap-3 shrink-0">
          {isAdmin && (
            <button
              type="button"
              onClick={() => handleSelect('tulis')}
              className={`px-4 py-2 text-sm font-medium rounded-lg whitespace-nowrap shrink-0 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0F5132] ${
                currentView === 'tulis'
                  ? 'bg-[#0B3F26] text-white dark:bg-[#10B981] dark:text-[#052E1C]'
                  : 'bg-[#0F5132] hover:bg-[#0B3F26] text-white dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C]'
              }`}
            >
              Tulis
            </button>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label={mobileOpen ? 'Tutup menu navigasi' : 'Buka menu navigasi'}
            aria-expanded={mobileOpen}
            className="md:hidden p-2 rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] hover:bg-[#E2E6E3]/60 dark:hover:bg-[#1B2820] transition-colors cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {mobileOpen && (
        <nav
          aria-label="Navigasi seluler"
          className="md:hidden border-t border-[#E2E6E3] dark:border-[#1B2820] bg-[#F8F9F8] dark:bg-[#090F0C] px-5 py-4 space-y-1"
        >
          {NAV_ITEMS.map((item) => {
            const active = currentView === item.id;
            return (
              <a
                key={item.id}
                href={`#${item.id}`}
                onClick={(e) => {
                  e.preventDefault();
                  handleSelect(item.id);
                }}
                className={`block py-2.5 px-3 rounded-lg text-sm font-medium transition-colors ${
                  active
                    ? 'bg-[#E9EFEA] dark:bg-[#121D17] text-[#0F5132] dark:text-[#34D399]'
                    : 'text-[#2D3B33] dark:text-[#C5D1CA] hover:bg-[#E9EFEA]/60 dark:hover:bg-[#121D17]'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>
      )}
    </header>
  );
}
