import type { BlogPost } from '../types/blog';
import { formatDateId, groupPostsByYear } from '../utils/blogLogic';

interface ArchiveViewProps {
  posts: BlogPost[];
  onOpenPost: (post: BlogPost) => void;
}

export function ArchiveView({ posts, onOpenPost }: ArchiveViewProps) {
  const groups = groupPostsByYear(posts);

  return (
    <section className="max-w-4xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="mb-12">
        <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-3">
          Arsip Artikel
        </h1>
        <p className="text-base text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
          Indeks kronologis seluruh catatan keuangan yang telah diterbitkan dari tahun ke tahun.
        </p>
      </div>

      {groups.length === 0 ? (
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-12 text-center">
          <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
            Belum ada artikel yang diterbitkan. Setelah Anda menulis dan menerbitkan artikel, riwayatnya akan tersusun rapi di sini.
          </p>
        </div>
      ) : (
        <div className="space-y-14">
          {groups.map((group) => (
            <div key={group.year}>
              <div className="flex items-baseline justify-between pb-3 border-b border-[#0F1A14]/15 dark:border-[#F1F5F2]/15 mb-2">
                <h2 className="font-display text-3xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] tabular-nums">
                  {group.year}
                </h2>
                <span className="font-mono text-xs text-[#4A5850] dark:text-[#94A39B] tabular-nums">
                  {group.posts.length} artikel
                </span>
              </div>

              <div className="divide-y divide-[#E2E6E3] dark:divide-[#1B2820]">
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
                        className="font-mono text-xs text-[#5C6B63] dark:text-[#8A9991] tabular-nums whitespace-nowrap shrink-0 w-24"
                      >
                        {formatDateId(post.publishedAt)}
                      </time>
                      <span className="font-display text-xl font-medium text-[#0F1A14] dark:text-[#F1F5F2] group-hover:text-[#0F5132] dark:group-hover:text-[#34D399] transition-colors truncate">
                        {post.title}
                      </span>
                    </div>
                    <span className="text-xs text-[#4A5850] dark:text-[#94A39B] whitespace-nowrap shrink-0 sm:pl-4">
                      {post.category} · <span className="font-mono tabular-nums">{post.readMinutes} mnt</span>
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
