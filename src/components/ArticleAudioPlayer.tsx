import { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Loader2, Pause, Play, Square } from 'lucide-react';
import { extractReadableText, splitTextIntoSpeechChunks } from '../utils/blogLogic';
import type { SiteLang } from '../utils/i18n';

interface ArticleAudioPlayerProps {
  postId: string;
  title: string;
  excerpt: string;
  content: string;
  readMinutes: number;
  lang?: SiteLang;
}

type NarratorVoice = 'Charon' | 'Fenrir';

const VOICE_OPTIONS: ReadonlyArray<{ id: NarratorVoice; label: string; labelEn: string }> = [
  { id: 'Charon', label: 'Bariton', labelEn: 'Baritone' },
  { id: 'Fenrir', label: 'Tegas', labelEn: 'Bold' },
];

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

export function ArticleAudioPlayer({
  postId,
  title,
  excerpt,
  content,
  readMinutes,
  lang = 'id',
}: ArticleAudioPlayerProps) {
  const isEn = lang === 'en';
  const [status, setStatus] = useState<'idle' | 'loading' | 'playing' | 'paused'>('idle');
  const [voice, setVoice] = useState<NarratorVoice>('Charon');
  const [speedIdx, setSpeedIdx] = useState(0);
  const [chunkIndex, setChunkIndex] = useState(0);
  const [errorMessage, setErrorMessage] = useState('');

  // Paragraph-sized chunks for natural intonation and fast time-to-first-audio
  const chunks = useMemo(() => {
    const plain = extractReadableText(title, excerpt, content);
    return splitTextIntoSpeechChunks(plain, 650);
  }, [title, excerpt, content]);
  const textFingerprint = useMemo(
    () => `${chunks.length}:${(chunks[0] || '').slice(0, 80)}`,
    [chunks]
  );

  const audioRef = useRef<HTMLAudioElement | null>(null);
  const abortRef = useRef<AbortController | null>(null);
  const runIdRef = useRef(0);
  const blobCacheRef = useRef<Map<string, string>>(new Map());
  const inFlightRef = useRef<Map<string, Promise<string>>>(new Map());
  const speedRef = useRef<number>(SPEED_OPTIONS[0]);
  speedRef.current = SPEED_OPTIONS[speedIdx];

  const clearBlobCache = () => {
    for (const url of blobCacheRef.current.values()) {
      URL.revokeObjectURL(url);
    }
    blobCacheRef.current.clear();
    inFlightRef.current.clear();
  };

  const stopPlayback = (resetError = true) => {
    runIdRef.current += 1;
    if (abortRef.current) {
      abortRef.current.abort();
      abortRef.current = null;
    }
    if (audioRef.current) {
      audioRef.current.onended = null;
      audioRef.current.onerror = null;
      audioRef.current.pause();
      audioRef.current.removeAttribute('src');
      audioRef.current.load();
    }
    setStatus('idle');
    setChunkIndex(0);
    if (resetError) setErrorMessage('');
  };

  // Cleanup when switching articles, changing language, or unmounting
  useEffect(() => {
    stopPlayback(true);
    clearBlobCache();
    return () => {
      runIdRef.current += 1;
      if (abortRef.current) {
        abortRef.current.abort();
        abortRef.current = null;
      }
      if (audioRef.current) {
        audioRef.current.onended = null;
        audioRef.current.onerror = null;
        audioRef.current.pause();
        audioRef.current.removeAttribute('src');
      }
      clearBlobCache();
    };
  }, [postId, lang, textFingerprint]);

  if (chunks.length === 0) {
    return null;
  }

  const fetchChunkUrl = (
    idx: number,
    selectedVoice: NarratorVoice,
    signal?: AbortSignal
  ): Promise<string> => {
    const key = `${lang}:${selectedVoice}:${idx}`;
    const cached = blobCacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);

    const existing = inFlightRef.current.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunks[idx], voice: selectedVoice, lang }),
        signal,
      });

      if (!resp.ok) {
        let serverMsg = isEn
          ? 'Unable to play narrator audio. Please try again.'
          : 'Gagal memutar suara narator. Silakan coba lagi.';
        try {
          const errJson = (await resp.json()) as { error?: string };
          if (errJson.error) serverMsg = errJson.error;
        } catch {
          // Keep default error message
        }
        throw new Error(serverMsg);
      }

      const blob = await resp.blob();
      const objectUrl = URL.createObjectURL(blob);
      blobCacheRef.current.set(key, objectUrl);
      return objectUrl;
    })();

    inFlightRef.current.set(key, promise);
    promise.finally(() => {
      inFlightRef.current.delete(key);
    });

    return promise;
  };

  const prefetchNext = (idx: number, selectedVoice: NarratorVoice) => {
    if (idx >= chunks.length) return;
    const key = `${lang}:${selectedVoice}:${idx}`;
    if (blobCacheRef.current.has(key) || inFlightRef.current.has(key)) return;
    void fetchChunkUrl(idx, selectedVoice).catch(() => {
      // Prefetch errors surface cleanly only when that chunk actually plays
    });
  };

  const playFromChunk = async (startIdx: number, selectedVoice: NarratorVoice) => {
    if (abortRef.current) {
      abortRef.current.abort();
    }
    const controller = new AbortController();
    abortRef.current = controller;

    const runId = runIdRef.current + 1;
    runIdRef.current = runId;

    setErrorMessage('');
    setChunkIndex(startIdx);
    setStatus('loading');

    try {
      const url = await fetchChunkUrl(startIdx, selectedVoice, controller.signal);
      if (runIdRef.current !== runId) return;

      if (!audioRef.current) {
        audioRef.current = new Audio();
      }
      const audio = audioRef.current;
      audio.onended = null;
      audio.onerror = null;
      audio.src = url;
      audio.playbackRate = speedRef.current;
      if ('preservesPitch' in audio) {
        audio.preservesPitch = true;
      }

      audio.onended = () => {
        if (runIdRef.current !== runId) return;
        const nextIdx = startIdx + 1;
        if (nextIdx < chunks.length) {
          void playFromChunk(nextIdx, selectedVoice);
        } else {
          setStatus('idle');
          setChunkIndex(0);
        }
      };

      audio.onerror = () => {
        if (runIdRef.current !== runId) return;
        setStatus('idle');
        setErrorMessage(
          isEn
            ? 'Audio cannot be played in this browser.'
            : 'Audio tidak dapat diputar di browser ini.'
        );
      };

      await audio.play();
      if (runIdRef.current !== runId) return;
      setStatus('playing');

      // Warm up the next section while the reader listens
      prefetchNext(startIdx + 1, selectedVoice);
    } catch (err: unknown) {
      if (controller.signal.aborted || runIdRef.current !== runId) return;
      setStatus('idle');
      setErrorMessage(
        err instanceof Error
          ? err.message
          : isEn
            ? 'Unable to prepare narrator audio. Please try again.'
            : 'Gagal menyiapkan suara narator. Silakan coba lagi.'
      );
    }
  };

  const handleTogglePlay = () => {
    if (status === 'idle') {
      void playFromChunk(0, voice);
      return;
    }
    if (status === 'loading') {
      stopPlayback(true);
      return;
    }
    if (status === 'playing' && audioRef.current) {
      audioRef.current.pause();
      setStatus('paused');
      return;
    }
    if (status === 'paused' && audioRef.current) {
      void audioRef.current.play().then(
        () => setStatus('playing'),
        () => {
          setStatus('idle');
          setErrorMessage(
            isEn ? 'Unable to resume audio playback.' : 'Gagal melanjutkan pemutaran audio.'
          );
        }
      );
    }
  };

  const handleCycleSpeed = () => {
    const nextIdx = (speedIdx + 1) % SPEED_OPTIONS.length;
    const nextSpeed = SPEED_OPTIONS[nextIdx];
    setSpeedIdx(nextIdx);
    speedRef.current = nextSpeed;
    if (audioRef.current) {
      audioRef.current.playbackRate = nextSpeed;
      if ('preservesPitch' in audioRef.current) {
        audioRef.current.preservesPitch = true;
      }
    }
  };

  const handleVoiceChange = (nextVoice: NarratorVoice) => {
    setVoice(nextVoice);
    if (status === 'playing' || status === 'paused' || status === 'loading') {
      void playFromChunk(chunkIndex, nextVoice);
    }
  };

  const progressPct =
    status === 'idle'
      ? 0
      : Math.min(100, Math.round(((chunkIndex + 1) / chunks.length) * 100));

  const statusText = isEn
    ? status === 'loading'
      ? `Preparing English audio (${chunkIndex + 1}/${chunks.length})...`
      : status === 'playing'
        ? `Playing part ${chunkIndex + 1}/${chunks.length}`
        : status === 'paused'
          ? `Paused (${chunkIndex + 1}/${chunks.length})`
          : `English narrator · ±${readMinutes} min`
    : status === 'loading'
      ? `Menyiapkan suara (${chunkIndex + 1}/${chunks.length})...`
      : status === 'playing'
        ? `Memutar bagian ${chunkIndex + 1}/${chunks.length}`
        : status === 'paused'
          ? `Dijeda (${chunkIndex + 1}/${chunks.length})`
          : `Narator pria profesional · ±${readMinutes} mnt`;

  return (
    <div className="mb-8 rounded-xl bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] px-4 py-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Headphones
            className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {isEn ? 'Listen to Article' : 'Dengarkan Artikel'}
            </p>
            <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6] font-mono tabular-nums truncate">
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label={isEn ? 'Choose narrator voice style' : 'Pilih gaya suara narator pria'}
            value={voice}
            onChange={(e) => handleVoiceChange(e.target.value as NarratorVoice)}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg cursor-pointer focus:outline-none focus:border-[#0B4F7A]"
          >
            {VOICE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {isEn ? opt.labelEn : opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label={isEn ? 'Change playback speed' : 'Ubah kecepatan suara'}
            className="px-2.5 py-1.5 text-xs font-mono font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] rounded-lg cursor-pointer"
          >
            {SPEED_OPTIONS[speedIdx]}x
          </button>

          {status !== 'idle' && (
            <button
              type="button"
              onClick={() => stopPlayback(true)}
              aria-label={isEn ? 'Stop audio' : 'Hentikan suara'}
              className="p-1.5 bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#4A6073] dark:text-[#8DA3B6] hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] rounded-lg transition-colors cursor-pointer"
          >
            {status === 'loading' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>{isEn ? 'Loading' : 'Memuat'}</span>
              </>
            ) : status === 'playing' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>{isEn ? 'Pause' : 'Jeda'}</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>
                  {status === 'paused'
                    ? isEn
                      ? 'Resume'
                      : 'Lanjutkan'
                    : isEn
                      ? 'Play'
                      : 'Putar'}
                </span>
              </>
            )}
          </button>
        </div>
      </div>

      {status !== 'idle' && (
        <div className="h-1 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
          <div
            className={`h-full rounded-full bg-[#0B4F7A] dark:bg-[#14B8A6] transition-[width] duration-300 ${
              status === 'loading' ? 'opacity-60' : ''
            }`}
            style={{ width: `${progressPct}%` }}
          />
        </div>
      )}

      {errorMessage && (
        <p className="text-xs text-red-700 dark:text-red-400" role="alert">
          {errorMessage}
        </p>
      )}
    </div>
  );
}
