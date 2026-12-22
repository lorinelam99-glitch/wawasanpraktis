import { lazy, Suspense, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Globe, X } from 'lucide-react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  bulkUpdatePostsAuthorName,
  deletePostFromCloud,
  fetchAuthorPosts,
  fetchPublishedPosts,
  fetchUserBookmarks,
  isAdminUser,
  savePostToCloud,
  signInWithGoogle,
  signOutUser,
  testConnection,
  toggleBookmarkInCloud,
} from './lib/firebase';
import type {
  BlogCategory,
  BlogPost,
  PostDraftInput,
  SortOption,
  ViewRoute,
} from './types/blog';
import { validatePostInput } from './utils/blogLogic';
import { Header } from './components/Header';
import { Footer } from './components/Footer';
import { HomeView } from './components/HomeView';
import { applyPageSeo, getViewPath, parseLocationRoute } from './utils/seo';
import { STARTER_ARTICLES } from './data/starterArticles';
import { STARTER_ARTICLES_EN } from './data/starterArticlesEn';
import { DEFAULT_USD_TO_IDR } from './utils/currency';
import {
  getCountryDisplayName,
  readCachedCard,
  writeCachedCard,
  type SiteLang,
  type TranslatedCardText,
} from './utils/i18n';

const ArticlesView = lazy(() =>
  import('./components/ArticlesView').then((m) => ({ default: m.ArticlesView }))
);
const CategoriesView = lazy(() =>
  import('./components/CategoriesView').then((m) => ({ default: m.CategoriesView }))
);
const ArchiveView = lazy(() =>
  import('./components/ArchiveView').then((m) => ({ default: m.ArchiveView }))
);
const AboutView = lazy(() =>
  import('./components/AboutView').then((m) => ({ default: m.AboutView }))
);
const ReaderView = lazy(() =>
  import('./components/ReaderView').then((m) => ({ default: m.ReaderView }))
);
const StudioView = lazy(() =>
  import('./components/StudioView').then((m) => ({ default: m.StudioView }))
);
const CashflowView = lazy(() =>
  import('./components/CashflowView').then((m) => ({ default: m.CashflowView }))
);
const LegalView = lazy(() =>
  import('./components/LegalView').then((m) => ({ default: m.LegalView }))
);

const STORAGE_THEME = 'wp_theme';
const STORAGE_BOOKMARKS = 'wp_bookmarks';
const STORAGE_LANG = 'wp_lang_pref';
const STORAGE_CLOUD_POSTS = 'wp_cached_cloud_posts_v1';
const STORAGE_LOCAL_LIKES = 'wp_local_likes_v1';

function resolveClientOgImage(origin: string, coverImage?: string): string {
  const trimmed = (coverImage || '').trim();
  if (/^\/media\/[a-zA-Z0-9_\-]{6,128}$/.test(trimmed)) return `${origin}${trimmed}`;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+\.(jpg|jpeg|png|webp)$/i.test(trimmed)) {
    return `${origin}${trimmed}`;
  }
  if (/^https:\/\//i.test(trimmed)) return trimmed;
  return `${origin}/assets/og-logo.jpg`;
}

interface InitialPreloadedPost {
  id?: unknown;
  title?: unknown;
  slug?: unknown;
  excerpt?: unknown;
  content?: unknown;
  category?: unknown;
  coverImage?: unknown;
  tags?: unknown;
  readMinutes?: unknown;
  status?: unknown;
  featured?: unknown;
  authorId?: unknown;
  authorName?: unknown;
  publishedAt?: unknown;
  likesCount?: unknown;
}

function normalizePreloadedPosts(raw: unknown): BlogPost[] {
  if (!Array.isArray(raw)) return [];
  const validCategories = new Set<BlogCategory>([
    'Arus Kas',
    'Investasi',
    'Perencanaan',
    'Pajak & Proteksi',
  ]);
  const out: BlogPost[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const p = item as InitialPreloadedPost;
    const id = typeof p.id === 'string' ? p.id.trim() : '';
    const slug = typeof p.slug === 'string' ? p.slug.trim() : '';
    const title = typeof p.title === 'string' ? p.title.trim() : '';
    if (!id || !slug || !title) continue;
    const category =
      typeof p.category === 'string' && validCategories.has(p.category as BlogCategory)
        ? (p.category as BlogCategory)
        : 'Arus Kas';
    out.push({
      id,
      title,
      slug,
      excerpt: typeof p.excerpt === 'string' ? p.excerpt : '',
      content: typeof p.content === 'string' ? p.content : '',
      category,
      coverImage: typeof p.coverImage === 'string' ? p.coverImage : '',
      tags: Array.isArray(p.tags)
        ? p.tags.filter((t): t is string => typeof t === 'string').slice(0, 8)
        : [],
      readMinutes: typeof p.readMinutes === 'number' && p.readMinutes > 0 ? p.readMinutes : 4,
      status: p.status === 'draft' ? 'draft' : 'published',
      featured: Boolean(p.featured),
      authorId: typeof p.authorId === 'string' ? p.authorId : '',
      authorName: typeof p.authorName === 'string' && p.authorName ? p.authorName : 'Wawasan Praktis',
      publishedAt: typeof p.publishedAt === 'string' && p.publishedAt ? p.publishedAt : '2026-12-01',
      likesCount: typeof p.likesCount === 'number' && p.likesCount >= 0 ? p.likesCount : 0,
      source: 'cloud',
    });
  }
  return out;
}

