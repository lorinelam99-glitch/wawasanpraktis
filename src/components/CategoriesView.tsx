import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '../types/blog';
import { CATEGORY_INFO, getCategoryDisplayLabel } from '../data/seedPosts';
import { formatDateId, getCategoryCounts } from '../utils/blogLogic';
import {
  CATEGORY_INFO_EN,
  formatCategoryByLang,
  formatDateEn,
  type SiteLang,
} from '../utils/i18n';

interface CategoriesViewProps {
  posts: BlogPost[];
  lang?: SiteLang;
  onSelectCategory: (category: BlogCategory) => void;
  onOpenPost: (post: BlogPost) => void;
}

export function CategoriesView({
  posts,
  lang = 'id',
  onSelectCategory,
  onOpenPost,
}: CategoriesViewProps) {
  const isEn = lang === 'en';
  const counts = getCategoryCounts(posts);

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="max-w-2xl mb-12">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA] mb-3">
          {isEn ? 'Finance Topics' : 'Topik Keuangan'}
        </h1>
        <p className="text-base text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
          {isEn
            ? 'Four core pillars on Wawasan Praktis designed to help you organize your financial steps clearly.'
            : 'Empat pilar pembahasan utama di Wawasan Praktis untuk membantu menyusun langkah finansial secara terarah.'}
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {BLOG_CATEGORIES.map((category) => {
          const catLabel = formatCategoryByLang(category, lang, getCategoryDisplayLabel(category));
          const categoryPosts = posts
            .filter((p) => p.status === 'published' && p.category === category)
            .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
            .slice(0, 3);

          return (
            <div
              key={category}
              className="flex flex-col bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-8"
            >
              <div className="flex items-baseline justify-between gap-4 mb-3">
                <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {`${CATEGORY_INFO[category].number}. ${catLabel}`}
                </h2>
                <span className="font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums whitespace-nowrap shrink-0">
                  {counts[category]}{' '}
                  {isEn ? (counts[category] === 1 ? 'article' : 'articles') : 'artikel'}
                </span>
              </div>

              <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed mb-6">
                {isEn ? CATEGORY_INFO_EN[category].description : CATEGORY_INFO[category].description}
              </p>

              <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A] border-t border-[#DCE5EC] dark:border-[#1E344A] flex-1">
                {categoryPosts.length === 0 ? (
                  <p className="py-4 text-sm text-[#5E7385] dark:text-[#8298AC]">
                    {isEn
                      ? 'No articles published under this topic yet.'
                      : 'Belum ada artikel yang diterbitkan pada topik ini.'}
                  </p>
                ) : (
                  categoryPosts.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onOpenPost(post)}
                      className="w-full py-3.5 flex items-baseline justify-between gap-4 text-left group cursor-pointer"
                    >
                      <span className="text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors line-clamp-1">
                        {post.title}
                      </span>
                      <time
                        dateTime={post.publishedAt}
                        className="font-mono text-xs text-[#5E7385] dark:text-[#8298AC] tabular-nums whitespace-nowrap shrink-0"
                      >
                        {isEn ? formatDateEn(post.publishedAt) : formatDateId(post.publishedAt)}
                      </time>
                    </button>
                  ))
                )}
              </div>

              <div className="pt-5 mt-2">
                <button
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className="text-sm font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {isEn ? `Explore ${catLabel} →` : `Lihat topik ${catLabel} →`}
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
