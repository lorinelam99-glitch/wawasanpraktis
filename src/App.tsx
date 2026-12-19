import { useCallback, useEffect, useMemo, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import {
  auth,
  deletePostFromCloud,
  fetchAuthorPosts,
  fetchPublishedPosts,
  fetchUserBookmarks,
  isAdminUser,
  savePostToCloud,
  signInWithGoogle,
  signOutUser,
  subscribeNewsletterInCloud,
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
import { ArticlesView } from './components/ArticlesView';
import { CategoriesView } from './components/CategoriesView';
import { ArchiveView } from './components/ArchiveView';
import { AboutView } from './components/AboutView';
import { ReaderView } from './components/ReaderView';
import { StudioView } from './components/StudioView';
import { CashflowView } from './components/CashflowView';
import { LegalView } from './components/LegalView';
import { applyPageSeo } from './utils/seo';

const STORAGE_THEME = 'wp_theme';
const STORAGE_BOOKMARKS = 'wp_bookmarks';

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

  const [view, setView] = useState<ViewRoute>('beranda');
  const [activePostId, setActivePostId] = useState<string | null>(null);
  const [editingPost, setEditingPost] = useState<BlogPost | null>(null);

  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<BlogCategory | 'Semua'>('Semua');
  const [sortBy, setSortBy] = useState<SortOption>('terbaru');
  const [onlyBookmarked, setOnlyBookmarked] = useState(false);

  const [user, setUser] = useState<User | null>(null);
  const isAdmin = isAdminUser(user);
  const [cloudPosts, setCloudPosts] = useState<BlogPost[]>([]);
  const [bookmarkedIds, setBookmarkedIds] = useState<string[]>(() =>
    readJson<string[]>(STORAGE_BOOKMARKS, [])
  );
  const [notice, setNotice] = useState('');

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

  // Persist bookmarks
  useEffect(() => {
    try {
      localStorage.setItem(STORAGE_BOOKMARKS, JSON.stringify(bookmarkedIds));
    } catch {
      // ignore
    }
  }, [bookmarkedIds]);

  // Boot connection check + public posts fetch
  useEffect(() => {
    void testConnection();
    void fetchPublishedPosts().then((posts) => {
      setCloudPosts(posts);
    });
  }, []);

  // Auth listener & user-scoped data sync
  useEffect(() => {
    const unsub = onAuthStateChanged(auth, (currentUser) => {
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
          const mergedMap = new Map<string, BlogPost>();
          for (const p of published) mergedMap.set(p.id, p);
          for (const p of mine) mergedMap.set(p.id, p);
          setCloudPosts(Array.from(mergedMap.values()));
          if (bookmarks.length > 0) {
            setBookmarkedIds((prev) => Array.from(new Set([...prev, ...bookmarks])));
          }
        })();
      } else {
        setCloudPosts((prev) => prev.filter((p) => p.status === 'published'));
      }
    });
    return unsub;
  }, []);

  // Only real cloud posts published by the owner
  const allPosts = useMemo<BlogPost[]>(() => {
    return [...cloudPosts].sort((a, b) =>
      b.publishedAt.localeCompare(a.publishedAt)
    );
  }, [cloudPosts]);

  const publishedPosts = useMemo(
    () => allPosts.filter((p) => p.status === 'published'),
    [allPosts]
  );

  const activePost = useMemo(
    () => allPosts.find((p) => p.id === activePostId) || null,
    [allPosts, activePostId]
  );

  // Sync URL hash for basic back/forward support
  useEffect(() => {
    const applyHash = () => {
      const hash = window.location.hash.replace(/^#/, '');
      if (hash.startsWith('baca/')) {
        const slug = hash.slice(5);
        const found = allPosts.find((p) => p.slug === slug);
        if (found) {
          setActivePostId(found.id);
          setView('baca');
          return;
        }
      }
      if (
        hash === 'beranda' ||
        hash === 'artikel' ||
        hash === 'arus-kas' ||
        hash === 'kategori' ||
        hash === 'arsip' ||
        hash === 'tentang' ||
        hash === 'tulis' ||
        hash === 'privasi' ||
        hash === 'syarat' ||
        hash === 'refund'
      ) {
        setView(hash);
      }
    };
    applyHash();
    window.addEventListener('hashchange', applyHash);
    return () => window.removeEventListener('hashchange', applyHash);
  }, [allPosts]);

  // Dynamic SEO tags and Schema.org JSON-LD per view/article
  useEffect(() => {
    const base = `${window.location.origin}${window.location.pathname}`;
    if (view === 'baca' && activePost) {
      applyPageSeo({
        title: `${activePost.title} — Wawasan Praktis`,
        description: activePost.excerpt || activePost.title,
        ogType: 'article',
        canonicalUrl: `${base}#baca/${activePost.slug}`,
        jsonLd: {
          '@context': 'https://schema.org',
          '@type': 'BlogPosting',
          headline: activePost.title,
          description: activePost.excerpt,
          datePublished: activePost.publishedAt,
          author: { '@type': 'Person', name: activePost.authorName },
          publisher: { '@type': 'Organization', name: 'Wawasan Praktis' },
          articleSection: activePost.category,
          inLanguage: 'id-ID',
        },
      });
      return;
    }

    const metaByView: Record<string, { title: string; desc: string; hash: string }> = {
      beranda: {
        title: 'Wawasan Praktis — Blog Keuangan & Arus Kas Keluarga',
        desc: 'Panduan praktis keuangan pribadi, kalkulator dana darurat, simulasi bunga majemuk, dan alat Arus Kas Keluarga di wawasanpraktis.com.',
        hash: '#beranda',
      },
      artikel: {
        title: 'Daftar Artikel Keuangan — Wawasan Praktis',
        desc: 'Kumpulan tulisan praktis tentang arus kas, investasi jangka panjang, perencanaan keuangan, serta pajak & proteksi.',
        hash: '#artikel',
      },
      'arus-kas': {
        title: 'Arus Kas Keluarga & Kalkulator Gratis — Wawasan Praktis',
        desc: 'Coba gratis kalkulator 50/30/20, dana darurat, dan bunga majemuk. Buka alat Arus Kas Keluarga privat dengan grafik tren bulanan.',
        hash: '#arus-kas',
      },
      kategori: {
        title: 'Topik Keuangan — Wawasan Praktis',
        desc: 'Telusuri artikel berdasarkan topik arus kas, investasi, perencanaan keuangan, dan pajak & proteksi.',
        hash: '#kategori',
      },
      arsip: {
        title: 'Arsip Tulisan — Wawasan Praktis',
        desc: 'Daftar kronologis seluruh artikel keuangan yang diterbitkan di wawasanpraktis.com.',
        hash: '#arsip',
      },
      tentang: {
        title: 'Tentang Wawasan Praktis — wawasanpraktis.com',
        desc: 'Profil dan prinsip penulisan jurnal keuangan pribadi Wawasan Praktis.',
        hash: '#tentang',
      },
      privasi: {
        title: 'Kebijakan Privasi — Wawasan Praktis',
        desc: 'Penjelasan pengelolaan data pribadi, autentikasi Google, dan keamanan transaksi Midtrans di wawasanpraktis.com.',
        hash: '#privasi',
      },
      syarat: {
        title: 'Syarat & Ketentuan — Wawasan Praktis',
        desc: 'Ketentuan penggunaan situs edukatif dan lisensi produk digital Arus Kas Keluarga di wawasanpraktis.com.',
        hash: '#syarat',
      },
      refund: {
        title: 'Kebijakan Pengembalian Dana — Wawasan Praktis',
        desc: 'Prosedur dan syarat pengajuan pengembalian dana untuk alat Arus Kas Keluarga.',
        hash: '#refund',
      },
    };
    const info = metaByView[view] || metaByView.beranda;
    applyPageSeo({
      title: info.title,
      description: info.desc,
      ogType: 'website',
      canonicalUrl: `${base}${info.hash}`,
      jsonLd:
        view === 'arus-kas'
          ? {
              '@context': 'https://schema.org',
              '@type': 'SoftwareApplication',
              name: 'Arus Kas Keluarga — Wawasan Praktis',
              applicationCategory: 'FinanceApplication',
              operatingSystem: 'All',
              description: info.desc,
              offers: {
                '@type': 'Offer',
                price: '29000',
                priceCurrency: 'IDR',
              },
            }
          : null,
    });
  }, [view, activePost]);

  const navigate = useCallback((nextView: ViewRoute) => {
    setView(nextView);
    if (nextView !== 'baca') {
      setActivePostId(null);
      window.location.hash = nextView;
    }
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const openPost = useCallback((post: BlogPost) => {
    setActivePostId(post.id);
    setView('baca');
    window.location.hash = `baca/${post.slug}`;
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const selectCategory = useCallback((category: BlogCategory) => {
    setSelectedCategory(category);
    setOnlyBookmarked(false);
    setView('artikel');
    window.location.hash = 'artikel';
    window.scrollTo({ top: 0, behavior: 'auto' });
  }, []);

  const handleToggleBookmark = useCallback(
    (post: BlogPost) => {
      const exists = bookmarkedIds.includes(post.id);
      const nextIds = exists
        ? bookmarkedIds.filter((id) => id !== post.id)
        : [...bookmarkedIds, post.id];
      setBookmarkedIds(nextIds);
      showNotice(exists ? 'Dihapus dari daftar simpanan.' : 'Artikel disimpan untuk dibaca nanti.');
      if (user) {
        void toggleBookmarkInCloud(user.uid, post.id, post.title, !exists).catch(() => {});
      }
    },
    [bookmarkedIds, user, showNotice]
  );

  const handleSignIn = useCallback(async () => {
    try {
      await signInWithGoogle();
      showNotice('Berhasil masuk dengan akun Google.');
    } catch (err) {
      const msg = err instanceof Error ? err.message : '';
      if (!msg.includes('popup-closed-by-user')) {
        showNotice('Gagal masuk dengan Google. Coba lagi.');
      }
    }
  }, [showNotice]);

  const handleSignOut = useCallback(async () => {
    await signOutUser();
    showNotice('Anda telah keluar dari akun.');
  }, [showNotice]);

  const handleSavePost = useCallback(
    async (input: PostDraftInput, existingPost?: BlogPost | null) => {
      if (!user || !isAdmin) {
        throw new Error('Hanya pemilik blog yang dapat menyimpan atau menerbitkan artikel.');
      }
      const validation = validatePostInput(input);
      if (!validation.valid || !validation.sanitized) {
        throw new Error('Periksa kembali isian formulir Anda.');
      }
      const saved = await savePostToCloud(input, user, existingPost?.id);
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

  const handlePostLikesChanged = useCallback((postId: string, delta: number) => {
    setCloudPosts((prev) =>
      prev.map((p) =>
        p.id === postId ? { ...p, likesCount: Math.max(0, p.likesCount + delta) } : p
      )
    );
  }, []);

  const handleSubscribe = useCallback(async () => {
    if (!user) throw new Error('Masuk dengan Google terlebih dahulu.');
    await subscribeNewsletterInCloud(user);
  }, [user]);

  const handleEditFromReader = useCallback((post: BlogPost) => {
    setEditingPost(post);
    setView('tulis');
    window.location.hash = 'tulis';
  }, []);

  const resetFilters = useCallback(() => {
    setSearchQuery('');
    setSelectedCategory('Semua');
    setSortBy('terbaru');
    setOnlyBookmarked(false);
  }, []);

  return (
    <div className="min-h-screen flex flex-col bg-[#F8F9F8] text-[#0F1A14] dark:bg-[#090F0C] dark:text-[#F1F5F2] transition-colors">
      <Header currentView={view} isAdmin={isAdmin} onNavigate={navigate} />

      {notice && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-6 left-1/2 -translate-x-1/2 z-50 px-5 py-2.5 rounded-lg bg-[#0F1A14] dark:bg-[#F1F5F2] text-white dark:text-[#0F1A14] text-sm font-medium shadow-lg whitespace-nowrap"
        >
          {notice}
        </div>
      )}

      <main className="flex-1">
        {view === 'beranda' && (
          <HomeView
            posts={publishedPosts}
            bookmarkedIds={bookmarkedIds}
            isAdmin={isAdmin}
            onOpenPost={openPost}
            onToggleBookmark={handleToggleBookmark}
            onNavigate={navigate}
            onSelectCategory={selectCategory}
            user={user}
            onSignIn={handleSignIn}
            onSubscribe={handleSubscribe}
          />
        )}

        {view === 'artikel' && (
          <ArticlesView
            posts={allPosts}
            isAdmin={isAdmin}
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
            posts={publishedPosts}
            onSelectCategory={selectCategory}
            onOpenPost={openPost}
          />
        )}

        {view === 'arsip' && (
          <ArchiveView posts={publishedPosts} onOpenPost={openPost} />
        )}

        {view === 'arus-kas' && (
          <CashflowView user={user} isAdmin={isAdmin} onSignIn={handleSignIn} />
        )}

        {(view === 'privasi' || view === 'syarat' || view === 'refund') && (
          <LegalView
            docId={view}
            onSelectDoc={(docId) => navigate(docId)}
            onBack={() => navigate('beranda')}
          />
        )}

        {view === 'tentang' && <AboutView onSelectCategory={selectCategory} />}

        {view === 'baca' && activePost && (
          <ReaderView
            post={activePost}
            allPublishedPosts={publishedPosts}
            isBookmarked={bookmarkedIds.includes(activePost.id)}
            user={user}
            onBack={() => navigate('artikel')}
            onOpenPost={openPost}
            onToggleBookmark={handleToggleBookmark}
            onSelectCategory={selectCategory}
            onSignIn={handleSignIn}
            onPostLikesChanged={handlePostLikesChanged}
            onEditPost={isAdmin ? handleEditFromReader : undefined}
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
            onOpenPost={openPost}
          />
        )}
      </main>

      <Footer
        isDark={isDark}
        isAdmin={isAdmin}
        onToggleTheme={() => setIsDark((prev) => !prev)}
        onNavigate={navigate}
      />
    </div>
  );
}
