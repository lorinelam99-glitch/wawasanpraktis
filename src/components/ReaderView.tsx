import { useEffect, useMemo, useState } from 'react';
import {
  ArrowLeft,
  ArrowRight,
  ArrowUp,
  Bookmark,
  Check,
  ChevronDown,
  ChevronUp,
  Heart,
  Instagram,
  Link2,
  List,
  Printer,
  Share2,
  Trash2,
  X,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import type { BlogCategory, BlogComment, BlogPost } from '../types/blog';
import {
  extractTableOfContents,
  formatDateId,
  getRelatedPosts,
} from '../utils/blogLogic';
import { getCategoryDisplayLabel } from '../data/seedPosts';
import {
  formatCategoryByLang,
  formatDateEn,
  readCachedArticle,
  writeCachedArticle,
  type SiteLang,
  type TranslatedArticleText,
} from '../utils/i18n';
import { ArticleAudioPlayer } from './ArticleAudioPlayer';
import { ArticleAiSummary } from './ArticleAiSummary';
import { ArticleMiniCalculator } from './ArticleMiniCalculator';
import { InstagramQuoteModal } from './InstagramQuoteModal';
import { AdSenseSlot } from './AdSenseSlot';
import { STARTER_ARTICLES_EN } from '../data/starterArticlesEn';
import { MarkdownRenderer } from './MarkdownRenderer';
import { SafeImage } from './SafeImage';
import { EditorialCover } from './EditorialCover';
import { NewsletterForm } from './NewsletterForm';
import { categoryToNewsletterTopic } from '../utils/retentionLogic';
import {
  addCommentToCloud,
  checkUserLikedPost,
  deleteCommentFromCloud,
  fetchCommentsForPost,
  recordArticleViewInCloud,
  toggleLikeInCloud,
  ADMIN_EMAIL,
} from '../lib/firebase';

interface ReaderPrefs {
  fontSize: 'sm' | 'md' | 'lg' | 'xl';
  lineHeight: 'compact' | 'comfortable' | 'airy';
  tone: 'default' | 'sepia';
}

const STORAGE_READER_PREFS = 'wp_reader_prefs';
const FONT_SIZE_ORDER: ReaderPrefs['fontSize'][] = ['sm', 'md', 'lg', 'xl'];
const FONT_SIZE_LABELS: Record<ReaderPrefs['fontSize'], string> = {
  sm: 'Kecil',
  md: 'Normal',
  lg: 'Besar',
  xl: 'Ekstra',
};
const FONT_SIZE_CLASSES: Record<ReaderPrefs['fontSize'], string> = {
  sm: 'text-[15.5px] sm:text-[16px]',
  md: 'text-[17.5px] sm:text-[18.5px]',
  lg: 'text-[19.5px] sm:text-[20.5px]',
  xl: 'text-[21.5px] sm:text-[22.5px]',
};
const LINE_HEIGHT_CLASSES: Record<ReaderPrefs['lineHeight'], string> = {
  compact: 'leading-[1.64]',
  comfortable: 'leading-[1.82]',
  airy: 'leading-[2.02]',
};
const LINE_HEIGHT_LABELS: Record<ReaderPrefs['lineHeight'], string> = {
  compact: 'Rapat',
  comfortable: 'Nyaman',
  airy: 'Lega',
};
const DEFAULT_READER_PREFS: ReaderPrefs = {
  fontSize: 'md',
  lineHeight: 'comfortable',
  tone: 'default',
};

function readReaderPrefs(): ReaderPrefs {
  try {
    const raw = localStorage.getItem(STORAGE_READER_PREFS);
    if (!raw) return DEFAULT_READER_PREFS;
    const parsed = JSON.parse(raw) as Partial<ReaderPrefs>;
    return {
      fontSize:
        parsed.fontSize && FONT_SIZE_ORDER.includes(parsed.fontSize)
          ? parsed.fontSize
          : 'md',
      lineHeight:
        parsed.lineHeight === 'compact' ||
        parsed.lineHeight === 'comfortable' ||
        parsed.lineHeight === 'airy'
          ? parsed.lineHeight
          : 'comfortable',
      tone: parsed.tone === 'sepia' ? 'sepia' : 'default',
    };
  } catch {
    return DEFAULT_READER_PREFS;
  }
}

interface ReaderViewProps {
  post: BlogPost;
  allPublishedPosts: BlogPost[];
  isBookmarked: boolean;
  user: User | null;
  onBack: () => void;
  onOpenPost: (post: BlogPost) => void;
  onToggleBookmark: (post: BlogPost) => void;
  onSelectCategory: (cat: BlogCategory) => void;
  onSelectTag?: (tag: string) => void;
  onSignIn: () => Promise<void>;
  onPostLikesChanged: (postId: string, delta: number) => void;
  onEditPost?: (post: BlogPost) => void;
  onOpenCashflow?: () => void;
  lang?: SiteLang;
  usdToIdr?: number;
  onToggleLang?: () => void;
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
  onSelectTag,
  onSignIn,
  onPostLikesChanged,
  onEditPost,
  onOpenCashflow,
  lang = 'id',
  usdToIdr,
  onToggleLang,
}: ReaderViewProps) {
  const isEn = lang === 'en';
  const [progress, setProgress] = useState(0);
  const [copied, setCopied] = useState(false);
  const [quoteModalOpen, setQuoteModalOpen] = useState(false);
  const [liked, setLiked] = useState(false);
  const [likePending, setLikePending] = useState(false);
  const [likeNotice, setLikeNotice] = useState('');

  const [comments, setComments] = useState<BlogComment[]>([]);
  const [commentBody, setCommentBody] = useState('');
  const [commentError, setCommentError] = useState('');
  const [commentSubmitting, setCommentSubmitting] = useState(false);
  const [tocOpen, setTocOpen] = useState(true);
  const [readerPrefs, setReaderPrefs] = useState<ReaderPrefs>(() => readReaderPrefs());
  const [showFloating, setShowFloating] = useState(false);
  const [quickTocOpen, setQuickTocOpen] = useState(false);
  const [activeHeadingId, setActiveHeadingId] = useState('');
  const [translated, setTranslated] = useState<TranslatedArticleText | null>(null);
  const [txStatus, setTxStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [txError, setTxError] = useState('');

  useEffect(() => {
    if (!isEn) {
      setTranslated(null);
      setTxStatus('idle');
      setTxError('');
      return;
    }

    const cached = readCachedArticle(post);
    if (cached) {
      setTranslated(cached);
      setTxStatus('ready');
      setTxError('');
      return;
    }

    const controller = new AbortController();
    setTranslated(null);
    setTxStatus('loading');
    setTxError('');

    void (async () => {
      try {
        const resp = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            mode: 'article',
            targetLang: 'en',
            title: post.title,
            excerpt: post.excerpt,
            content: post.content,
          }),
          signal: controller.signal,
        });
        let json: { article?: TranslatedArticleText; error?: string } = {};
        try {
          json = (await resp.json()) as { article?: TranslatedArticleText; error?: string };
        } catch {
          // handled below
        }
        if (!resp.ok || !json.article) {
          throw new Error(json.error || 'Unable to translate article right now.');
        }
        if (controller.signal.aborted) return;
        writeCachedArticle(post, json.article);
        setTranslated(json.article);
        setTxStatus('ready');
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setTxStatus('error');
        setTxError(err instanceof Error ? err.message : 'Translation failed.');
      }
    })();

    return () => {
      controller.abort();
    };
  }, [isEn, post.id, post.title, post.excerpt, post.content]);

  const starterEn = isEn ? STARTER_ARTICLES_EN[post.slug] : undefined;
  const displayTitle = isEn
    ? translated?.title || starterEn?.title || post.title
    : post.title;
  const displayExcerpt = isEn
    ? translated?.excerpt || starterEn?.excerpt || post.excerpt
    : post.excerpt;
  const displayContent = isEn && translated ? translated.content : post.content;
  const displayCategory = formatCategoryByLang(
    post.category,
    lang,
    getCategoryDisplayLabel(post.category)
  );
  const formatPostDate = (iso: string, style: 'short' | 'long') =>
    isEn ? formatDateEn(iso, style) : formatDateId(iso, style);

  const isCloudPost = post.source === 'cloud';
  const canEdit =
    Boolean(user && user.emailVerified && user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()) &&
    Boolean(onEditPost);

  const tocItems = useMemo(
    () => extractTableOfContents(displayContent),
    [displayContent]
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
    setQuickTocOpen(false);
    setActiveHeadingId('');
  }, [post.id]);

  // Record one article read view per browser session for Studio analytics
  useEffect(() => {
    if (post.status !== 'published') return;
    const key = `wp_viewed_${post.id}`;
    try {
      if (sessionStorage.getItem(key) === '1') return;
      sessionStorage.setItem(key, '1');
    } catch {
      // continue even if sessionStorage is unavailable
    }
    void recordArticleViewInCloud(post.id);
  }, [post.id, post.status]);

  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_READER_PREFS, JSON.stringify(readerPrefs));
    } catch {
      // ignore storage errors
    }
  }, [readerPrefs]);

  useEffect(() => {
    if (!quickTocOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickTocOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [quickTocOpen]);

  useEffect(() => {
    const handleScroll = () => {
      const scrollTop = window.scrollY;
      const docHeight = document.documentElement.scrollHeight - window.innerHeight;
      if (docHeight <= 0) {
        setProgress(0);
      } else {
        setProgress(Math.min(100, Math.max(0, (scrollTop / docHeight) * 100)));
      }
      setShowFloating(scrollTop > 420);

      if (tocItems.length > 0) {
        let current = '';
        for (const item of tocItems) {
          const el = document.getElementById(item.id);
          if (el && el.getBoundingClientRect().top <= 140) {
            current = item.id;
          }
        }
        setActiveHeadingId(current || tocItems[0].id);
      }
    };
    window.addEventListener('scroll', handleScroll, { passive: true });
    handleScroll();
    return () => window.removeEventListener('scroll', handleScroll);
  }, [tocItems]);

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
    const url = `${window.location.origin}/baca/${encodeURIComponent(post.slug)}`;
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
        setLikeNotice(
          isEn
            ? 'Sign in with Google to like cloud articles.'
            : 'Masuk dengan Google untuk memberi apresiasi pada artikel cloud.'
        );
        return;
      }
      setLikePending(true);
      try {
        await toggleLikeInCloud(post.id, user, liked);
        const delta = liked ? -1 : 1;
        setLiked(!liked);
        onPostLikesChanged(post.id, delta);
      } catch {
        setLikeNotice(
          isEn
            ? 'Unable to save like. Please try again shortly.'
            : 'Gagal menyimpan apresiasi. Coba lagi sebentar.'
        );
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
      setCommentError(
        isEn
          ? 'Please write at least 2 characters to post a comment.'
          : 'Tulis minimal 2 karakter untuk mengirim komentar.'
      );
      return;
    }
    if (trimmed.length > 1500) {
      setCommentError(
        isEn
          ? 'Comments can be up to 1,500 characters.'
          : 'Komentar maksimal 1.500 karakter.'
      );
      return;
    }
    setCommentError('');
    setCommentSubmitting(true);

    try {
      if (isCloudPost) {
        if (!user) {
          setCommentError(
            isEn
              ? 'Please sign in with Google first to post a comment.'
              : 'Silakan masuk dengan Google terlebih dahulu untuk berkomentar.'
          );
          setCommentSubmitting(false);
          return;
        }
        const created = await addCommentToCloud(post.id, user, trimmed);
        setComments((prev) => [created, ...prev]);
        setCommentBody('');
      } else {
        const todayIso = new Date().toISOString().slice(0, 10);
        const localComment: BlogComment = {
          id: `local_${Date.now()}`,
          postId: post.id,
          authorId: user?.uid || 'local-reader',
          authorName: user?.displayName || (isEn ? 'Local Reader' : 'Pembaca Lokal'),
          body: trimmed,
          createdAtLabel: isEn ? formatDateEn(todayIso, 'short') : formatDateId(todayIso, 'short'),
        };
        const updated = [localComment, ...comments];
        setComments(updated);
        localStorage.setItem(`wp_comments_${post.id}`, JSON.stringify(updated));
        setCommentBody('');
      }
    } catch (err) {
      setCommentError(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Failed to post comment.'
            : 'Gagal mengirim komentar.'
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
        setCommentError(
          isEn
            ? 'You do not have permission to delete this comment.'
            : 'Anda tidak memiliki izin untuk menghapus komentar ini.'
        );
      }
    } else {
      const updated = comments.filter((c) => c.id !== comment.id);
      setComments(updated);
      localStorage.setItem(`wp_comments_${post.id}`, JSON.stringify(updated));
    }
  };

  const handleJumpToHeading = (id: string) => {
    setQuickTocOpen(false);
    const target = document.getElementById(id);
    if (target) {
      target.scrollIntoView({ behavior: 'smooth', block: 'start' });
    }
  };

  const fontSizeIdx = FONT_SIZE_ORDER.indexOf(readerPrefs.fontSize);
  const decreaseFontSize = () => {
    if (fontSizeIdx > 0) {
      setReaderPrefs((p) => ({ ...p, fontSize: FONT_SIZE_ORDER[fontSizeIdx - 1] }));
    }
  };
  const increaseFontSize = () => {
    if (fontSizeIdx < FONT_SIZE_ORDER.length - 1) {
      setReaderPrefs((p) => ({ ...p, fontSize: FONT_SIZE_ORDER[fontSizeIdx + 1] }));
    }
  };
  const cycleLineHeight = () => {
    setReaderPrefs((p) => ({
      ...p,
      lineHeight:
        p.lineHeight === 'compact'
          ? 'comfortable'
          : p.lineHeight === 'comfortable'
            ? 'airy'
            : 'compact',
    }));
  };
  const toggleSepia = () => {
    setReaderPrefs((p) => ({ ...p, tone: p.tone === 'sepia' ? 'default' : 'sepia' }));
  };

  const isSepia = readerPrefs.tone === 'sepia';

  return (
    <div className={isSepia ? 'reader-sepia transition-colors duration-300' : 'transition-colors duration-300'}>
      {/* Subtle reading progress indicator */}
      <div
        aria-hidden="true"
        className="fixed top-16 left-0 right-0 h-[2px] z-30 bg-transparent pointer-events-none print:hidden"
      >
        <div
          className="h-full bg-[#0B4F7A] dark:bg-[#14B8A6] transition-[width] duration-100"
          style={{ width: `${progress}%` }}
        />
      </div>

      <article className="max-w-3xl mx-auto px-5 sm:px-8 pt-10 sm:pt-14 pb-16 print:max-w-none print:px-0 print:pt-2 print:pb-4">
        <div className="flex items-center justify-between gap-4 mb-10 print:hidden">
          <button
            type="button"
            onClick={onBack}
            className="inline-flex items-center gap-2 text-sm font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors cursor-pointer"
          >
            <ArrowLeft className="w-4 h-4" />
            <span>{isEn ? 'Back' : 'Kembali'}</span>
          </button>

          {canEdit && onEditPost && (
            <button
              type="button"
              onClick={() => onEditPost(post)}
              className="text-sm font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
            >
              {isEn ? 'Edit Article' : 'Sunting Tulisan'}
            </button>
          )}
        </div>

        {/* Auto-translation status indicator for international readers */}
        {isEn && (txStatus === 'loading' || txStatus === 'error') && (
          <div
            role={txStatus === 'error' ? 'alert' : 'status'}
            className="mb-6 px-4 py-2.5 rounded-lg border border-[#DCE5EC] dark:border-[#1E344A] bg-[#F4F8FB] dark:bg-[#0C1B2A] text-xs text-[#4A6073] dark:text-[#96ACBF] flex flex-wrap items-center justify-between gap-2 print:hidden"
          >
            <span>
              {txStatus === 'loading'
                ? 'Translating this article into English automatically...'
                : txError || 'Unable to load English translation right now.'}
            </span>
            {onToggleLang && (
              <button
                type="button"
                onClick={onToggleLang}
                className="font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer whitespace-nowrap"
              >
                Read in Indonesian
              </button>
            )}
          </div>
        )}

        {/* Unboxed header metadata */}
        <header className="mb-10 pb-8 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6] mb-4">
            <button
              type="button"
              onClick={() => onSelectCategory(post.category)}
              className="font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
            >
              {displayCategory}
            </button>
            <span aria-hidden="true">·</span>
            <time dateTime={post.publishedAt} className="font-mono tabular-nums">
              {formatPostDate(post.publishedAt, 'long')}
            </time>
            <span aria-hidden="true">·</span>
            <span className="font-mono tabular-nums">
              {post.readMinutes} {isEn ? 'min read' : 'mnt baca'}
            </span>
            {post.status === 'draft' && (
              <>
                <span aria-hidden="true">·</span>
                <span className="font-medium text-amber-700 dark:text-amber-400">
                  {isEn ? 'Draft' : 'Draf'}
                </span>
              </>
            )}
          </div>

          <h1 className="font-display text-[clamp(2rem,4vw,2.85rem)] font-semibold leading-[1.15] tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA] mb-5">
            {displayTitle}
          </h1>

          <p className="text-lg text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed mb-6">
            {displayExcerpt}
          </p>

          <div className="flex flex-wrap items-center justify-between gap-3">
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1 text-sm text-[#263B4F] dark:text-[#C4D4E2]">
              <span>
                {isEn ? 'Author: ' : 'Penulis: '}
                <span className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">{post.authorName}</span>
              </span>
              <span aria-hidden="true" className="text-[#C6D4E0] dark:text-[#2A435C]">·</span>
              <span className="text-[#4A6073] dark:text-[#8DA3B6]">
                {isEn ? 'Published ' : 'Terbit '}
                <time dateTime={post.publishedAt} className="font-mono tabular-nums text-[#263B4F] dark:text-[#C4D4E2]">
                  {formatPostDate(post.publishedAt, 'long')}
                </time>
              </span>
            </div>

            {/* Reading Comfort Controls: Font Size, Line Spacing, Sepia, Print */}
            <div
              role="group"
              aria-label={isEn ? 'Reading comfort settings' : 'Pengaturan kenyamanan baca'}
              className="inline-flex flex-wrap items-center gap-1 rounded-lg border border-[#DCE5EC] dark:border-[#1E344A] sepia-border bg-white/75 dark:bg-[#0F1E2E]/85 p-1 text-xs print:hidden"
            >
              <button
                type="button"
                onClick={decreaseFontSize}
                disabled={fontSizeIdx <= 0}
                aria-label={isEn ? 'Decrease font size' : 'Perkecil ukuran huruf'}
                title={isEn ? 'Decrease font size' : 'Perkecil huruf'}
                className="px-2 py-1 rounded font-semibold text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#EDF4F8] dark:hover:bg-[#1B344B] disabled:opacity-35 cursor-pointer"
              >
                A-
              </button>
              <span
                aria-live="polite"
                className="px-1 font-mono text-[10.5px] text-[#5E7385] dark:text-[#8DA3B6] min-w-[44px] text-center"
              >
                {isEn
                  ? readerPrefs.fontSize === 'sm'
                    ? 'Small'
                    : readerPrefs.fontSize === 'md'
                      ? 'Medium'
                      : readerPrefs.fontSize === 'lg'
                        ? 'Large'
                        : 'Extra'
                  : FONT_SIZE_LABELS[readerPrefs.fontSize]}
              </span>
              <button
                type="button"
                onClick={increaseFontSize}
                disabled={fontSizeIdx >= FONT_SIZE_ORDER.length - 1}
                aria-label={isEn ? 'Increase font size' : 'Perbesar ukuran huruf'}
                title={isEn ? 'Increase font size' : 'Perbesar huruf'}
                className="px-2 py-1 rounded font-semibold text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#EDF4F8] dark:hover:bg-[#1B344B] disabled:opacity-35 cursor-pointer"
              >
                A+
              </button>

              <span aria-hidden="true" className="w-px h-4 bg-[#DCE5EC] dark:bg-[#1E344A] mx-0.5" />

              <button
                type="button"
                onClick={cycleLineHeight}
                aria-label={
                  isEn
                    ? 'Toggle line spacing'
                    : `Ubah jarak baris (saat ini ${LINE_HEIGHT_LABELS[readerPrefs.lineHeight]})`
                }
                title={isEn ? 'Toggle line spacing' : 'Ubah jarak baris'}
                className="px-2 py-1 rounded text-[11px] font-medium text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#EDF4F8] dark:hover:bg-[#1B344B] cursor-pointer whitespace-nowrap"
              >
                {isEn
                  ? `Spacing: ${
                      readerPrefs.lineHeight === 'compact'
                        ? 'Tight'
                        : readerPrefs.lineHeight === 'comfortable'
                          ? 'Normal'
                          : 'Airy'
                    }`
                  : `Spasi: ${LINE_HEIGHT_LABELS[readerPrefs.lineHeight]}`}
              </button>

              <span aria-hidden="true" className="w-px h-4 bg-[#DCE5EC] dark:bg-[#1E344A] mx-0.5" />

              <button
                type="button"
                onClick={toggleSepia}
                aria-pressed={isSepia}
                aria-label={isEn ? 'Toggle warm sepia paper mode' : 'Aktifkan mode kertas hangat sepia'}
                title={isEn ? 'Warm paper mode (Sepia)' : 'Mode kertas hangat (Sepia)'}
                className={`px-2 py-1 rounded text-[11px] font-medium cursor-pointer transition-colors whitespace-nowrap ${
                  isSepia
                    ? 'bg-[#E5D7BC] text-[#2C241B]'
                    : 'text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#EDF4F8] dark:hover:bg-[#1B344B]'
                }`}
              >
                Sepia
              </button>
            </div>
          </div>
        </header>

        {post.coverImage && (
          <figure className="mb-12 print:mb-6">
            <div className="rounded-[4px] overflow-hidden bg-[#E8EEF3] dark:bg-[#0D1C2B] aspect-[4/3]">
              <SafeImage
                src={post.coverImage}
                alt={post.title}
                fallbackLabel={post.title}
                priority
                width={880}
                height={660}
                className="w-full h-full object-cover"
              />
            </div>
          </figure>
        )}

        {/* Audio Player (Text-to-Speech ID / EN) */}
        {(!isEn || txStatus !== 'loading') && (
          <div className="print:hidden">
            <ArticleAudioPlayer
              postId={post.id}
              title={displayTitle}
              excerpt={displayExcerpt}
              content={displayContent}
              readMinutes={post.readMinutes}
              lang={lang}
            />
          </div>
        )}

        {/* Automatic AI Article Summary (Gemini) */}
        {(!isEn || txStatus !== 'loading') && (
          <ArticleAiSummary
            postId={post.id}
            title={displayTitle}
            category={displayCategory}
            content={displayContent}
            lang={lang}
          />
        )}

        {/* Essay Prose */}
        <section aria-label={isEn ? 'Article content' : 'Isi artikel'}>
          {tocItems.length >= 2 && (
            <nav
              aria-label={isEn ? 'Table of contents' : 'Daftar isi'}
              className="mb-10 border-y border-[#D5DFE8] dark:border-[#1A2D40] py-4 print:hidden"
            >
              <button
                type="button"
                onClick={() => setTocOpen((prev) => !prev)}
                aria-expanded={tocOpen}
                className="w-full flex items-center justify-between gap-3 text-left cursor-pointer"
              >
                <span className="inline-flex items-center gap-2 text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  <List className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
                  <span>{isEn ? 'Table of Contents' : 'Daftar Isi'}</span>
                </span>
                <span className="inline-flex items-center gap-2 text-xs text-[#5E7385] dark:text-[#8DA3B6] font-mono tabular-nums">
                  <span>{tocItems.length} {isEn ? 'sections' : 'bagian'}</span>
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
                  <ol className="mt-3 pt-3 border-t border-[#DCE5EC] dark:border-[#1E344A] space-y-1.5">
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
                            className="w-full text-left text-sm leading-snug text-[#263B4F] dark:text-[#C4D4E2] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors py-0.5 cursor-pointer flex items-baseline gap-2 min-w-0"
                          >
                            <span className="font-mono text-[11px] text-[#5E7385] dark:text-[#768EA3] tabular-nums shrink-0">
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

          <MarkdownRenderer
            content={displayContent}
            textSizeClass={FONT_SIZE_CLASSES[readerPrefs.fontSize]}
            lineHeightClass={LINE_HEIGHT_CLASSES[readerPrefs.lineHeight]}
          />
        </section>

        {/* Print-only article footer attribution */}
        <footer className="hidden print:block mt-10 pt-4 border-t border-[#CBD5E1] text-xs text-[#475569]">
          <p className="font-medium text-[#0B1B2B]">{displayTitle}</p>
          <p>
            {isEn ? 'Published on Wawasan Praktis (wawasanpraktis.com)' : 'Diterbitkan di Wawasan Praktis (wawasanpraktis.com)'} · {formatPostDate(post.publishedAt, 'long')}
          </p>
        </footer>

        {/* Clickable Tags */}
        {post.tags.length > 0 && (
          <div className="mt-12 pt-6 border-t border-[#DCE5EC] dark:border-[#1E344A] sepia-border flex flex-wrap items-center gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6] print:hidden">
            <span>{isEn ? 'Related topics:' : 'Topik terkait:'}</span>
            {post.tags.map((tag) =>
              onSelectTag ? (
                <button
                  key={tag}
                  type="button"
                  onClick={() => onSelectTag(tag)}
                  className="px-2.5 py-1 rounded-md border border-[#DCE5EC] dark:border-[#1E344A] sepia-border bg-white/70 dark:bg-[#0F1E2E] font-medium text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] hover:text-[#0B4F7A] dark:hover:border-[#2DD4BF] dark:hover:text-[#2DD4BF] transition-colors cursor-pointer"
                >
                  #{tag}
                </button>
              ) : (
                <span
                  key={tag}
                  className="px-2.5 py-1 rounded-md border border-[#DCE5EC] dark:border-[#1E344A] font-medium text-[#263B4F] dark:text-[#C4D4E2]"
                >
                  #{tag}
                </span>
              )
            )}
          </div>
        )}

        {/* Reader Actions */}
        <div className="mt-8 py-5 border-y border-[#DCE5EC] dark:border-[#1E344A] sepia-border flex flex-wrap items-center justify-between gap-4 print:hidden">
          <div className="flex flex-wrap items-center gap-3">
            <button
              type="button"
              onClick={handleToggleLike}
              disabled={likePending}
              aria-pressed={liked}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                liked
                  ? 'bg-[#0B4F7A] dark:bg-[#14B8A6] text-white dark:text-[#04252C] border-[#0B4F7A] dark:border-[#14B8A6]'
                  : 'bg-white dark:bg-[#0F1E2E] text-[#263B4F] dark:text-[#C4D4E2] border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40'
              }`}
            >
              <Heart className="w-4 h-4" fill={liked ? 'currentColor' : 'none'} />
              <span className="font-mono tabular-nums">{post.likesCount}</span>
              <span>{isEn ? 'Like' : 'Apresiasi'}</span>
            </button>

            <button
              type="button"
              onClick={() => onToggleBookmark(post)}
              aria-pressed={isBookmarked}
              className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border transition-colors cursor-pointer ${
                isBookmarked
                  ? 'bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] border-[#0B4F7A]/30 dark:border-[#2DD4BF]/30'
                  : 'bg-white dark:bg-[#0F1E2E] text-[#263B4F] dark:text-[#C4D4E2] border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40'
              }`}
            >
              <Bookmark className="w-4 h-4" fill={isBookmarked ? 'currentColor' : 'none'} />
              <span>
                {isEn
                  ? isBookmarked
                    ? 'Saved'
                    : 'Save'
                  : isBookmarked
                    ? 'Tersimpan'
                    : 'Simpan'}
              </span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => setQuoteModalOpen(true)}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] text-white dark:text-[#041824] rounded-lg transition-colors whitespace-nowrap cursor-pointer"
            >
              <Instagram className="w-3.5 h-3.5" />
              <span>{isEn ? 'IG Quote Card' : 'Kartu Instagram'}</span>
            </button>

            <a
              href={`https://wa.me/?text=${encodeURIComponent(
                `${displayTitle} — ${window.location.origin}/baca/${encodeURIComponent(post.slug)}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/20 dark:border-[#2DD4BF]/20 rounded-lg hover:bg-[#DCEAF2] dark:hover:bg-[#1B344B] transition-colors whitespace-nowrap"
            >
              <Share2 className="w-3.5 h-3.5" />
              <span>WhatsApp</span>
            </a>

            <a
              href={`https://twitter.com/intent/tweet?text=${encodeURIComponent(
                displayTitle
              )}&url=${encodeURIComponent(
                `${window.location.origin}/baca/${encodeURIComponent(post.slug)}`
              )}`}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] text-[#263B4F] dark:text-[#C4D4E2] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40 transition-colors whitespace-nowrap"
            >
              <span>{isEn ? 'Share on X' : 'Bagikan X'}</span>
            </a>

            <button
              type="button"
              onClick={handleCopyLink}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors whitespace-nowrap cursor-pointer"
            >
              {copied ? <Check className="w-3.5 h-3.5 text-[#0B4F7A] dark:text-[#2DD4BF]" /> : <Link2 className="w-3.5 h-3.5" />}
              <span>
                {isEn
                  ? copied
                    ? 'Copied'
                    : 'Copy Link'
                  : copied
                    ? 'Disalin'
                    : 'Salin Tautan'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] transition-colors whitespace-nowrap cursor-pointer"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>{isEn ? 'Print / PDF' : 'Cetak / PDF'}</span>
            </button>
          </div>
        </div>

        {likeNotice && (
          <p className="mt-3 text-xs text-[#0B4F7A] dark:text-[#2DD4BF] print:hidden">{likeNotice}</p>
        )}

        {/* Contextual Interactive Mini Calculator & Buku Keuangan CTA */}
        <ArticleMiniCalculator
          category={post.category}
          lang={lang}
          usdToIdr={usdToIdr}
          onOpenCashflow={onOpenCashflow}
        />

        {/* Frictionless Inline Newsletter Signup */}
        <NewsletterForm
          variant="inline"
          source="article"
          defaultTopic={categoryToNewsletterTopic(post.category)}
          user={user}
          lang={lang}
        />

        {/* Prev / Next Navigation — clean hairline columns */}
        {(prevPost || nextPost) && (
          <nav
            aria-label={isEn ? 'Article navigation' : 'Navigasi antar artikel'}
            className="grid sm:grid-cols-2 mt-12 border-y border-[#D5DFE8] dark:border-[#1A2D40] divide-y sm:divide-y-0 sm:divide-x divide-[#D5DFE8] dark:divide-[#1A2D40] print:hidden"
          >
            {prevPost ? (
              <button
                type="button"
                onClick={() => onOpenPost(prevPost)}
                className="text-left py-6 sm:pr-6 group cursor-pointer"
              >
                <span className="inline-flex items-center gap-1.5 text-xs text-[#4A6073] dark:text-[#8DA3B6] mb-1.5">
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>{isEn ? 'Newer article' : 'Tulisan lebih baru'}</span>
                </span>
                <p className="font-display text-[1.1rem] font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors line-clamp-2">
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
                className="text-left sm:text-right py-6 sm:pl-6 group cursor-pointer"
              >
                <span className="inline-flex items-center sm:justify-end gap-1.5 text-xs text-[#4A6073] dark:text-[#8DA3B6] mb-1.5">
                  <span>{isEn ? 'Previous article' : 'Tulisan sebelumnya'}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </span>
                <p className="font-display text-[1.1rem] font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors line-clamp-2">
                  {nextPost.title}
                </p>
              </button>
            )}
          </nav>
        )}

        <AdSenseSlot
          lang={lang}
          isAdmin={Boolean(
            user &&
              user.emailVerified &&
              user.email?.toLowerCase() === ADMIN_EMAIL.toLowerCase()
          )}
          placement="reader"
        />

        {/* Related Articles — unboxed editorial grid */}
        {relatedPosts.length > 0 && (
          <section
            aria-labelledby="artikel-terkait-heading"
            className="mt-14 print:hidden"
          >
            <div className="flex items-baseline justify-between gap-3 pb-3 mb-7 border-b border-[#0B1B2B]/15 dark:border-[#F0F6FA]/15">
              <h2
                id="artikel-terkait-heading"
                className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]"
              >
                {isEn ? 'Related Articles' : 'Artikel Terkait'}
              </h2>
              <span className="font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums">
                {relatedPosts.length} {isEn ? 'picks' : 'pilihan'}
              </span>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-x-6 gap-y-8">
              {relatedPosts.map((item) => (
                <button
                  key={item.id}
                  type="button"
                  onClick={() => onOpenPost(item)}
                  className="group text-left flex flex-col min-w-0 cursor-pointer"
                >
                  <div className="aspect-[4/3] w-full rounded-[3px] overflow-hidden bg-[#E8EEF3] dark:bg-[#0D1C2B]">
                    {item.coverImage ? (
                      <SafeImage
                        src={item.coverImage}
                        alt={item.title}
                        fallbackLabel={item.title}
                        className="w-full h-full object-cover group-hover:scale-[1.02] transition-transform duration-300"
                      />
                    ) : (
                      <EditorialCover
                        category={item.category}
                        title={item.title}
                        readMinutes={item.readMinutes}
                        lang={lang}
                        className="group-hover:scale-[1.015] transition-transform duration-300"
                      />
                    )}
                  </div>
                  <div className="pt-3 flex flex-col flex-1 min-w-0">
                    <div className="flex flex-wrap items-center gap-x-1.5 gap-y-0.5 text-[11px] text-[#4A6073] dark:text-[#8DA3B6] mb-1.5">
                      <span className="font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]">
                        {formatCategoryByLang(item.category, lang, getCategoryDisplayLabel(item.category))}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {formatPostDate(item.publishedAt, 'short')}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">
                        {item.readMinutes} {isEn ? 'min' : 'mnt'}
                      </span>
                    </div>
                    <h3 className="font-display text-[1.08rem] font-semibold leading-snug text-[#0B1B2B] dark:text-[#F0F6FA] group-hover:text-[#0B4F7A] dark:group-hover:text-[#2DD4BF] transition-colors line-clamp-3">
                      {item.title}
                    </h3>
                  </div>
                </button>
              ))}
            </div>
          </section>
        )}

        {/* Comments Section */}
        <section className="mt-16 pt-10 border-t border-[#DCE5EC] dark:border-[#1E344A] print:hidden">
          <div className="flex items-baseline justify-between mb-6">
            <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Reader Comments' : 'Komentar Pembaca'}
            </h2>
            <span className="font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums">
              {comments.length} {isEn ? 'replies' : 'tanggapan'}
            </span>
          </div>

          <form onSubmit={handleCommentSubmit} className="space-y-3 mb-10">
            <label htmlFor="comment-body" className="block text-sm font-medium text-[#263B4F] dark:text-[#C4D4E2]">
              {isEn ? 'Leave a note or question' : 'Tinggalkan catatan atau pertanyaan'}
            </label>
            <textarea
              id="comment-body"
              rows={3}
              value={commentBody}
              onChange={(e) => {
                setCommentBody(e.target.value);
                if (commentError) setCommentError('');
              }}
              placeholder={
                isEn
                  ? 'Share your thoughts or ask a question about this finance topic...'
                  : 'Tulis tanggapan atau pertanyaan seputar topik keuangan ini...'
              }
              className="w-full px-4 py-3 text-sm bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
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
                  className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                >
                  {isEn
                    ? 'Sign in with Google to post a comment'
                    : 'Masuk dengan Google untuk mengirim komentar'}
                </button>
              ) : (
                <span className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                  {isCloudPost
                    ? isEn
                      ? `Signed in as ${user?.displayName || 'Reader'}`
                      : `Masuk sebagai ${user?.displayName || 'Pembaca'}`
                    : isEn
                      ? 'Saved locally in this browser'
                      : 'Tersimpan lokal di browser ini'}
                </span>
              )}
              <button
                type="submit"
                disabled={commentSubmitting}
                className="px-5 py-2 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-60 rounded-lg transition-colors cursor-pointer"
              >
                {commentSubmitting
                  ? isEn
                    ? 'Posting...'
                    : 'Mengirim...'
                  : isEn
                    ? 'Post Comment'
                    : 'Kirim Komentar'}
              </button>
            </div>
          </form>

          {comments.length === 0 ? (
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
              {isEn
                ? 'No comments yet. Be the first to share your thoughts.'
                : 'Belum ada komentar. Jadilah yang pertama berbagi tanggapan.'}
            </p>
          ) : (
            <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A]">
              {comments.map((c) => {
                const canDelete =
                  !isCloudPost ||
                  (user && (user.uid === c.authorId || user.email === ADMIN_EMAIL));
                return (
                  <div key={c.id} className="py-5 space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <div className="flex items-center gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                        <span className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                          {c.authorName}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{c.createdAtLabel}</span>
                      </div>
                      {canDelete && (
                        <button
                          type="button"
                          onClick={() => void handleDeleteComment(c)}
                          aria-label={
                            isEn
                              ? `Delete comment from ${c.authorName}`
                              : `Hapus komentar dari ${c.authorName}`
                          }
                          className="p-1 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      )}
                    </div>
                    <p className="text-sm text-[#263B4F] dark:text-[#C4D4E2] leading-relaxed whitespace-pre-line">
                      {c.body}
                    </p>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </article>

      {/* Floating Quick TOC & Back-to-Top controls */}
      {showFloating && (
        <div className="fixed bottom-6 right-5 sm:right-8 z-30 flex flex-col items-end gap-2 print:hidden">
          {quickTocOpen && tocItems.length >= 2 && (
            <div
              role="dialog"
              aria-label={isEn ? 'Quick table of contents' : 'Daftar isi cepat'}
              className="w-72 max-w-[82vw] max-h-80 overflow-y-auto rounded-xl border border-[#DCE5EC] dark:border-[#1E344A] bg-white dark:bg-[#0F1E2E] shadow-xl p-4 space-y-2"
            >
              <div className="flex items-center justify-between gap-2 pb-2 border-b border-[#DCE5EC] dark:border-[#1E344A]">
                <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                  {isEn ? 'Quick Outline' : 'Daftar Isi Cepat'}
                </span>
                <button
                  type="button"
                  onClick={() => setQuickTocOpen(false)}
                  aria-label={isEn ? 'Close quick outline' : 'Tutup daftar isi cepat'}
                  className="p-0.5 text-[#5E7385] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
              <ol className="space-y-1">
                {tocItems.map((item) => {
                  const isActive = activeHeadingId === item.id;
                  return (
                    <li key={`quick-${item.id}`} className={item.level === 3 ? 'pl-3' : undefined}>
                      <button
                        type="button"
                        onClick={() => handleJumpToHeading(item.id)}
                        className={`w-full text-left text-xs leading-snug py-1 px-2 rounded-md transition-colors cursor-pointer ${
                          isActive
                            ? 'bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] font-semibold'
                            : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
                        }`}
                      >
                        {item.text}
                      </button>
                    </li>
                  );
                })}
              </ol>
            </div>
          )}

          <div className="flex items-center gap-2">
            {tocItems.length >= 2 && (
              <button
                type="button"
                onClick={() => setQuickTocOpen((prev) => !prev)}
                aria-expanded={quickTocOpen}
                aria-label={isEn ? 'Open quick outline' : 'Buka daftar isi cepat'}
                title={isEn ? 'Quick Outline' : 'Daftar Isi Cepat'}
                className="btn-press inline-flex items-center gap-1.5 px-3 py-2.5 rounded-full border border-[#DCE5EC] dark:border-[#1E344A] bg-white/95 dark:bg-[#0F1E2E]/95 text-[#0B1B2B] dark:text-[#F0F6FA] shadow-md backdrop-blur-sm hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] text-xs font-medium cursor-pointer"
              >
                <List className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />
                <span className="hidden sm:inline">{isEn ? 'Outline' : 'Daftar Isi'}</span>
              </button>
            )}

            <button
              type="button"
              onClick={() => window.scrollTo({ top: 0, behavior: 'smooth' })}
              aria-label={isEn ? 'Back to top' : 'Kembali ke atas'}
              title={isEn ? 'Back to top' : 'Kembali ke atas'}
              className="btn-press p-2.5 rounded-full border border-[#DCE5EC] dark:border-[#1E344A] bg-white/95 dark:bg-[#0F1E2E]/95 text-[#0B1B2B] dark:text-[#F0F6FA] shadow-md backdrop-blur-sm hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] cursor-pointer"
            >
              <ArrowUp className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" />
            </button>
          </div>
        </div>
      )}

      <InstagramQuoteModal
        open={quoteModalOpen}
        onClose={() => setQuoteModalOpen(false)}
        articleTitle={displayTitle}
        articleSlug={post.slug}
        articleExcerpt={displayExcerpt}
        articleContent={displayContent}
        categoryLabel={displayCategory}
        authorName={post.authorName}
        lang={lang}
      />
    </div>
  );
}
