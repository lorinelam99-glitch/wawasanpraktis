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
import { getCategoryDisplayLabel, SITE_INFO } from '../data/seedPosts';
import {
  autoFormatArticleMarkdown,
  BLUEPRINT_LIMITS,
  estimateReadMinutes,
  formatDateId,
  validateAuthorName,
  validatePostInput,
} from '../utils/blogLogic';
import { MarkdownRenderer } from './MarkdownRenderer';
import { SafeImage } from './SafeImage';
import { CashflowAccessPanel } from './CashflowAccessPanel';
import { StudioAiAssistant } from './StudioAiAssistant';
import { CoverImagePicker } from './CoverImagePicker';
import { StudioAnalyticsPanel } from './StudioAnalyticsPanel';

const STORAGE_DEFAULT_AUTHOR = 'wp_default_author_name';

function readStoredAuthorName(): string {
  try {
    return (localStorage.getItem(STORAGE_DEFAULT_AUTHOR) || '').trim();
  } catch {
    return '';
  }
}

function saveStoredAuthorName(name: string): void {
  try {
    const clean = name.trim();
    if (clean) localStorage.setItem(STORAGE_DEFAULT_AUTHOR, clean);
  } catch {
    // ignore storage quota errors
  }
}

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
  onBulkUpdateAuthorName: (
    newAuthorName: string
  ) => Promise<{ updatedCount: number; authorName: string }>;
  onOpenPost: (post: BlogPost) => void;
}

