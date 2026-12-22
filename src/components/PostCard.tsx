import type { CSSProperties } from 'react';
import { ArrowUpRight, Bookmark } from 'lucide-react';
import type { BlogPost } from '../types/blog';
import { formatDateId } from '../utils/blogLogic';
import { getCategoryDisplayLabel } from '../data/seedPosts';
import { formatCategoryByLang, formatDateEn, type SiteLang } from '../utils/i18n';
import { SafeImage } from './SafeImage';
import { EditorialCover } from './EditorialCover';

interface PostCardProps {
  post: BlogPost;
  onOpen: (post: BlogPost) => void;
  isBookmarked?: boolean;
  onToggleBookmark?: (post: BlogPost) => void;
  index?: number;
  lang?: SiteLang;
}

export function PostCard({
  post,
  onOpen,
  isBookmarked = false,
  onToggleBookmark,
  index,
  lang = 'id',
}: PostCardProps) {
  const isEn = lang === 'en';
  const hasImage = Boolean(post.coverImage);
  const staggerStyle =
    typeof index === 'number'
      ? ({ '--stagger-index': Math.min(index, 6) } as CSSProperties)
      : undefined;

  return (
    <article
      style={staggerStyle}
      className={`group card-interactive flex flex-col h-full pb-4 border-b border-[#DCE5EC]/80 dark:border-[#1A2D40] relative ${
        typeof index === 'number' ? 'stagger-item' : ''
      }`}
    >
      {/* Animated hairline accent rule sweeping along card baseline on hover */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute left-0 right-0 -bottom-px h-[1.5px] bg-[#0B4F7A] dark:bg-[#2DD4BF] origin-left scale-x-0 transition-transform duration-500 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:scale-x-100"
      />

      <button
        type="button"
        onClick={() => onOpen(post)}
        className="block w-full aspect-[4/3] rounded-[3px] overflow-hidden text-left cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-[#0B4F7A] bg-[#E8EEF3] dark:bg-[#0D1C2B] ring-1 ring-inset ring-black/[0.04] dark:ring-white/[0.06] transition-[box-shadow,border-color] duration-300 group-hover:ring-[#0B4F7A]/25 dark:group-hover:ring-[#2DD4BF]/30 group-hover:shadow-[0_14px_30px_-18px_rgba(11,27,43,0.38)] dark:group-hover:shadow-[0_14px_30px_-18px_rgba(0,0,0,0.65)]"
        aria-label={isEn ? `Read article ${post.title}` : `Baca artikel ${post.title}`}
      >
        {hasImage ? (
          <SafeImage
            src={post.coverImage}
            alt={post.title}
            fallbackLabel={post.title}
            width={880}
            height={660}
            className="w-full h-full object-cover editorial-media-zoom"
          />
        ) : (
          <EditorialCover
            category={post.category}
            title={post.title}
            readMinutes={post.readMinutes}
            lang={lang}
            className="editorial-cover-zoom"
          />
        )}
      </button>

      <div className="flex flex-col flex-1 pt-4">
        <div className="flex items-center justify-between gap-2 text-xs text-[#4A6073] dark:text-[#8FA5B8] mb-2">
          <div className="flex items-center gap-2 min-w-0 truncate">
            <span className="font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
              {formatCategoryByLang(post.category, lang, getCategoryDisplayLabel(post.category))}
            </span>
            <span aria-hidden="true">·</span>
            <time dateTime={post.publishedAt} className="font-mono tabular-nums text-[11.5px]">
              {isEn ? formatDateEn(post.publishedAt) : formatDateId(post.publishedAt)}
            </time>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums text-[11.5px]">
              {post.readMinutes} {isEn ? 'min' : 'mnt'}
            </span>
          </div>
          {onToggleBookmark && (
            <button
              type="button"
              onClick={() => onToggleBookmark(post)}
              aria-label={
                isEn
                  ? isBookmarked
                    ? `Remove bookmark ${post.title}`
                    : `Save article ${post.title}`
                  : isBookmarked
                    ? `Hapus simpanan ${post.title}`
                    : `Simpan artikel ${post.title}`
              }
              aria-pressed={isBookmarked}
              className={`p-1 -mr-1 rounded transition-[color,transform] duration-200 ease-[cubic-bezier(0.25,1,0.5,1)] hover:scale-110 active:scale-90 cursor-pointer shrink-0 ${
                isBookmarked
                  ? 'text-[#0B4F7A] dark:text-[#2DD4BF]'
                  : 'text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
              }`}
            >
              <Bookmark className="w-3.5 h-3.5" fill={isBookmarked ? 'currentColor' : 'none'} />
            </button>
          )}
        </div>

        <h3 className="font-display text-[1.28rem] font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] leading-[1.28] mb-2 tracking-[-0.015em]">
          <button
            type="button"
            onClick={() => onOpen(post)}
            className="text-left group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors duration-300 cursor-pointer"
          >
            {post.title}
          </button>
        </h3>

        <p className="text-[14px] text-[#475D70] dark:text-[#96ACBF] leading-[1.6] line-clamp-2 mb-4 flex-1">
          {post.excerpt}
        </p>

        <div className="flex items-center justify-between gap-2 text-xs text-[#475D70] dark:text-[#96AFC4]">
          <span className="truncate">{post.authorName}</span>
          <button
            type="button"
            onClick={() => onOpen(post)}
            aria-label={isEn ? `Read more: ${post.title}` : `Selengkapnya: ${post.title}`}
            className="inline-flex items-center gap-0.5 font-medium text-[#0B4F7A] dark:text-[#2DD4BF] opacity-0 -translate-x-1.5 transition-[opacity,transform] duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:opacity-100 group-hover:translate-x-0 group-focus-within:opacity-100 group-focus-within:translate-x-0 whitespace-nowrap shrink-0 cursor-pointer"
          >
            <span>{isEn ? 'Read' : 'Baca'}</span>
            <ArrowUpRight className="w-3.5 h-3.5 transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5 group-hover:-translate-y-0.5" />
          </button>
        </div>
      </div>
    </article>
  );
}
