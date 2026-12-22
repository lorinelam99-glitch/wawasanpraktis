import type { BlogPost } from '../types/blog';
import { formatDateId, groupPostsByYear } from '../utils/blogLogic';
import { getCategoryDisplayLabel } from '../data/seedPosts';
import { formatCategoryByLang, formatDateEn, type SiteLang } from '../utils/i18n';

interface ArchiveViewProps {
  posts: BlogPost[];
  lang?: SiteLang;
  onOpenPost: (post: BlogPost) => void;
}

export function ArchiveView({ posts, lang = 'id', onOpenPost }: ArchiveViewProps) {
  const isEn = lang === 'en';
  const groups = groupPostsByYear(posts);

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="mb-12">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA] mb-3">
          {isEn ? 'Article Archive' : 'Arsip Artikel'}
        </h1>
        <p className="text-base text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
          {isEn
            ? 'A chronological index of all personal finance articles published year by year.'
            : 'Indeks kronologis seluruh catatan keuangan yang telah diterbitkan dari tahun ke tahun.'}
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-12 text-center">
          <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            {isEn
              ? 'No articles published yet. Once articles are published, they will be indexed chronologically here.'
              : 'Belum ada artikel yang diterbitkan. Setelah Anda menulis dan menerbitkan artikel, riwayatnya akan tersusun rapi di sini.'}
          </p>
        </div>
      ) : (
        <div className="space-y-14">
          {groups.map((group) => (
            <div key={group.year}>
              <div className="flex items-baseline justify-between pb-3 border-b border-[#0B1B2B]/15 dark:border-[#F0F6FA]/15 mb-2">
                <h2 className="font-display text-3xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
                  {group.year}
                </h2>
                <span className="font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums">
                  {group.posts.length}{' '}
                  {isEn ? (group.posts.length === 1 ? 'article' : 'articles') : 'artikel'}
                </span>
              </div>

              <div className="divide-y divide-[#DCE5EC] dark:divide-[#1B2F42]">
                {group.posts.map((post) => (
                  <button
                    key={post.id}
                    type="button"
                    onClick={() => onOpenPost(post)}
                    className="w-full py-5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-2 text-left group cursor-pointer"
                  >
                    <div className="flex flex-col sm:flex-row sm:items-baseline gap-2 sm:gap-5 min-w-0">
                      <time
                        dateTime={post.publishedAt}
                        className="font-mono text-xs text-[#5E7385] dark:text-[#8298AC] tabular-nums whitespace-nowrap shrink-0 w-24"
                      >
                        {isEn ? formatDateEn(post.publishedAt) : formatDateId(post.publishedAt)}
                      </time>
                      <span className="font-display text-xl font-medium text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors truncate">
                        {post.title}
                      </span>
                    </div>
                    <span className="text-xs text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap shrink-0 sm:pl-4">
                      {formatCategoryByLang(post.category, lang, getCategoryDisplayLabel(post.category))} ·{' '}
                      <span className="font-mono tabular-nums">
                        {post.readMinutes} {isEn ? 'min' : 'mnt'}
                      </span>
                    </span>
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}
    </section>
  );
}
