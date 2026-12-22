export type StudioAssistMode = 'titles' | 'outline' | 'polish';

export interface ValidatedStudioAssistRequest {
  mode: StudioAssistMode;
  topic: string;
  title: string;
  excerpt: string;
  content: string;
  category: string;
}

export interface StudioAssistResult {
  mode: StudioAssistMode;
  titles: string[];
  excerpt: string;
  tags: string[];
  markdown: string;
  notes: string;
}

const VALID_MODES = new Set<StudioAssistMode>(['titles', 'outline', 'polish']);
const VALID_CATEGORIES = new Set<string>([
  'Arus Kas',
  'Investasi',
  'Perencanaan',
  'Pajak & Proteksi',
]);

export function validateStudioAssistRequest(
  body: unknown
): { ok: true; data: ValidatedStudioAssistRequest } | { ok: false; error: string } {
  if (!body || typeof body !== 'object') {
    return { ok: false, error: 'Data permintaan asisten penulisan tidak valid.' };
  }

  const raw = body as Record<string, unknown>;
  const mode = typeof raw.mode === 'string' ? raw.mode.trim() : '';
  if (!VALID_MODES.has(mode as StudioAssistMode)) {
    return { ok: false, error: 'Mode bantuan AI tidak dikenali.' };
  }

  const topic = typeof raw.topic === 'string' ? raw.topic.trim().slice(0, 400) : '';
  const title = typeof raw.title === 'string' ? raw.title.trim().slice(0, 200) : '';
  const excerpt = typeof raw.excerpt === 'string' ? raw.excerpt.trim().slice(0, 400) : '';
  const content = typeof raw.content === 'string' ? raw.content.trim().slice(0, 24000) : '';
  const rawCategory = typeof raw.category === 'string' ? raw.category.trim() : '';
  const category = VALID_CATEGORIES.has(rawCategory) ? rawCategory : 'Arus Kas';

  if (mode === 'polish') {
    if (content.length < 60) {
      return {
        ok: false,
        error: 'Tulis minimal beberapa kalimat draf (minimal 60 karakter) agar AI bisa merapikannya.',
      };
    }
  } else {
    if (topic.length < 4 && title.length < 4 && content.length < 30) {
      return {
        ok: false,
        error: 'Masukkan ide topik atau judul artikel terlebih dahulu (minimal 4 karakter).',
      };
    }
  }

  return {
    ok: true,
    data: {
      mode: mode as StudioAssistMode,
      topic,
      title,
      excerpt,
      content,
      category,
    },
  };
}

function stripJsonFences(raw: string): string {
  const trimmed = raw.trim();
  const fenced = /^```(?:json)?\s*([\s\S]*?)\s*```$/i.exec(trimmed);
  return fenced ? fenced[1].trim() : trimmed;
}

function cleanLine(value: unknown, maxLen: number): string {
  if (typeof value !== 'string') return '';
  return value.replace(/\s+/g, ' ').trim().slice(0, maxLen);
}

export function parseStudioAssistOutput(
  mode: StudioAssistMode,
  rawText: string
): StudioAssistResult | null {
  if (!rawText || !rawText.trim()) return null;

  let parsed: Record<string, unknown>;
  try {
    const obj = JSON.parse(stripJsonFences(rawText));
    if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return null;
    parsed = obj as Record<string, unknown>;
  } catch {
    return null;
  }

  const rawTitles = Array.isArray(parsed.titles) ? parsed.titles : [];
  const seenTitles = new Set<string>();
  const titles: string[] = [];
  for (const item of rawTitles) {
    const cleaned = cleanLine(item, 140);
    if (cleaned.length >= 8 && !seenTitles.has(cleaned.toLowerCase())) {
      seenTitles.add(cleaned.toLowerCase());
      titles.push(cleaned);
    }
    if (titles.length >= 5) break;
  }

  const rawTags = Array.isArray(parsed.tags) ? parsed.tags : [];
  const seenTags = new Set<string>();
  const tags: string[] = [];
  for (const item of rawTags) {
    const cleaned = cleanLine(item, 32).toLowerCase().replace(/^#/, '');
    if (cleaned.length >= 2 && !seenTags.has(cleaned)) {
      seenTags.add(cleaned);
      tags.push(cleaned);
    }
    if (tags.length >= 6) break;
  }

  const excerpt = cleanLine(parsed.excerpt, 280);
  const markdown =
    typeof parsed.markdown === 'string' ? parsed.markdown.trim().slice(0, 28000) : '';
  const notes = cleanLine(parsed.notes, 320);

  if (mode === 'titles' && titles.length === 0) return null;
  if ((mode === 'outline' || mode === 'polish') && markdown.length < 40) return null;

  return {
    mode,
    titles,
    excerpt,
    tags,
    markdown,
    notes,
  };
}
