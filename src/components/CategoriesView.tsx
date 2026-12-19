import { BLOG_CATEGORIES, type BlogCategory, type BlogPost } from '../types/blog';
import { CATEGORY_INFO } from '../data/seedPosts';
import { formatDateId, getCategoryCounts } from '../utils/blogLogic';

interface CategoriesViewProps {
  posts: BlogPost[];
  onSelectCategory: (category: BlogCategory) => void;
  onOpenPost: (post: BlogPost) => void;
}

export function CategoriesView({
  posts,
  onSelectCategory,
  onOpenPost,
}: CategoriesViewProps) {
  const counts = getCategoryCounts(posts);

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="max-w-2xl mb-12">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-3">
          Topik Keuangan
        </h1>
        <p className="text-base text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
          Empat pilar pembahasan utama di Wawasan Praktis untuk membantu menyusun langkah finansial secara terarah.
        </p>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-8">
        {BLOG_CATEGORIES.map((category) => {
          const categoryPosts = posts
            .filter((p) => p.status === 'published' && p.category === category)
            .sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))
            .slice(0, 3);

          return (
            <div
              key={category}
              className="flex flex-col bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-8"
            >
              <div className="flex items-baseline justify-between gap-4 mb-3">
                <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  {`${CATEGORY_INFO[category].number}. ${category}`}
                </h2>
                <span className="font-mono text-xs text-[#4A5850] dark:text-[#94A39B] tabular-nums whitespace-nowrap shrink-0">
                  {counts[category]} artikel
                </span>
              </div>

              <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed mb-6">
                {CATEGORY_INFO[category].description}
              </p>

              <div className="divide-y divide-[#E2E6E3] dark:divide-[#1F2D25] border-t border-[#E2E6E3] dark:border-[#1F2D25] flex-1">
                {categoryPosts.length === 0 ? (
                  <p className="py-4 text-sm text-[#5C6B63] dark:text-[#8A9991]">
                    Belum ada artikel yang diterbitkan pada topik ini.
                  </p>
                ) : (
                  categoryPosts.map((post) => (
                    <button
                      key={post.id}
                      type="button"
                      onClick={() => onOpenPost(post)}
                      className="w-full py-3.5 flex items-baseline justify-between gap-4 text-left group cursor-pointer"
                    >
                      <span className="text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2] group-hover:text-[#0F5132] dark:group-hover:text-[#34D399] transition-colors line-clamp-1">
                        {post.title}
                      </span>
                      <time
                        dateTime={post.publishedAt}
                        className="font-mono text-xs text-[#5C6B63] dark:text-[#8A9991] tabular-nums whitespace-nowrap shrink-0"
                      >
                        {formatDateId(post.publishedAt)}
                      </time>
                    </button>
                  ))
                )}
              </div>

              <div className="pt-5 mt-2">
                <button
                  type="button"
                  onClick={() => onSelectCategory(category)}
                  className="text-sm font-medium text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  Lihat topik {category} →
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </section>
  );
}
