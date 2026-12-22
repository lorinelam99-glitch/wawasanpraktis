import { ArrowRight, Bookmark, PenLine, X } from 'lucide-react';
import type { CSSProperties } from 'react';
import type { User } from 'firebase/auth';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost, type ViewRoute } from '../types/blog';
import { formatDateId } from '../utils/blogLogic';
import { PostCard } from './PostCard';
import { SafeImage } from './SafeImage';
import { NewsletterForm } from './NewsletterForm';
import { CATEGORY_INFO, SITE_INFO, getCategoryDisplayLabel } from '../data/seedPosts';
import {
  AUTHOR_PROFILE_EN,
  CATEGORY_INFO_EN,
  formatCategoryByLang,
  formatDateEn,
  type SiteLang,
} from '../utils/i18n';

interface HomeViewProps {
  posts: BlogPost[];
  bookmarkedIds: string[];
  isAdmin: boolean;
  lang?: SiteLang;
  onOpenPost: (post: BlogPost) => void;
  onToggleBookmark: (post: BlogPost) => void;
  onOpenBookmarks: () => void;
  onNavigate: (view: ViewRoute) => void;
  onSelectCategory: (category: BlogCategory) => void;
  user: User | null;
}

export function HomeView({
  posts,
  bookmarkedIds,
  isAdmin,
  lang = 'id',
  onOpenPost,
  onToggleBookmark,
  onOpenBookmarks,
  onNavigate,
  onSelectCategory,
  user,
}: HomeViewProps) {
  const isEn = lang === 'en';

  const published = posts.filter((p) => p.status === 'published');
  const heroPost = published.find((p) => p.featured) || published[0] || null;
  const listPosts = heroPost ? published.filter((p) => p.id !== heroPost.id) : [];
  const savedPosts = published.filter((p) => bookmarkedIds.includes(p.id));

  return (
    <div>
      {/* Editorial Front-Page Lead */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-8 sm:pt-12">
        <div className="flex flex-wrap items-center justify-between gap-2 pb-3 mb-9 border-b border-[#D5DFE8] dark:border-[#1A2D40] text-xs text-[#4A6073] dark:text-[#8FA5B8]">
          <span>{isEn ? AUTHOR_PROFILE_EN.tagline : SITE_INFO.tagline}</span>
          <span className="font-mono tabular-nums">{SITE_INFO.domain}</span>
        </div>

        {heroPost ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div
              style={{ '--stagger-index': 0 } as CSSProperties}
              className="hero-stagger min-w-0 lg:col-span-6 flex flex-col justify-center lg:py-4"
            >
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6073] dark:text-[#8FA5B8] mb-5">
                <button
                  type="button"
                  onClick={() => onSelectCategory(heroPost.category)}
                  className="font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {formatCategoryByLang(
                    heroPost.category,
                    lang,
                    getCategoryDisplayLabel(heroPost.category)
                  )}
                </button>
                <span aria-hidden="true">·</span>
                <time dateTime={heroPost.publishedAt} className="font-mono tabular-nums">
                  {isEn
                    ? formatDateEn(heroPost.publishedAt, 'long')
                    : formatDateId(heroPost.publishedAt, 'long')}
                </time>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">
                  {heroPost.readMinutes} {isEn ? 'min read' : 'mnt baca'}
                </span>
              </div>

              <h1 className="font-display text-[clamp(2.25rem,3.8vw,3.35rem)] font-semibold leading-[1.09] tracking-[-0.028em] text-[#0B1B2B] dark:text-[#F0F6FA] mb-5 max-w-xl">
                {heroPost.title}
              </h1>

              <p className="text-[16px] sm:text-[17px] text-[#41576A] dark:text-[#9CB1C4] leading-[1.68] mb-6 max-w-lg">
                {heroPost.excerpt}
              </p>

              <p className="text-xs text-[#475D70] dark:text-[#96AFC4] mb-8">
                {isEn ? 'By ' : 'Oleh '}
                <span className="font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {heroPost.authorName}
                </span>
              </p>

              <div className="flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => onOpenPost(heroPost)}
                  className="group/cta btn-press inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-md whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>{isEn ? 'Read Article' : 'Baca Artikel'}</span>
                  <ArrowRight className="w-4 h-4 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/cta:translate-x-1" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('arus-kas')}
                  className="editorial-underline text-sm font-medium text-[#0B1B2B] dark:text-[#DCE6F0] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isEn ? 'Finance Book' : 'Buku Keuangan'}
                </button>
              </div>
            </div>

            <div
              style={{ '--stagger-index': 1 } as CSSProperties}
              className="hero-stagger min-w-0 lg:col-span-6"
            >
              <figure className="group">
                <button
                  type="button"
                  onClick={() => onOpenPost(heroPost)}
                  className="block w-full aspect-[4/3] rounded-[4px] overflow-hidden cursor-pointer bg-[#E8EEF3] dark:bg-[#0D1C2B] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] transition-[box-shadow,border-color] duration-500 group-hover:shadow-[0_18px_38px_-20px_rgba(11,27,43,0.42)] dark:group-hover:shadow-[0_18px_38px_-20px_rgba(0,0,0,0.7)]"
                  aria-label={
                    isEn
                      ? `Open featured article: ${heroPost.title}`
                      : `Buka artikel utama: ${heroPost.title}`
                  }
                >
                  <SafeImage
                    src={heroPost.coverImage || SITE_INFO.heroImage}
                    alt={heroPost.title}
                    fallbackLabel={heroPost.title}
                    priority
                    width={880}
                    height={660}
                    className="w-full h-full object-cover editorial-media-zoom"
                  />
                </button>
                <figcaption className="flex items-center justify-between gap-4 pt-2.5 text-[11.5px] text-[#475D70] dark:text-[#96AFC4] transition-colors duration-300 group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF]">
                  <span className="italic font-editorial">
                    {isEn ? 'Featured article · ' : 'Artikel pilihan · '}
                    {formatCategoryByLang(
                      heroPost.category,
                      lang,
                      getCategoryDisplayLabel(heroPost.category)
                    )}
                  </span>
                  <span className="font-mono tabular-nums">01</span>
                </figcaption>
              </figure>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-start">
            <div className="min-w-0 lg:col-span-6 flex flex-col justify-center lg:py-4">
              <h1 className="font-display text-[clamp(2.25rem,3.8vw,3.35rem)] font-semibold leading-[1.09] tracking-[-0.028em] text-[#0B1B2B] dark:text-[#F0F6FA] mb-5 max-w-xl">
                {isEn
                  ? 'Practical Notes for Managing Money Calmly'
                  : 'Catatan Praktis untuk Mengelola Keuangan dengan Tenang'}
              </h1>
              <p className="text-[16px] sm:text-[17px] text-[#41576A] dark:text-[#9CB1C4] leading-[1.68] mb-8 max-w-lg">
                {isEn
                  ? 'An independent writing space on cash flow, long-term investing, financial goal planning, and asset protection in clear, everyday language.'
                  : 'Ruang menulis pribadi tentang arus kas, investasi jangka panjang, perencanaan tujuan finansial, dan perlindungan aset dengan bahasa yang mudah dipahami.'}
              </p>
              <div className="flex flex-wrap items-center gap-6">
                <button
                  type="button"
                  onClick={() => onNavigate(isAdmin ? 'tulis' : 'kategori')}
                  className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  {isAdmin && <PenLine className="w-4 h-4" />}
                  <span>
                    {isEn
                      ? isAdmin
                        ? 'Write First Article'
                        : 'Explore Topics'
                      : isAdmin
                        ? 'Tulis Artikel Pertama'
                        : 'Jelajahi Topik'}
                  </span>
                </button>
              </div>
            </div>
            <div className="min-w-0 lg:col-span-6">
              <div className="w-full aspect-[4/3] rounded-[4px] overflow-hidden bg-[#E8EEF3] dark:bg-[#0D1C2B]">
                <SafeImage
                  src={SITE_INFO.heroImage}
                  alt="Meja kerja jurnal keuangan Wawasan Praktis"
                  fallbackLabel={SITE_INFO.brandName}
                  priority
                  width={880}
                  height={660}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        {/* Ruled 4-pillar financial index */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 mt-14 border-y border-[#D5DFE8] dark:border-[#1A2D40] divide-y sm:divide-y-0 lg:divide-x divide-[#D5DFE8] dark:divide-[#1A2D40]">
          {BLOG_CATEGORIES.map((category, idx) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className={`relative text-left group cursor-pointer py-6 ${
                idx === 0 ? 'lg:pr-6' : idx === 3 ? 'lg:pl-6' : 'lg:px-6'
              } space-y-1.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] hover:-translate-y-0.5`}
            >
              <span
                aria-hidden="true"
                className="pointer-events-none absolute top-0 left-0 right-0 h-[1.5px] bg-[#0B4F7A] dark:bg-[#2DD4BF] origin-left scale-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
              />
              <span className="font-mono text-[11px] text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums inline-block transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
                {CATEGORY_INFO[category].number}.
              </span>
              <p className="font-display text-[1.15rem] font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors duration-300">
                {formatCategoryByLang(category, lang, getCategoryDisplayLabel(category))}
              </p>
              <p className="text-[12.5px] text-[#4A6073] dark:text-[#8FA5B8] leading-relaxed">
                {isEn ? CATEGORY_INFO_EN[category].description : CATEGORY_INFO[category].description}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Conditional Saved Reading List Shelf (only visible when reader has bookmarks) */}
      {savedPosts.length > 0 && (
        <section
          aria-labelledby="bacaan-tersimpan-heading"
          className="max-w-6xl mx-auto px-5 sm:px-8 pt-12"
        >
          <div className="rounded-2xl bg-[#EEF4F8]/75 dark:bg-[#0C1B2A] border border-[#D5DFE8] dark:border-[#1A2D40] p-6 sm:p-7">
            <div className="flex flex-wrap items-baseline justify-between gap-3 pb-4 mb-5 border-b border-[#D5DFE8] dark:border-[#1A2D40]">
              <div className="flex items-center gap-2">
                <Bookmark className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" fill="currentColor" aria-hidden="true" />
                <h2
                  id="bacaan-tersimpan-heading"
                  className="font-display text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]"
                >
                  {isEn ? 'Your Saved Reading List' : 'Daftar Bacaan Tersimpan Anda'}
                </h2>
              </div>
              <button
                type="button"
                onClick={onOpenBookmarks}
                className="editorial-underline inline-flex items-center gap-1.5 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] whitespace-nowrap cursor-pointer"
              >
                <span>
                  {isEn
                    ? `View all saved (${savedPosts.length})`
                    : `Lihat semua tersimpan (${savedPosts.length})`}
                </span>
                <ArrowRight className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              {savedPosts.slice(0, 3).map((post) => (
                <div
                  key={post.id}
                  className="group relative flex flex-col justify-between bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl p-4 transition-colors hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40"
                >
                  <div className="flex items-center justify-between gap-2 text-[11px] text-[#4A6073] dark:text-[#8FA5B8] mb-2">
                    <span className="font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
                      {formatCategoryByLang(post.category, lang, getCategoryDisplayLabel(post.category))}
                    </span>
                    <button
                      type="button"
                      onClick={() => onToggleBookmark(post)}
                      aria-label={
                        isEn
                          ? `Remove ${post.title} from saved list`
                          : `Hapus ${post.title} dari daftar tersimpan`
                      }
                      className="p-1 -mr-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" aria-hidden="true" />
                    </button>
                  </div>
                  <button
                    type="button"
                    onClick={() => onOpenPost(post)}
                    className="text-left space-y-2 cursor-pointer"
                  >
                    <h3 className="font-display text-base font-semibold leading-snug text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors line-clamp-2">
                      {post.title}
                    </h3>
                    <p className="font-mono text-[11px] text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
                      {post.readMinutes} {isEn ? 'min read' : 'mnt baca'}
                    </p>
                  </button>
                </div>
              ))}
            </div>
          </div>
        </section>
      )}

      {/* Main Article Grid — Unboxed Editorial Cadence */}
      <section
        aria-labelledby="daftar-artikel-heading"
        className="max-w-6xl mx-auto px-5 sm:px-8 pt-16 sm:pt-20 pb-20"
      >
        <div className="flex items-baseline justify-between gap-4 pb-4 mb-10 border-b border-[#0B1B2B]/15 dark:border-[#F0F6FA]/15">
          <div>
            <h2
              id="daftar-artikel-heading"
              className="font-display text-2xl sm:text-[2rem] font-semibold tracking-[-0.02em] text-[#0B1B2B] dark:text-[#F0F6FA]"
            >
              {isEn ? 'Latest Articles' : 'Tulisan Terbaru'}
            </h2>
          </div>
          {published.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('artikel')}
              className="group/all editorial-underline inline-flex items-center gap-1.5 text-[13px] font-medium text-[#0B4F7A] dark:text-[#2DD4BF] whitespace-nowrap shrink-0 cursor-pointer"
            >
              <span>{isEn ? `All articles (${published.length})` : `Semua artikel (${published.length})`}</span>
              <ArrowRight className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover/all:translate-x-1" />
            </button>
          )}
        </div>

        {published.length === 0 ? (
          <div className="py-12 text-center space-y-4">
            <h3 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn
                ? isAdmin
                  ? 'Ready for Your First Article'
                  : 'First Articles Coming Soon'
                : isAdmin
                  ? 'Siap untuk Tulisan Pertama Anda'
                  : 'Artikel Pertama Segera Hadir'}
            </h3>
            <p className="text-sm sm:text-base text-[#4A6073] dark:text-[#8FA5B8] max-w-lg mx-auto leading-relaxed">
              {isEn
                ? isAdmin
                  ? `Start sharing notes on monthly budgeting, investing lessons, or emergency fund planning on ${SITE_INFO.domain}.`
                  : `Practical guides on cash flow, investing, financial planning, and taxes on ${SITE_INFO.domain} will be published soon.`
                : isAdmin
                  ? `Mulai bagikan catatan seputar anggaran bulanan, pengalaman investasi, atau perencanaan dana darurat di ${SITE_INFO.domain}.`
                  : `Catatan praktis seputar arus kas, investasi, perencanaan tujuan finansial, dan pajak di ${SITE_INFO.domain} akan segera terbit.`}
            </p>
          </div>
        ) : listPosts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-x-8 gap-y-12">
            {listPosts.map((post, idx) => (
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
        ) : (
          <div className="py-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4 border-b border-[#D5DFE8] dark:border-[#1A2D40]">
            <p className="text-sm text-[#4A6073] dark:text-[#8FA5B8]">
              {isEn
                ? 'One featured article is shown above. More articles are coming soon.'
                : 'Satu artikel pilihan sudah tampil di bagian atas. Tulisan berikutnya akan segera menyusul.'}
            </p>
          </div>
        )}
      </section>

      {/* Full-Width Tonal Newsletter Band (no login required) */}
      <NewsletterForm variant="band" source="home" user={user} lang={lang} />
    </div>
  );
}
