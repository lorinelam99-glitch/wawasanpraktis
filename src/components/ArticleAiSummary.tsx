import { useCallback, useEffect, useRef, useState } from 'react';
import { ChevronDown, ChevronUp, RefreshCw, Sparkles } from 'lucide-react';

export interface ArticleSummaryData {
  overview: string;
  keyPoints: string[];
  actionStep: string;
}

interface ArticleAiSummaryProps {
  postId: string;
  title: string;
  category: string;
  content: string;
  lang?: 'id' | 'en';
}

const STORAGE_PREFIX = 'wp_ai_summary_v1_';

function computeContentSignature(title: string, content: string): string {
  // Fast deterministic non-crypto signature to invalidate stale cached summaries on article edits
  const source = `${title}|${content}`;
  let h1 = 5381;
  for (let i = 0; i < source.length; i += 1) {
    h1 = ((h1 << 5) + h1) ^ source.charCodeAt(i);
  }
  return `${source.length}_${(h1 >>> 0).toString(36)}`;
}

function readCachedSummary(cacheKey: string): ArticleSummaryData | null {
  try {
    const raw = localStorage.getItem(cacheKey);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<ArticleSummaryData>;
    if (
      typeof parsed.overview === 'string' &&
      parsed.overview.trim().length > 10 &&
      Array.isArray(parsed.keyPoints) &&
      parsed.keyPoints.length >= 2 &&
      typeof parsed.actionStep === 'string' &&
      parsed.actionStep.trim().length > 5
    ) {
      return {
        overview: parsed.overview,
        keyPoints: parsed.keyPoints.filter((p): p is string => typeof p === 'string').slice(0, 5),
        actionStep: parsed.actionStep,
      };
    }
    return null;
  } catch {
    return null;
  }
}

function writeCachedSummary(cacheKey: string, data: ArticleSummaryData): void {
  try {
    localStorage.setItem(cacheKey, JSON.stringify(data));
  } catch {
    // ignore quota/private-mode storage errors
  }
}

