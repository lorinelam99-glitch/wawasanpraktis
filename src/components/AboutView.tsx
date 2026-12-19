import { useState } from 'react';
import { Check, Copy } from 'lucide-react';
import { AUTHOR_PROFILE, CATEGORY_INFO, SITE_INFO } from '../data/seedPosts';
import { BLOG_CATEGORIES, type BlogCategory } from '../types/blog';
import { SafeImage } from './SafeImage';

interface AboutViewProps {
  onSelectCategory: (cat: BlogCategory) => void;
}

export function AboutView({ onSelectCategory }: AboutViewProps) {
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

  return (
    <section className="max-w-5xl mx-auto px-5 sm:px-8 pt-12 sm:pt-16">
      <div className="grid grid-cols-1 md:grid-cols-12 gap-10 lg:gap-14 items-start mb-16">
        <div className="min-w-0 md:col-span-5">
          <div className="aspect-[4/3] rounded-2xl overflow-hidden border border-[#E2E6E3] dark:border-[#1F2D25]">
            <SafeImage
              src={SITE_INFO.aboutImage}
              alt="Ruang perencanaan keuangan Wawasan Praktis"
              fallbackLabel={SITE_INFO.brandName}
              className="w-full h-full object-cover"
            />
          </div>
          <div className="mt-5 space-y-1">
            <p className="font-display text-xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2]">
              {SITE_INFO.brandName}
            </p>
            <p className="text-sm text-[#4A5850] dark:text-[#94A39B]">
              {SITE_INFO.domain} · {AUTHOR_PROFILE.location}
            </p>
          </div>
        </div>

        <div className="min-w-0 md:col-span-7 space-y-6">
          <h1 className="font-display text-4xl font-semibold tracking-tight text-[#0F1A14] dark:text-[#F1F5F2]">
            Tentang {SITE_INFO.brandName}
          </h1>
          <div className="space-y-5 text-[16px] leading-[1.8] text-[#2D3B33] dark:text-[#C5D1CA]">
            {AUTHOR_PROFILE.longBio.map((paragraph, idx) => (
              <p key={idx}>{paragraph}</p>
            ))}
          </div>

          <div className="pt-4 border-t border-[#E2E6E3] dark:border-[#1B2820] flex flex-wrap items-center gap-4">
            <button
              type="button"
              onClick={handleCopyEmail}
              className="inline-flex items-center gap-2 px-4 py-2.5 text-sm font-medium text-white bg-[#0F5132] hover:bg-[#0B3F26] dark:bg-[#10B981] dark:hover:bg-[#34D399] dark:text-[#052E1C] rounded-lg transition-colors cursor-pointer"
            >
              {copied ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
              <span>{copied ? 'Email Disalin' : 'Salin Alamat Email'}</span>
            </button>
            <span className="font-mono text-sm text-[#4A5850] dark:text-[#94A39B]">
              {SITE_INFO.email}
            </span>
          </div>
        </div>
      </div>

      <div className="border-t border-[#E2E6E3] dark:border-[#1B2820] pt-12">
        <h2 className="font-display text-2xl font-semibold text-[#0F1A14] dark:text-[#F1F5F2] mb-8">
          Fokus Pembahasan
        </h2>
        <div className="grid sm:grid-cols-2 lg:grid-cols-4 gap-6">
          {BLOG_CATEGORIES.map((category) => (
            <button
              key={category}
              type="button"
              onClick={() => onSelectCategory(category)}
              className="text-left p-6 bg-white dark:bg-[#101914] border border-[#E2E6E3] dark:border-[#1F2D25] rounded-xl hover:border-[#0F5132] dark:hover:border-[#34D399] transition-colors cursor-pointer"
            >
              <p className="font-mono text-xs text-[#0F5132] dark:text-[#34D399] mb-2">
                {CATEGORY_INFO[category].number}
              </p>
              <p className="font-display text-lg font-semibold text-[#0F1A14] dark:text-[#F1F5F2] mb-2">
                {category}
              </p>
              <p className="text-xs text-[#4A5850] dark:text-[#94A39B] leading-relaxed">
                {CATEGORY_INFO[category].description}
              </p>
            </button>
          ))}
        </div>
      </div>
    </section>
  );
}
