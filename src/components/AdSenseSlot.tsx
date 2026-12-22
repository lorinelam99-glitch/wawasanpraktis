import { useEffect, useRef } from 'react';
import type { SiteLang } from '../utils/i18n';

declare global {
  interface Window {
    adsbygoogle?: Array<Record<string, unknown>>;
  }
}

const ADSENSE_CLIENT = 'ca-pub-3908695246961205';
const ARTICLE_AD_SLOT = (import.meta.env.VITE_ADSENSE_SLOT_ARTICLE || '').trim();

interface AdSenseSlotProps {
  lang?: SiteLang;
  isAdmin?: boolean;
  placement: 'reader' | 'articles';
}

export function AdSenseSlot({ lang = 'id', isAdmin = false, placement }: AdSenseSlotProps) {
  const isEn = lang === 'en';
  const pushedRef = useRef(false);

  useEffect(() => {
    if (!ARTICLE_AD_SLOT || pushedRef.current) return;
    try {
      window.adsbygoogle = window.adsbygoogle || [];
      window.adsbygoogle.push({});
      pushedRef.current = true;
    } catch {
      // AdSense blocked or not yet loaded — fail silently without layout break
    }
  }, []);

  if (!ARTICLE_AD_SLOT) {
    if (!isAdmin) return null;
    return (
      <aside
        aria-label={isEn ? 'AdSense slot setup notice' : 'Info slot iklan AdSense'}
        className="my-8 rounded-xl border border-dashed border-[#C7D6E3] dark:border-[#243D56] bg-[#F7FAFC] dark:bg-[#0B1723] px-5 py-4 text-xs text-[#5E7385] dark:text-[#8DA3B6] print:hidden"
      >
        <p className="font-semibold text-[#263B4F] dark:text-[#C4D4E2] mb-1">
          {isEn
            ? `Google AdSense Slot (${placement === 'reader' ? 'Article Reader' : 'Article List'})`
            : `Slot Iklan Google AdSense (${placement === 'reader' ? 'Halaman Baca' : 'Daftar Artikel'})`}
        </p>
        <p className="leading-relaxed">
          {isEn
            ? 'Auto Ads are active via your publisher ID. To display a manual unit here, set VITE_ADSENSE_SLOT_ARTICLE in environment settings.'
            : 'Auto Ads aktif lewat kode verifikasi di header. Untuk menampilkan unit iklan manual di area ini, isi variabel VITE_ADSENSE_SLOT_ARTICLE.'}
        </p>
      </aside>
    );
  }

  return (
    <aside
      aria-label={isEn ? 'Advertisement' : 'Iklan'}
      className="my-10 pt-5 pb-4 border-y border-[#DCE5EC] dark:border-[#1E344A] print:hidden"
    >
      <p className="font-mono text-[10px] uppercase tracking-wider text-[#5E7385] dark:text-[#8298AC] mb-3 text-center">
        {isEn ? 'Advertisement' : 'Iklan'}
      </p>
      <div className="min-h-[90px] flex items-center justify-center overflow-hidden">
        <ins
          className="adsbygoogle block w-full"
          style={{ display: 'block' }}
          data-ad-client={ADSENSE_CLIENT}
          data-ad-slot={ARTICLE_AD_SLOT}
          data-ad-format="auto"
          data-full-width-responsive="true"
        />
      </div>
    </aside>
  );
}
