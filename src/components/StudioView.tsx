import { useState, useEffect } from 'react';
import {
  AlignLeft,
  Cloud,
  Eye,
  Lock,
  LogIn,
  LogOut,
  Pencil,
  Plus,
  Trash2,
} from 'lucide-react';
import type { User } from 'firebase/auth';
import {
  BLOG_CATEGORIES,
  type BlogCategory,
  type BlogPost,
  type PostDraftInput,
  type PostStatus,
} from '../types/blog';
import { COVER_PRESETS } from '../data/seedPosts';
import {
  autoFormatArticleMarkdown,
  estimateReadMinutes,
  formatDateId,
  validatePostInput,
} from '../utils/blogLogic';
import { MarkdownRenderer } from './MarkdownRenderer';
import { SafeImage } from './SafeImage';
import { CashflowAccessPanel } from './CashflowAccessPanel';

interface StudioViewProps {
  user: User | null;
  isAdmin: boolean;
  posts: BlogPost[];
  editingPost: BlogPost | null;
  onClearEditing: () => void;
  onSignIn: () => Promise<void>;
  onSignOut: () => Promise<void>;
  onSavePost: (input: PostDraftInput, existingPost?: BlogPost | null) => Promise<void>;
  onDeletePost: (post: BlogPost) => Promise<void>;
  onOpenPost: (post: BlogPost) => void;
}

const EMPTY_FORM: PostDraftInput = {
  title: '',
  excerpt: '',
  content: '',
  category: 'Arus Kas',
  coverImage: COVER_PRESETS[0].url,
  tagsInput: '',
  status: 'published',
  featured: false,
  publishedAt: new Date().toISOString().slice(0, 10),
};

