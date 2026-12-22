export type QuoteCardFormat = 'feed' | 'story';
export type QuoteCardThemeId = 'navy' | 'paper' | 'teal';

export interface QuoteCardDimensions {
  width: number;
  height: number;
  label: string;
}

export interface QuoteCardTheme {
  id: QuoteCardThemeId;
  labelId: string;
  labelEn: string;
  bgStart: string;
  bgEnd: string;
  cardBg: string;
  cardBorder: string;
  textPrimary: string;
  textSecondary: string;
  accent: string;
  quoteMark: string;
  badgeBg: string;
  badgeText: string;
}

export const QUOTE_CARD_THEMES: Record<QuoteCardThemeId, QuoteCardTheme> = {
  navy: {
    id: 'navy',
    labelId: 'Navy Editorial',
    labelEn: 'Editorial Navy',
    bgStart: '#071422',
    bgEnd: '#0E2942',
    cardBg: 'rgba(255, 255, 255, 0.04)',
    cardBorder: 'rgba(148, 197, 232, 0.22)',
    textPrimary: '#F4F8FB',
    textSecondary: '#A8C2D8',
    accent: '#2DD4BF',
    quoteMark: 'rgba(45, 212, 191, 0.28)',
    badgeBg: 'rgba(45, 212, 191, 0.14)',
    badgeText: '#5EEAD4',
  },
  paper: {
    id: 'paper',
    labelId: 'Kertas Hangat',
    labelEn: 'Warm Paper',
    bgStart: '#F8F4EC',
    bgEnd: '#EFE8DA',
    cardBg: 'rgba(255, 255, 255, 0.72)',
    cardBorder: 'rgba(11, 27, 43, 0.14)',
    textPrimary: '#0B1B2B',
    textSecondary: '#475D70',
    accent: '#0B4F7A',
    quoteMark: 'rgba(11, 79, 122, 0.18)',
    badgeBg: 'rgba(11, 79, 122, 0.10)',
    badgeText: '#0B4F7A',
  },
  teal: {
    id: 'teal',
    labelId: 'Teal Modern',
    labelEn: 'Modern Teal',
    bgStart: '#083A5C',
    bgEnd: '#0E6B68',
    cardBg: 'rgba(7, 20, 34, 0.24)',
    cardBorder: 'rgba(255, 255, 255, 0.22)',
    textPrimary: '#FFFFFF',
    textSecondary: '#CBE8E6',
    accent: '#99F6E4',
    quoteMark: 'rgba(153, 246, 228, 0.28)',
    badgeBg: 'rgba(255, 255, 255, 0.14)',
    badgeText: '#F0FDFA',
  },
};

export function resolveQuoteCardDimensions(format: QuoteCardFormat): QuoteCardDimensions {
  if (format === 'story') {
    return { width: 1080, height: 1920, label: 'Story 9:16 (1080×1920)' };
  }
  return { width: 1080, height: 1350, label: 'Feed 4:5 (1080×1350)' };
}

function stripMarkdownInline(raw: string): string {
  return raw
    .replace(/!\[[^\]]*\]\([^)]*\)/g, '')
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/[`*_~]/g, '')
    .replace(/\s+/g, ' ')
    .trim();
}

/**
 * Extracts up to 5 crisp, shareable quote candidates from an article's excerpt and Markdown body.
 */
export function extractQuoteCandidates(
  title: string,
  excerpt: string,
  content: string
): string[] {
  const candidates: string[] = [];
  const seen = new Set<string>();

  const pushCandidate = (raw: string) => {
    const cleaned = stripMarkdownInline(raw).replace(/^["'“”]+|["'“”]+$/g, '').trim();
    if (cleaned.length < 36 || cleaned.length > 260) return;
    const key = cleaned.toLowerCase();
    if (seen.has(key)) return;
    seen.add(key);
    candidates.push(cleaned);
  };

  // 1. Prioritize explicit Markdown blockquotes
  const lines = content.split(/\r?\n/);
  for (const line of lines) {
    const trimmed = line.trim();
    if (trimmed.startsWith('>')) {
      pushCandidate(trimmed.replace(/^>+\s*/, ''));
    }
  }

  // 2. Include article excerpt
  if (excerpt) {
    pushCandidate(excerpt);
  }

  // 3. Extract punchy standalone sentences from narrative paragraphs
  const paragraphs = content
    .split(/\n{2,}/)
    .map((p) => p.trim())
    .filter(
      (p) =>
        p.length > 0 &&
        !p.startsWith('#') &&
        !p.startsWith('>') &&
        !p.startsWith('|') &&
        !p.startsWith('```') &&
        !p.startsWith('- ') &&
        !p.startsWith('* ')
    );

  for (const para of paragraphs) {
    const cleanPara = stripMarkdownInline(para);
    const sentences = cleanPara.split(/(?<=[.!?])\s+/);
    for (const sentence of sentences) {
      if (sentence.length >= 55 && sentence.length <= 210) {
        pushCandidate(sentence);
      }
      if (candidates.length >= 5) break;
    }
    if (candidates.length >= 5) break;
  }

  // 4. Fallback to title if still empty
  if (candidates.length === 0 && title.trim()) {
    candidates.push(title.trim().slice(0, 220));
  }

  return candidates.slice(0, 5);
}

