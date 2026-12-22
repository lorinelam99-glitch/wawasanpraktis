import type { BlogCategory } from '../types/blog';
import type { SiteLang } from '../utils/i18n';

interface EditorialCoverProps {
  category: BlogCategory;
  title?: string;
  readMinutes?: number;
  lang?: SiteLang;
  className?: string;
}

const THEME_BY_CATEGORY: Record<
  BlogCategory,
  {
    number: string;
    label: string;
    labelEn: string;
    motifTitle: string;
    motifTitleEn: string;
    bg: string;
    accent: string;
    line: string;
  }
> = {
  'Arus Kas': {
    number: '01',
    label: 'Keuangan Harian & Anggaran',
    labelEn: 'Daily Finance & Budgeting',
    motifTitle: 'Disiplin Arus Bulanan',
    motifTitleEn: 'Monthly Cash Discipline',
    bg: 'bg-[#0C2234] dark:bg-[#0B1E2E]',
    accent: 'text-[#67E8F9]',
    line: '#2DD4BF',
  },
  Investasi: {
    number: '02',
    label: 'Investasi & Aset',
    labelEn: 'Investing & Assets',
    motifTitle: 'Horizon Jangka Panjang',
    motifTitleEn: 'Long-Term Horizon',
    bg: 'bg-[#102E47] dark:bg-[#0D253A]',
    accent: 'text-[#7DD3FC]',
    line: '#38BDF8',
  },
  Perencanaan: {
    number: '03',
    label: 'Perencanaan Keluarga',
    labelEn: 'Family Planning',
    motifTitle: 'Fondasi Tujuan Finansial',
    motifTitleEn: 'Financial Goal Foundation',
    bg: 'bg-[#0E3648] dark:bg-[#0B2A39]',
    accent: 'text-[#5EEAD4]',
    line: '#14B8A6',
  },
  'Pajak & Proteksi': {
    number: '04',
    label: 'Pajak & Proteksi',
    labelEn: 'Tax & Protection',
    motifTitle: 'Ketertiban & Perlindungan',
    motifTitleEn: 'Order & Protection',
    bg: 'bg-[#112438] dark:bg-[#0C1B2B]',
    accent: 'text-[#99F6E4]',
    line: '#2DD4BF',
  },
};