export function StudioView({
  user,
  isAdmin,
  posts,
  editingPost,
  onClearEditing,
  onSignIn,
  onSignOut,
  onSavePost,
  onDeletePost,
  onOpenPost,
}: StudioViewProps) {
  const [tab, setTab] = useState<'editor' | 'list' | 'access'>('editor');
  const [showPreview, setShowPreview] = useState(false);
  const [form, setForm] = useState<PostDraftInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<Partial<Record<keyof PostDraftInput, string>>>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [statusKind, setStatusKind] = useState<'ok' | 'error'>('ok');
  const [submitting, setSubmitting] = useState(false);
  const [activeEdit, setActiveEdit] = useState<BlogPost | null>(null);

  useEffect(() => {
    if (editingPost) {
      setActiveEdit(editingPost);
      setForm({
        title: editingPost.title,
        excerpt: editingPost.excerpt,
        content: editingPost.content,
        category: editingPost.category,
        coverImage: editingPost.coverImage,
        tagsInput: editingPost.tags.join(', '),
        status: editingPost.status,
        featured: editingPost.featured,
        publishedAt: editingPost.publishedAt,
      });
      setErrors({});
      setTab('editor');
      onClearEditing();
    }
  }, [editingPost, onClearEditing]);

  const manageablePosts = isAdmin ? posts.filter((p) => p.source === 'cloud') : [];

  const resetForm = () => {
    setActiveEdit(null);
    setForm({
      ...EMPTY_FORM,
      publishedAt: new Date().toISOString().slice(0, 10),
    });
    setErrors({});
    setStatusMessage('');
  };

  const handleEditClick = (post: BlogPost) => {
    setActiveEdit(post);
    setForm({
      title: post.title,
      excerpt: post.excerpt,
      content: post.content,
      category: post.category,
      coverImage: post.coverImage,
      tagsInput: post.tags.join(', '),
      status: post.status,
      featured: post.featured,
      publishedAt: post.publishedAt,
    });
    setErrors({});
    setStatusMessage('');
    setTab('editor');
  };

  const handleSubmit = async (e: React.FormEvent, overrideStatus?: PostStatus) => {
    e.preventDefault();
    const payload: PostDraftInput = overrideStatus
      ? { ...form, status: overrideStatus }
      : form;
    const validation = validatePostInput(payload);
    if (!validation.valid) {
      setErrors(validation.errors);
      setStatusKind('error');
      setStatusMessage('Periksa kembali bagian yang bertanda merah sebelum menyimpan.');
      return;
    }

    setErrors({});
    setSubmitting(true);
    setStatusMessage('');

    try {
      await onSavePost(payload, activeEdit);
      setStatusKind('ok');
      setStatusMessage(
        payload.status === 'published'
          ? 'Artikel berhasil diterbitkan ke wawasanpraktis.com.'
          : 'Draf berhasil disimpan ke cloud.'
      );
      if (!activeEdit) {
        setForm({
          ...EMPTY_FORM,
          publishedAt: new Date().toISOString().slice(0, 10),
        });
      }
      setTab('list');
    } catch (err) {
      setStatusKind('error');
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal menyimpan artikel. Coba lagi.'
      );
    } finally {
      setSubmitting(false);
    }
  };

  const handleAutoFormat = () => {
    if (!form.content.trim()) return;
    const formatted = autoFormatArticleMarkdown(form.content, form.title);
    setForm((f) => ({ ...f, content: formatted }));
    setShowPreview(true);
    setStatusKind('ok');
    setStatusMessage(
      'Format artikel dirapikan: pembuka draf/metadata SEO dibersihkan, subjudul, daftar, dan tabel ditata. Periksa pratinjau lalu klik Perbarui & Terbitkan.'
    );
  };

  const readEstimate = estimateReadMinutes(form.content);

  if (!isAdmin) {
    return (
      <section className="max-w-xl mx-auto px-5 sm:px-8 pt-16 sm:pt-24 pb-20">
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
              Akses Khusus Pemilik
            </h1>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
              {user
                ? `Akun ${user.email || 'Anda'} tidak memiliki izin untuk menulis atau menerbitkan artikel di wawasanpraktis.com.`
                : 'Hanya pemilik blog yang dapat menulis, menyunting, dan menerbitkan artikel. Masuk sekali dengan Google agar sesi Anda tersimpan otomatis di browser ini.'}
            </p>
          </div>
          <div className="pt-2 flex flex-wrap items-center justify-center gap-3">
            {user ? (
              <button
                type="button"
                onClick={() => void onSignOut()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-white dark:bg-[#17241D] border border-[#E2E6E3] dark:border-[#24362C] text-[#0F1A14] dark:text-[#F1F5F2] hover:border-[#0F5132] dark:hover:border-[#34D399] rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar &amp; Ganti Akun</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer"
              >
                <LogIn className="w-4 h-4" />
                <span>Masuk dengan Google</span>
              </button>
            )}
          </div>
        </div>
      </section>
    );
  }

  return (
    <section className="max-w-6xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16 pb-16">
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 mb-8 border-b border-[#E2E6E3] dark:border-[#1F2D25]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2] mb-2">
            Studio Penulis
          </h1>
          <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
            Terhubung sebagai pemilik ({user?.email}). Sesi tersimpan otomatis di browser ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:bg-[#ECF1ED] dark:hover:bg-[#17241D] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#0F1A14] dark:text-[#F1F5F2] hover:border-[#0F5132] dark:hover:border-[#34D399] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogIn className="w-4 h-4" />
              <span>Masuk dengan Google</span>
            </button>
          )}
        </div>
      </div>

      {/* Mode Tabs */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-8">
        <div
          role="tablist"
          aria-label="Menu studio"
          className="inline-flex items-center gap-1 p-1 bg-[#EBF0EC] dark:bg-[#121D17] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'editor'}
            onClick={() => setTab('editor')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'editor'
                ? 'bg-white dark:bg-[#1B2B22] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
            }`}
          >
            {activeEdit ? 'Sunting Tulisan' : 'Tulis Baru'}
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'list'}
            onClick={() => setTab('list')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'list'
                ? 'bg-white dark:bg-[#1B2B22] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
            }`}
          >
            Tulisan Saya ({manageablePosts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'access'}
            onClick={() => setTab('access')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'access'
                ? 'bg-white dark:bg-[#1B2B22] text-[#0F1A14] dark:text-[#F1F5F2] shadow-sm'
                : 'text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2]'
            }`}
          >
            Akses Arus Kas
          </button>
        </div>

        {tab === 'editor' && (
          <div className="flex flex-wrap items-center gap-3">
            {activeEdit && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A5850] dark:text-[#94A39B] hover:text-[#0F1A14] dark:hover:text-[#F1F5F2] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Baru</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAutoFormat}
              disabled={!form.content.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#0F5132]/30 dark:border-[#34D399]/30 bg-[#ECF1ED] dark:bg-[#131F18] text-[#0F5132] dark:text-[#34D399] hover:bg-[#DCE6DF] dark:hover:bg-[#1A2B21] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>Rapikan Format</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              aria-pressed={showPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#E2E6E3] dark:border-[#1F2D25] bg-white dark:bg-[#101914] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132]/40 dark:hover:border-[#34D399]/40 cursor-pointer"
            >
              <Eye className="w-3.5 h-3.5" />
              <span>{showPreview ? 'Tutup Pratinjau' : 'Pratinjau'}</span>
            </button>
          </div>
        )}
      </div>

      {statusMessage && (
        <div
          role={statusKind === 'error' ? 'alert' : 'status'}
          className={`mb-6 px-4 py-3 rounded-xl text-sm border ${
            statusKind === 'error'
              ? 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900/50 text-red-800 dark:text-red-300'
              : 'bg-[#ECF1ED] dark:bg-[#131F18] border-[#B6CFC0] dark:border-[#1E4D37] text-[#0F5132] dark:text-[#6EE7B7]'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {tab === 'access' ? (
        <CashflowAccessPanel user={user} />
      ) : tab === 'editor' ? (
        <form
          onSubmit={(e) => void handleSubmit(e)}
          noValidate
          className={`grid gap-8 ${showPreview ? 'lg:grid-cols-2' : 'grid-cols-1 max-w-4xl'}`}
        >
          <div className="space-y-6 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 sm:p-8">
            <div className="space-y-1.5">
              <label htmlFor="post-title" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                Judul Artikel
              </label>
              <input
                id="post-title"
                type="text"
                value={form.title}
                onChange={(e) => {
                  setForm((f) => ({ ...f, title: e.target.value }));
                  if (errors.title) setErrors((err) => ({ ...err, title: undefined }));
                }}
                placeholder="Mis. Cara Menyusun Anggaran Bulanan yang Realistis"
                className="w-full px-4 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
              />
              {errors.title && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.title}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="post-excerpt" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                Ringkasan Singkat
              </label>
              <textarea
                id="post-excerpt"
                rows={2}
                value={form.excerpt}
                onChange={(e) => {
                  setForm((f) => ({ ...f, excerpt: e.target.value }));
                  if (errors.excerpt) setErrors((err) => ({ ...err, excerpt: undefined }));
                }}
                placeholder="Satu atau dua kalimat pengantar yang menjelaskan manfaat praktis artikel ini..."
                className="w-full px-4 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
              />
              {errors.excerpt && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.excerpt}
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="post-category" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                  Topik Keuangan
                </label>
                <select
                  id="post-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as BlogCategory }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
                >
                  {BLOG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {cat}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="post-date" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                  Tanggal Terbit
                </label>
                <input
                  id="post-date"
                  type="date"
                  value={form.publishedAt}
                  onChange={(e) => setForm((f) => ({ ...f, publishedAt: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399] font-mono tabular-nums"
                />
              </div>
            </div>

            <div className="grid sm:grid-cols-2 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="post-cover" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                  Foto Sampul
                </label>
                <select
                  id="post-cover"
                  value={
                    COVER_PRESETS.some((p) => p.url === form.coverImage)
                      ? form.coverImage
                      : 'custom'
                  }
                  onChange={(e) => {
                    if (e.target.value !== 'custom') {
                      setForm((f) => ({ ...f, coverImage: e.target.value }));
                    }
                  }}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
                >
                  {COVER_PRESETS.map((preset) => (
                    <option key={preset.label} value={preset.url}>
                      {preset.label}
                    </option>
                  ))}
                  {!COVER_PRESETS.some((p) => p.url === form.coverImage) && (
                    <option value="custom">URL Kustom</option>
                  )}
                </select>
                {errors.coverImage && (
                  <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                    {errors.coverImage}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="post-tags" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                  Label (pisahkan koma)
                </label>
                <input
                  id="post-tags"
                  type="text"
                  value={form.tagsInput}
                  onChange={(e) => setForm((f) => ({ ...f, tagsInput: e.target.value }))}
                  placeholder="anggaran, dana darurat, investasi"
                  className="w-full px-4 py-2.5 text-sm bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
                />
              </div>
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="post-content" className="block text-sm font-medium text-[#0F1A14] dark:text-[#F1F5F2]">
                  Isi Artikel (Markdown)
                </label>
                <span className="font-mono text-xs text-[#5C6B63] dark:text-[#94A39B] tabular-nums">
                  Estimasi {readEstimate} mnt baca
                </span>
              </div>
              <textarea
                id="post-content"
                rows={12}
                value={form.content}
                onChange={(e) => {
                  setForm((f) => ({ ...f, content: e.target.value }));
                  if (errors.content) setErrors((err) => ({ ...err, content: undefined }));
                }}
                placeholder="Tulis panduan keuangan Anda menggunakan Markdown sederhana (## Subjudul, > Kutipan, - Daftar, **tebal**)..."
                className="w-full px-4 py-3 text-sm font-mono leading-relaxed bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-lg text-[#0F1A14] dark:text-[#F1F5F2] placeholder:text-[#5C6B63] focus:outline-none focus:border-[#0F5132] dark:focus:border-[#34D399]"
              />
              {errors.content && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.content}
                </p>
              )}
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-[#2D3B33] dark:text-[#C5D1CA] cursor-pointer">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                className="rounded border-[#C8D1CC] text-[#0F5132] focus:ring-[#0F5132]"
              />
              <span>Jadikan artikel pilihan di halaman Beranda</span>
            </label>

            <div className="pt-4 border-t border-[#E2E6E3] dark:border-[#1F2D25] flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={(e) => void handleSubmit(e, 'draft')}
                className="px-4 py-2.5 text-sm font-medium bg-white dark:bg-[#17241D] border border-[#E2E6E3] dark:border-[#24362C] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132]/40 dark:hover:border-[#34D399]/40 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                Simpan sebagai Draf
              </button>
              <button
                type="submit"
                disabled={submitting}
                onClick={() => setForm((f) => ({ ...f, status: 'published' }))}
                className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Menyimpan...' : activeEdit ? 'Perbarui & Terbitkan' : 'Terbitkan Artikel'}
              </button>
            </div>
          </div>

          {showPreview && (
            <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl p-6 sm:p-8 space-y-6">
              <p className="text-xs font-medium text-[#0F5132] dark:text-[#34D399]">
                Pratinjau Langsung
              </p>
              {form.coverImage && (
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#E2E6E3] dark:border-[#1F2D25]">
                  <SafeImage
                    src={form.coverImage}
                    alt={form.title || 'Sampul artikel'}
                    fallbackLabel={form.title || 'Sampul'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div>
                <p className="text-xs text-[#4A5850] dark:text-[#94A39B] mb-2">
                  {form.category} · {formatDateId(form.publishedAt)} · {readEstimate} mnt baca
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] leading-tight mb-3">
                  {form.title || 'Judul Artikel Anda'}
                </h2>
                <p className="text-sm text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                  {form.excerpt || 'Ringkasan singkat artikel akan tampil di sini.'}
                </p>
              </div>
              <div className="pt-5 border-t border-[#E2E6E3] dark:border-[#1F2D25]">
                <MarkdownRenderer
                  content={
                    form.content ||
                    'Mulai mengetik di panel sebelah kiri untuk melihat hasil format Markdown secara langsung.'
                  }
                />
              </div>
            </div>
          )}
        </form>
      ) : (
        <div className="bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-2xl overflow-hidden">
          {manageablePosts.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <Cloud className="w-8 h-8 mx-auto text-[#5C6B63] opacity-60" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
                Belum ada artikel tersimpan
              </h2>
              <p className="text-sm text-[#4A5850] dark:text-[#94A39B] max-w-md mx-auto">
                Tulis panduan keuangan pertama Anda untuk mulai mengisi wawasanpraktis.com.
              </p>
              <button
                type="button"
                onClick={() => setTab('editor')}
                className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer"
              >
                Tulis Artikel Pertama
              </button>
            </div>
          ) : (
            <div className="divide-y divide-[#E2E6E3] dark:divide-[#1F2D25]">
              {manageablePosts.map((post) => (
                <div
                  key={post.id}
                  className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="min-w-0 space-y-1">
                    <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A5850] dark:text-[#94A39B]">
                      <span
                        className={
                          post.status === 'published'
                            ? 'font-medium text-[#0F5132] dark:text-[#34D399]'
                            : 'font-medium text-amber-700 dark:text-amber-400'
                        }
                      >
                        {post.status === 'published' ? 'Terbit' : 'Draf'}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span>{post.category}</span>
                      <span aria-hidden="true">·</span>
                      <span className="font-mono tabular-nums">{formatDateId(post.publishedAt)}</span>
                      <span aria-hidden="true">·</span>
                      <span>{post.source === 'cloud' ? 'Cloud' : 'Lokal'}</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => onOpenPost(post)}
                      className="font-display text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2] hover:text-[#0F5132] dark:hover:text-[#34D399] transition-colors text-left line-clamp-1 cursor-pointer"
                    >
                      {post.title}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditClick(post)}
                      aria-label={`Sunting ${post.title}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] dark:hover:border-[#34D399] rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sunting</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePost(post)}
                      aria-label={`Hapus ${post.title}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </section>
  );
}
