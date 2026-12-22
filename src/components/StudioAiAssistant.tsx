import React, { useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  ChevronDown,
  ChevronUp,
  FileText,
  Heading,
  Loader2,
  RotateCcw,
  Sparkles,
  Wand2,
} from 'lucide-react';
import type { BlogCategory, PostDraftInput } from '../types/blog';

type AssistMode = 'titles' | 'outline' | 'polish';

interface AssistResult {
  mode: AssistMode;
  titles: string[];
  excerpt: string;
  tags: string[];
  markdown: string;
  notes: string;
}

interface StudioAiAssistantProps {
  user: User | null;
  form: PostDraftInput;
  onApplyPatch: (patch: Partial<PostDraftInput>, notice: string) => void;
}

export const StudioAiAssistant: React.FC<StudioAiAssistantProps> = ({
  user,
  form,
  onApplyPatch,
}) => {
  const [open, setOpen] = useState(true);
  const [topic, setTopic] = useState('');
  const [loadingMode, setLoadingMode] = useState<AssistMode | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<AssistResult | null>(null);
  const [undoSnapshot, setUndoSnapshot] = useState<Pick<
    PostDraftInput,
    'title' | 'excerpt' | 'tagsInput' | 'content'
  > | null>(null);
  const [appliedTag, setAppliedTag] = useState<string | null>(null);

  const runAssist = async (mode: AssistMode) => {
    if (!user) {
      setError('Masuk dengan akun Google pemilik blog terlebih dahulu.');
      return;
    }

    setError(null);
    setAppliedTag(null);
    setLoadingMode(mode);

    try {
      const token = await user.getIdToken();
      const resp = await fetch('/api/studio/assist', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({
          mode,
          topic: topic.trim(),
          title: form.title,
          excerpt: form.excerpt,
          content: form.content,
          category: form.category as BlogCategory,
        }),
      });

      const data = (await resp.json().catch(() => ({}))) as {
        result?: AssistResult;
        error?: string;
      };

      if (!resp.ok || !data.result) {
        setError(data.error || 'Gagal menjalankan asisten penulis saat ini.');
        return;
      }

      setResult(data.result);
    } catch {
      setError('Koneksi ke server terputus. Coba jalankan ulang beberapa saat lagi.');
    } finally {
      setLoadingMode(null);
    }
  };

  const captureUndo = () => {
    setUndoSnapshot({
      title: form.title,
      excerpt: form.excerpt,
      tagsInput: form.tagsInput,
      content: form.content,
    });
  };

  const handleRestoreUndo = () => {
    if (!undoSnapshot) return;
    onApplyPatch(undoSnapshot, 'Perubahan AI dibatalkan — draf dikembalikan ke versi sebelumnya.');
    setUndoSnapshot(null);
    setAppliedTag(null);
  };

  const applyTitle = (selectedTitle: string) => {
    captureUndo();
    onApplyPatch({ title: selectedTitle }, 'Judul SEO diterapkan ke editor.');
    setAppliedTag(`title:${selectedTitle}`);
  };

  const applyExcerpt = (nextExcerpt: string) => {
    captureUndo();
    onApplyPatch({ excerpt: nextExcerpt }, 'Ringkasan meta diterapkan ke editor.');
    setAppliedTag('excerpt');
  };

  const applyTags = (nextTags: string[]) => {
    captureUndo();
    onApplyPatch({ tagsInput: nextTags.join(', ') }, 'Tag SEO diterapkan ke editor.');
    setAppliedTag('tags');
  };

  const applyMarkdown = (nextMarkdown: string, append: boolean) => {
    captureUndo();
    const merged =
      append && form.content.trim()
        ? `${form.content.trim()}\n\n${nextMarkdown.trim()}`
        : nextMarkdown.trim();
    onApplyPatch(
      { content: merged },
      append ? 'Kerangka ditambahkan ke bawah draf.' : 'Draf diperbarui oleh Asisten Penulis AI.'
    );
    setAppliedTag(append ? 'append' : 'replace');
  };

  return (
    <div className="rounded-xl border border-[#B5D0E2] dark:border-[#1E4460] bg-[#F2F7FB] dark:bg-[#0B1C2C] overflow-hidden">
      <div className="flex items-center justify-between gap-3 px-4 py-3 border-b border-[#DCE5EC] dark:border-[#1E344A]">
        <div className="flex items-center gap-2 min-w-0">
          <Sparkles className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" aria-hidden="true" />
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Asisten Penulis AI
            </h2>
            <p className="text-xs text-[#475D70] dark:text-[#96AFC4] truncate">
              Ide judul SEO, kerangka artikel, dan rapikan draf dalam satu klik
            </p>
          </div>
        </div>
        <button
          type="button"
          onClick={() => setOpen((v) => !v)}
          aria-expanded={open}
          className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-[#0B4F7A] dark:text-[#2DD4BF] hover:bg-white/70 dark:hover:bg-[#132638] rounded-md transition-colors cursor-pointer shrink-0"
        >
          <span>{open ? 'Tutup' : 'Buka'}</span>
          {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        </button>
      </div>

      {open && (
        <div className="p-4 space-y-4">
          <div className="space-y-1.5">
            <label
              htmlFor="studio-ai-topic"
              className="block text-xs font-medium text-[#263B4F] dark:text-[#C4D4E2]"
            >
              Ide topik atau kata kunci target (opsional jika judul/draf sudah terisi)
            </label>
            <input
              id="studio-ai-topic"
              type="text"
              value={topic}
              onChange={(e) => setTopic(e.target.value)}
              placeholder="Contoh: cara membagi gaji 5 juta untuk keluarga muda agar tetap bisa menabung"
              className="w-full px-3.5 py-2 text-sm bg-white dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#6B8094] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => void runAssist('titles')}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-[#0B4F7A] hover:bg-[#093D5E] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-[#041824] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loadingMode === 'titles' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Heading className="w-3.5 h-3.5" />
              )}
              <span>Ide Judul & SEO</span>
            </button>

            <button
              type="button"
              onClick={() => void runAssist('outline')}
              disabled={loadingMode !== null}
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-[#112436] border border-[#B5D0E2] dark:border-[#1E4460] text-[#0B4F7A] dark:text-[#5EEAD4] hover:bg-[#E7F1F8] dark:hover:bg-[#17314A] disabled:opacity-60 transition-colors cursor-pointer"
            >
              {loadingMode === 'outline' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <FileText className="w-3.5 h-3.5" />
              )}
              <span>Buat Kerangka</span>
            </button>

            <button
              type="button"
              onClick={() => void runAssist('polish')}
              disabled={loadingMode !== null || form.content.trim().length < 60}
              title={
                form.content.trim().length < 60
                  ? 'Tulis minimal 60 karakter di kolom Isi Artikel terlebih dahulu'
                  : 'Rapikan struktur dan alur draf saat ini'
              }
              className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-semibold rounded-lg bg-white dark:bg-[#112436] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#D1DFEB] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] disabled:opacity-50 transition-colors cursor-pointer"
            >
              {loadingMode === 'polish' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Wand2 className="w-3.5 h-3.5" />
              )}
              <span>Rapikan & Poles Draf</span>
            </button>

            {undoSnapshot && (
              <button
                type="button"
                onClick={handleRestoreUndo}
                className="inline-flex items-center gap-1.5 px-3 py-2 text-xs font-medium rounded-lg border border-amber-300 dark:border-amber-800/70 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-300 hover:bg-amber-100 dark:hover:bg-amber-950/50 transition-colors cursor-pointer ml-auto"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Batalkan Perubahan AI</span>
              </button>
            )}
          </div>

          {error && (
            <div
              role="alert"
              className="px-3.5 py-2.5 rounded-lg text-xs bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900/50 text-red-700 dark:text-red-300"
            >
              {error}
            </div>
          )}

          {result && (
            <div className="space-y-3 pt-3 border-t border-[#DCE5EC] dark:border-[#1E344A]">
              {result.notes && (
                <p className="text-xs text-[#263B4F] dark:text-[#C4D4E2] italic">
                  Catatan editor AI: {result.notes}
                </p>
              )}

              {result.titles.length > 0 && (
                <div className="space-y-1.5">
                  <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    Saran Judul SEO (klik untuk pakai):
                  </p>
                  <div className="grid gap-1.5">
                    {result.titles.map((t) => {
                      const isApplied = appliedTag === `title:${t}`;
                      return (
                        <button
                          key={t}
                          type="button"
                          onClick={() => applyTitle(t)}
                          className="flex items-center justify-between gap-2 text-left px-3 py-2 text-xs rounded-lg bg-white dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] text-[#0B1B2B] dark:text-[#F0F6FA] transition-colors cursor-pointer"
                        >
                          <span className="font-medium leading-snug">{t}</span>
                          <span className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0">
                            {isApplied ? <Check className="w-3.5 h-3.5" /> : null}
                            <span>{isApplied ? 'Dipakai' : 'Pakai'}</span>
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {result.excerpt && (
                <div className="p-3 rounded-lg bg-white dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A] space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                      Saran Ringkasan Meta
                    </span>
                    <button
                      type="button"
                      onClick={() => applyExcerpt(result.excerpt)}
                      className="text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                    >
                      {appliedTag === 'excerpt' ? 'Sudah Dipakai' : 'Pakai Ringkasan'}
                    </button>
                  </div>
                  <p className="text-xs text-[#475D70] dark:text-[#96AFC4] leading-relaxed">
                    {result.excerpt}
                  </p>
                </div>
              )}

              {result.tags.length > 0 && (
                <div className="flex flex-wrap items-center justify-between gap-2 p-3 rounded-lg bg-white dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A]">
                  <div className="flex flex-wrap items-center gap-1.5">
                    <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] mr-1">
                      Tag:
                    </span>
                    {result.tags.map((tag) => (
                      <span
                        key={tag}
                        className="px-2 py-0.5 text-[11px] rounded bg-[#EDF4F8] dark:bg-[#132638] text-[#263B4F] dark:text-[#C4D4E2]"
                      >
                        #{tag}
                      </span>
                    ))}
                  </div>
                  <button
                    type="button"
                    onClick={() => applyTags(result.tags)}
                    className="text-xs font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] hover:underline cursor-pointer"
                  >
                    {appliedTag === 'tags' ? 'Sudah Dipakai' : 'Pakai Tag'}
                  </button>
                </div>
              )}

              {result.markdown && (
                <div className="p-3 rounded-lg bg-white dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A] space-y-2.5">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                      {result.mode === 'outline'
                        ? 'Kerangka Artikel Markdown'
                        : 'Hasil Polesan Draf Markdown'}
                    </span>
                    <div className="flex items-center gap-2">
                      {result.mode === 'outline' && form.content.trim().length > 0 && (
                        <button
                          type="button"
                          onClick={() => applyMarkdown(result.markdown, true)}
                          className="px-2.5 py-1 text-xs font-medium rounded-md border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] cursor-pointer"
                        >
                          Tambahkan di Bawah
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => applyMarkdown(result.markdown, false)}
                        className="px-2.5 py-1 text-xs font-semibold rounded-md bg-[#0B4F7A] hover:bg-[#093D5E] dark:bg-[#14B8A6] dark:hover:bg-[#0D9488] text-white dark:text-[#041824] cursor-pointer"
                      >
                        {appliedTag === 'replace' ? 'Sudah Diterapkan' : 'Terapkan ke Isi Artikel'}
                      </button>
                    </div>
                  </div>
                  <pre className="max-h-56 overflow-y-auto whitespace-pre-wrap font-mono text-xs text-[#263B4F] dark:text-[#C4D4E2] bg-[#F7FAFC] dark:bg-[#0B1726] p-3 rounded-lg border border-[#E6EEF4] dark:border-[#182B3E] leading-relaxed">
                    {result.markdown}
                  </pre>
                </div>
              )}
            </div>
          )}
        </div>
      )}
    </div>
  );
};