export function ArticleAiSummary({
  postId,
  title,
  category,
  content,
  lang = 'id',
}: ArticleAiSummaryProps) {
  const isEn = lang === 'en';
  const [summary, setSummary] = useState<ArticleSummaryData | null>(null);
  const [status, setStatus] = useState<'idle' | 'loading' | 'ready' | 'error'>('idle');
  const [errorMessage, setErrorMessage] = useState('');
  const [expanded, setExpanded] = useState(true);
  const abortRef = useRef<AbortController | null>(null);

  const signature = computeContentSignature(title, content);
  const cacheKey = `${STORAGE_PREFIX}${lang}_${postId}_${signature}`;

  const fetchSummary = useCallback(
    async (refresh = false) => {
      if (abortRef.current) {
        abortRef.current.abort();
      }

      if (!refresh) {
        const cached = readCachedSummary(cacheKey);
        if (cached) {
          setSummary(cached);
          setStatus('ready');
          setErrorMessage('');
          return;
        }
      }

      const controller = new AbortController();
      abortRef.current = controller;
      setStatus('loading');
      setErrorMessage('');

      try {
        const resp = await fetch('/api/summarize', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ title, category, content, refresh, lang }),
          signal: controller.signal,
        });

        let json: { summary?: ArticleSummaryData; error?: string } = {};
        try {
          json = (await resp.json()) as { summary?: ArticleSummaryData; error?: string };
        } catch {
          // handled below
        }

        if (!resp.ok || !json.summary) {
          throw new Error(
            json.error ||
              (isEn
                ? 'Unable to generate AI summary. Please try again.'
                : 'Gagal membuat ringkasan otomatis. Silakan coba lagi.')
          );
        }

        if (controller.signal.aborted) return;
        setSummary(json.summary);
        setStatus('ready');
        writeCachedSummary(cacheKey, json.summary);
      } catch (err: unknown) {
        if (err instanceof DOMException && err.name === 'AbortError') return;
        if (controller.signal.aborted) return;
        setStatus('error');
        setErrorMessage(
          err instanceof Error
            ? err.message
            : isEn
              ? 'Unable to summarize this article right now.'
              : 'Gagal membuat ringkasan artikel saat ini.'
        );
      }
    },
    [cacheKey, category, content, isEn, lang, title]
  );

  useEffect(() => {
    setExpanded(true);
    void fetchSummary(false);
    return () => {
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
    };
  }, [fetchSummary]);

  if (content.trim().length < 60) {
    return null;
  }

  return (
    <section
      aria-label={isEn ? 'Automatic AI summary' : 'Ringkasan otomatis AI'}
      className="mb-10 rounded-xl border border-[#DCE5EC] dark:border-[#1E344A] sepia-border bg-[#F4F8FB] dark:bg-[#0C1B2A] px-5 py-4 sm:px-6 sm:py-5 print:bg-white print:border-[#CBD5E1]"
    >
      <div className="flex items-center justify-between gap-3">
        <button
          type="button"
          onClick={() => setExpanded((prev) => !prev)}
          aria-expanded={expanded}
          className="flex items-center gap-2 text-left min-w-0 cursor-pointer"
        >
          <Sparkles
            className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0"
            aria-hidden="true"
          />
          <span className="text-sm font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn ? 'AI Quick Summary' : 'Ringkasan Cepat AI'}
          </span>
        </button>

        <div className="flex items-center gap-1.5 shrink-0 print:hidden">
          {(status === 'ready' || status === 'error') && (
            <button
              type="button"
              onClick={() => void fetchSummary(true)}
              aria-label={isEn ? 'Regenerate AI summary' : 'Buat ulang ringkasan AI'}
              title={isEn ? 'Regenerate summary' : 'Buat ulang ringkasan'}
              className="inline-flex items-center gap-1 px-2 py-1 text-xs font-medium text-[#4A6073] dark:text-[#8DA3B6] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] rounded-md transition-colors cursor-pointer"
            >
              <RefreshCw className="w-3.5 h-3.5" aria-hidden="true" />
              <span className="hidden sm:inline">
                {status === 'error'
                  ? isEn
                    ? 'Retry'
                    : 'Coba Lagi'
                  : isEn
                    ? 'Regenerate'
                    : 'Buat Ulang'}
              </span>
            </button>
          )}
          <button
            type="button"
            onClick={() => setExpanded((prev) => !prev)}
            aria-label={
              expanded
                ? isEn
                  ? 'Hide summary'
                  : 'Sembunyikan ringkasan'
                : isEn
                  ? 'Show summary'
                  : 'Tampilkan ringkasan'
            }
            className="p-1 text-[#5E7385] dark:text-[#8DA3B6] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] rounded-md transition-colors cursor-pointer"
          >
            {expanded ? (
              <ChevronUp className="w-4 h-4" aria-hidden="true" />
            ) : (
              <ChevronDown className="w-4 h-4" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>

      {expanded && (
        <div className="mt-3.5 pt-3.5 border-t border-[#DCE5EC] dark:border-[#1E344A] sepia-border">
          {status === 'loading' && (
            <div className="space-y-2.5 animate-pulse" role="status" aria-live="polite">
              <span className="sr-only">
                {isEn ? 'Generating article summary...' : 'Menyusun ringkasan artikel...'}
              </span>
              <div className="h-3.5 bg-[#DCE5EC] dark:bg-[#1E344A] rounded w-11/12" />
              <div className="h-3.5 bg-[#DCE5EC] dark:bg-[#1E344A] rounded w-4/5" />
              <div className="pt-1.5 space-y-2">
                <div className="h-3 bg-[#DCE5EC]/80 dark:bg-[#1E344A]/80 rounded w-10/12" />
                <div className="h-3 bg-[#DCE5EC]/80 dark:bg-[#1E344A]/80 rounded w-9/12" />
                <div className="h-3 bg-[#DCE5EC]/80 dark:bg-[#1E344A]/80 rounded w-8/12" />
              </div>
            </div>
          )}

          {status === 'error' && (
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed" role="alert">
                {errorMessage || (isEn ? 'Summary unavailable right now.' : 'Ringkasan belum tersedia saat ini.')}
              </p>
              <button
                type="button"
                onClick={() => void fetchSummary(true)}
                className="self-start sm:self-auto px-3 py-1.5 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#0B4F7A] dark:text-[#2DD4BF] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors shrink-0 cursor-pointer print:hidden"
              >
                {isEn ? 'Retry' : 'Coba Lagi'}
              </button>
            </div>
          )}

          {status === 'ready' && summary && (
            <div className="space-y-4 text-[14.5px] leading-relaxed text-[#263B4F] dark:text-[#C4D4E2]">
              <p>{summary.overview}</p>

              <div className="space-y-1.5">
                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0B4F7A] dark:text-[#2DD4BF]">
                  {isEn ? 'Key Takeaways' : 'Poin Utama'}
                </p>
                <ul className="space-y-1.5">
                  {summary.keyPoints.map((point, idx) => (
                    <li key={`${idx}-${point.slice(0, 16)}`} className="flex items-baseline gap-2.5">
                      <span
                        aria-hidden="true"
                        className="font-mono text-[11px] font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums shrink-0"
                      >
                        {idx + 1}.
                      </span>
                      <span className="min-w-0">{point}</span>
                    </li>
                  ))}
                </ul>
              </div>

              <div className="pt-3 border-t border-[#DCE5EC] dark:border-[#1E344A] sepia-border">
                <p className="text-sm text-[#263B4F] dark:text-[#C4D4E2]">
                  <span className="font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    {isEn ? 'First step: ' : 'Langkah pertama: '}
                  </span>
                  {summary.actionStep}
                </p>
              </div>
            </div>
          )}
        </div>
      )}
    </section>
  );
}
