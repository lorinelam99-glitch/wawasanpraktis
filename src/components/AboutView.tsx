import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { AUTHOR_PROFILE, CATEGORY_INFO, SITE_INFO, getCategoryDisplayLabel } from '../data/seedPosts';
import { BLOG_CATEGORIES, type BlogCategory } from '../types/blog';
import {
  AUTHOR_PROFILE_EN,
  CATEGORY_INFO_EN,
  formatCategoryByLang,
  type SiteLang,
} from '../utils/i18n';
import { SafeImage } from './SafeImage';

interface AboutViewProps {
  lang?: SiteLang;
  onSelectCategory: (cat: BlogCategory) => void;
}

export function AboutView({ lang = 'id', onSelectCategory }: AboutViewProps) {
  const isEn = lang === 'en';
  const [copied, setCopied] = useState(false);

  const handleCopyEmail = async () => {
    try {
      await navigator.clipboard.writeText(SITE_INFO.email);
      setCopied(true);
      window.setTimeout(() => setCopied(false), 2500);
    } catch {
      setCopied(false);
    }
  };

  const bioParagraphs = isEn ? AUTHOR_PROFILE_EN.longBio : AUTHOR_PROFILE.longBio;

  return (
    <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 items-start mb-16">
        <div className="min-w-0 md:col-span-5">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#DCE5EC] dark:border-[#1E344A]">
            <SafeImage
              src={SITE_INFO.aboutImage}
              alt={isEn ? 'Wawasan Praktis financial planning desk' : 'Ruang perencanaan keuangan Wawasan Praktis'}
              fallbackLabel={SITE_INFO.brandName}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="mt-5 space-y-1">
            <p className="font-display text-xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              {SITE_INFO.brandName}
            </p>
            <p className="text-sm text-[#4A6073] dark:text-[#8DA3B6]">
              {SITE_INFO.domain} · {AUTHOR_PROFILE.location}
            </p>
          </div>
        </div>

        <div className="min-w-0 md:col-span-7 space-y-6">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0B1B2B] dark:text-[#F0F6FA]">
            {isEn ? `About ${SITE_INFO.brandName}` : `Tentang ${SITE_INFO.brandName}`}
          </h1>
          <div className="space-y-5 text-[16px] leading-[1.8] text-[#263B4F] dark:text-[#C4D4E2]">
            {bioParagraphs.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="pt-4 border-t border-[#DCE5EC] dark:border-[#1B2F42] flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] dark:text-[#04252C] rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>
                {isEn
                  ? copied
                    ? 'Email Copied'
                    : 'Copy Email Address'
                  : copied
                    ? 'Email Disalin'
                    : 'Salin Alamat Email'}
              </span>
            </button>
            <a
              href={SITE_INFO.instagramUrl}
              target="_blank"
              rel="noopener noreferrer"
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-[#0B4F7A] dark:text-[#2DD4BF] border border-[#0B4F7A]/30 dark:border-[#2DD4BF]/40 hover:bg-[#F0F5F9] dark:hover:bg-[#162B40] rounded-lg transition-colors"
            >
              <svg
                className="w-4 h-4 shrink-0"
                viewBox="0 0 24 24"
                fill="none"
                stroke="currentColor"
                strokeWidth="2"
                strokeLinecap="round"
                strokeLinejoin="round"
                aria-hidden="true"
              >
                <rect width="20" height="20" x="2" y="2" rx="5" ry="5" />
                <path d="M16 11.37A4 4 0 1 1 12.63 8 4 4 0 0 1 16 11.37z" />
                <line x1="17.5" x2="17.51" y1="6.5" y2="6.5" />
              </svg>
              <span>{isEn ? `Follow ${SITE_INFO.instagramHandle}` : `Ikuti ${SITE_INFO.instagramHandle}`}</span>
            </a>
            <span className="font-mono text-sm text-[#4A6073] dark:text-[#8DA3B6]">
              {SITE_INFO.email}
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-[#DCE5EC] dark:border-[#1B2F42] pt-12">
        <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] mb-8">
          {isEn ? 'Core Topics' : 'Fokus Pembahasan'}
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {BLOG_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className="text-left p-6 bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-xl hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] transition-colors cursor-pointer"
            >
              <p className="font-mono text-xs text-[#0B4F7A] dark:text-[#2DD4BF] mb-2">
                {CATEGORY_INFO[category].number}
              </p>
              <p className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] mb-2">
                {formatCategoryByLang(category, lang, getCategoryDisplayLabel(category))}
              </p>
              <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] leading-relaxed">
                {isEn ? CATEGORY_INFO_EN[category].description : CATEGORY_INFO[category].description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