function createEmptyForm(defaultAuthorName: string): PostDraftInput {
  return {
    title: '',
    excerpt: '',
    content: '',
    category: 'Arus Kas',
    coverImage: '',
    tagsInput: '',
    status: 'published',
    featured: false,
    publishedAt: new Date().toISOString().slice(0, 10),
    authorName: defaultAuthorName,
  };
}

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
  onBulkUpdateAuthorName,
  onOpenPost,
}: StudioViewProps) {
  const resolveDefaultAuthor = () =>
    readStoredAuthorName() || user?.displayName?.trim() || SITE_INFO.brandName;

  const [tab, setTab] = useState<'editor' | 'list' | 'analytics' | 'access'>('editor');
  const [showPreview, setShowPreview] = useState(false);
  const [form, setForm] = useState<PostDraftInput>(() =>
    createEmptyForm(resolveDefaultAuthor())
  );
  const [errors, setErrors] = useState<Partial<Record<keyof PostDraftInput, string>>>({});
  const [statusMessage, setStatusMessage] = useState('');
  const [statusKind, setStatusKind] = useState<'ok' | 'error'>('ok');
  const [submitting, setSubmitting] = useState(false);
  const [activeEdit, setActiveEdit] = useState<BlogPost | null>(null);
  const [bulkAuthorInput, setBulkAuthorInput] = useState(() => resolveDefaultAuthor());
  const [bulkUpdating, setBulkUpdating] = useState(false);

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
        authorName: editingPost.authorName || resolveDefaultAuthor(),
      });
      setErrors({});
      setTab('editor');
      onClearEditing();
    }
  }, [editingPost, onClearEditing]);

  const manageablePosts = isAdmin ? posts.filter((p) => p.source === 'cloud') : [];

  const resetForm = () => {
    setActiveEdit(null);
    setForm(createEmptyForm(resolveDefaultAuthor()));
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
      authorName: post.authorName || resolveDefaultAuthor(),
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
      if (validation.sanitized?.authorName) {
        saveStoredAuthorName(validation.sanitized.authorName);
        setBulkAuthorInput(validation.sanitized.authorName);
      }
      setStatusKind('ok');
      setStatusMessage(
        payload.status === 'published'
          ? 'Artikel berhasil diterbitkan ke wawasanpraktis.com.'
          : 'Draf berhasil disimpan ke cloud.'
      );
      setActiveEdit(null);
      setForm(createEmptyForm(validation.sanitized?.authorName || resolveDefaultAuthor()));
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

  const handleBulkRenameSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateAuthorName(bulkAuthorInput);
    if (!check.valid) {
      setStatusKind('error');
      setStatusMessage(check.error || 'Nama penulis tidak valid.');
      return;
    }
    setBulkUpdating(true);
    setStatusMessage('');
    try {
      const { updatedCount, authorName } = await onBulkUpdateAuthorName(check.value);
      saveStoredAuthorName(authorName);
      setBulkAuthorInput(authorName);
      if (!activeEdit) {
        setForm((f) => ({ ...f, authorName }));
      }
      setStatusKind('ok');
      setStatusMessage(
        updatedCount > 0
          ? `Nama penulis pada ${updatedCount} artikel berhasil diubah menjadi "${authorName}".`
          : `Semua artikel sudah menggunakan nama penulis "${authorName}".`
      );
    } catch (err) {
      setStatusKind('error');
      setStatusMessage(
        err instanceof Error ? err.message : 'Gagal mengganti nama penulis. Coba lagi.'
      );
    } finally {
      setBulkUpdating(false);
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
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-8 sm:p-10 text-center space-y-5">
          <div className="w-11 h-11 mx-auto rounded-xl bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] flex items-center justify-center">
            <Lock className="w-5 h-5" aria-hidden="true" />
          </div>
          <div className="space-y-2">
            <h1 className="font-display text-3xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
              Akses Khusus Pemilik
            </h1>
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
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
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-medium bg-white dark:bg-[#172D42] border border-[#DCE5EC] dark:border-[#243D56] text-[#0B1B2B] dark:text-[#F0F6FA] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
              >
                <LogOut className="w-4 h-4" />
                <span>Keluar &amp; Ganti Akun</span>
              </button>
            ) : (
              <button
                type="button"
                onClick={() => void onSignIn()}
                className="inline-flex items-center gap-2 px-6 py-3 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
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
      <div className="flex flex-col lg:flex-row lg:items-end justify-between gap-6 pb-8 mb-8 border-b border-[#DCE5EC] dark:border-[#1E344A]">
        <div>
          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA] mb-2">
            Studio Penulis
          </h1>
          <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            Terhubung sebagai pemilik ({user?.email}). Sesi tersimpan otomatis di browser ini.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          {user ? (
            <button
              type="button"
              onClick={() => void onSignOut()}
              className="inline-flex items-center gap-2 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:bg-[#EDF4F8] dark:hover:bg-[#172D42] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <LogOut className="w-3.5 h-3.5" />
              <span>Keluar</span>
            </button>
          ) : (
            <button
              type="button"
              onClick={() => void onSignIn()}
              className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#0B1B2B] dark:text-[#F0F6FA] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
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
          className="inline-flex items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg"
        >
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'editor'}
            onClick={() => setTab('editor')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'editor'
                ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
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
                ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
            }`}
          >
            Tulisan Saya ({manageablePosts.length})
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'analytics'}
            onClick={() => setTab('analytics')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'analytics'
                ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
            }`}
          >
            Statistik &amp; Buletin
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={tab === 'access'}
            onClick={() => setTab('access')}
            className={`px-4 py-1.5 text-xs font-medium rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'access'
                ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
                : 'text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
            }`}
          >
            Akses Buku Keuangan
          </button>
        </div>

        {tab === 'editor' && (
          <div className="flex flex-wrap items-center gap-3">
            {activeEdit && (
              <button
                type="button"
                onClick={resetForm}
                className="inline-flex items-center gap-1.5 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Buat Baru</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleAutoFormat}
              disabled={!form.content.trim()}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#0B4F7A]/30 dark:border-[#2DD4BF]/30 bg-[#EDF4F8] dark:bg-[#132638] text-[#0B4F7A] dark:text-[#2DD4BF] hover:bg-[#DCEAF2] dark:hover:bg-[#1B344B] disabled:opacity-50 transition-colors cursor-pointer"
            >
              <AlignLeft className="w-3.5 h-3.5" />
              <span>Rapikan Format</span>
            </button>
            <button
              type="button"
              onClick={() => setShowPreview((p) => !p)}
              aria-pressed={showPreview}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-lg border border-[#DCE5EC] dark:border-[#1E344A] bg-white dark:bg-[#0F1E2E] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40 cursor-pointer"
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
              : 'bg-[#EDF4F8] dark:bg-[#132638] border-[#B5D0E2] dark:border-[#1A4F66] text-[#0B4F7A] dark:text-[#5EEAD4]'
          }`}
        >
          {statusMessage}
        </div>
      )}

      {tab === 'access' ? (
        <CashflowAccessPanel user={user} />
      ) : tab === 'analytics' ? (
        <StudioAnalyticsPanel
          posts={posts}
          onOpenPost={onOpenPost}
          onEditPost={handleEditClick}
        />
      ) : tab === 'editor' ? (
        <form
          onSubmit={(e) => void handleSubmit(e, 'published')}
          noValidate
          className={`grid gap-8 ${showPreview ? 'lg:grid-cols-2' : 'grid-cols-1 max-w-4xl'}`}
        >
          <div className="space-y-6 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-8">
            <StudioAiAssistant
              user={user}
              form={form}
              onApplyPatch={(patch, notice) => {
                setForm((prev) => ({ ...prev, ...patch }));
                setErrors((prev) => {
                  const next = { ...prev };
                  if (patch.title !== undefined) delete next.title;
                  if (patch.excerpt !== undefined) delete next.excerpt;
                  if (patch.content !== undefined) delete next.content;
                  return next;
                });
                setStatusMessage(notice);
                setStatusKind('ok');
              }}
            />

            <div className="space-y-1.5">
              <label htmlFor="post-title" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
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
                className="w-full px-4 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
              {errors.title && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.title}
                </p>
              )}
            </div>

            <div className="space-y-1.5">
              <label htmlFor="post-excerpt" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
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
                className="w-full px-4 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
              {errors.excerpt && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.excerpt}
                </p>
              )}
            </div>

            <div className="grid sm:grid-cols-3 gap-4">
              <div className="space-y-1.5">
                <label htmlFor="post-author" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  Nama Penulis
                </label>
                <input
                  id="post-author"
                  type="text"
                  maxLength={BLUEPRINT_LIMITS.authorNameMax}
                  value={form.authorName}
                  onChange={(e) => {
                    setForm((f) => ({ ...f, authorName: e.target.value }));
                    if (errors.authorName) setErrors((err) => ({ ...err, authorName: undefined }));
                  }}
                  placeholder="Mis. Wawasan Praktis"
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                />
                {errors.authorName && (
                  <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                    {errors.authorName}
                  </p>
                )}
              </div>

              <div className="space-y-1.5">
                <label htmlFor="post-category" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  Topik Keuangan
                </label>
                <select
                  id="post-category"
                  value={form.category}
                  onChange={(e) =>
                    setForm((f) => ({ ...f, category: e.target.value as BlogCategory }))
                  }
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                >
                  {BLOG_CATEGORIES.map((cat) => (
                    <option key={cat} value={cat}>
                      {getCategoryDisplayLabel(cat)}
                    </option>
                  ))}
                </select>
              </div>

              <div className="space-y-1.5">
                <label htmlFor="post-date" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  Tanggal Terbit
                </label>
                <input
                  id="post-date"
                  type="date"
                  value={form.publishedAt}
                  onChange={(e) => setForm((f) => ({ ...f, publishedAt: e.target.value }))}
                  className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF] font-mono tabular-nums"
                />
              </div>
            </div>

            <CoverImagePicker
              user={user}
              value={form.coverImage}
              titlePreview={form.title}
              error={errors.coverImage}
              onChange={(nextUrl) => {
                setForm((f) => ({ ...f, coverImage: nextUrl }));
                if (errors.coverImage) setErrors((err) => ({ ...err, coverImage: undefined }));
              }}
            />

            <div className="space-y-1.5">
              <label htmlFor="post-tags" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                Label (pisahkan koma)
              </label>
              <input
                id="post-tags"
                type="text"
                value={form.tagsInput}
                onChange={(e) => setForm((f) => ({ ...f, tagsInput: e.target.value }))}
                placeholder="anggaran, dana darurat, investasi"
                className="w-full px-4 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
            </div>

            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label htmlFor="post-content" className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                  Isi Artikel (Markdown)
                </label>
                <span className="font-mono text-xs text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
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
                className="w-full px-4 py-3 text-sm font-mono leading-relaxed bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
              />
              {errors.content && (
                <p className="text-xs text-red-700 dark:text-red-400" role="alert">
                  {errors.content}
                </p>
              )}
            </div>

            <label className="inline-flex items-center gap-2.5 text-sm text-[#263B4F] dark:text-[#C4D4E2] cursor-pointer">
              <input
                type="checkbox"
                checked={form.featured}
                onChange={(e) => setForm((f) => ({ ...f, featured: e.target.checked }))}
                className="rounded border-[#C6D4E0] text-[#0B4F7A] focus:ring-[#0B4F7A]"
              />
              <span>Jadikan artikel pilihan di halaman Beranda</span>
            </label>

            <div className="pt-4 border-t border-[#DCE5EC] dark:border-[#1E344A] flex flex-wrap items-center justify-end gap-3">
              <button
                type="button"
                disabled={submitting}
                onClick={(e) => void handleSubmit(e, 'draft')}
                className="px-4 py-2.5 text-sm font-medium bg-white dark:bg-[#172D42] border border-[#DCE5EC] dark:border-[#243D56] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A]/40 dark:hover:border-[#2DD4BF]/40 rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                Simpan sebagai Draf
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
              >
                {submitting ? 'Menyimpan...' : activeEdit ? 'Perbarui & Terbitkan' : 'Terbitkan Artikel'}
              </button>
            </div>
          </div>

          {showPreview && (
            <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-6 sm:p-8 space-y-6">
              <p className="text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF]">
                Pratinjau Langsung
              </p>
              {form.coverImage.trim() && (
                <div className="aspect-[4/3] rounded-xl overflow-hidden border border-[#DCE5EC] dark:border-[#1E344A]">
                  <SafeImage
                    src={form.coverImage.trim()}
                    alt={form.title || 'Sampul artikel'}
                    fallbackLabel={form.title || 'Sampul'}
                    className="w-full h-full object-cover"
                  />
                </div>
              )}
              <div>
                <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] mb-2">
                  {getCategoryDisplayLabel(form.category)} · {formatDateId(form.publishedAt)} · {readEstimate} mnt baca · Penulis: {form.authorName.trim() || SITE_INFO.brandName}
                </p>
                <h2 className="font-display text-3xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] leading-tight mb-3">
                  {form.title || 'Judul Artikel Anda'}
                </h2>
                <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                  {form.excerpt || 'Ringkasan singkat artikel akan tampil di sini.'}
                </p>
              </div>
              <div className="pt-5 border-t border-[#DCE5EC] dark:border-[#1E344A]">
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
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
          {manageablePosts.length === 0 ? (
            <div className="p-12 text-center space-y-4">
              <Cloud className="w-8 h-8 mx-auto text-[#5E7385] opacity-60" aria-hidden="true" />
              <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                Belum ada artikel tersimpan
              </h2>
              <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6] max-w-md mx-auto">
                Tulis panduan keuangan pertama Anda untuk mulai mengisi wawasanpraktis.com.
              </p>
              <button
                type="button"
                onClick={() => setTab('editor')}
                className="px-5 py-2.5 text-sm font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
              >
                Tulis Artikel Pertama
              </button>
            </div>
          ) : (
            <>
              <form
                onSubmit={(e) => void handleBulkRenameSubmit(e)}
                className="p-5 sm:px-6 bg-[#F7FAFC] dark:bg-[#0B1724] border-b border-[#DCE5EC] dark:border-[#1E344A] flex flex-col sm:flex-row sm:items-end justify-between gap-3"
              >
                <div className="flex-1 min-w-0 space-y-1">
                  <label
                    htmlFor="bulk-author-name"
                    className="block text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]"
                  >
                    Ganti Nama Penulis Semua Artikel
                  </label>
                  <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
                    Ubah nama penulis di seluruh artikel cloud sekaligus, atau klik Sunting pada artikel tertentu untuk nama berbeda.
                  </p>
                </div>
                <div className="flex flex-wrap sm:flex-nowrap items-center gap-2 shrink-0">
                  <input
                    id="bulk-author-name"
                    type="text"
                    maxLength={BLUEPRINT_LIMITS.authorNameMax}
                    value={bulkAuthorInput}
                    onChange={(e) => setBulkAuthorInput(e.target.value)}
                    placeholder="Nama penulis baru..."
                    className="w-full sm:w-56 px-3.5 py-2 text-xs bg-white dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
                  />
                  <button
                    type="submit"
                    disabled={bulkUpdating || !bulkAuthorInput.trim()}
                    className="px-4 py-2 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer disabled:opacity-60"
                  >
                    {bulkUpdating ? 'Menerapkan...' : 'Terapkan ke Semua'}
                  </button>
                </div>
              </form>

              <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A]">
                {manageablePosts.map((post) => (
                  <div
                    key={post.id}
                    className="p-5 sm:p-6 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                  >
                    <div className="min-w-0 space-y-1">
                      <div className="flex flex-wrap items-center gap-2 text-xs text-[#4A6073] dark:text-[#8DA3B6]">
                        <span
                          className={
                            post.status === 'published'
                              ? 'font-medium text-[#0B4F7A] dark:text-[#2DD4BF]'
                              : 'font-medium text-amber-700 dark:text-amber-400'
                          }
                        >
                          {post.status === 'published' ? 'Terbit' : 'Draf'}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{getCategoryDisplayLabel(post.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDateId(post.publishedAt)}</span>
                        <span aria-hidden="true">·</span>
                        <span>Penulis: {post.authorName}</span>
                      </div>
                    <button
                      type="button"
                      onClick={() => onOpenPost(post)}
                      className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] transition-colors text-left line-clamp-1 cursor-pointer"
                    >
                      {post.title}
                    </button>
                  </div>

                  <div className="flex items-center gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={() => handleEditClick(post)}
                      aria-label={`Sunting ${post.title}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Sunting</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => void onDeletePost(post)}
                      aria-label={`Hapus ${post.title}`}
                      className="inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 rounded-lg transition-colors cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Hapus</span>
                    </button>
                  </div>
                </div>
                ))}
              </div>
            </>
          )}
        </div>
      )}
    </section>
  );
}