function readInitialCloudPosts(): BlogPost[] {
  try {
    const win = window as Window & { __WP_INITIAL_POSTS__?: unknown };
    if (Array.isArray(win.__WP_INITIAL_POSTS__) && win.__WP_INITIAL_POSTS__.length > 0) {
      const preloaded = normalizePreloadedPosts(win.__WP_INITIAL_POSTS__);
      if (preloaded.length > 0) return preloaded;
    }
  } catch {
    // ignore preload read errors
  }
  try {
    const cached = localStorage.getItem(STORAGE_CLOUD_POSTS);
    if (cached) {
      return normalizePreloadedPosts(JSON.parse(cached));
    }
  } catch {
    // ignore storage read errors
  }
  return [];
}

function writeCachedCloudPosts(posts: BlogPost[]): void {
  try {
    const publishedOnly = posts
      .filter((p) => p.status === 'published' && p.source === 'cloud')
      .slice(0, 30);
    localStorage.setItem(STORAGE_CLOUD_POSTS, JSON.stringify(publishedOnly));
  } catch {
    // ignore storage quota errors
  }
}

function readJson<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key);
    return raw ? (JSON.parse(raw) as T) : fallback;
  } catch {
    return fallback;
  }
}

export default function App() {
  const [isDark, setIsDark] = useState<boolean>(() => {
    try {
      return localStorage.getItem(STORAGE_THEME) === 'dark';
    } catch {
      return false;
    }
  });

  const [view, setView] = useState<ViewRoute>(() => {
    try {
      const parsed = parseLocationRoute(window.location.pathname, window.location.hash);
      return parsed ? parsed.view : 'not-found';
    } catch {
      return 'beranda';
    }
  });
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory | 'Semua'>('Semua');
  const [sortBy, setSortBy] = useState<SortOption>('terbaru');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const isAdmin = isAdminUser(user);
  const [cloudPosts, setCloudPosts] = useState<BlogPost[]>(() => readInitialCloudPosts());
  const [hasLoadedPublic, setHasLoadedPublic] = useState(false);
  const [localLikeDeltas, setLocalLikeDeltas] = useState<Record<string, number>>(() =>
    readJson<Record<string, number>>(STORAGE_LOCAL_LIKES, {})
  );
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_BOOKMARKS, [])
  );
  const [notice, setNotice] = useState('');
  const [lang, setLang] = useState<SiteLang>(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('lang');
      if (param === 'en' || param === 'id') return param;
      const saved = localStorage.getItem(STORAGE_LANG);
      if (saved === 'en' || saved === 'id') return saved;
    } catch {
      // ignore storage/url errors
    }
    return 'id';
  });
  const [autoGeoBanner, setAutoGeoBanner] = useState<{ countryCode: string } | null>(null);
  const [cardTranslations, setCardTranslations] = useState<Record<string, TranslatedCardText>>({});
  const [usdToIdr, setUsdToIdr] = useState<number>(DEFAULT_USD_TO_IDR);
  const fxFetchedRef = useRef(false);

  const showNotice = useCallback((msg: string) => {
    setNotice(msg);
    window.setTimeout(() => {
      setNotice((curr) => (curr === msg ? '' : curr));
    }, 3200);
  }, []);

  // Apply dark mode class on <html>
  useEffect(() => {
    document.documentElement.classList.toggle('dark', isDark);
    try {
      localStorage.setItem(STORAGE_THEME, isDark ? 'dark' : 'light');
    } catch {
      // ignore storage errors
    }
  }, [isDark]);

  // Sync <html lang> attribute
  useEffect(() => {
    document.documentElement.lang = lang;
  }, [lang]);

  // Auto-detect US / international visitors via /api/geo when no manual preference is saved
  useEffect(() => {
    try {
      const param = new URLSearchParams(window.location.search).get('lang');
      if (param === 'en' || param === 'id') {
        localStorage.setItem(STORAGE_LANG, param);
        return;
      }
      const saved = localStorage.getItem(STORAGE_LANG);
      if (saved === 'en' || saved === 'id') return;
    } catch {
      // ignore
    }

    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch('/api/geo');
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as {
          countryCode?: string;
          isForeign?: boolean;
          recommendedLang?: string;
          usdToIdr?: number;
        };
        if (cancelled) return;
        if (
          typeof data.usdToIdr === 'number' &&
          Number.isFinite(data.usdToIdr) &&
          data.usdToIdr >= 10000 &&
          data.usdToIdr <= 30000
        ) {
          setUsdToIdr(data.usdToIdr);
          fxFetchedRef.current = true;
        }
        if (data.isForeign && data.recommendedLang === 'en') {
          setLang('en');
          setAutoGeoBanner({ countryCode: data.countryCode || 'US' });
        }
      } catch {
        // stay in Indonesian on network errors
      }
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  // Fetch live USD/IDR rate once when English mode is active and /api/geo was skipped
  useEffect(() => {
    if (lang !== 'en' || fxFetchedRef.current) return;
    fxFetchedRef.current = true;
    let cancelled = false;
    void (async () => {
      try {
        const resp = await fetch('/api/fx');
        if (!resp.ok || cancelled) return;
        const data = (await resp.json()) as { usdToIdr?: number };
        if (
          !cancelled &&
          typeof data.usdToIdr === 'number' &&
          Number.isFinite(data.usdToIdr) &&
          data.usdToIdr >= 10000 &&
          data.usdToIdr <= 30000
        ) {
          setUsdToIdr(data.usdToIdr);
        }
      } catch {
        // keep default fallback rate
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [lang]);

  const handleToggleLang = useCallback(() => {
    setLang((prev) => {
      const next: SiteLang = prev === 'id' ? 'en' : 'id';
      try {
        localStorage.setItem(STORAGE_LANG, next);
      } catch {
        // ignore
      }
      setAutoGeoBanner(null);
      return next;
    });
  }, []);

  // Persist bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(bookmarkedIds));
    } catch {
      // ignore
    }
  }, [bookmarkedIds]);

  const hasLoadedPublicRef = useRef(false);

  // Boot connection check once
  useEffect(() => {
    void testConnection();
  }, []);

  // Auth listener & user-scoped data sync (single initial fetch)
  useEffect(() => {
    let active = true;
    const unsub = onAuthStateChanged(auth, (currentUser) => {
      if (!active) return;
      setUser(currentUser);
      if (currentUser) {
        void (async () => {
          const currentIsAdmin = isAdminUser(currentUser);
          const [published, mine, bookmarks] = await Promise.all([
            fetchPublishedPosts(),
            currentIsAdmin
              ? fetchAuthorPosts(currentUser.uid).catch(() => [] as BlogPost[])
              : Promise.resolve([] as BlogPost[]),
            fetchUserBookmarks(currentUser.uid),
          ]);
          if (!active) return;
          hasLoadedPublicRef.current = true;
          setHasLoadedPublic(true);
          const mergedMap = new Map<string, BlogPost>();
          for (const p of published) mergedMap.set(p.id, p);
          for (const p of mine) mergedMap.set(p.id, p);
          const mergedList = Array.from(mergedMap.values());
          setCloudPosts(mergedList);
          writeCachedCloudPosts(published);
          if (bookmarks.length > 0) {
            setBookmarkedIds((prev) => Array.from(new Set([...prev, ...bookmarks])));
          }
        })();
      } else if (!hasLoadedPublicRef.current) {
        void fetchPublishedPosts().then((posts) => {
          if (!active) return;
          hasLoadedPublicRef.current = true;
          setHasLoadedPublic(true);
          setCloudPosts(posts);
          writeCachedCloudPosts(posts);
        });
      } else {
        setCloudPosts((prev) => prev.filter((p) => p.status === 'published'));
      }
    });
    return () => {
      active = false;
      unsub();
    };
  }, []);

  // Combine owner's cloud posts with starter articles (cloud slugs take precedence)
  const allPosts = useMemo<BlogPost[]>(() => {
    const cloudSlugs = new Set(cloudPosts.map((p) => p.slug));
    const starters = STARTER_ARTICLES.filter((s) => !cloudSlugs.has(s.slug)).map((s) => {
      const delta = localLikeDeltas[s.id] || 0;
      return delta !== 0 ? { ...s, likesCount: Math.max(0, s.likesCount + delta) } : s;
    });
    return [...cloudPosts, ...starters].sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt)
    );
  }, [cloudPosts, localLikeDeltas]);

  const publishedPosts = useMemo(
    () => allPosts.filter((p) => p.status === 'published'),
    [allPosts]
  );

  const activePost = useMemo(
    () => allPosts.find((p) => p.id === activePostId) || null,
    [allPosts, activePostId]
  );

  const attemptedCardTxRef = useRef<Set<string>>(new Set());

  // Batch-translate card titles & excerpts into English when English mode is active
  useEffect(() => {
    if (lang !== 'en' || publishedPosts.length === 0) return;

    const cachedHits: Record<string, TranslatedCardText> = {};
    const pending: Array<{ id: string; title: string; excerpt: string }> = [];

    for (const post of publishedPosts) {
      if (cardTranslations[post.id]) continue;
      if (post.source === 'local' && STARTER_ARTICLES_EN[post.slug]) continue;
      const hit = readCachedCard(post);
      if (hit) {
        cachedHits[post.id] = hit;
      } else if (!attemptedCardTxRef.current.has(post.id)) {
        pending.push({ id: post.id, title: post.title, excerpt: post.excerpt });
      }
    }

    if (Object.keys(cachedHits).length > 0) {
      setCardTranslations((prev) => ({ ...prev, ...cachedHits }));
    }

    if (pending.length === 0) return;

    let cancelled = false;
    const batch = pending.slice(0, 24);
    for (const item of batch) attemptedCardTxRef.current.add(item.id);
    void (async () => {
      try {
        const resp = await fetch('/api/translate', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ mode: 'cards', targetLang: 'en', items: batch }),
        });
        if (!resp.ok || cancelled) return;
        const json = (await resp.json()) as {
          items?: Array<{ id: string; title: string; excerpt: string }>;
        };
        if (cancelled || !Array.isArray(json.items)) return;

        const updates: Record<string, TranslatedCardText> = {};
        const postById = new Map(publishedPosts.map((p) => [p.id, p]));
        for (const item of json.items) {
          const orig = postById.get(item.id);
          if (orig && item.title) {
            const entry = { title: item.title, excerpt: item.excerpt || orig.excerpt };
            updates[item.id] = entry;
            writeCachedCard(orig, entry);
          }
        }
        if (Object.keys(updates).length > 0) {
          setCardTranslations((prev) => ({ ...prev, ...updates }));
        }
      } catch {
        // leave Indonesian cards readable on failure
      }
    })();

    return () => {
      cancelled = true;
    };
  }, [lang, publishedPosts, cardTranslations]);

  const displayAllPosts = useMemo<BlogPost[]>(() => {
    if (lang !== 'en') return allPosts;
    return allPosts.map((p) => {
      const tx =
        cardTranslations[p.id] ||
        (p.source === 'local' ? STARTER_ARTICLES_EN[p.slug] : undefined);
      return tx ? { ...p, title: tx.title, excerpt: tx.excerpt } : p;
    });
  }, [allPosts, cardTranslations, lang]);

  const displayPublishedPosts = useMemo(
    () => displayAllPosts.filter((p) => p.status === 'published'),
    [displayAllPosts]
  );

  const pushCleanUrl = useCallback((nextPath: string, replace = false) => {
    const search = window.location.search || '';
    const target = `${nextPath}${search}`;
    const current = `${window.location.pathname}${window.location.search}${window.location.hash}`;
    if (current === target) return;
    if (replace) {
      window.history.replaceState(null, '', target);
    } else {
      window.history.pushState(null, '', target);
    }
  }, []);

  // Sync clean URL path (with full backward compatibility for legacy #hash links)
  useEffect(() => {
    const applyRoute = () => {
      const parsed = parseLocationRoute(window.location.pathname, window.location.hash);
      if (!parsed) {
        setActivePostId(null);
        setView('not-found');
        return;
      }
      if (parsed.view === 'baca' && parsed.slug) {
        const found = allPosts.find((p) => p.slug.toLowerCase() === parsed.slug?.toLowerCase());
        if (found) {
          setActivePostId(found.id);
          setView('baca');
          if (parsed.fromLegacyHash) {
            pushCleanUrl(getViewPath('baca', found.slug), true);
          }
        } else if (hasLoadedPublic) {
          setActivePostId(null);
          setView('not-found');
        } else {
          setActivePostId(null);
          setView('baca');
        }
        return;
      }
      setActivePostId(null);
      setView(parsed.view);
      if (parsed.fromLegacyHash) {
        pushCleanUrl(getViewPath(parsed.view), true);
      }
    };
    applyRoute();
    window.addEventListener('popstate', applyRoute);
    window.addEventListener('hashchange', applyRoute);
    return () => {
      window.removeEventListener('popstate', applyRoute);
      window.removeEventListener('hashchange', applyRoute);
    };
  }, [allPosts, hasLoadedPublic, pushCleanUrl]);

  // Dynamic SEO tags and Schema.org JSON-LD per view/article (fragment-free canonicals)
  useEffect(() => {
    const canonicalOrigin = window.location.hostname.endsWith('wawasanpraktis.com')
      ? 'https://wawasanpraktis.com'
      : window.location.origin;
    const defaultOgImage = `${canonicalOrigin}/assets/og-logo.jpg`;
    const isEn = lang === 'en';
    if (view === 'baca' && activePost) {
      const displayPost = displayAllPosts.find((p) => p.id === activePost.id) || activePost;
      const canonicalUrl = `${canonicalOrigin}${getViewPath('baca', activePost.slug)}`;
      const articleOgImage = resolveClientOgImage(canonicalOrigin, activePost.coverImage);
      applyPageSeo({
        title: `${displayPost.title} — Wawasan Praktis`,
        description: displayPost.excerpt || displayPost.title,
        ogType: 'article',
        ogImage: articleOgImage,
        canonicalUrl,
        robots: 'index, follow, max-image-preview:large',
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: displayPost.title,
          description: displayPost.excerpt,
          image: articleOgImage,
          datePublished: activePost.publishedAt,
          mainEntityOfPage: { '@type': 'WebPage', '@id': canonicalUrl },
          author: { '@type': 'Person', name: activePost.authorName },
          publisher: { '@type': 'Organization', name: 'Wawasan Praktis', url: canonicalOrigin },
          articleSection: activePost.category,
          inLanguage: isEn ? 'en-US' : 'id-ID',
        },
      });
      return;
    }

    const metaByView: Record<string, { title: string; desc: string; path: string; robots?: string }> =
      isEn
        ? {
            beranda: {
              title: 'Wawasan Praktis — Personal Finance Blog & Finance Book',
              desc: 'Practical personal finance guides, emergency fund calculator, compound interest simulator, and private Finance Book at wawasanpraktis.com.',
              path: '/',
            },
            artikel: {
              title: 'Personal Finance Articles — Wawasan Praktis',
              desc: 'Practical essays on cash flow, long-term investing, financial planning, and taxes & protection.',
              path: '/artikel',
            },
            'arus-kas': {
              title: 'Finance Book & Free Calculators — Wawasan Praktis',
              desc: 'Try free 50/30/20, emergency fund, and compound interest calculators. Unlock a private Finance Book with monthly trend charts.',
              path: '/arus-kas',
            },
            kategori: {
              title: 'Finance Topics — Wawasan Praktis',
              desc: 'Browse articles by topic: cash flow, investing, financial planning, and taxes & protection.',
              path: '/kategori',
            },
            arsip: {
              title: 'Article Archive — Wawasan Praktis',
              desc: 'Chronological archive of all personal finance articles published on wawasanpraktis.com.',
              path: '/arsip',
            },
            tentang: {
              title: 'About Wawasan Praktis — wawasanpraktis.com',
              desc: 'Profile and editorial principles behind the Wawasan Praktis personal finance journal.',
              path: '/tentang',
            },
            privasi: {
              title: 'Privacy Policy — Wawasan Praktis',
              desc: 'How personal data, Google sign-in, and Midtrans payment security are managed on wawasanpraktis.com.',
              path: '/privasi',
            },
            syarat: {
              title: 'Terms & Conditions — Wawasan Praktis',
              desc: 'Terms of use for the educational site and Finance Book digital subscription license on wawasanpraktis.com.',
              path: '/syarat',
            },
            refund: {
              title: 'Refund Policy — Wawasan Praktis',
              desc: 'Procedures and eligibility requirements for Finance Book refund requests.',
              path: '/refund',
            },
            tulis: {
              title: 'Author Studio — Wawasan Praktis',
              desc: 'Private author studio for Wawasan Praktis.',
              path: '/tulis',
              robots: 'noindex, nofollow',
            },
            'not-found': {
              title: 'Page Not Found — Wawasan Praktis',
              desc: 'The page or article you are looking for could not be found on wawasanpraktis.com.',
              path: '/',
              robots: 'noindex, follow',
            },
          }
        : {
            beranda: {
              title: 'Wawasan Praktis — Blog & Buku Keuangan',
              desc: 'Panduan praktis keuangan pribadi, kalkulator dana darurat, simulasi bunga majemuk, dan alat Buku Keuangan di wawasanpraktis.com.',
              path: '/',
            },
            artikel: {
              title: 'Daftar Artikel Keuangan — Wawasan Praktis',
              desc: 'Kumpulan tulisan praktis tentang arus kas, investasi jangka panjang, perencanaan keuangan, serta pajak & proteksi.',
              path: '/artikel',
            },
            'arus-kas': {
              title: 'Buku Keuangan & Kalkulator Gratis — Wawasan Praktis',
              desc: 'Coba gratis kalkulator 50/30/20, dana darurat, dan bunga majemuk. Buka alat Buku Keuangan privat dengan grafik tren bulanan.',
              path: '/arus-kas',
            },
            kategori: {
              title: 'Topik Keuangan — Wawasan Praktis',
              desc: 'Telusuri artikel berdasarkan topik arus kas, investasi, perencanaan keuangan, dan pajak & proteksi.',
              path: '/kategori',
            },
            arsip: {
              title: 'Arsip Tulisan — Wawasan Praktis',
              desc: 'Daftar kronologis seluruh artikel keuangan yang diterbitkan di wawasanpraktis.com.',
              path: '/arsip',
            },
            tentang: {
              title: 'Tentang Wawasan Praktis — wawasanpraktis.com',
              desc: 'Profil dan prinsip penulisan jurnal keuangan pribadi Wawasan Praktis.',
              path: '/tentang',
            },
            privasi: {
              title: 'Kebijakan Privasi — Wawasan Praktis',
              desc: 'Penjelasan pengelolaan data pribadi, autentikasi Google, dan keamanan transaksi Midtrans di wawasanpraktis.com.',
              path: '/privasi',
            },
            syarat: {
              title: 'Syarat & Ketentuan — Wawasan Praktis',
              desc: 'Ketentuan penggunaan situs edukatif dan lisensi produk digital Buku Keuangan di wawasanpraktis.com.',
              path: '/syarat',
            },
            refund: {
              title: 'Kebijakan Pengembalian Dana — Wawasan Praktis',
              desc: 'Prosedur dan syarat pengajuan pengembalian dana untuk alat Buku Keuangan.',
              path: '/refund',
            },
            tulis: {
              title: 'Studio Penulis — Wawasan Praktis',
              desc: 'Halaman khusus pemilik blog Wawasan Praktis.',
              path: '/tulis',
              robots: 'noindex, nofollow',
            },
            'not-found': {
              title: 'Halaman Tidak Ditemukan — Wawasan Praktis',
              desc: 'Halaman atau artikel yang Anda cari tidak tersedia di wawasanpraktis.com.',
              path: '/',
              robots: 'noindex, follow',
            },
          };
    const info = metaByView[view] || metaByView.beranda;
    applyPageSeo({
      title: info.title,
      description: info.desc,
      ogType: 'website',
      ogImage: defaultOgImage,
      canonicalUrl: `${canonicalOrigin}${info.path}`,
      robots: info.robots || 'index, follow, max-image-preview:large',
      jsonLd:
        view === 'arus-kas'
          ? {
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name: isEn ? 'Finance Book — Wawasan Praktis' : 'Buku Keuangan — Wawasan Praktis',
              applicationCategory: 'FinanceApplication',
              operatingSystem: 'All',
              description: info.desc,
              offers: {
                '@type': 'AggregateOffer',
                lowPrice: '15000',
                highPrice: '99000',
                priceCurrency: 'IDR',
                offerCount: '2',
              },
            }
          : null,
    });
  }, [view, activePost, displayAllPosts, lang]);

  const navigate = useCallback(
    (nextView: ViewRoute) => {
      if (nextView === 'artikel') {
        setOnlyBookmarked(false);
      }
      setView(nextView);
      if (nextView !== 'baca') {
        setActivePostId(null);
        pushCleanUrl(getViewPath(nextView));
      }
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [pushCleanUrl]
  );

  const openBookmarks = useCallback(() => {
    setSelectedCategory('Semua');
    setSearchQuery('');
    setOnlyBookmarked(true);
    setActivePostId(null);
    setView('artikel');
    pushCleanUrl(getViewPath('artikel'));
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, [pushCleanUrl]);

  const openPost = useCallback(
    (post: BlogPost) => {
      setActivePostId(post.id);
      setView('baca');
      pushCleanUrl(getViewPath('baca', post.slug));
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [pushCleanUrl]
  );

  const selectCategory = useCallback(
    (category: BlogCategory) => {
      setSelectedCategory(category);
      setOnlyBookmarked(false);
      setView('artikel');
      pushCleanUrl(getViewPath('artikel'));
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [pushCleanUrl]
  );

  const selectTag = useCallback(
    (tag: string) => {
      setSearchQuery(tag);
      setSelectedCategory('Semua');
      setOnlyBookmarked(false);
      setView('artikel');
      pushCleanUrl(getViewPath('artikel'));
      window.scrollTo({ top: 0, behavior: 'auto' });
    },
    [pushCleanUrl]
  );

  const handleToggleBookmark = useCallback(
    (post: BlogPost) => {
      const exists = bookmarkedIds.includes(post.id);
      const nextIds = exists
        ? bookmarkedIds.filter((id) => id !== post.id)
        : [...bookmarkedIds, post.id];
      setBookmarkedIds(nextIds);
      showNotice(
        exists
          ? lang === 'en'
            ? 'Removed from saved list.'
            : 'Dihapus dari daftar simpanan.'
          : lang === 'en'
            ? 'Article saved for later reading.'
            : 'Artikel disimpan untuk dibaca nanti.'
      );
      if (user) {
        void toggleBookmarkInCloud(user.uid, post.id, post.title, !exists).catch(() => {});
      }
    },
    [bookmarkedIds, user, showNotice, lang]
  );

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      showNotice(lang === 'en' ? 'Signed in with Google.' : 'Berhasil masuk dengan akun Google.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showNotice(
          lang === 'en'
            ? 'Could not sign in with Google. Please try again.'
            : 'Gagal masuk dengan Google. Coba lagi.'
        );
      }
    }
  }, [showNotice, lang]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    showNotice(lang === 'en' ? 'You have signed out.' : 'Anda telah keluar dari akun.');
  }, [showNotice, lang]);

  const handleSavePost = useCallback(
    async (input: PostDraftInput, existingPost?: BlogPost | null) => {
      if (!user || !isAdmin) {
        throw new Error('Hanya pemilik blog yang dapat menyimpan atau menerbitkan artikel.');
      }
      const validation = validatePostInput(input);
      if (!validation.valid || !validation.sanitized) {
        throw new Error('Periksa kembali isian formulir Anda.');
      }
      const targetId = existingPost?.source === 'cloud' ? existingPost.id : undefined;
      const saved = await savePostToCloud(input, user, targetId);
      setCloudPosts((prev) => {
        const exists = prev.some((p) => p.id === saved.id);
        if (exists) {
          return prev.map((p) => (p.id === saved.id ? { ...saved, likesCount: p.likesCount } : p));
        }
        return [saved, ...prev];
      });
    },
    [user, isAdmin]
  );

  const handleDeletePost = useCallback(
    async (post: BlogPost) => {
      if (!user || !isAdmin) {
        showNotice('Hanya pemilik blog yang dapat menghapus artikel.');
        return;
      }
      await deletePostFromCloud(post.id);
      setCloudPosts((prev) => prev.filter((p) => p.id !== post.id));
      showNotice(`Artikel "${post.title}" telah dihapus.`);
    },
    [user, isAdmin, showNotice]
  );

  const handleBulkUpdateAuthorName = useCallback(
    async (newAuthorName: string) => {
      if (!user || !isAdmin) {
        throw new Error('Hanya pemilik blog yang dapat mengubah nama penulis.');
      }
      const { updatedIds, authorName } = await bulkUpdatePostsAuthorName(
        cloudPosts,
        newAuthorName
      );
      if (updatedIds.length > 0) {
        const updatedSet = new Set(updatedIds);
        setCloudPosts((prev) =>
          prev.map((p) => (updatedSet.has(p.id) ? { ...p, authorName } : p))
        );
      }
      return { updatedCount: updatedIds.length, authorName };
    },
    [user, isAdmin, cloudPosts]
  );

  const handlePostLikesChanged = useCallback((postId: string, delta: number) => {
    setCloudPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likesCount: Math.max(0, p.likesCount + delta) } : p
      )
    );
    if (STARTER_ARTICLES.some((s) => s.id === postId)) {
      setLocalLikeDeltas((prev) => {
        const nextVal = Math.max(-1, Math.min(1, (prev[postId] || 0) + delta));
        const next = { ...prev, [postId]: nextVal };
        try {
          localStorage.setItem(STORAGE_LOCAL_LIKES, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        return next;
      });
    }
  }, []);

  const handleEditFromReader = useCallback(
    (post: BlogPost) => {
      setEditingPost(post);
      setView('tulis');
      pushCleanUrl(getViewPath('tulis'));
    },
    [pushCleanUrl]
  );

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('Semua');
    setSortBy('terbaru');
    setOnlyBookmarked(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F7FAFC] text-[#0B1B2B] dark:bg-[#07111B] dark:text-[#F0F6FA] transition-colors">
      <Header
        currentView={view}
        isAdmin={isAdmin}
        isDark={isDark}
        lang={lang}
        bookmarkedCount={
          displayPublishedPosts.filter((p) => bookmarkedIds.includes(p.id)).length
        }
        bookmarksActive={view === 'artikel' && onlyBookmarked}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onToggleLang={handleToggleLang}
        onOpenBookmarks={openBookmarks}
        onNavigate={navigate}
      />

      {autoGeoBanner && lang === 'en' && (
        <div
          role="status"
          className="fixed bottom-4 left-4 right-4 sm:left-auto sm:right-6 sm:bottom-6 sm:max-w-md z-40 bg-[#EEF4F8] dark:bg-[#0D1E2E] border border-[#C6D5E2] dark:border-[#1E344A] rounded-xl shadow-lg px-4 py-3 print:hidden"
        >
          <div className="flex items-start justify-between gap-3 text-xs text-[#263B4F] dark:text-[#C4D4E2]">
            <div className="flex items-start gap-2 min-w-0">
              <Globe className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0 mt-0.5" aria-hidden="true" />
              <div className="space-y-1">
                <p>
                  Translated automatically to English for your region ({getCountryDisplayName(autoGeoBanner.countryCode)}).
                </p>
                <button
                  type="button"
                  onClick={handleToggleLang}
                  className="font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer whitespace-nowrap"
                >
                  Show Bahasa Indonesia
                </button>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setAutoGeoBanner(null)}
              aria-label="Dismiss language notice"
              className="p-0.5 text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer shrink-0"
            >
              <X className="w-3.5 h-3.5" aria-hidden="true" />
            </button>
          </div>
        </div>
      )}

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="notice-enter fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#0B1B2B] dark:bg-[#F0F6FA] text-white dark:text-[#0B1B2B] text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {notice}
        </div>
      )}

      <main className="flex-1">
        <div
          key={view === 'baca' && activePost ? `baca-${activePost.id}` : view}
          className="page-enter"
        >
        <Suspense
          fallback={
            <div className="max-w-6xl mx-auto px-5 sm:px-8 py-16 min-h-[60vh] flex items-center justify-center text-sm text-[#475D70] dark:text-[#96AFC4]">
              {lang === 'en' ? 'Loading page...' : 'Memuat halaman...'}
            </div>
          }
        >
        {view === 'beranda' && (
          <HomeView
            posts={displayPublishedPosts}
            bookmarkedIds={bookmarkedIds}
            isAdmin={isAdmin}
            lang={lang}
            onOpenPost={openPost}
            onToggleBookmark={handleToggleBookmark}
            onOpenBookmarks={openBookmarks}
            onNavigate={navigate}
            onSelectCategory={selectCategory}
            user={user}
          />
        )}

        {view === 'artikel' && (
          <ArticlesView
            posts={displayAllPosts}
            isAdmin={isAdmin}
            lang={lang}
            searchQuery={searchQuery}
            selectedCategory={selectedCategory}
            sortBy={sortBy}
            onlyBookmarked={onlyBookmarked}
            bookmarkedIds={bookmarkedIds}
            onSearchChange={setSearchQuery}
            onCategoryChange={setSelectedCategory}
            onSortChange={setSortBy}
            onToggleOnlyBookmarked={() => setOnlyBookmarked((v) => !v)}
            onResetFilters={resetFilters}
            onOpenPost={openPost}
            onToggleBookmark={handleToggleBookmark}
            onWriteNew={() => navigate('tulis')}
          />
        )}

        {view === 'kategori' && (
          <CategoriesView
            posts={displayPublishedPosts}
            lang={lang}
            onSelectCategory={selectCategory}
            onOpenPost={openPost}
          />
        )}

        {view === 'arsip' && (
          <ArchiveView posts={displayPublishedPosts} lang={lang} onOpenPost={openPost} />
        )}

        {view === 'arus-kas' && (
          <CashflowView
            user={user}
            isAdmin={isAdmin}
            lang={lang}
            usdToIdr={usdToIdr}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
          />
        )}

        {(view === 'privasi' || view === 'syarat' || view === 'refund') && (
          <LegalView
            docId={view}
            lang={lang}
            onSelectDoc={(docId) => navigate(docId)}
            onBack={() => navigate('beranda')}
          />
        )}

        {view === 'tentang' && <AboutView lang={lang} onSelectCategory={selectCategory} />}

        {view === 'baca' && !activePost && !hasLoadedPublic && (
          <div className="max-w-3xl mx-auto px-5 sm:px-8 py-24 text-center text-sm text-[#475D70] dark:text-[#96AFC4]">
            {lang === 'en' ? 'Loading article...' : 'Memuat artikel...'}
          </div>
        )}

        {view === 'baca' && activePost && (
          <ReaderView
            post={activePost}
            allPublishedPosts={displayPublishedPosts}
            isBookmarked={bookmarkedIds.includes(activePost.id)}
            user={user}
            onBack={() => navigate('artikel')}
            onOpenPost={openPost}
            onToggleBookmark={handleToggleBookmark}
            onSelectCategory={selectCategory}
            onSelectTag={selectTag}
            onSignIn={handleSignIn}
            onPostLikesChanged={handlePostLikesChanged}
            onEditPost={isAdmin ? handleEditFromReader : undefined}
            onOpenCashflow={() => navigate('arus-kas')}
            lang={lang}
            usdToIdr={usdToIdr}
            onToggleLang={handleToggleLang}
          />
        )}

        {view === 'tulis' && (
          <StudioView
            user={user}
            isAdmin={isAdmin}
            posts={allPosts}
            editingPost={editingPost}
            onClearEditing={() => setEditingPost(null)}
            onSignIn={handleSignIn}
            onSignOut={handleSignOut}
            onSavePost={handleSavePost}
            onDeletePost={handleDeletePost}
            onBulkUpdateAuthorName={handleBulkUpdateAuthorName}
            onOpenPost={openPost}
          />
        )}

        {view === 'not-found' && (
          <section className="max-w-2xl mx-auto px-5 sm:px-8 pt-20 pb-24 text-center space-y-6">
            <p className="font-mono text-xs font-semibold tracking-widest uppercase text-[#0B4F7A] dark:text-[#2DD4BF]">
              404
            </p>
            <h1 className="font-display text-3xl sm:text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
              {lang === 'en' ? 'Page or Article Not Found' : 'Halaman atau Artikel Tidak Ditemukan'}
            </h1>
            <p className="text-sm sm:text-base text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed max-w-lg mx-auto">
              {lang === 'en'
                ? 'The link you opened may have moved or no longer exists on wawasanpraktis.com. Explore our latest personal finance guides below.'
                : 'Tautan yang Anda buka mungkin telah dipindahkan atau tidak lagi tersedia di wawasanpraktis.com. Silakan kembali ke beranda atau jelajahi daftar artikel.'}
            </p>
            <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
              <button
                type="button"
                onClick={() => navigate('beranda')}
                className="btn-press px-5 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
              >
                {lang === 'en' ? 'Back to Home' : 'Kembali ke Beranda'}
              </button>
              <button
                type="button"
                onClick={() => navigate('artikel')}
                className="btn-press px-5 py-2.5 text-sm font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#0B1B2B] dark:text-[#F0F6FA] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
              >
                {lang === 'en' ? 'Browse All Articles' : 'Lihat Semua Artikel'}
              </button>
            </div>
          </section>
        )}
        </Suspense>
        </div>
      </main>

      <Footer
        isDark={isDark}
        isAdmin={isAdmin}
        lang={lang}
        flushTop={view === 'beranda'}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onNavigate={navigate}
      />
    </div>
  );
}
