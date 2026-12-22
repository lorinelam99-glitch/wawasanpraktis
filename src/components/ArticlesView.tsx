import { Bookmark, PenLine, Search, X } from 'lucide-react';
import {
  BLOG_CATEGORIES,
  type BlogCategory,
  type BlogPost,
  type SortOption,
} from '../types/blog';
import { filterAndSortPosts } from '../utils/blogLogic';
import { getCategoryDisplayLabel } from '../data/seedPosts';
import { formatCategoryByLang, type SiteLang } from '../utils/i18n';
import { PostCard } from './PostCard';
import { AdSenseSlot } from './AdSenseSlot';

interface ArticlesViewProps {
  posts: BlogPost[];
  isAdmin: boolean;
  lang?: SiteLang;
  searchQuery: string;
  selectedCategory: BlogCategory | 'Semua';
  sortBy: SortOption;
  onlyBookmarked: boolean;
  bookmarkedIds: string[];
  onSearchChange: (q: string) => void;
  onCategoryChange: (cat: BlogCategory | 'Semua') => void;
  onSortChange: (sort: SortOption) => void;
  onToggleOnlyBookmarked: () => void;
  onResetFilters: () => void;
  onOpenPost: (post: BlogPost) => void;
  onToggleBookmark: (post: BlogPost) => void;
  onWriteNew: () => void;
}

