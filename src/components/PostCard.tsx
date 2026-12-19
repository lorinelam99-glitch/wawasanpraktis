import { Bookmark } from 'lucide-react';
import type { BlogPost } from '../types/blog';
import { formatDateId } from '../utils/blogLogic';
import { SafeImage } from './SafeImage';

interface PostCardProps {
  post: BlogPost;
  onOpen: (post: BlogPost) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (post: BlogPost) => void;
}

export function PostCard({
  post,
  onOpen,
  isBookmarked = false,
  onToggleBookmark,
}: PostCardProps) {
  const hasImage = Boolean(post.coverImage);

  return (
    <article className="group flex flex-col h-full bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden transition-colors hover:border-[#B8C4BC] dark:hover:border-[#2F4438]">
      {hasImage && (
        <button
          type="button"
          onClick={() => onOpen(post)}
          className="block w-full aspect-[4/3] overflow-hidden text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-[-2px] focus-visible:outline-[#0F5132]"
          aria-label={`Baca artikel ${post.title}`}
        >
          <SafeImage
            src={post.coverImage}
            alt={post.title}
            fallbackLabel={post.title}
            className="w-full h-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
          />
        </button>
      )}

      <div className={`flex flex-col flex-1 ${hasImage ? 'p-6' : 'p-7'}`}>
        {/* Zero-pill unboxed metadata */}
        <div className="flex items-center justify-between gap-2 text-xs text-[#4A5850] dark:text-[#94A39B] mb-3">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-semibold text-[#0F5132] dark:text-[#34D399]">{post.category}</span>
            <span aria-hidden="true">·</span>
            <time dateTime={post.publishedAt} className="font-mono tabular-nums">
              {formatDateId(post.publishedAt)}
            </time>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{post.readMinutes} mnt</span>
          </div>
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(post)}
              aria-label={
                isBookmarked
                  ? `Hapus simpanan ${post.title}`
                  : `Simpan artikel ${post.title}`
              }
              aria-pressed={isBookmarked}
              className={`p-1.5 -mr-1.5 rounded-md transition-colors cursor-pointer shrink-0 ${
                isBookmarked
                  ? 'text-[#0F5132] dark:text-[#34D399]'
                  : 'text-[#5C6B63] dark:text-[#8A9991] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        <h3 className="font-display text-xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] leading-snug mb-2.5">
          <button
            type="button"
            onClick={() => onOpen(post)}
            className="text-left hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors cursor-pointer"
          >
            {post.title}
          </button>
        </h3>

        <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed line-clamp-3 mb-5 flex-1">
          {post.excerpt}
        </p>

        <div className="pt-4 border-t border-[#E2E6E3]/80 dark:border-[#1F2D25]/80 flex items-center justify-between gap-3 text-xs text-[#4A5850] dark:text-[#94A39B]">
          <span className="truncate">
            Oleh <span className="font-medium text-[#2D3B33] dark:text-[#C5D1CA]">{post.authorName}</span>
          </span>
          <button
            type="button"
            onClick={() => onOpen(post)}
            className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2] hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
          >
            Baca artikel →
          </button>
        </div>
      </div>
    </article>
  );
}
