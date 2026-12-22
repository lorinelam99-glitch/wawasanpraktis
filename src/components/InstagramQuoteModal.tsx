import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Download, Instagram, X } from 'lucide-react';
import {
  QUOTE_CARD_THEMES,
  drawQuoteCardOnCanvas,
  extractQuoteCandidates,
  resolveQuoteCardDimensions,
  type QuoteCardFormat,
  type QuoteCardThemeId,
} from '../utils/quoteCard';
import type { SiteLang } from '../utils/i18n';

interface InstagramQuoteModalProps {
  open: boolean;
  onClose: () => void;
  articleTitle: string;
  articleSlug: string;
  articleExcerpt: string;
  articleContent: string;
  categoryLabel: string;
  authorName: string;
  lang: SiteLang;
}

export const InstagramQuoteModal: React.FC<InstagramQuoteModalProps> = ({
  open,
  onClose,
  articleTitle,
  articleSlug,
  articleExcerpt,
  articleContent,
  categoryLabel,
  authorName,
  lang,
}) => {
  const isEn = lang === 'en';
  const canvasRef = useRef<HTMLCanvasElement | null>(null);

  const candidates = useMemo(
    () => extractQuoteCandidates(articleTitle, articleExcerpt, articleContent),
    [articleTitle, articleExcerpt, articleContent]
  );

  const [quoteText, setQuoteText] = useState(candidates[0] || articleExcerpt || articleTitle);
  const [format, setFormat] = useState<QuoteCardFormat>('feed');
  const [themeId, setThemeId] = useState<QuoteCardThemeId>('navy');
  const [downloaded, setDownloaded] = useState(false);

  // Sync default quote whenever article changes
  useEffect(() => {
    setQuoteText(candidates[0] || articleExcerpt || articleTitle);
  }, [candidates, articleExcerpt, articleTitle]);

  // Close modal on Escape key
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [open, onClose]);

  // Redraw high-res preview canvas whenever options change
  useEffect(() => {
    if (!open || !canvasRef.current) return;
    drawQuoteCardOnCanvas(canvasRef.current, {
      quote: quoteText,
      articleTitle,
      category: categoryLabel,
      authorName,
      format,
      themeId,
    });
  }, [open, quoteText, articleTitle, categoryLabel, authorName, format, themeId]);

  if (!open) return null;

  const dims = resolveQuoteCardDimensions(format);

  const handleDownloadPng = () => {
    const canvas = canvasRef.current;
    if (!canvas) return;
    drawQuoteCardOnCanvas(canvas, {
      quote: quoteText,
      articleTitle,
      category: categoryLabel,
      authorName,
      format,
      themeId,
    });
    const dataUrl = canvas.toDataURL('image/png');
    const link = document.createElement('a');
    link.href = dataUrl;
    link.download = `wawasanpraktis-${articleSlug.slice(0, 48)}-${format}.png`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    setDownloaded(true);
    window.setTimeout(() => setDownloaded(false), 2600);
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-labelledby="ig-quote-modal-title"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-[#07111B]/75 backdrop-blur-sm overflow-y-auto"
      onClick={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div className="relative w-full max-w-4xl bg-white dark:bg-[#0D1C2B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl shadow-2xl overflow-hidden my-auto">
        <div className="flex items-center justify-between gap-4 px-5 sm:px-6 py-4 border-b border-[#DCE5EC] dark:border-[#1E344A]">
          <div className="flex items-center gap-2.5 min-w-0">
            <Instagram className="w-5 h-5 text-[#0B4F7A] dark:text-[#2DD4BF] shrink-0" aria-hidden="true" />
            <div className="min-w-0">
              <h2
                id="ig-quote-modal-title"
                className="font-display text-lg sm:text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] truncate"
              >
                {isEn ? 'Instagram Quote Card' : 'Kartu Kutipan Instagram'}
              </h2>
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4] truncate">
                {isEn
                  ? 'Ready to share to @wawasanpraktis Feed (4:5) or Story (9:16)'
                  : 'Siap unggah ke Instagram Feed (4:5) atau Story (9:16) · @wawasanpraktis'}
              </p>
            </div>
          </div>

          <button
            type="button"
            onClick={onClose}
            aria-label={isEn ? 'Close quote card modal' : 'Tutup jendela kartu kutipan'}
            className="p-2 rounded-lg text-[#475D70] dark:text-[#96AFC4] hover:bg-[#EDF4F8] dark:hover:bg-[#172D42] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA] cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 p-5 sm:p-6 max-h-[82vh] overflow-y-auto">
          {/* Controls Column */}
          <div className="lg:col-span-6 space-y-5">
            {/* Format Switcher */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Canvas Format' : 'Ukuran Kartu'}
              </span>
              <div className="grid grid-cols-2 gap-2">
                {(
                  [
                    ['feed', isEn ? 'Feed 4:5 (1080×1350)' : 'Feed 4:5 (1080×1350)'],
                    ['story', isEn ? 'Story 9:16 (1080×1920)' : 'Story 9:16 (1080×1920)'],
                  ] as const
                ).map(([val, label]) => (
                  <button
                    key={val}
                    type="button"
                    onClick={() => setFormat(val)}
                    aria-pressed={format === val}
                    className={`px-3 py-2 text-xs font-semibold rounded-lg border transition-colors cursor-pointer ${
                      format === val
                        ? 'bg-[#0B4F7A] dark:bg-[#14B8A6] text-white dark:text-[#041824] border-[#0B4F7A] dark:border-[#14B8A6]'
                        : 'bg-[#F7FAFC] dark:bg-[#081523] text-[#263B4F] dark:text-[#C4D4E2] border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF]'
                    }`}
                  >
                    {label}
                  </button>
                ))}
              </div>
            </div>

            {/* Theme Picker */}
            <div className="space-y-2">
              <span className="block text-xs font-semibold uppercase tracking-wider text-[#475D70] dark:text-[#96AFC4]">
                {isEn ? 'Editorial Theme' : 'Tema Warna'}
              </span>
              <div className="grid grid-cols-3 gap-2">
                {(['navy', 'paper', 'teal'] as QuoteCardThemeId[]).map((id) => {
                  const theme = QUOTE_CARD_THEMES[id];
                  return (
                    <button
                      key={id}
                      type="button"
                      onClick={() => setThemeId(id)}
                      aria-pressed={themeId === id}
                      className={`flex items-center gap-2 px-3 py-2 text-xs font-medium rounded-lg border transition-colors cursor-pointer ${
                        themeId === id
                          ? 'border-[#0B4F7A] dark:border-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#132638] text-[#0B1B2B] dark:text-[#F0F6FA]'
                          : 'border-[#DCE5EC] dark:border-[#1E344A] bg-white dark:bg-[#081523] text-[#475D70] dark:text-[#96AFC4]'
                      }`}
                    >
                      <span
                        className="w-3.5 h-3.5 rounded-full border border-black/15 shrink-0"
                        style={{ backgroundColor: theme.bgEnd }}
                        aria-hidden="true"
                      />
                      <span className="truncate">{isEn ? theme.labelEn : theme.labelId}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Extracted Quote Chips */}
            {candidates.length > 0 && (
              <div className="space-y-2">
                <span className="block text-xs font-semibold uppercase tracking-wider text-[#475D70] dark:text-[#96AFC4]">
                  {isEn ? 'Pick a Key Line from Article' : 'Pilih Kutipan Otomatis dari Artikel'}
                </span>
                <div className="space-y-1.5 max-h-40 overflow-y-auto pr-1">
                  {candidates.map((cand, i) => {
                    const active = quoteText.trim() === cand.trim();
                    return (
                      <button
                        key={i}
                        type="button"
                        onClick={() => setQuoteText(cand)}
                        className={`w-full text-left px-3 py-2 text-xs rounded-lg border transition-colors cursor-pointer leading-relaxed ${
                          active
                            ? 'bg-[#EDF4F8] dark:bg-[#132638] border-[#0B4F7A] dark:border-[#2DD4BF] text-[#0B1B2B] dark:text-[#F0F6FA] font-medium'
                            : 'bg-[#F7FAFC] dark:bg-[#081523] border-[#DCE5EC] dark:border-[#1E344A] text-[#475D70] dark:text-[#96AFC4] hover:border-[#0B4F7A]/50'
                        }`}
                      >
                        “{cand}”
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {/* Custom Quote Textarea */}
            <div className="space-y-1.5">
              <div className="flex items-center justify-between">
                <label
                  htmlFor="ig-quote-input"
                  className="text-xs font-semibold uppercase tracking-wider text-[#475D70] dark:text-[#96AFC4]"
                >
                  {isEn ? 'Customize Quote Text' : 'Sunting Teks Kutipan'}
                </label>
                <span className="text-[11px] font-mono text-[#475D70] dark:text-[#96AFC4] tabular-nums">
                  {quoteText.length}/260
                </span>
              </div>
              <textarea
                id="ig-quote-input"
                rows={4}
                maxLength={260}
                value={quoteText}
                onChange={(e) => setQuoteText(e.target.value)}
                className="w-full px-3.5 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#081523] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF] leading-relaxed"
              />
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
              <span className="text-[11px] font-mono text-[#475D70] dark:text-[#96AFC4]">
                PNG HD · {dims.width}×{dims.height}px
              </span>
              <button
                type="button"
                onClick={handleDownloadPng}
                disabled={!quoteText.trim()}
                className="inline-flex items-center gap-2 px-5 py-2.5 text-sm font-semibold rounded-lg bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] text-white dark:text-[#041824] disabled:opacity-50 transition-colors cursor-pointer"
              >
                {downloaded ? <Check className="w-4 h-4" /> : <Download className="w-4 h-4" />}
                <span>
                  {downloaded
                    ? isEn
                      ? 'PNG Downloaded'
                      : 'PNG Terunduh'
                    : isEn
                      ? 'Download PNG'
                      : 'Unduh PNG Siap Unggah'}
                </span>
              </button>
            </div>
          </div>

          {/* Live Preview Column */}
          <div className="lg:col-span-6 flex flex-col items-center justify-center rounded-xl bg-[#EEF4F8] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] p-4">
            <canvas
              ref={canvasRef}
              data-testid="instagram-quote-canvas"
              className={`rounded-xl shadow-lg border border-black/10 max-w-full h-auto ${
                format === 'story' ? 'max-h-[460px]' : 'max-h-[420px]'
              }`}
            />
            <p className="mt-3 text-[11px] text-[#475D70] dark:text-[#96AFC4] text-center">
              {isEn
                ? 'Rendered at crisp full resolution for Instagram.'
                : 'Pratinjau langsung · Diunduh dalam resolusi penuh HD untuk Instagram.'}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
};
