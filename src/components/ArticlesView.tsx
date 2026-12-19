import { Bookmark, PenLine, Search, X } from 'lucide-react';
import {
  BLOG_CATEGORIES,
  type BlogCategory,
  type BlogPost,
  type SortOption,
} from '../types/blog';
import { filterAndSortPosts } from '../utils/blogLogic';
import { PostCard } from './PostCard';

interface ArticlesViewProps {
  posts: BlogPost[];
  isAdmin: boolean;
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
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-3">
          Daftar Artikel Keuangan
        </h1>
        <p className="text-base text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
          Cari tulisan berdasarkan kata kunci, saring menurut topik finansial, atau buka artikel yang sudah Anda simpan.
        </p>
      </div>

      {/* Search & Filter Toolbar */}
      <div className="space-y-4 pb-8 mb-10 border-b border-[#E2E6E3] dark:border-[#1B2820]">
        <div className="flex flex-col md:flex-row gap-3 md:items-center justify-between">
          <div className="relative flex-1 max-w-md">
            <label htmlFor="search-articles" className="sr-only">
              Cari artikel
            </label>
            <Search
              className="w-4 h-4 text-[#5C6B63] absolute left-3.5 top-1/2 -translate-y-1/2 pointer-events-none"
              aria-hidden="true"
            />
            <input
              id="search-articles"
              type="search"
              value={searchQuery}
              onChange={(e) => onSearchChange(e.target.value)}
              placeholder="Cari judul, topik, atau kata kunci..."
              className="w-full pl-10 pr-10 py-2.5 text-sm bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
            />
            {searchQuery && (
              <button
                type="button"
                onClick={() => onSearchChange('')}
                aria-label="Hapus kata kunci pencarian"
                className="p-1 text-[#5C6B63] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] absolute right-2.5 top-1/2 -translate-y-1/2 cursor-pointer"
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
              className={`inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium rounded-lg border transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                onlyBookmarked
                  ? 'bg-[#0F5132] text-white border-[#0F5132] dark:bg-[#10B981] dark:text-[#052E1C] dark:border-[#10B981]'
                  : 'bg-white dark:bg-[#101914] text-[#2D3B33] dark:text-[#C5D1CA] border-[#E2E6E3] dark:border-[#1F2D25] hover:border-[#B8C4BC] dark:hover:border-[#2F4438]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={onlyBookmarked ? 'currentColor' : 'none'} />
              <span>Tersimpan ({bookmarkedIds.length})</span>
            </button>

            <div className="flex items-center gap-2">
              <label htmlFor="sort-articles" className="text-xs text-[#4A5850] dark:text-[#94A39B]">
                Urutkan
              </label>
              <select
                id="sort-articles"
                value={sortBy}
                onChange={(e) => onSortChange(e.target.value as SortOption)}
                className="px-3 py-2 text-xs font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132]"
              >
                <option value="terbaru">Terbaru</option>
                <option value="terlama">Terlama</option>
                <option value="terpopuler">Terpopuler</option>
              </select>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-4">
          <div
            role="group"
            aria-label="Filter topik"
            className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#131F18] rounded-lg"
          >
            {(['Semua', ...BLOG_CATEGORIES] as const).map((cat) => {
              const active = selectedCategory === cat;
              return (
                <button
                  key={cat}
                  type="button"
                  onClick={() => onCategoryChange(cat)}
                  aria-pressed={active}
                  className={`px-3.5 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    active
                      ? 'bg-white dark:bg-[#1F2E26] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                      : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
                  }`}
                >
                  {cat}
                </button>
              );
            })}
          </div>

          <p className="text-xs text-[#4A5850] dark:text-[#94A39B] font-mono tabular-nums">
            Menampilkan {results.length} artikel
          </p>
        </div>
      </div>

      {/* Results Grid or Empty State */}
      {results.length === 0 ? (
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-12 text-center space-y-4">
          <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
            {hasPublishedAny ? 'Belum ada artikel yang cocok' : 'Belum ada artikel yang terbit'}
          </h2>
          <p className="text-sm text-[#4A5850] dark:text-[#94A39B] max-w-md mx-auto">
            {hasPublishedAny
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
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:text-[#052E1C] rounded-lg transition-colors cursor-pointer"
            >
              Atur Ulang Filter
            </button>
          ) : isAdmin ? (
            <button
              type="button"
              onClick={onWriteNew}
              className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:text-[#052E1C] rounded-lg transition-colors cursor-pointer"
            >
              <PenLine className="w-4 h-4" />
              <span>Tulis Artikel Baru</span>
            </button>
          ) : null}
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
          {results.map((post) => (
            <PostCard
              key={post.id}
              post={post}
              onOpen={onOpenPost}
              isBookmarked={bookmarkedIds.includes(post.id)}
              onToggleBookmark={onToggleBookmark}
            />
          ))}
        </div>
      )}
    </section>
  );
}
