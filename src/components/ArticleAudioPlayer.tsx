import { useEffect, useMemo, useRef, useState } from 'react';
import { Headphones, Loader2, Pause, Play, Square } from 'lucide-react';
import { extractReadableText, splitTextIntoSpeechChunks } from '../utils/blogLogic';

interface ArticleAudioPlayerProps {
  postId: string;
  title: string;
  excerpt: string;
  content: string;
  readMinutes: number;
}

type NarratorVoice = 'Charon' | 'Fenrir';

const VOICE_OPTIONS: ReadonlyArray<{ id: NarratorVoice; label: string }> = [
  { id: 'Charon', label: 'Bariton' },
  { id: 'Fenrir', label: 'Tegas' },
];

const SPEED_OPTIONS = [1, 1.25, 1.5] as const;

export function ArticleAudioPlayer({
  postId,
  title,
  excerpt,
  content,
  readMinutes,
}: ArticleAudioPlayerProps) {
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

  // Cleanup when switching articles or unmounting
  useEffect(() => {
    stopPlayback(true);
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
  }, [postId]);

  if (chunks.length === 0) {
    return null;
  }

  const fetchChunkUrl = (
    idx: number,
    selectedVoice: NarratorVoice,
    signal?: AbortSignal
  ): Promise<string> => {
    const key = `${selectedVoice}:${idx}`;
    const cached = blobCacheRef.current.get(key);
    if (cached) return Promise.resolve(cached);

    const existing = inFlightRef.current.get(key);
    if (existing) return existing;

    const promise = (async () => {
      const resp = await fetch('/api/tts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ text: chunks[idx], voice: selectedVoice }),
        signal,
      });

      if (!resp.ok) {
        let serverMsg = 'Gagal memutar suara narator. Silakan coba lagi.';
        try {
          const errJson = (await resp.json()) as { error?: string };
          if (errJson.error) serverMsg = errJson.error;
        } catch {
          // Keep default Indonesian error message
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
    const key = `${selectedVoice}:${idx}`;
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
        setErrorMessage('Audio tidak dapat diputar di browser ini.');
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
          setErrorMessage('Gagal melanjutkan pemutaran audio.');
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

  const statusText =
    status === 'loading'
      ? `Menyiapkan suara (${chunkIndex + 1}/${chunks.length})...`
      : status === 'playing'
        ? `Memutar bagian ${chunkIndex + 1}/${chunks.length}`
        : status === 'paused'
          ? `Dijeda (${chunkIndex + 1}/${chunks.length})`
          : `Narator pria profesional · ±${readMinutes} mnt`;

  return (
    <div className="mb-8 rounded-xl bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] px-4 py-3.5 space-y-2.5">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2.5 min-w-0">
          <Headphones
            className="w-4 h-4 text-[#0F5132] dark:text-[#34D399] shrink-0"
            aria-hidden="true"
          />
          <div className="min-w-0">
            <p className="text-xs font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              Dengarkan Artikel
            </p>
            <p className="text-[11px] text-[#5C6B63] dark:text-[#94A39B] font-mono tabular-nums truncate">
              {statusText}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0">
          <select
            aria-label="Pilih gaya suara narator pria"
            value={voice}
            onChange={(e) => handleVoiceChange(e.target.value as NarratorVoice)}
            className="px-2.5 py-1.5 text-xs font-medium bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] rounded-lg cursor-pointer focus:outline-none focus:border-[#0F5132]"
          >
            {VOICE_OPTIONS.map((opt) => (
              <option key={opt.id} value={opt.id}>
                {opt.label}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={handleCycleSpeed}
            aria-label="Ubah kecepatan suara"
            className="px-2.5 py-1.5 text-xs font-mono font-medium bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#2D3B33] dark:text-[#C5D1CA] hover:border-[#0F5132] rounded-lg cursor-pointer"
          >
            {SPEED_OPTIONS[speedIdx]}x
          </button>

          {status !== 'idle' && (
            <button
              type="button"
              onClick={() => stopPlayback(true)}
              aria-label="Hentikan suara"
              className="p-1.5 bg-[#F8F9F8] dark:bg-[#090F0C] border border-[#E2E6E3] dark:border-[#1F2D25] text-[#4A5850] dark:text-[#94A39B] hover:text-red-700 dark:hover:text-red-400 rounded-lg cursor-pointer"
            >
              <Square className="w-3.5 h-3.5" />
            </button>
          )}

          <button
            type="button"
            onClick={handleTogglePlay}
            className="inline-flex items-center gap-1.5 px-3.5 py-1.5 text-xs font-medium text-white dark:text-[#052E1C] bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] rounded-lg transition-colors cursor-pointer"
          >
            {status === 'loading' ? (
              <>
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
                <span>Memuat</span>
              </>
            ) : status === 'playing' ? (
              <>
                <Pause className="w-3.5 h-3.5" />
                <span>Jeda</span>
              </>
            ) : (
              <>
                <Play className="w-3.5 h-3.5" />
                <span>{status === 'paused' ? 'Lanjutkan' : 'Putar'}</span>
              </>
            )}
          </button>
        </div>
      </div>

      {status !== 'idle' && (
        <div className="h-1 rounded-full bg-[#ECF1ED] dark:bg-[#16221B] overflow-hidden">
          <div
            className={`h-full rounded-full bg-[#0F5132] dark:bg-[#10B981] transition-[width] duration-300 ${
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