function CategoryDiagram({ category, line }: { category: BlogCategory; line: string }) {
  switch (category) {
    case 'Arus Kas':
      return (
        <svg viewBox="0 0 280 120" fill="none" className="w-full h-full" aria-hidden="true">
          {/* Architectural 50/30/20 ruled allocation diagram */}
          <line x1="0" y1="98" x2="280" y2="98" stroke="#E2EEF6" strokeOpacity="0.22" strokeWidth="1" />
          <rect x="0" y="64" width="136" height="22" stroke={line} strokeOpacity="0.85" strokeWidth="1.2" fill={line} fillOpacity="0.16" />
          <rect x="144" y="64" width="76" height="22" stroke="#E2EEF6" strokeOpacity="0.55" strokeWidth="1" fill="#E2EEF6" fillOpacity="0.06" />
          <rect x="228" y="64" width="52" height="22" stroke={line} strokeOpacity="0.65" strokeWidth="1" fill={line} fillOpacity="0.28" />
          <line x1="0" y1="42" x2="280" y2="42" stroke="#E2EEF6" strokeOpacity="0.12" strokeDasharray="3 4" />
          <line x1="0" y1="20" x2="180" y2="20" stroke="#E2EEF6" strokeOpacity="0.12" />
          <text x="0" y="56" fill="#D9ECF7" fillOpacity="0.7" fontSize="9" fontFamily="IBM Plex Mono, monospace">50%</text>
          <text x="144" y="56" fill="#D9ECF7" fillOpacity="0.6" fontSize="9" fontFamily="IBM Plex Mono, monospace">30%</text>
          <text x="228" y="56" fill={line} fillOpacity="0.9" fontSize="9" fontFamily="IBM Plex Mono, monospace">20%</text>
        </svg>
      );
    case 'Investasi':
      return (
        <svg viewBox="0 0 280 120" fill="none" className="w-full h-full" aria-hidden="true">
          {/* Compound stepped progression curve */}
          <line x1="0" y1="100" x2="280" y2="100" stroke="#E2EEF6" strokeOpacity="0.22" strokeWidth="1" />
          <line x1="0" y1="68" x2="280" y2="68" stroke="#E2EEF6" strokeOpacity="0.09" strokeDasharray="3 4" />
          <line x1="0" y1="36" x2="280" y2="36" stroke="#E2EEF6" strokeOpacity="0.09" strokeDasharray="3 4" />
          {[22, 30, 41, 55, 72, 92, 114].map((h, i) => (
            <rect
              key={i}
              x={i * 39 + 6}
              y={100 - h * 0.72}
              width="24"
              height={h * 0.72}
              fill={i >= 4 ? line : '#E2EEF6'}
              fillOpacity={i >= 4 ? 0.24 : 0.08}
              stroke={i >= 4 ? line : '#E2EEF6'}
              strokeOpacity={i >= 4 ? 0.75 : 0.28}
              strokeWidth="1"
            />
          ))}
          <path
            d="M18 84 Q120 74 252 18"
            stroke={line}
            strokeWidth="1.4"
            fill="none"
          />
          <circle cx="252" cy="18" r="3" fill={line} />
        </svg>
      );
    case 'Perencanaan':
      return (
        <svg viewBox="0 0 280 120" fill="none" className="w-full h-full" aria-hidden="true">
          {/* Horizon timeline with three family milestone arcs */}
          <line x1="0" y1="78" x2="280" y2="78" stroke="#E2EEF6" strokeOpacity="0.3" strokeWidth="1" />
          <path d="M18 78 A44 44 0 0 1 106 78" stroke="#E2EEF6" strokeOpacity="0.28" strokeWidth="1" />
          <path d="M98 78 A58 58 0 0 1 214 78" stroke={line} strokeOpacity="0.55" strokeWidth="1.2" />
          <path d="M180 78 A46 46 0 0 1 272 78" stroke={line} strokeOpacity="0.85" strokeWidth="1.2" />
          {[18, 106, 214, 272].map((cx, i) => (
            <g key={cx}>
              <circle cx={cx} cy="78" r={i === 3 ? 4 : 3} fill={i >= 2 ? line : '#E2EEF6'} />
              <line x1={cx} y1="84" x2={cx} y2="96" stroke="#E2EEF6" strokeOpacity="0.25" />
            </g>
          ))}
          <text x="14" y="108" fill="#D9ECF7" fillOpacity="0.58" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">I</text>
          <text x="102" y="108" fill="#D9ECF7" fillOpacity="0.65" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">II</text>
          <text x="208" y="108" fill={line} fillOpacity="0.88" fontSize="8.5" fontFamily="IBM Plex Mono, monospace">III</text>
        </svg>
      );
    case 'Pajak & Proteksi':
      return (
        <svg viewBox="0 0 280 120" fill="none" className="w-full h-full" aria-hidden="true">
          {/* Structured archival ledger grid */}
          {[22, 46, 70, 94].map((y) => (
            <line key={y} x1="0" y1={y} x2="280" y2={y} stroke="#E2EEF6" strokeOpacity="0.16" strokeWidth="1" />
          ))}
          <rect x="0" y="22" width="108" height="72" stroke={line} strokeOpacity="0.7" fill={line} fillOpacity="0.12" />
          <line x1="54" y1="22" x2="54" y2="94" stroke={line} strokeOpacity="0.35" />
          <line x1="132" y1="34" x2="244" y2="34" stroke="#E2EEF6" strokeOpacity="0.55" strokeWidth="1.2" />
          <line x1="132" y1="58" x2="262" y2="58" stroke="#E2EEF6" strokeOpacity="0.35" strokeWidth="1.2" />
          <line x1="132" y1="82" x2="210" y2="82" stroke={line} strokeOpacity="0.75" strokeWidth="1.4" />
        </svg>
      );
  }
}

export function EditorialCover({
  category,
  readMinutes,
  lang = 'id',
  className = '',
}: EditorialCoverProps) {
  const isEn = lang === 'en';
  const theme = THEME_BY_CATEGORY[category] || THEME_BY_CATEGORY['Arus Kas'];

  return (
    <div
      className={`relative w-full aspect-[4/3] overflow-hidden select-none flex flex-col justify-between p-6 ${theme.bg} ${className}`}
      aria-hidden="true"
    >
      {/* Top index rule */}
      <div className="flex items-center justify-between gap-3 pb-3 border-b border-white/15">
        <span className={`font-mono text-[11px] tracking-[0.04em] ${theme.accent}`}>
          {isEn ? theme.labelEn : theme.label}
        </span>
        <span className="font-mono text-[11px] text-white/60 tabular-nums">
          No. {theme.number}
        </span>
      </div>

      {/* Distinct minimalist editorial diagram (never duplicates the article title) */}
      <div className="flex-1 flex items-center py-4">
        <div className="w-full h-24 sm:h-28 editorial-diagram-motion">
          <CategoryDiagram category={category} line={theme.line} />
        </div>
      </div>

      {/* Quiet thematic monograph footer */}
      <div className="flex items-end justify-between gap-4 pt-3 border-t border-white/15 transition-colors duration-300 group-hover:border-white/30">
        <p className="font-display text-lg font-medium italic text-white/95 leading-tight transition-transform duration-300 ease-[cubic-bezier(0.22,1,0.36,1)] group-hover:translate-x-0.5">
          {isEn ? theme.motifTitleEn : theme.motifTitle}
        </p>
        {readMinutes ? (
          <span className="font-mono text-[10px] text-white/65 tabular-nums whitespace-nowrap shrink-0">
            {readMinutes} {isEn ? 'min' : 'mnt'}
          </span>
        ) : null}
      </div>
    </div>
  );
}