/**
 * Wraps text into lines using an injected width measurer (works both in Canvas 2D and unit tests).
 */
export function wrapTextLines(
  text: string,
  maxWidth: number,
  maxLines: number,
  measureWidth: (segment: string) => number
): string[] {
  const normalized = text.replace(/\s+/g, ' ').trim();
  if (!normalized || maxWidth <= 0 || maxLines <= 0) return [];

  const words = normalized.split(' ');
  const lines: string[] = [];
  let current = '';

  for (let i = 0; i < words.length; i++) {
    const word = words[i];
    const candidate = current ? `${current} ${word}` : word;
    if (measureWidth(candidate) <= maxWidth || !current) {
      current = candidate;
    } else {
      lines.push(current);
      current = word;
      if (lines.length === maxLines - 1) {
        // Pack remaining words onto the final allowed line and truncate with ellipsis if needed
        const rest = words.slice(i).join(' ');
        if (measureWidth(rest) <= maxWidth) {
          lines.push(rest);
        } else {
          let clipped = rest;
          while (clipped.length > 4 && measureWidth(`${clipped}…`) > maxWidth) {
            clipped = clipped.slice(0, -1).trimEnd();
          }
          lines.push(`${clipped}…`);
        }
        return lines;
      }
    }
  }

  if (current && lines.length < maxLines) {
    lines.push(current);
  }
  return lines;
}

export interface RenderQuoteCardOptions {
  quote: string;
  articleTitle: string;
  category: string;
  authorName: string;
  format: QuoteCardFormat;
  themeId: QuoteCardThemeId;
  handle?: string;
  siteUrl?: string;
}

function drawRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number
) {
  ctx.beginPath();
  ctx.moveTo(x + r, y);
  ctx.lineTo(x + w - r, y);
  ctx.quadraticCurveTo(x + w, y, x + w, y + r);
  ctx.lineTo(x + w, y + h - r);
  ctx.quadraticCurveTo(x + w, y + h, x + w - r, y + h);
  ctx.lineTo(x + r, y + h);
  ctx.quadraticCurveTo(x, y + h, x, y + h - r);
  ctx.lineTo(x, y + r);
  ctx.quadraticCurveTo(x, y, x + r, y);
  ctx.closePath();
}

/**
 * Draws a high-resolution Instagram Feed (1080×1350) or Story (1080×1920) quote card onto a Canvas.
 */
