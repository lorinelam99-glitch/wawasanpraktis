export interface OptimizedCoverImage {
  mimeType: 'image/webp' | 'image/jpeg';
  dataBase64: string;
  width: number;
  height: number;
  previewDataUrl: string;
  originalBytes: number;
  compressedBytes: number;
}

export interface CuratedCoverItem {
  url: string;
  label: string;
  category: string;
}

export const CURATED_COVER_GALLERY: CuratedCoverItem[] = [
  {
    url: '/src/assets/images/hero_finance_navy_1797702033082.jpg',
    label: 'Editorial Arus Kas (Navy)',
    category: 'Arus Kas',
  },
  {
    url: '/src/assets/images/investasi_editorial_navy_1797703263724.jpg',
    label: 'Pertumbuhan Investasi',
    category: 'Investasi',
  },
  {
    url: '/src/assets/images/planning_editorial_teal_1797702034629.jpg',
    label: 'Perencanaan Keluarga (Teal)',
    category: 'Perencanaan',
  },
  {
    url: '/src/assets/images/proteksi_editorial_teal_1797703261811.jpg',
    label: 'Pajak & Proteksi',
    category: 'Pajak & Proteksi',
  },
  {
    url: '/src/assets/images/hero_workspace_desk_1797666610111.jpg',
    label: 'Meja Kerja Tenang',
    category: 'Umum',
  },
  {
    url: '/src/assets/images/post_analog_notes_1797666611613.jpg',
    label: 'Catatan Keuangan Analog',
    category: 'Arus Kas',
  },
  {
    url: '/src/assets/images/post_architecture_quiet_1797666610153.jpg',
    label: 'Arsitektur & Stabilitas',
    category: 'Perencanaan',
  },
  {
    url: '/src/assets/images/post_travel_highlands_1797666612126.jpg',
    label: 'Ketenangan Jangka Panjang',
    category: 'Investasi',
  },
];

const MAX_UPLOAD_SOURCE_BYTES = 15 * 1024 * 1024; // 15 MB source file guard
const TARGET_MAX_BASE64_CHARS = 320_000; // Strictly below Firestore rule cap of 360,000 (~240 KB binary)

export function formatBytesReadable(bytes: number): string {
  if (!Number.isFinite(bytes) || bytes <= 0) return '0 KB';
  if (bytes >= 1024 * 1024) {
    return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
  }
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

/**
 * Computes scaled dimensions that fit within maxW x maxH while preserving natural aspect ratio.
 */
export function computeScaledCoverDimensions(
  naturalWidth: number,
  naturalHeight: number,
  maxW = 1200,
  maxH = 900
): { width: number; height: number } {
  const safeW = Math.max(100, Math.round(naturalWidth || 1200));
  const safeH = Math.max(100, Math.round(naturalHeight || 675));
  const scale = Math.min(1, maxW / safeW, maxH / safeH);
  return {
    width: Math.max(100, Math.round(safeW * scale)),
    height: Math.max(100, Math.round(safeH * scale)),
  };
}

/**
 * Re-encodes any user-selected image via HTML5 Canvas into a clean, EXIF-free,
 * compressed WebP (or JPEG fallback) ready for Firestore cover media storage.
 */
export async function optimizeCoverPhotoFile(file: File): Promise<OptimizedCoverImage> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Berkas yang dipilih bukan gambar. Pilih foto JPG, PNG, atau WebP.');
  }
  if (file.size > MAX_UPLOAD_SOURCE_BYTES) {
    throw new Error('Ukuran berkas foto terlalu besar (maksimal 15 MB).');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () =>
        reject(new Error('Gambar tidak dapat dibaca oleh browser. Coba format JPG, PNG, atau WebP.'));
      el.src = objectUrl;
    });

    // Try progressively tighter dimensions/qualities until base64 fits well under Firestore rule cap
    const attempts: Array<{ maxW: number; maxH: number; quality: number }> = [
      { maxW: 1200, maxH: 900, quality: 0.82 },
      { maxW: 1120, maxH: 840, quality: 0.74 },
      { maxW: 960, maxH: 720, quality: 0.68 },
      { maxW: 840, maxH: 630, quality: 0.6 },
    ];

    for (const attempt of attempts) {
      const { width, height } = computeScaledCoverDimensions(
        img.naturalWidth,
        img.naturalHeight,
        attempt.maxW,
        attempt.maxH
      );
      const canvas = document.createElement('canvas');
      canvas.width = width;
      canvas.height = height;
      const ctx = canvas.getContext('2d');
      if (!ctx) throw new Error('Browser tidak mendukung pemrosesan gambar Canvas.');

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);
      ctx.drawImage(img, 0, 0, width, height);

      // Prefer WebP for crisp small payloads; fall back to JPEG if browser encodes PNG instead
      let dataUrl = canvas.toDataURL('image/webp', attempt.quality);
      let mimeType: 'image/webp' | 'image/jpeg' = 'image/webp';
      if (!dataUrl.startsWith('data:image/webp;base64,')) {
        dataUrl = canvas.toDataURL('image/jpeg', attempt.quality);
        mimeType = 'image/jpeg';
      }

      const prefix = `data:${mimeType};base64,`;
      const dataBase64 = dataUrl.startsWith(prefix) ? dataUrl.slice(prefix.length) : '';
      if (dataBase64.length >= 32 && dataBase64.length <= TARGET_MAX_BASE64_CHARS) {
        const compressedBytes = Math.round((dataBase64.length * 3) / 4);
        return {
          mimeType,
          dataBase64,
          width,
          height,
          previewDataUrl: dataUrl,
          originalBytes: file.size,
          compressedBytes,
        };
      }
    }

    throw new Error('Foto terlalu detail untuk dikompres otomatis. Coba foto dengan resolusi lebih kecil.');
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
