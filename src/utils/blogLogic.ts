import {
  BLOG_CATEGORIES,
  type BlogCategory,
  type BlogPost,
  type PostDraftInput,
  type SortOption,
  type PostValidationResult,
} from '../types/blog';

export const BLUEPRINT_LIMITS = {
  titleMin: 3,
  titleMax: 140,
  slugMin: 2,
  slugMax: 160,
  excerptMin: 10,
  excerptMax: 320,
  contentMin: 20,
  contentMax: 40000,
  coverMax: 500,
  maxTags: 8,
  tagMax: 32,
  authorNameMin: 1,
  authorNameMax: 100,
  commentMin: 2,
  commentMax: 1500,
} as const;

const INDONESIAN_MONTHS = [
  'Jan',
  'Feb',
  'Mar',
  'Apr',
  'Mei',
  'Jun',
  'Jul',
  'Agu',
  'Sep',
  'Okt',
  'Nov',
  'Des',
];

const INDONESIAN_MONTHS_FULL = [
  'Januari',
  'Februari',
  'Maret',
  'April',
  'Mei',
  'Juni',
  'Juli',
  'Agustus',
  'September',
  'Oktober',
  'November',
  'Desember',
];

export function slugify(text: string): string {
  const cleaned = text
    .toLowerCase()
    .normalize('NFD')
    .replace(/[\u0300-\u036f]/g, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, BLUEPRINT_LIMITS.slugMax);
  return cleaned || 'artikel-baru';
}

