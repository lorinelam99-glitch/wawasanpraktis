import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Link2,
  List,
  Share2,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { BlogCategory, BlogComment, BlogPost } from '../types/blog';
import {
  extractTableOfContents,
  formatDateId,
  getRelatedPosts,
} from '../utils/blogLogic';
import { ArticleAudioPlayer } from './ArticleAudioPlayer';
import { MarkdownRenderer } from './MarkdownRenderer';
import { SafeImage } from './SafeImage';
import {
  addCommentToCloud,
  checkUserLikedPost,
  deleteCommentFromCloud,
  fetchCommentsForPost,
  toggleLikeInCloud,
  ADMIN_EMAIL,
} from '../lib/firebase';

interface ReaderViewProps {
  post: BlogPost;
  allPublishedPosts: BlogPost[];
  isBookmarked: boolean;
  user: User | null;
  onBack: () => void;
  onOpenPost: (post: BlogPost) => void;
  onToggleBookmark: (post: BlogPost) => void;
  onSelectCategory: (cat: BlogCategory) => void;
  onSignIn: () => Promise<void>;
  onPostLikesChanged: (postId: string, delta: number) => void;
  onEditPost?: (post: BlogPost) => void;
}

export function ReaderView({
  post,
  allPublishedPosts,
  isBookmarked,
  user,
  onBack,
  onOpenPost,
  onToggleBookmark,
  onSelectCategory,
  onSignIn,
  onPostLikesChanged,
  onEditPost,
}: ReaderViewProps) {
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [likeNotice, setLikeNotice] = useState('');

  const [comments, setComments] = useState<BlogComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [tocOpen, setTocOpen] = useState(true);

  const isCloudPost = post.source === 'cloud';
  const canEdit =
    Boolean(user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) &&
    Boolean(onEditPost);

  const tocItems = useMemo(
    () => extractTableOfContents(post.content),
    [post.content]
  );

  const relatedPosts = useMemo(
    () => getRelatedPosts(post, allPublishedPosts, 3),
    [post, allPublishedPosts]
  );

  const sorted = [...allPublishedPosts].sort((a, b) =>
    b.publishedAt.localeCompare(a.publishedAt)
  );
  const currentIdx = sorted.findIndex((p) => p.id === post.id);
  const prevPost = currentIdx > 0 ? sorted[currentIdx - 1] : null;
  const nextPost = currentIdx >= 0 && currentIdx < sorted.length - 1 ? sorted[currentIdx + 1] : null;

  useEffect(() => {
    window.scrollTo({ top: 0, behavior: 'auto' });
    setLikeNotice('');
    setCommentError('');
    setTocOpen(true);
  }, [post.id]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setProgress(0);
        return;
      }
      setProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, []);

  useEffect(() => {
    if (isCloudPost) {
      void fetchCommentsForPost(post.id).then(setComments);
      if (user) {
        void checkUserLikedPost(post.id, user.uid).then(setLiked);
      } else {
        setLiked(false);
      }
    } else {
      const key = `wp_comments_${post.id}`;
      try {
        const raw = localStorage.getItem(key);
        setComments(raw ? (JSON.parse(raw) as BlogComment[]) : []);
      } catch {
        setComments([]);
      }
      const likedKey = `wp_liked_${post.id}`;
      setLiked(localStorage.getItem(likedKey) === '1');
    }
  }, [post.id, isCloudPost, user]);

  const handleCopyLink = async () => {
    const url = `${window.location.origin}${window.location.pathname}#baca/${post.slug}`;
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2200);
    } catch {
      setCopied(false);
    }
  };

  const handleToggleLike = async () => {
    if (likePending) return;
    setLikeNotice('');

    if (isCloudPost) {
      if (!user) {
        setLikeNotice('Masuk dengan Google untuk memberi apresiasi pada artikel cloud.');
        return;
      }
      setLikePending(true);
      try {
        await toggleLikeInCloud(post.id, user, liked);
        const delta = liked ? -1 : 1;
        setLiked(!liked);
        onPostLikesChanged(post.id, delta);
      } catch {
        setLikeNotice('Gagal menyimpan apresiasi. Coba lagi sebentar.');
      } finally {
        setLikePending(false);
      }
    } else {
      const next = !liked;
      setLiked(next);
      localStorage.setItem(`wp_liked_${post.id}`, next ? '1' : '0');
      onPostLikesChanged(post.id, next ? 1 : -1);
    }
  };

  const handleCommentSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = commentBody.trim();
    if (trimmed.length < 2) {
      setCommentError('Tulis minimal 2 karakter untuk mengirim komentar.');
      return;
    }
    if (trimmed.length > 1500) {
      setCommentError('Komentar maksimal 1.500 karakter.');
      return;
    }
    setCommentError('');
    setCommentSubmitting(true);

    try {
      if (isCloudPost) {
        if (!user) {
          setCommentError('Silakan masuk dengan Google terlebih dahulu untuk berkomentar.');
          setCommentSubmitting(false);
          return;
        }
        const created = await addCommentToCloud(post.id, user, trimmed);
        setComments((prev) => [created, ...prev]);
        setCommentBody('');
      } else {
        const localComment: BlogComment = {
          id: `local_${Date.now()}`,
          postId: post.id,
          authorId: user?.uid || 'local-reader',
          authorName: user?.displayName || 'Pembaca Lokal',
          body: trimmed,
          createdAtLabel: formatDateId(new Date().toISOString().slice(0, 10), 'short'),
        };
        const updated = [localComment, ...comments];
        setComments(updated);
        localStorage.setItem(`wp_comments_${post.id}`, JSON.stringify(updated));
        setCommentBody('');
      }
    } catch (err) {
      setCommentError(
        err instanceof Error ? err.message : 'Gagal mengirim komentar.'
      );
    } finally {
      setCommentSubmitting(false);
    }
  };

  const handleDeleteComment = async (comment: BlogComment) => {
    if (isCloudPost) {
      try {
        await deleteCommentFromCloud(post.id, comment.id);
        setComments((prev) => prev.filter((c) => c.id !== comment.id));
      } catch {
        setCommentError('Anda tidak memiliki izin untuk menghapus komentar ini.');
      }
    } else {
      const updated = comments.filter((c) => c.id !== comment.id);
      setComments(updated);
      localStorage.setItem(`wp_comments_${post.id}`, JSON.stringify(updated));
    }
  };

  const handleJumpToHeading = (id: string) => {
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  return (
    <>
      {/* Subtle reading progress indicator */}
      <div
        aria-hidden="true"
        className="fixed top-16 left-0 right-0 h-[2px] z-30 bg-transparent pointer-events-none"
      >
        <div
          className="h-full bg-[#0F5132] dark:bg-[#10B981] transition-[width] duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>

      <article className="max-w-3xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16">
        <div className="flex items-center justify-between gap-4 mb-10">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>Kembali</span>
          </button>

          {canEdit && onEditPost && (
            <button
              type="button"
              onClick={() => onEditPost(post)}
              className="text-sm font-medium text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              Sunting Tulisan
            </button>
          )}
        </div>

        {/* Unboxed header metadata */}
        <header className="mb-10 pb-8 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B] mb-4">
            <button
              type="button"
              onClick={() => onSelectCategory(post.category)}
              className="font-medium text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
            >
              {post.category}
            </button>
            <span aria-hidden="true">·</span>
            <time dateTime={post.publishedAt} className="font-mono tabular-nums">
              {formatDateId(post.publishedAt, 'long')}
            </time>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">{post.readMinutes} mnt baca</span>
            {post.status === 'draft' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">Draf</span>
              </>
            )}
          </div>

          <h1 className="font-display text-[clamp(2rem,4vw,2.85rem)] font-semibold leading-[1.15] tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-5">
            {post.title}
          </h1>

          <p className="text-lg text-[#4A5850] dark:text-[#94A39B] leading-relaxed mb-6">
            {post.excerpt}
          </p>

          <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#2D3B33] dark:text-[#C5D1CA]">
            <span>
              Penulis: <span className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">{post.authorName}</span>
            </span>
            <span aria-hidden="true" className="text-[#C8D1CC] dark:text-[#2A3B31]">·</span>
            <span className="text-[#4A5850] dark:text-[#94A39B]">
              Terbit{' '}
              <time dateTime={post.publishedAt} className="font-mono tabular-nums text-[#2D3B33] dark:text-[#C5D1CA]">
                {formatDateId(post.publishedAt, 'long')}
              </time>
            </span>
          </div>
        </header>

        {post.coverImage && (
          <figure className="mb-12">
            <div className="rounded-2xl overflow-hidden border border-[#E2E6E3] dark:border-[#1F2D25] aspect-[4/3]">
              <SafeImage
                src={post.coverImage}
                alt={post.title}
                fallbackLabel={post.title}
                className="w-full h-full object-cover"
              />
            </div>
          </figure>
        )}

        {/* Audio Player (Text-to-Speech Bahasa Indonesia) */}
        <ArticleAudioPlayer
          postId={post.id}
          title={post.title}
          excerpt={post.excerpt}
          content={post.content}
          readMinutes={post.readMinutes}
        />

        {/* Essay Prose */}
        <section aria-label="Isi artikel">
          {tocItems.length >= 2 && (
            <nav
              aria-label="Daftar isi"
              className="mb-10 rounded-xl bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] p-4 sm:p-5"
            >
              <button
                type="button"
                onClick={() => setTocOpen((prev) => !prev)}
                aria-expanded={tocOpen}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                  <List className="w-4 h-4 text-[#0F5132] dark:text-[#34D399]" aria-hidden="true" />
                  <span>Daftar Isi</span>
                </span>
                <span className="inline-flex items-center gap-2 text-xs text-[#5C6B63] dark:text-[#94A39B] font-mono tabular-nums">
                  <span>{tocItems.length} bagian</span>
                  {tocOpen ? (
                    <ChevronUp className="w-4 h-4" aria-hidden="true" />
                  ) : (
                    <ChevronDown className="w-4 h-4" aria-hidden="true" />
                  )}
                </span>
              </button>

              {tocOpen && (() => {
                let sectionNum = 0;
                return (
                  <ol className="mt-3 pt-3 border-t border-[#E2E6E3] dark:border-[#1F2D25] space-y-1.5">
                    {tocItems.map((item) => {
                      const label = item.level === 2 ? `${++sectionNum}.` : '·';
                      return (
                        <li
                          key={item.id}
                          className={item.level === 3 ? 'pl-4' : undefined}
                        >
                          <button
                            type="button"
                            onClick={() => handleJumpToHeading(item.id)}
                            className="w-full text-left text-sm leading-snug text-[#2D3B33] dark:text-[#C5D1CA] hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors py-0.5 cursor-pointer flex items-baseline gap-2 min-w-0"
                          >
                            <span className="font-mono text-[11px] text-[#5C6B63] dark:text-[#7E9086] tabular-nums shrink-0">
                              {label}
                            </span>
                            <span className="min-w-0 break-words">{item.text}</span>
                          </button>
                        </li>
                      );
                    })}
                  </ol>
                );
              })()}
            </nav>
          )}

          <MarkdownRenderer content={post.content} />
        </section>

        {/* Unboxed Tags */}
        {post.tags.length > 0 && (
          <div className="mt-12 pt-6 border-t border-[#E2E6E3] dark:border-[#1F2D25] flex flex-wrap items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
            <span>Topik terkait:</span>
            {post.tags.map((tag, idx) => (
              <span key={tag} className="inline-flex items-center gap-2">
                <span className="font-medium text-[#2D3B33] dark:text-[#C5D1CA]">{tag}</span>
                {idx < post.tags.length - 1 && <span aria-hidden="true">·</span>}
              </span>
            ))}
          </div>
        )}

        {/* Reader Actions */}
        <div className="mt-8 py-5 border-y border-[#E2E6E3] dark:border-[#1F2D25] flex flex-wrap items-center justify-between gap-4">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleLike}
              disabled={likePending}
              aria-pressed={liked}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                liked
                  ? 'bg-[#0F5132] dark:bg-[#10B981] text-white dark:text-[#052E1C] border-[#0F5132] dark:border-[#10B981]'
                  : 'bg-white dark:bg-[#101914] text-[#2D3B33] dark:text-[#C5D1CA] border-[#E2E6E3] dark:border-[#1F2D25] hover:border-[#0F5132]/40 dark:hover:border-[#34D399]/40'
              }`}
            >
              <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
              <span className="font-mono tabular-nums">{post.likesCount}</span>
              <span>Apresiasi</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(post)}
              aria-pressed={isBookmarked}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                isBookmarked
                  ? 'bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] border-[#0F5132]/30 dark:border-[#34D399]/30'
                  : 'bg-white dark:bg-[#101914] text-[#2D3B33] dark:text-[#C5D1CA] border-[#E2E6E3] dark:border-[#1F2D25] hover:border-[#0F5132]/40 dark:hover:border-[#34D399]/40'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
              <span>{isBookmarked ? 'Tersimpan' : 'Simpan'}</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `${post.title} — ${window.location.origin}${window.location.pathname}#baca/${post.slug}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] border border-[#0F5132]/20 dark:border-[#34D399]/20 rounded-lg hover:bg-[#DCE6DF] dark:hover:bg-[#1A2B21] transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                post.title
              )}&url=${encodeURIComponent(
                `${window.location.origin}${window.location.pathname}#baca/${post.slug}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#101914] text-[#2D3B33] dark:text-[#C5D1CA] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg hover:border-[#0F5132]/40 dark:hover:border-[#34D399]/40 transition-colors whitespace-nowrap"
            >
              <span>Bagikan X</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0F5132] dark:text-[#34D399]" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>{copied ? 'Disalin' : 'Salin Tautan'}</span>
            </button>
          </div>
        </div>

        {likeNotice && (
          <p className="mt-3 text-xs text-[#0F5132] dark:text-[#34D399]">{likeNotice}</p>
        )}

        {/* Prev / Next Navigation */}
        {(prevPost || nextPost) && (
          <nav
            aria-label="Navigasi antar artikel"
            className="grid sm:grid-cols-2 gap-4 mt-12"
          >
            {prevPost ? (
              <button
                type="button"
                onClick={() => onOpenPost(prevPost)}
                className="text-left p-5 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl hover:border-[#0F5132] dark:hover:border-[#34D399] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-[#4A5850] dark:text-[#94A39B] mb-1.5">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Tulisan lebih baru</span>
                </span>
                <p className="font-display text-base font-semibold text-[#0F1A14] dark:text-[#F1F5F2] line-clamp-2">
                  {prevPost.title}
                </p>
              </button>
            ) : (
              <div />
            )}

            {nextPost && (
              <button
                type="button"
                onClick={() => onOpenPost(nextPost)}
                className="text-left sm:text-right p-5 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl hover:border-[#0F5132] dark:hover:border-[#34D399] transition-colors cursor-pointer"
              >
                <span className="inline-flex items-center sm:justify-end gap-1.5 text-xs text-[#4A5850] dark:text-[#94A39B] mb-1.5">
                  <span>Tulisan sebelumnya</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
                <p className="font-display text-base font-semibold text-[#0F1A14] dark:text-[#F1F5F2] line-clamp-2">
                  {nextPost.title}
                </p>
              </button>
            )}
          </nav>
        )}

        {/* Related Articles */}
        {relatedPosts.length > 0 && (
          <section
            aria-labelledby="artikel-terkait-heading"
            className="mt-14 pt-10 border-t border-[#E2E6E3] dark:border-[#1F2D25]"
          >
            <div className="flex items-baseline justify-between gap-3 mb-6">
              <h2
                id="artikel-terkait-heading"
                className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]"
              >
                Artikel Terkait
              </h2>
              <span className="font-mono text-xs text-[#4A5850] dark:text-[#94A39B] tabular-nums">
                {relatedPosts.length} pilihan
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {relatedPosts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenPost(item)}
                  className="group text-left flex flex-col min-w-0 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl overflow-hidden hover:border-[#0F5132] dark:hover:border-[#34D399] transition-colors cursor-pointer"
                >
                  {item.coverImage && (
                    <div className="aspect-[4/3] w-full overflow-hidden border-b border-[#E2E6E3] dark:border-[#1F2D25]">
                      <SafeImage
                        src={item.coverImage}
                        alt={item.title}
                        fallbackLabel={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    </div>
                  )}
                  <div className="p-4 flex flex-col flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#4A5850] dark:text-[#94A39B] mb-2">
                      <span className="font-medium text-[#0F5132] dark:text-[#34D399]">
                        {item.category}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatDateId(item.publishedAt, 'short')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.readMinutes} mnt
                      </span>
                    </div>
                    <h3 className="font-display text-base font-semibold leading-snug text-[#0F1A14] dark:text-[#F1F5F2] group-hover:text-[#0F5132] dark:group-hover:text-[#34D399] transition-colors line-clamp-3">
                      {item.title}
                    </h3>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Comments Section */}
        <section className="mt-16 pt-10 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
          <div className="flex items-baseline justify-between mb-6">
            <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Komentar Pembaca
            </h2>
            <span className="font-mono text-xs text-[#4A5850] dark:text-[#94A39B] tabular-nums">
              {comments.length} tanggapan
            </span>
          </div>

          <form onSubmit={handleCommentSubmit} className="space-y-3 mb-10">
            <label htmlFor="comment-body" className="block text-sm font-medium text-[#2D3B33] dark:text-[#C5D1CA]">
              Tinggalkan catatan atau pertanyaan
            </label>
            <textarea
              id="comment-body"
              rows={3}
              value={commentBody}
              onChange={(e) => {
                setCommentBody(e.target.value);
                if (commentError) setCommentError('');
              }}
              placeholder="Tulis tanggapan atau pertanyaan seputar topik keuangan ini..."
              className="w-full px-4 py-3 text-sm bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
            />
            {commentError && (
              <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                {commentError}
              </p>
            )}
            <div className="flex flex-wrap items-center justify-between gap-3">
              {isCloudPost && !user ? (
                <button
                  type="button"
                  onClick={() => void onSignIn()}
                  className="text-xs font-medium text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  Masuk dengan Google untuk mengirim komentar
                </button>
              ) : (
                <span className="text-xs text-[#5C6B63] dark:text-[#94A39B]">
                  {isCloudPost
                    ? `Masuk sebagai ${user?.displayName || 'Pembaca'}`
                    : 'Tersimpan lokal di browser ini'}
                </span>
              )}
              <button
                type="submit"
                disabled={commentSubmitting}
                className="px-5 py-2 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {commentSubmitting ? 'Mengirim...' : 'Kirim Komentar'}
              </button>
            </div>
          </form>

          {comments.length === 0 ? (
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
              Belum ada komentar. Jadilah yang pertama berbagi tanggapan.
            </p>
          ) : (
            <div className="divide-y divide-[#E2E6E3] dark:divide-[#1F2D25]">
              {comments.map((c) => {
                const canDelete =
                  !isCloudPost ||
                  (user && (user.uid === c.authorId || user.email === ADMIN_EMAIL));
                return (
                  <div key={c.id} className="py-5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
                        <span className="font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                          {c.authorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{c.createdAtLabel}</span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(c)}
                          aria-label={`Hapus komentar dari ${c.authorName}`}
                          className="p-1 text-[#5C6B63] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-[#2D3B33] dark:text-[#C5D1CA] leading-relaxed whitespace-pre-line">
                      {c.body}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </article>
    </>
  );
}