export function drawQuoteCardOnCanvas(
  canvas: HTMLCanvasElement,
  options: RenderQuoteCardOptions
): void {
  const { width, height } = resolveQuoteCardDimensions(options.format);
  canvas.width = width;
  canvas.height = height;

  const ctx = canvas.getContext('2d');
  if (!ctx) return;

  const theme = QUOTE_CARD_THEMES[options.themeId] || QUOTE_CARD_THEMES.navy;
  const isStory = options.format === 'story';
  const handle = options.handle || '@wawasanpraktis';
  const siteUrl = options.siteUrl || 'wawasanpraktis.com';

  // Background gradient
  const grad = ctx.createLinearGradient(0, 0, width, height);
  grad.addColorStop(0, theme.bgStart);
  grad.addColorStop(1, theme.bgEnd);
  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, width, height);

  // Subtle decorative editorial arcs
  ctx.save();
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 2;
  ctx.beginPath();
  ctx.arc(width * 0.92, height * 0.12, 260, 0, Math.PI * 2);
  ctx.stroke();
  ctx.beginPath();
  ctx.arc(width * 0.08, height * 0.9, 220, 0, Math.PI * 2);
  ctx.stroke();
  ctx.restore();

  // Editorial inner frame
  const padX = 76;
  const padY = isStory ? 170 : 88;
  const cardW = width - padX * 2;
  const cardH = height - padY * 2;

  ctx.save();
  drawRoundedRect(ctx, padX, padY, cardW, cardH, 36);
  ctx.fillStyle = theme.cardBg;
  ctx.fill();
  ctx.lineWidth = 2;
  ctx.strokeStyle = theme.cardBorder;
  ctx.stroke();
  ctx.restore();

  // Top bar: Brand mark + Category badge
  const innerX = padX + 64;
  const innerMaxW = cardW - 128;
  const topY = padY + 76;

  // Brand dot + title
  ctx.fillStyle = theme.accent;
  ctx.beginPath();
  ctx.arc(innerX + 12, topY + 12, 10, 0, Math.PI * 2);
  ctx.fill();

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '700 28px Georgia, "Newsreader", serif';
  ctx.textBaseline = 'middle';
  ctx.fillText('Wawasan Praktis', innerX + 36, topY + 13);

  // Category pill on top right
  const catText = options.category.toUpperCase();
  ctx.font = '700 20px Inter, system-ui, -apple-system, sans-serif';
  const catW = ctx.measureText(catText).width + 36;
  const catX = innerX + innerMaxW - catW;
  drawRoundedRect(ctx, catX, topY - 10, catW, 46, 23);
  ctx.fillStyle = theme.badgeBg;
  ctx.fill();
  ctx.fillStyle = theme.badgeText;
  ctx.textBaseline = 'middle';
  ctx.fillText(catText, catX + 18, topY + 13);

  // Subtle top divider
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, topY + 62);
  ctx.lineTo(innerX + innerMaxW, topY + 62);
  ctx.stroke();

  // Large opening quotation mark
  const quoteClean = options.quote.trim() || options.articleTitle.trim();
  const quoteFontSize =
    quoteClean.length > 180 ? 44 : quoteClean.length > 120 ? 52 : 60;
  const quoteLineHeight = Math.round(quoteFontSize * 1.42);

  ctx.font = `600 ${quoteFontSize}px Georgia, "Newsreader", serif`;
  const maxQuoteLines = isStory ? 9 : 7;
  const quoteLines = wrapTextLines(quoteClean, innerMaxW, maxQuoteLines, (s) => ctx.measureText(s).width);

  const quoteBlockHeight = quoteLines.length * quoteLineHeight;
  const contentTop = topY + 110;
  const contentBottom = padY + cardH - 210;
  const quoteStartY = Math.max(
    contentTop + 80,
    Math.round(contentTop + (contentBottom - contentTop - quoteBlockHeight) / 2)
  );

  ctx.fillStyle = theme.quoteMark;
  ctx.font = '700 160px Georgia, serif';
  ctx.textBaseline = 'alphabetic';
  ctx.fillText('“', innerX - 10, quoteStartY - 18);

  // Quote body
  ctx.fillStyle = theme.textPrimary;
  ctx.font = `600 ${quoteFontSize}px Georgia, "Newsreader", serif`;
  ctx.textBaseline = 'top';
  quoteLines.forEach((line, idx) => {
    ctx.fillText(line, innerX, quoteStartY + idx * quoteLineHeight);
  });

  // Accent bar under quote
  const accentBarY = quoteStartY + quoteBlockHeight + 42;
  ctx.fillStyle = theme.accent;
  drawRoundedRect(ctx, innerX, accentBarY, 84, 7, 4);
  ctx.fill();

  // Footer section: article title + author + @wawasanpraktis
  const footerDividerY = padY + cardH - 188;
  ctx.strokeStyle = theme.cardBorder;
  ctx.lineWidth = 1.5;
  ctx.beginPath();
  ctx.moveTo(innerX, footerDividerY);
  ctx.lineTo(innerX + innerMaxW, footerDividerY);
  ctx.stroke();

  ctx.fillStyle = theme.textPrimary;
  ctx.font = '600 24px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'top';
  const titleLines = wrapTextLines(
    options.articleTitle,
    innerMaxW,
    2,
    (s) => ctx.measureText(s).width
  );
  titleLines.forEach((line, idx) => {
    ctx.fillText(line, innerX, footerDividerY + 28 + idx * 34);
  });

  const bottomMetaY = padY + cardH - 58;
  ctx.fillStyle = theme.textSecondary;
  ctx.font = '500 22px Inter, system-ui, -apple-system, sans-serif';
  ctx.textBaseline = 'middle';
  ctx.fillText(`${options.authorName}  ·  ${siteUrl}`, innerX, bottomMetaY);

  ctx.fillStyle = theme.accent;
  ctx.font = '700 24px Inter, system-ui, -apple-system, sans-serif';
  const handleW = ctx.measureText(handle).width;
  ctx.fillText(handle, innerX + innerMaxW - handleW, bottomMetaY);
}