export function ArticlesView({
  posts,
  isAdmin,
  lang = 'id',
  searchQuery,
  selectedCategory,
  sortBy,
  onlyBookmarked,
  bookmarkedIds,
  onSearchChange,
  onCategoryChange,
  onSortChange,
  onToggleOnlyBookmarked,
  onResetFilters,
  onOpenPost,
  onToggleBookmark,
  onWriteNew,
}: ArticlesViewProps) {
  const isEn = lang === 'en';
  const results = filterAndSortPosts(posts, {
    query: searchQuery,
    category: selectedCategory,
    sort: sortBy,
    includeDrafts: false,
    bookmarkedIds,
    onlyBookmarked,
  });

  const hasPublishedAny = posts.some((p) => p.status === 'published');
  const hasActiveFilter =
    searchQuery.trim() !== '' || selectedCategory !== 'Semua' || onlyBookmarked;

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="max-w-2xl mb-10">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA] mb-3">
          {isEn ? 'All Finance Articles' : 'Daftar Artikel Keuangan'}
        </h1>
        <p className="text-base text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
          {isEn
            ? 'Search articles by keyword, filter by financial topic, or revisit stories you have saved.'
            : 'Cari tulisan berdasarkan kata kunci, saring menurut topik finansial, atau buka artikel yang sudah Anda simpan.'}
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-4 pb-8 mb-10 border-b border-[#DCE5EC] dark:border-[#1B2F42]">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="search-articles" className="sr-only">
              {isEn ? 'Search articles' : 'Cari artikel'}
            </label>
            <Search
              className="w-4 h-4 text-[#5E7385] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="search-articles"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder={
                isEn
                  ? 'Search title, topic, or keyword...'
                  : 'Cari judul, topik, atau kata kunci...'
              }
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label={isEn ? 'Clear search query' : 'Hapus kata kunci pencarian'}
                className="p-1 text-[#5E7385] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            )}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={onToggleOnlyBookmarked}
              aria-pressed={onlyBookmarked}
              className={`btn-press inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border whitespace-nowrap shrink-0 cursor-pointer ${
                onlyBookmarked
                  ? 'bg-[#0B4F7A] text-white border-[#0B4F7A] dark:bg-[#14B8A6] dark:text-[#04252C] dark:border-[#14B8A6]'
                  : 'bg-white dark:bg-[#0F1E2E] text-[#263B4F] dark:text-[#C4D4E2] border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#B8CBD9] dark:hover:border-[#2A475E]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={onlyBookmarked ? 'currentColor' : 'none'} />
              <span>{isEn ? `Saved (${bookmarkedIds.length})` : `Tersimpan (${bookmarkedIds.length})`}</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-articles" className="text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Sort' : 'Urutkan'}
              </label>
              <select
                id="sort-articles"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A]"
              >
                <option value="terbaru">{isEn ? 'Newest' : 'Terbaru'}</option>
                <option value="terlama">{isEn ? 'Oldest' : 'Terlama'}</option>
                <option value="terpopuler">{isEn ? 'Popular' : 'Terpopuler'}</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="group"
            aria-label={isEn ? 'Filter by topic' : 'Filter topik'}
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#132638] rounded-lg"
          >
            {(['Semua', ...BLOG_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  aria-pressed={active}
                  className={`btn-press px-3.5 py-1.5 text-xs font-medium rounded-md whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1F354C] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                      : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                  }`}
                >
                  {cat === 'Semua'
                    ? isEn
                      ? 'All'
                      : 'Semua'
                    : formatCategoryByLang(cat, lang, getCategoryDisplayLabel(cat))}
                </button>
              );
            })}
          </div>

          <div className="flex flex-wrap items-center gap-3">
            {searchQuery.trim() && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                className="inline-flex items-center gap-1.5 px-2.5 py-1 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#132638] border border-[#0B4F7A]/20 dark:border-[#2DD4BF]/25 rounded-md hover:opacity-85 transition-opacity cursor-pointer"
                title={isEn ? 'Clear keyword filter' : 'Hapus filter kata kunci / label'}
              >
                <span>
                  {isEn ? 'Topic/Keyword: ' : 'Topik/Kata: '}&ldquo;{searchQuery.trim()}&rdquo;
                </span>
                <X className="w-3 h-3" />
              </button>
            )}
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] font-mono tabular-nums">
              {isEn
                ? `Showing ${results.length} ${results.length === 1 ? 'article' : 'articles'}`
                : `Menampilkan ${results.length} artikel`}
            </p>
          </div>
        </div>
      </div>

      {/* Results Grid or Empty State */}
      {results.length === 0 ? (
        <div className="border-y border-[#D5DFE8] dark:border-[#1A2D40] py-14 text-center space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn
              ? hasPublishedAny
                ? 'No matching articles found'
                : 'No articles published yet'
              : hasPublishedAny
                ? 'Belum ada artikel yang cocok'
                : 'Belum ada artikel yang terbit'}
          </h2>
          <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] max-w-md mx-auto">
            {isEn
              ? hasPublishedAny
                ? onlyBookmarked
                  ? 'You have no saved articles matching the current filter.'
                  : 'Try another keyword or reset to show all topics.'
                : isAdmin
                  ? 'Use Author Studio to write and publish your first personal finance article.'
                  : 'Check back soon for new practical finance notes on wawasanpraktis.com.'
              : hasPublishedAny
                ? onlyBookmarked
                  ? 'Anda belum menyimpan artikel apa pun yang sesuai filter saat ini.'
                  : 'Coba kata kunci lain atau tampilkan kembali semua topik.'
                : isAdmin
                  ? 'Gunakan Studio Penulis untuk menulis dan menerbitkan artikel keuangan pertama Anda.'
                  : 'Kembali lagi segera untuk membaca catatan dan panduan keuangan terbaru di wawasanpraktis.com.'}
          </p>
          {hasPublishedAny && hasActiveFilter ? (
            <button
              type="button"
              onClick={onResetFilters}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:text-[#04252C] rounded-md transition-colors cursor-pointer"
            >
              {isEn ? 'Reset Filters' : 'Atur Ulang Filter'}
            </button>
          ) : isAdmin ? (
            <button
              type="button"
              onClick={onWriteNew}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:text-[#04252C] rounded-md transition-colors cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              <span>{isEn ? 'Write New Article' : 'Tulis Artikel Baru'}</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
          {results.map((post, idx) => (
            <PostCard
              key={post.id}
              post={post}
              index={idx}
              lang={lang}
              onOpen={onOpenPost}
              isBookmarked={bookmarkedIds.includes(post.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}

      {results.length > 0 && (
        <AdSenseSlot lang={lang} isAdmin={isAdmin} placement="articles" />
      )}
    </section>
  );
}
