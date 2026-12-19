import { ArrowRight, Check, PenLine } from 'lucide-react';
import { useState } from 'react';
import type { User } from 'firebase/auth';
import { BLOG_CATEGORIES, type BlogCategory, type BlogPost, type ViewRoute } from '../types/blog';
import { formatDateId } from '../utils/blogLogic';
import { PostCard } from './PostCard';
import { SafeImage } from './SafeImage';
import { CATEGORY_INFO, SITE_INFO } from '../data/seedPosts';

interface HomeViewProps {
  posts: BlogPost[];
  bookmarkedIds: string[];
  isAdmin: boolean;
  onOpenPost: (post: BlogPost) => void;
  onToggleBookmark: (post: BlogPost) => void;
  onNavigate: (view: ViewRoute) => void;
  onSelectCategory: (category: BlogCategory) => void;
  user: User | null;
  onSignIn: () => Promise<void>;
  onSubscribe: () => Promise<void>;
}

export function HomeView({
  posts,
  bookmarkedIds,
  isAdmin,
  onOpenPost,
  onToggleBookmark,
  onNavigate,
  onSelectCategory,
  user,
  onSignIn,
  onSubscribe,
}: HomeViewProps) {
  const [subState, setSubState] = useState<'idle' | 'loading' | 'done' | 'error'>('idle');
  const [subMessage, setSubMessage] = useState('');

  const published = posts.filter((p) => p.status === 'published');
  const heroPost = published.find((p) => p.featured) || published[0] || null;
  const listPosts = heroPost ? published.filter((p) => p.id !== heroPost.id) : [];

  const handleSubscribeClick = async () => {
    setSubState('loading');
    setSubMessage('');
    try {
      if (!user) {
        await onSignIn();
        setSubState('idle');
        setSubMessage('Akun terhubung. Klik sekali lagi untuk mendaftar buletin.');
        return;
      }
      await onSubscribe();
      setSubState('done');
      setSubMessage('Terima kasih, alamat email akun Anda sudah terdaftar.');
    } catch (err) {
      setSubState('error');
      setSubMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan langganan. Coba lagi nanti.'
      );
    }
  };

  return (
    <div className="space-y-20">
      {/* Split-Screen Financial Editorial Hero */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
        {heroPost ? (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="min-w-0 lg:col-span-6 flex flex-col justify-center">
              <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B] mb-5">
                <button
                  type="button"
                  onClick={() => onSelectCategory(heroPost.category)}
                  className="font-semibold text-[#0F5132] dark:text-[#34D399] hover:underline cursor-pointer"
                >
                  {heroPost.category}
                </button>
                <span aria-hidden="true">·</span>
                <time dateTime={heroPost.publishedAt} className="font-mono tabular-nums">
                  {formatDateId(heroPost.publishedAt, 'long')}
                </time>
                <span aria-hidden="true">·</span>
                <span className="font-mono tabular-nums">{heroPost.readMinutes} mnt baca</span>
              </div>

              <h1 className="font-display text-[clamp(2.1rem,3.4vw,3.1rem)] font-semibold leading-[1.14] tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-5 max-w-xl">
                {heroPost.title}
              </h1>

              <p className="text-base sm:text-lg text-[#4A5850] dark:text-[#94A39B] leading-relaxed mb-5 max-w-lg">
                {heroPost.excerpt}
              </p>

              <p className="text-sm text-[#4A5850] dark:text-[#94A39B] mb-8">
                Oleh <span className="font-medium text-[#0F1A14] dark:text-[#F1F5F2]">{heroPost.authorName}</span>
              </p>

              <div className="flex flex-wrap items-center gap-4">
                <button
                  type="button"
                  onClick={() => onOpenPost(heroPost)}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  <span>Baca Artikel</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('artikel')}
                  className="px-4 py-3 text-sm font-medium text-[#2D3B33] dark:text-[#C5D1CA] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Semua Artikel
                </button>
              </div>
            </div>

            <div className="min-w-0 lg:col-span-6">
              <button
                type="button"
                onClick={() => onOpenPost(heroPost)}
                className="block w-full h-full min-h-[280px] aspect-[4/3] lg:aspect-auto rounded-2xl overflow-hidden border border-[#E2E6E3] dark:border-[#1F2D25] cursor-pointer group"
                aria-label={`Buka artikel utama: ${heroPost.title}`}
              >
                <SafeImage
                  src={heroPost.coverImage || SITE_INFO.heroImage}
                  alt={heroPost.title}
                  fallbackLabel={heroPost.title}
                  className="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                />
              </button>
            </div>
          </div>
        ) : (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-10 lg:gap-12 items-stretch">
            <div className="min-w-0 lg:col-span-6 flex flex-col justify-center">
              <p className="font-mono text-xs text-[#0F5132] dark:text-[#34D399] tracking-wide mb-5">
                {SITE_INFO.domain} · {SITE_INFO.tagline}
              </p>

              <h1 className="font-display text-[clamp(2.2rem,3.6vw,3.25rem)] font-semibold leading-[1.12] tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-5 max-w-xl">
                Catatan Praktis untuk Mengelola Keuangan dengan Tenang
              </h1>

              <p className="text-base sm:text-lg text-[#4A5850] dark:text-[#94A39B] leading-relaxed mb-8 max-w-lg">
                Ruang menulis pribadi tentang arus kas, investasi jangka panjang, perencanaan tujuan finansial, dan perlindungan aset dengan bahasa yang mudah dipahami.
              </p>

              <div className="flex flex-wrap items-center gap-4">
                {isAdmin ? (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('tulis')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <PenLine className="w-4 h-4" />
                      <span>Tulis Artikel Pertama</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('kategori')}
                      className="px-4 py-3 text-sm font-medium text-[#2D3B33] dark:text-[#C5D1CA] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Lihat Topik Pembahasan
                    </button>
                  </>
                ) : (
                  <>
                    <button
                      type="button"
                      onClick={() => onNavigate('kategori')}
                      className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      <span>Jelajahi Topik</span>
                      <ArrowRight className="w-4 h-4" />
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigate('tentang')}
                      className="px-4 py-3 text-sm font-medium text-[#2D3B33] dark:text-[#C5D1CA] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                    >
                      Tentang Blog Ini
                    </button>
                  </>
                )}
              </div>
            </div>

            <div className="min-w-0 lg:col-span-6">
              <div className="w-full h-full min-h-[280px] aspect-[4/3] lg:aspect-auto rounded-2xl overflow-hidden border border-[#E2E6E3] dark:border-[#1F2D25]">
                <SafeImage
                  src={SITE_INFO.heroImage}
                  alt="Meja kerja jurnal keuangan Wawasan Praktis"
                  fallbackLabel={SITE_INFO.brandName}
                  className="w-full h-full object-cover"
                />
              </div>
            </div>
          </div>
        )}

        {/* Full-width 4-pillar financial topics strip below hero split */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-6 mt-14 pt-9 border-t border-[#E2E6E3] dark:border-[#1B2820]">
          {BLOG_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className="text-left group cursor-pointer space-y-1.5"
            >
              <span className="font-mono text-xs text-[#0F5132] dark:text-[#34D399] tabular-nums">
                {CATEGORY_INFO[category].number}.
              </span>
              <p className="font-display text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2] group-hover:text-[#0F5132] dark:group-hover:text-[#34D399] transition-colors">
                {category}
              </p>
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                {CATEGORY_INFO[category].description}
              </p>
            </button>
          ))}
        </div>
      </section>

      {/* Main Article List Section */}
      <section aria-labelledby="daftar-artikel-heading" className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="flex items-end justify-between gap-4 mb-10">
          <div>
            <h2
              id="daftar-artikel-heading"
              className="font-display text-3xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]"
            >
              Daftar Artikel
            </h2>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B] mt-2">
              {published.length > 0
                ? 'Tulisan terbaru tentang keuangan pribadi dan perencanaan finansial.'
                : isAdmin
                  ? 'Belum ada artikel yang diterbitkan. Tulisan Anda akan tampil di sini.'
                  : 'Artikel keuangan pribadi sedang dipersiapkan dan akan segera terbit.'}
            </p>
          </div>
          {published.length > 0 && (
            <button
              type="button"
              onClick={() => onNavigate('artikel')}
              className="text-sm font-medium text-[#0F5132] dark:text-[#34D399] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
            >
              Lihat semua →
            </button>
          )}
        </div>

        {published.length === 0 ? (
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-10 sm:p-14 text-center space-y-4">
            <h3 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              {isAdmin ? 'Siap untuk Tulisan Pertama Anda' : 'Artikel Pertama Segera Hadir'}
            </h3>
            <p className="text-sm sm:text-base text-[#4A5850] dark:text-[#94A39B] max-w-lg mx-auto leading-relaxed">
              {isAdmin
                ? `Mulai bagikan catatan seputar anggaran bulanan, pengalaman investasi, atau perencanaan dana darurat di ${SITE_INFO.domain}. Artikel yang Anda terbitkan langsung tampil lengkap dengan judul, tanggal, nama penulis, dan isi konten.`
                : `Catatan praktis seputar arus kas, investasi, perencanaan tujuan finansial, dan pajak di ${SITE_INFO.domain} akan segera terbit. Sambil menunggu, Anda dapat melihat topik yang akan dibahas.`}
            </p>
            <div className="pt-2">
              {isAdmin ? (
                <button
                  type="button"
                  onClick={() => onNavigate('tulis')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] rounded-lg transition-colors cursor-pointer"
                >
                  <PenLine className="w-4 h-4" />
                  <span>Mulai Menulis Artikel</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => onNavigate('kategori')}
                  className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-[#0F5132] dark:text-[#34D399] bg-[#ECF1ED] dark:bg-[#131F18] hover:bg-[#DCE6DF] dark:hover:bg-[#1A2B21] rounded-lg transition-colors cursor-pointer"
                >
                  <span>Lihat Topik Pembahasan</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              )}
            </div>
          </div>
        ) : listPosts.length > 0 ? (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-7">
            {listPosts.map((post) => (
              <PostCard
                key={post.id}
                post={post}
                onOpen={onOpenPost}
                isBookmarked={bookmarkedIds.includes(post.id)}
                onToggleBookmark={onToggleBookmark}
              />
            ))}
          </div>
        ) : (
          <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-8 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
              {isAdmin
                ? 'Satu artikel unggulan sudah tampil di bagian atas. Tambahkan artikel berikutnya kapan saja.'
                : 'Satu artikel pilihan sudah tampil di bagian atas. Tulisan berikutnya akan segera menyusul.'}
            </p>
            {isAdmin && (
              <button
                type="button"
                onClick={() => onNavigate('tulis')}
                className="px-4 py-2 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:text-[#052E1C] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Tulis Artikel Baru
              </button>
            )}
          </div>
        )}
      </section>

      {/* Quiet Newsletter Strip */}
      <section className="max-w-6xl mx-auto px-5 sm:px-8">
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-8 sm:p-12 grid grid-cols-1 md:grid-cols-12 gap-8 items-center">
          <div className="min-w-0 md:col-span-7 space-y-3">
            <p className="text-xs font-semibold text-[#0F5132] dark:text-[#34D399]">
              Buletin Keuangan
            </p>
            <h2 className="font-display text-2xl sm:text-3xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
              Ringkasan wawasan finansial langsung ke email Anda
            </h2>
            <p className="text-sm sm:text-base text-[#4A5850] dark:text-[#94A39B] leading-relaxed max-w-lg">
              Daftar menggunakan akun Google Anda untuk mendapatkan pemberitahuan setiap kali catatan baru terbit di {SITE_INFO.domain}. Tanpa spam, berhenti kapan saja.
            </p>
            {subMessage && (
              <p
                className={`text-sm pt-1 flex items-center gap-2 ${
                  subState === 'error'
                    ? 'text-red-700 dark:text-red-400'
                    : 'text-[#0F5132] dark:text-[#34D399]'
                }`}
              >
                {subState === 'done' && <Check className="w-4 h-4 shrink-0" />}
                <span>{subMessage}</span>
              </p>
            )}
          </div>
          <div className="min-w-0 md:col-span-5 flex md:justify-end">
            <button
              type="button"
              onClick={handleSubscribeClick}
              disabled={subState === 'loading' || subState === 'done'}
              className="px-6 py-3 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] disabled:opacity-60 rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              {subState === 'done'
                ? 'Sudah Terdaftar'
                : subState === 'loading'
                  ? 'Memproses...'
                  : user
                    ? 'Daftar Buletin'
                    : 'Masuk untuk Berlangganan'}
            </button>
          </div>
        </div>
      </section>
    </div>
  );
}