export function estimateReadMinutes(markdown: string): number {
  const plain = markdown
    .replace(/```[\s\S]*?```/g, ' ')
    .replace(/[#>*_`~\[\]()]/g, ' ')
    .trim();
  if (!plain) return 1;
  const wordCount = plain.split(/\s+/).filter(Boolean).length;
  return Math.max(1, Math.min(120, Math.ceil(wordCount / 190)));
}

export function formatDateId(isoDate: string, style: 'short' | 'long' = 'short'): string {
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(isoDate.trim());
  if (!match) return isoDate;
  const year = match[1];
  const monthIdx = Number(match[2]) - 1;
  const day = Number(match[3]);
  if (monthIdx < 0 || monthIdx > 11 || Number.isNaN(day) || day < 1 || day > 31) {
    return isoDate;
  }
  const monthLabel = style === 'long' ? INDONESIAN_MONTHS_FULL[monthIdx] : INDONESIAN_MONTHS[monthIdx];
  return `${day} ${monthLabel} ${year}`;
}

export function isValidCoverUrl(url: string): boolean {
  const trimmed = url.trim();
  if (!trimmed) return true;
  if (trimmed.length > BLUEPRINT_LIMITS.coverMax) return false;
  if (/^\/src\/assets\/images\/[a-zA-Z0-9_\-.]+$/.test(trimmed)) return true;
  if (/^\/media\/[a-zA-Z0-9_\-]{6,128}$/.test(trimmed)) return true;
  if (/^https:\/\/[a-zA-Z0-9\-.]+\/.+$/.test(trimmed)) return true;
  return false;
}

export function parseTags(tagsInput: string): string[] {
  const seen = new Set<string>();
  const result: string[] = [];
  for (const raw of tagsInput.split(',')) {
    const tag = raw.trim().slice(0, BLUEPRINT_LIMITS.tagMax);
    if (!tag) continue;
    const key = tag.toLowerCase();
    if (!seen.has(key)) {
      seen.add(key);
      result.push(tag);
    }
    if (result.length >= BLUEPRINT_LIMITS.maxTags) break;
  }
  return result;
}

export function validateAuthorName(raw: string): {
  valid: boolean;
  value: string;
  error?: string;
} {
  const value = raw.trim();
  if (value.length < BLUEPRINT_LIMITS.authorNameMin) {
    return {
      valid: false,
      value,
      error: `Nama penulis minimal ${BLUEPRINT_LIMITS.authorNameMin} karakter.`,
    };
  }
  if (value.length > BLUEPRINT_LIMITS.authorNameMax) {
    return {
      valid: false,
      value,
      error: `Nama penulis maksimal ${BLUEPRINT_LIMITS.authorNameMax} karakter.`,
    };
  }
  return { valid: true, value };
}

export function validatePostInput(input: PostDraftInput): PostValidationResult {
  const errors: Partial<Record<keyof PostDraftInput, string>> = {};
  const title = input.title.trim();
  const excerpt = input.excerpt.trim();
  const content = input.content.trim();
  const coverImage = input.coverImage.trim();
  const authorCheck = validateAuthorName(input.authorName ?? '');
  const publishedAt = /^\d{4}-\d{2}-\d{2}$/.test(input.publishedAt.trim())
    ? input.publishedAt.trim()
    : new Date().toISOString().slice(0, 10);

  if (title.length < BLUEPRINT_LIMITS.titleMin) {
    errors.title = `Judul minimal ${BLUEPRINT_LIMITS.titleMin} karakter.`;
  } else if (title.length > BLUEPRINT_LIMITS.titleMax) {
    errors.title = `Judul maksimal ${BLUEPRINT_LIMITS.titleMax} karakter.`;
  }

  if (excerpt.length < BLUEPRINT_LIMITS.excerptMin) {
    errors.excerpt = `Ringkasan minimal ${BLUEPRINT_LIMITS.excerptMin} karakter.`;
  } else if (excerpt.length > BLUEPRINT_LIMITS.excerptMax) {
    errors.excerpt = `Ringkasan maksimal ${BLUEPRINT_LIMITS.excerptMax} karakter.`;
  }

  if (content.length < BLUEPRINT_LIMITS.contentMin) {
    errors.content = `Isi artikel minimal ${BLUEPRINT_LIMITS.contentMin} karakter.`;
  } else if (content.length > BLUEPRINT_LIMITS.contentMax) {
    errors.content = `Isi artikel maksimal ${BLUEPRINT_LIMITS.contentMax} karakter.`;
  }

  if (!BLOG_CATEGORIES.includes(input.category)) {
    errors.category = 'Pilih kategori yang tersedia.';
  }

  if (!isValidCoverUrl(coverImage)) {
    errors.coverImage = 'Gunakan URL gambar https:// yang valid, atau kosongkan jika tanpa sampul.';
  }

  if (!authorCheck.valid && authorCheck.error) {
    errors.authorName = authorCheck.error;
  }

  if (Object.keys(errors).length > 0) {
    return { valid: false, errors };
  }

  const slug = slugify(title);
  const tags = parseTags(input.tagsInput);
  const readMinutes = estimateReadMinutes(content);

  return {
    valid: true,
    errors: {},
    sanitized: {
      title,
      slug,
      excerpt,
      content,
      category: input.category,
      coverImage,
      tags,
      readMinutes,
      status: input.status,
      featured: Boolean(input.featured),
      publishedAt,
      authorName: authorCheck.value,
    },
  };
}

export interface FilterPostsOptions {
  query?: string;
  category?: BlogCategory | 'Semua';
  sort?: SortOption;
  includeDrafts?: boolean;
  bookmarkedIds?: string[];
  onlyBookmarked?: boolean;
}

export function filterAndSortPosts(posts: BlogPost[], options: FilterPostsOptions = {}): BlogPost[] {
  const {
    query = '',
    category = 'Semua',
    sort = 'terbaru',
    includeDrafts = false,
    bookmarkedIds = [],
    onlyBookmarked = false,
  } = options;

  const q = query.trim().toLowerCase();
  const bookmarkSet = new Set(bookmarkedIds);

  const filtered = posts.filter((post) => {
    if (!includeDrafts && post.status !== 'published') return false;
    if (onlyBookmarked && !bookmarkSet.has(post.id)) return false;
    if (category !== 'Semua' && post.category !== category) return false;
    if (!q) return true;
    const haystack = [
      post.title,
      post.excerpt,
      post.category,
      post.tags.join(' '),
      post.content,
    ]
      .join(' ')
      .toLowerCase();
    return haystack.includes(q);
  });

  return [...filtered].sort((a, b) => {
    if (sort === 'terlama') {
      return a.publishedAt.localeCompare(b.publishedAt);
    }
    if (sort === 'terpopuler') {
      return b.likesCount - a.likesCount || b.publishedAt.localeCompare(a.publishedAt);
    }
    return b.publishedAt.localeCompare(a.publishedAt);
  });
}

export function getCategoryCounts(posts: BlogPost[]): Record<BlogCategory, number> {
  const counts: Record<BlogCategory, number> = {
    'Arus Kas': 0,
    Investasi: 0,
    Perencanaan: 0,
    'Pajak & Proteksi': 0,
  };
  for (const post of posts) {
    if (post.status === 'published') {
      counts[post.category] += 1;
    }
  }
  return counts;
}

export interface ArchiveYearGroup {
  year: string;
  posts: BlogPost[];
}

export function groupPostsByYear(posts: BlogPost[]): ArchiveYearGroup[] {
  const published = filterAndSortPosts(posts, { sort: 'terbaru', includeDrafts: false });
  const map = new Map<string, BlogPost[]>();
  for (const post of published) {
    const year = post.publishedAt.slice(0, 4) || '2026';
    const existing = map.get(year);
    if (existing) {
      existing.push(post);
    } else {
      map.set(year, [post]);
    }
  }
  return Array.from(map.entries())
    .sort((a, b) => b[0].localeCompare(a[0]))
    .map(([year, items]) => ({ year, posts: items }));
}

export function getBlogStats(posts: BlogPost[]) {
  const published = posts.filter((p) => p.status === 'published');
  const activeCategories = new Set(published.map((p) => p.category)).size;
  const avgRead =
    published.length === 0
      ? 0
      : Math.round(published.reduce((sum, p) => sum + p.readMinutes, 0) / published.length);
  const totalLikes = published.reduce((sum, p) => sum + p.likesCount, 0);
  const latestYear =
    published.length === 0
      ? String(new Date().getFullYear())
      : [...published].sort((a, b) => b.publishedAt.localeCompare(a.publishedAt))[0].publishedAt.slice(0, 4);

  return {
    publishedCount: published.length,
    categoryCount: activeCategories,
    avgReadMinutes: avgRead,
    totalLikes,
    latestYear,
  };
}

export type MarkdownBlock =
  | { type: 'heading'; level: 1 | 2 | 3; text: string }
  | { type: 'paragraph'; text: string }
  | { type: 'blockquote'; text: string }
  | { type: 'ul'; items: string[] }
  | { type: 'ol'; items: string[] }
  | { type: 'table'; headers: string[]; rows: string[][] }
  | { type: 'callout'; label: string; text: string }
  | { type: 'code'; language: string; code: string }
  | { type: 'hr' };

function isTableRow(line: string): boolean {
  const t = line.trim();
  return t.includes('|') && /^\|?.+\|.+\|?$/.test(t);
}

function isTableSeparator(line: string): boolean {
  const t = line.trim();
  return /^\|?(\s*:?-{2,}:?\s*\|)+\s*:?-{2,}:?\s*\|?$/.test(t);
}

function splitTableCells(line: string): string[] {
  let t = line.trim();
  if (t.startsWith('|')) t = t.slice(1);
  if (t.endsWith('|')) t = t.slice(0, -1);
  return t.split('|').map((cell) => cell.trim());
}

function isSingleLineHeadingCandidate(line: string): boolean {
  const t = line.trim();
  if (t.length < 3 || t.length > 78) return false;
  if (t.includes('|') || t.startsWith('#') || t.startsWith('-') || t.startsWith('*') || t.startsWith('>')) {
    return false;
  }
  if (/^\d+\.\s+/.test(t)) return false;
  if (/^(Catatan|Penting|Perhatian|Disclaimer)\s*:/i.test(t)) return false;
  if (!/^[A-Z0-9]/.test(t)) return false;
  if (/[.,;:]$/.test(t)) return false;
  // Avoid treating plain parenthetical assumption notes as headings
  if (t.startsWith('(') || t.endsWith(')') && !/\([A-Z]{2,5}\)$/.test(t)) return false;
  return true;
}

function isFaqQuestionLine(line: string): boolean {
  const t = line.trim();
  return (
    t.length >= 10 &&
    t.length <= 130 &&
    t.endsWith('?') &&
    !t.startsWith('#') &&
    !t.startsWith('-') &&
    !t.startsWith('*') &&
    !t.startsWith('>') &&
    /^[A-Z]/.test(t)
  );
}

function isCalloutLine(line: string): { label: string; text: string } | null {
  const match = /^(?:\*\*)?(Catatan|Disclaimer|Penting)(?:\*\*)?:\s*(.+)$/i.exec(line.trim());
  if (!match) return null;
  return {
    label: match[1].charAt(0).toUpperCase() + match[1].slice(1).toLowerCase(),
    text: match[2].replace(/^\*\*\s*/, '').trim(),
  };
}

function isSubheadingNumbered(line: string, nextLine?: string): boolean {
  const t = line.trim();
  if (!/^\d+\.\s+[A-Z]/.test(t)) return false;
  if (t.length > 76 || /[.,;:]$/.test(t)) return false;
  if (!nextLine || !nextLine.trim()) return false;
  // If immediately followed by another numbered item, treat as a real ordered list
  if (/^\d+\.\s+/.test(nextLine.trim())) return false;
  return true;
}

function nextNonEmptyLine(lines: string[], startIndex: number): string | undefined {
  for (let j = startIndex; j < lines.length; j += 1) {
    if (lines[j].trim() !== '') return lines[j];
  }
  return undefined;
}

function normalizeForCompare(text: string): string {
  return text.toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim();
}

export function autoFormatArticleMarkdown(raw: string, postTitle = ''): string {
  const rawLines = raw.replace(/\r\n/g, '\n').split('\n');
  let start = 0;

  // 1. Strip accidental draft preambles and "Paket Metadata SEO" blocks at the top
  const normalizedTitle = normalizeForCompare(postTitle);
  while (start < rawLines.length) {
    const t = rawLines[start].trim();
    if (!t) {
      start += 1;
      continue;
    }
    if (/^berikut\s+(versi\s+)?artikel\b/i.test(t) || /^tentu,\s*berikut\b/i.test(t)) {
      start += 1;
      continue;
    }
    if (/^(#+\s*)?paket\s+metadata\s+seo\b/i.test(t) || /^(#+\s*)?metadata\s+seo\b/i.test(t)) {
      start += 1;
      while (start < rawLines.length) {
        const metaLine = rawLines[start].trim();
        if (!metaLine) {
          start += 1;
          break;
        }
        if (
          /^[-*]\s*(judul\s*seo|slug\s*url|meta\s*description|kata\s*kunci|keyword|excerpt|ringkasan)\b/i.test(
            metaLine
          ) ||
          /^(judul\s*seo|slug\s*url|meta\s*description)\s*:/i.test(metaLine)
        ) {
          start += 1;
          continue;
        }
        break;
      }
      continue;
    }
    // Strip duplicate article title right at the top of the body
    const cleanTop = t.replace(/^#+\s*/, '');
    if (normalizedTitle && normalizeForCompare(cleanTop) === normalizedTitle) {
      start += 1;
      continue;
    }
    break;
  }

  const lines = rawLines.slice(start);
  const out: string[] = [];
  let i = 0;

  const ensureBlankLine = () => {
    if (out.length > 0 && out[out.length - 1] !== '') {
      out.push('');
    }
  };

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      ensureBlankLine();
      i += 1;
      continue;
    }

    // Fenced code blocks untouched
    if (trimmed.startsWith('```')) {
      ensureBlankLine();
      out.push(trimmed);
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        out.push(lines[i]);
        i += 1;
      }
      if (i < lines.length) {
        out.push(lines[i].trim());
        i += 1;
      }
      ensureBlankLine();
      continue;
    }

    // Markdown table block
    if (isTableRow(trimmed) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      ensureBlankLine();
      out.push(`| ${splitTableCells(trimmed).join(' | ')} |`);
      const sepCount = splitTableCells(trimmed).length;
      out.push(`| ${new Array(sepCount).fill('---').join(' | ')} |`);
      i += 2;
      while (i < lines.length && isTableRow(lines[i].trim()) && !isTableSeparator(lines[i].trim())) {
        out.push(`| ${splitTableCells(lines[i].trim()).join(' | ')} |`);
        i += 1;
      }
      ensureBlankLine();
      continue;
    }

    // Explicit heading
    if (/^(#{1,3})\s+/.test(trimmed)) {
      ensureBlankLine();
      out.push(trimmed);
      out.push('');
      i += 1;
      continue;
    }

    // Horizontal rule
    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      ensureBlankLine();
      out.push('---');
      out.push('');
      i += 1;
      continue;
    }

    // Blockquote
    if (trimmed.startsWith('>')) {
      ensureBlankLine();
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        out.push(lines[i].trim());
        i += 1;
      }
      out.push('');
      continue;
    }

    // Bullet list (* or -) normalized to "- "
    if (/^[-*]\s+/.test(trimmed)) {
      ensureBlankLine();
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        const item = lines[i].trim().replace(/^[-*]\s+/, '');
        out.push(`- ${formatBulletLead(item)}`);
        i += 1;
      }
      out.push('');
      continue;
    }

    // Numbered subheading (e.g. "1. Bunga Sederhana (Simple Interest)")
    if (isSubheadingNumbered(trimmed, nextNonEmptyLine(lines, i + 1))) {
      ensureBlankLine();
      out.push(`### ${trimmed}`);
      out.push('');
      i += 1;
      continue;
    }

    // Real numbered list
    if (/^\d+\.\s+/.test(trimmed)) {
      ensureBlankLine();
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        out.push(lines[i].trim());
        i += 1;
      }
      out.push('');
      continue;
    }

    // Disclaimer / Catatan
    const callout = isCalloutLine(trimmed);
    if (callout) {
      ensureBlankLine();
      out.push('---');
      out.push('');
      out.push(`**${callout.label}:** ${callout.text}`);
      out.push('');
      i += 1;
      continue;
    }

    // FAQ question line ending with "?"
    if (isFaqQuestionLine(trimmed) && nextNonEmptyLine(lines, i + 1)) {
      ensureBlankLine();
      out.push(`### ${trimmed}`);
      out.push('');
      i += 1;
      continue;
    }

    // Plain-text section heading candidate
    if (isSingleLineHeadingCandidate(trimmed) && nextNonEmptyLine(lines, i + 1)) {
      ensureBlankLine();
      out.push(`## ${trimmed}`);
      out.push('');
      i += 1;
      continue;
    }

    // Regular paragraph
    ensureBlankLine();
    out.push(trimmed);
    out.push('');
    i += 1;
  }

  return out.join('\n').replace(/\n{3,}/g, '\n\n').trim();
}

function formatBulletLead(item: string): string {
  if (item.includes('**')) return item;
  // Bold concise label before colon (e.g. "Raka (mulai usia 25): ...")
  const colonMatch = /^([^:]{3,65}):\s+(.+)$/.exec(item);
  if (colonMatch) {
    return `**${colonMatch[1].trim()}:** ${colonMatch[2].trim()}`;
  }
  // Bold action lead sentence (e.g. "Mulai sesegera mungkin, berapa pun nominalnya. ...")
  const sentenceMatch = /^([^.]{8,70}\.)\s+([A-Z].+)$/.exec(item);
  if (sentenceMatch) {
    return `**${sentenceMatch[1].trim()}** ${sentenceMatch[2].trim()}`;
  }
  return item;
}

export function parseMarkdownBlocks(markdown: string): MarkdownBlock[] {
  const lines = markdown.replace(/\r\n/g, '\n').split('\n');
  const blocks: MarkdownBlock[] = [];
  let i = 0;

  while (i < lines.length) {
    const line = lines[i];
    const trimmed = line.trim();

    if (!trimmed) {
      i += 1;
      continue;
    }

    if (trimmed.startsWith('```')) {
      const language = trimmed.slice(3).trim();
      const codeLines: string[] = [];
      i += 1;
      while (i < lines.length && !lines[i].trim().startsWith('```')) {
        codeLines.push(lines[i]);
        i += 1;
      }
      i += 1;
      blocks.push({ type: 'code', language, code: codeLines.join('\n') });
      continue;
    }

    if (/^(-{3,}|\*{3,})$/.test(trimmed)) {
      blocks.push({ type: 'hr' });
      i += 1;
      continue;
    }

    // Markdown table (works even without blank lines around it)
    if (isTableRow(trimmed) && i + 1 < lines.length && isTableSeparator(lines[i + 1])) {
      const headers = splitTableCells(trimmed);
      const rows: string[][] = [];
      i += 2;
      while (i < lines.length && isTableRow(lines[i].trim()) && !isTableSeparator(lines[i].trim())) {
        const cells = splitTableCells(lines[i].trim());
        // Pad/truncate to header length for crisp table alignment
        const normalized = headers.map((_, colIdx) => cells[colIdx] ?? '');
        rows.push(normalized);
        i += 1;
      }
      blocks.push({ type: 'table', headers, rows });
      continue;
    }

    const headingMatch = /^(#{1,3})\s+(.*)$/.exec(trimmed);
    if (headingMatch) {
      const level = headingMatch[1].length as 1 | 2 | 3;
      blocks.push({ type: 'heading', level, text: headingMatch[2].trim() });
      i += 1;
      continue;
    }

    if (trimmed.startsWith('>')) {
      const quoteLines: string[] = [];
      while (i < lines.length && lines[i].trim().startsWith('>')) {
        quoteLines.push(lines[i].trim().replace(/^>\s?/, ''));
        i += 1;
      }
      blocks.push({ type: 'blockquote', text: quoteLines.join(' ') });
      continue;
    }

    if (/^[-*]\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^[-*]\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^[-*]\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ul', items });
      continue;
    }

    // Numbered subheading (e.g. "1. Bunga Sederhana (Simple Interest)" followed by paragraph/table)
    if (isSubheadingNumbered(trimmed, nextNonEmptyLine(lines, i + 1))) {
      blocks.push({ type: 'heading', level: 3, text: trimmed });
      i += 1;
      continue;
    }

    if (/^\d+\.\s+/.test(trimmed)) {
      const items: string[] = [];
      while (i < lines.length && /^\d+\.\s+/.test(lines[i].trim())) {
        items.push(lines[i].trim().replace(/^\d+\.\s+/, ''));
        i += 1;
      }
      blocks.push({ type: 'ol', items });
      continue;
    }

    const callout = isCalloutLine(trimmed);
    if (callout) {
      blocks.push({ type: 'callout', label: callout.label, text: callout.text });
      i += 1;
      continue;
    }

    if (isFaqQuestionLine(trimmed) && nextNonEmptyLine(lines, i + 1)) {
      blocks.push({ type: 'heading', level: 3, text: trimmed });
      i += 1;
      continue;
    }

    if (isSingleLineHeadingCandidate(trimmed) && nextNonEmptyLine(lines, i + 1)) {
      blocks.push({ type: 'heading', level: 2, text: trimmed });
      i += 1;
      continue;
    }

    // Single paragraph line; stop before headings, tables, lists, callouts, or another sentence-ended paragraph
    const paraLines: string[] = [trimmed];
    i += 1;
    while (i < lines.length) {
      const nextRaw = lines[i];
      const nextTrim = nextRaw.trim();
      if (
        nextTrim === '' ||
        nextTrim.startsWith('```') ||
        nextTrim.startsWith('>') ||
        /^(#{1,3})\s+/.test(nextTrim) ||
        /^[-*]\s+/.test(nextTrim) ||
        /^\d+\.\s+/.test(nextTrim) ||
        /^(-{3,}|\*{3,})$/.test(nextTrim) ||
        isCalloutLine(nextTrim) ||
        isFaqQuestionLine(nextTrim) ||
        isSingleLineHeadingCandidate(nextTrim) ||
        (isTableRow(nextTrim) && i + 1 < lines.length && isTableSeparator(lines[i + 1]))
      ) {
        break;
      }
      // If the previous line already ended cleanly like a complete paragraph, start a new paragraph block
      const prevLine = paraLines[paraLines.length - 1];
      if (/[.!?)]$/.test(prevLine) && prevLine.length >= 60) {
        break;
      }
      paraLines.push(nextTrim);
      i += 1;
    }
    blocks.push({ type: 'paragraph', text: paraLines.join(' ') });
  }

  return blocks;
}

export function isSafeHref(url: string): boolean {
  const trimmed = url.trim();
  return /^https?:\/\//i.test(trimmed) || /^mailto:/i.test(trimmed);
}

export interface TocItem {
  id: string;
  level: 1 | 2 | 3;
  text: string;
}

export function stripInlineMarkdown(text: string): string {
  return text
    .replace(/\[([^\]]+)\]\([^)]+\)/g, '$1')
    .replace(/\*\*([^*]+)\*\*/g, '$1')
    .replace(/\*([^*]+)\*/g, '$1')
    .replace(/`([^`]+)`/g, '$1')
    .replace(/\s+/g, ' ')
    .trim();
}

export function getHeadingAnchorId(blockIndex: number, text: string): string {
  const plain = stripInlineMarkdown(text);
  const slug = slugify(plain).slice(0, 60);
  return `bagian-${blockIndex}-${slug}`;
}

export function extractTableOfContents(markdown: string): TocItem[] {
  const blocks = parseMarkdownBlocks(markdown);
  const items: TocItem[] = [];
  blocks.forEach((block, idx) => {
    if (block.type === 'heading' && (block.level === 2 || block.level === 3)) {
      const cleanText = stripInlineMarkdown(block.text);
      if (cleanText) {
        items.push({
          id: getHeadingAnchorId(idx, block.text),
          level: block.level,
          text: cleanText,
        });
      }
    }
  });
  return items;
}

export function extractReadableText(
  title: string,
  excerpt: string,
  markdown: string
): string {
  const blocks = parseMarkdownBlocks(markdown);
  const parts: string[] = [];
  if (title.trim()) parts.push(`${title.trim()}.`);
  if (excerpt.trim()) parts.push(excerpt.trim());

  for (const block of blocks) {
    switch (block.type) {
      case 'heading':
      case 'paragraph':
      case 'blockquote':
        parts.push(stripInlineMarkdown(block.text));
        break;
      case 'ul':
      case 'ol':
        for (const item of block.items) {
          parts.push(stripInlineMarkdown(item));
        }
        break;
      case 'callout':
        parts.push(`${block.label}. ${stripInlineMarkdown(block.text)}`);
        break;
      case 'table':
        parts.push(
          `Tabel ${block.headers.map(stripInlineMarkdown).join(', ')}.`
        );
        break;
      case 'code':
      case 'hr':
        break;
    }
  }

  return parts
    .map((p) => p.replace(/[.!?]+$/, '').trim())
    .filter(Boolean)
    .join('. ') + '.';
}

export function splitTextIntoSpeechChunks(text: string, maxLen = 220): string[] {
  const sentences = text
    .split(/(?<=[.!?])\s+/)
    .map((s) => s.trim())
    .filter(Boolean);

  const chunks: string[] = [];
  let current = '';
  for (const sentence of sentences) {
    if (!current) {
      current = sentence;
    } else if (current.length + 1 + sentence.length <= maxLen) {
      current = `${current} ${sentence}`;
    } else {
      chunks.push(current);
      current = sentence;
    }
  }
  if (current) chunks.push(current);
  return chunks;
}

export function getRelatedPosts(
  currentPost: BlogPost,
  allPublishedPosts: BlogPost[],
  maxCount = 3
): BlogPost[] {
  const currentTags = new Set(currentPost.tags.map((t) => t.toLowerCase()));
  const scored = allPublishedPosts
    .filter((p) => p.status === 'published' && p.id !== currentPost.id)
    .map((candidate) => {
      let score = 0;
      if (candidate.category === currentPost.category) score += 3;
      for (const tag of candidate.tags) {
        if (currentTags.has(tag.toLowerCase())) score += 2;
      }
      return { candidate, score };
    })
    .sort(
      (a, b) =>
        b.score - a.score ||
        b.candidate.publishedAt.localeCompare(a.candidate.publishedAt)
    );

  return scored.slice(0, Math.max(0, maxCount)).map((item) => item.candidate);
}
