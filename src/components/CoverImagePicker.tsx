import React, { useEffect, useRef, useState } from 'react';
import type { User } from 'firebase/auth';
import {
  Check,
  Image as ImageIcon,
  Link2,
  Loader2,
  Upload,
  X,
} from 'lucide-react';
import {
  fetchRecentCoverMedia,
  uploadCoverImageToCloud,
  type UploadedCoverRecord,
} from '../lib/firebase';
import {
  CURATED_COVER_GALLERY,
  formatBytesReadable,
  optimizeCoverPhotoFile,
} from '../utils/coverUpload';
import { SafeImage } from './SafeImage';

interface CoverImagePickerProps {
  user: User | null;
  value: string;
  titlePreview: string;
  error?: string;
  onChange: (nextUrl: string) => void;
}

type PickerTab = 'upload' | 'gallery' | 'link';

export const CoverImagePicker: React.FC<CoverImagePickerProps> = ({
  user,
  value,
  titlePreview,
  error,
  onChange,
}) => {
  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const [activeTab, setActiveTab] = useState<PickerTab>('upload');
  const [uploading, setUploading] = useState(false);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [uploadMeta, setUploadMeta] = useState<string | null>(null);
  const [instantPreview, setInstantPreview] = useState<string | null>(null);
  const [recentUploads, setRecentUploads] = useState<UploadedCoverRecord[]>([]);
  const [loadedRecent, setLoadedRecent] = useState(false);

  // Clear instant preview if user clears or changes cover manually
  useEffect(() => {
    if (!value.trim()) {
      setInstantPreview(null);
      setUploadMeta(null);
    }
  }, [value]);

  // Lazy-load admin's recent uploaded covers only when opening Gallery tab
  useEffect(() => {
    if (activeTab !== 'gallery' || loadedRecent || !user) return;
    let cancelled = false;
    void fetchRecentCoverMedia().then((items) => {
      if (!cancelled) {
        setRecentUploads(items);
        setLoadedRecent(true);
      }
    });
    return () => {
      cancelled = true;
    };
  }, [activeTab, loadedRecent, user]);

  const handleSelectedFile = async (file: File | undefined | null) => {
    if (!file) return;
    if (!user) {
      setUploadError('Silakan masuk dengan akun Google pemilik blog sebelum mengunggah foto.');
      return;
    }

    setUploadError(null);
    setUploadMeta(null);
    setUploading(true);

    try {
      const optimized = await optimizeCoverPhotoFile(file);
      // Show crisp local preview right away while saving to cloud
      setInstantPreview(optimized.previewDataUrl);
      const saved = await uploadCoverImageToCloud(user, {
        mimeType: optimized.mimeType,
        dataBase64: optimized.dataBase64,
        width: optimized.width,
        height: optimized.height,
      });

      onChange(saved.url);
      setUploadMeta(
        `Foto tersimpan otomatis (${formatBytesReadable(optimized.originalBytes)} → ${formatBytesReadable(
          optimized.compressedBytes
        )}, ${optimized.width}×${optimized.height}px)`
      );
      setRecentUploads((prev) => [saved, ...prev.filter((item) => item.id !== saved.id)].slice(0, 12));
    } catch (err: unknown) {
      setInstantPreview(null);
      const msg =
        err instanceof Error && err.message && !err.message.startsWith('{')
          ? err.message
          : 'Gagal mengunggah foto sampul. Pastikan ukuran foto wajar dan koneksi stabil.';
      setUploadError(msg);
    } finally {
      setUploading(false);
    }
  };

  const handleFileInputChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    void handleSelectedFile(file);
  };

  const handleDrop = (e: React.DragEvent<HTMLDivElement>) => {
    e.preventDefault();
    setDragActive(false);
    const file = e.dataTransfer.files?.[0];
    void handleSelectedFile(file);
  };

  const previewSrc =
    instantPreview && (uploading || value.startsWith('/media/'))
      ? instantPreview
      : value.trim();

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="block text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
          Foto Sampul Artikel{' '}
          <span className="font-normal text-[#475D70] dark:text-[#96AFC4]">(opsional)</span>
        </span>

        {value.trim() && (
          <button
            type="button"
            onClick={() => {
              onChange('');
              setInstantPreview(null);
              setUploadMeta(null);
              setUploadError(null);
            }}
            className="inline-flex items-center gap-1 text-xs font-medium text-[#475D70] dark:text-[#96AFC4] hover:text-red-700 dark:hover:text-red-400 transition-colors cursor-pointer"
          >
            <X className="w-3.5 h-3.5" />
            <span>Hapus sampul</span>
          </button>
        )}
      </div>

      {/* Mode Switcher */}
      <div
        role="tablist"
        aria-label="Cara memilih foto sampul"
        className="inline-flex flex-wrap items-center gap-1 p-1 bg-[#E6EEF4] dark:bg-[#112233] rounded-lg"
      >
        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'upload'}
          onClick={() => setActiveTab('upload')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'upload'
              ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
              : 'text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
          }`}
        >
          <Upload className="w-3.5 h-3.5" />
          <span>Unggah Foto</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'gallery'}
          onClick={() => setActiveTab('gallery')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'gallery'
              ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
              : 'text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
          }`}
        >
          <ImageIcon className="w-3.5 h-3.5" />
          <span>Galeri Sampul</span>
        </button>

        <button
          type="button"
          role="tab"
          aria-selected={activeTab === 'link'}
          onClick={() => setActiveTab('link')}
          className={`inline-flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium rounded-md transition-colors cursor-pointer ${
            activeTab === 'link'
              ? 'bg-white dark:bg-[#1A3248] text-[#0B1B2B] dark:text-[#F0F6FA] shadow-sm'
              : 'text-[#475D70] dark:text-[#96AFC4] hover:text-[#0B1B2B] dark:hover:text-[#F0F6FA]'
          }`}
        >
          <Link2 className="w-3.5 h-3.5" />
          <span>Tautan Manual</span>
        </button>
      </div>

      {/* Tab 1: Direct Upload from Device (No link needed) */}
      {activeTab === 'upload' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setDragActive(true);
          }}
          onDragLeave={() => setDragActive(false)}
          onDrop={handleDrop}
          className={`rounded-xl border-2 border-dashed p-5 text-center transition-colors ${
            dragActive
              ? 'border-[#0B4F7A] dark:border-[#2DD4BF] bg-[#EDF4F8] dark:bg-[#112639]'
              : 'border-[#C6D5E2] dark:border-[#1E344A] bg-[#F7FAFC] dark:bg-[#07111B]'
          }`}
        >
          <input
            ref={fileInputRef}
            id="post-cover-file"
            type="file"
            accept="image/jpeg,image/png,image/webp,image/gif,image/avif"
            onChange={handleFileInputChange}
            className="hidden"
          />

          <div className="flex flex-col items-center gap-2.5">
            {uploading ? (
              <Loader2 className="w-7 h-7 text-[#0B4F7A] dark:text-[#2DD4BF] animate-spin" />
            ) : (
              <div className="w-10 h-10 rounded-full bg-[#E6F0F7] dark:bg-[#13283C] flex items-center justify-center text-[#0B4F7A] dark:text-[#2DD4BF]">
                <Upload className="w-5 h-5" />
              </div>
            )}

            <div className="space-y-1">
              <p className="text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
                {uploading
                  ? 'Mengoptimalkan & menyimpan foto sampul...'
                  : value.trim()
                    ? 'Ganti foto sampul dari galeri HP atau komputer'
                    : 'Pilih foto dari galeri HP atau seret gambar ke sini'}
              </p>
              <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
                Tanpa perlu link — foto otomatis dikompres ke WebP agar halaman tetap super cepat.
              </p>
            </div>

            <button
              type="button"
              disabled={uploading}
              onClick={() => fileInputRef.current?.click()}
              className="mt-1 inline-flex items-center gap-2 px-4 py-2 text-xs font-semibold rounded-lg bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] text-white dark:text-[#041824] disabled:opacity-60 transition-colors cursor-pointer"
            >
              <Upload className="w-3.5 h-3.5" />
              <span>{value.trim() ? 'Pilih Foto Lain' : 'Pilih Foto dari Perangkat'}</span>
            </button>
          </div>
        </div>
      )}

      {/* Tab 2: Built-in Editorial Gallery + Recent Uploads */}
      {activeTab === 'gallery' && (
        <div className="space-y-3 p-4 rounded-xl bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A]">
          {recentUploads.length > 0 && (
            <div className="space-y-2">
              <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                Foto Unggahan Anda Sebelumnya
              </p>
              <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
                {recentUploads.map((item) => {
                  const selected = value.trim() === item.url;
                  return (
                    <button
                      key={item.id}
                      type="button"
                      onClick={() => {
                        setInstantPreview(null);
                        setUploadMeta(null);
                        onChange(item.url);
                      }}
                      className={`group relative aspect-[16/9] rounded-lg overflow-hidden border-2 transition-all cursor-pointer ${
                        selected
                          ? 'border-[#0B4F7A] dark:border-[#2DD4BF] ring-2 ring-[#0B4F7A]/25'
                          : 'border-transparent hover:border-[#0B4F7A]/50'
                      }`}
                    >
                      <SafeImage
                        src={item.url}
                        alt="Foto sampul unggahan"
                        className="w-full h-full object-cover"
                      />
                      {selected && (
                        <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#0B4F7A] dark:bg-[#14B8A6] text-white dark:text-[#041824] flex items-center justify-center">
                          <Check className="w-3 h-3" />
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="space-y-2">
            <p className="text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Galeri Editorial Wawasan Praktis (1-Klik Pakai)
            </p>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5">
              {CURATED_COVER_GALLERY.map((item) => {
                const selected = value.trim() === item.url;
                return (
                  <button
                    key={item.url}
                    type="button"
                    onClick={() => {
                      setInstantPreview(null);
                      setUploadMeta(null);
                      onChange(item.url);
                    }}
                    className={`group relative text-left rounded-lg overflow-hidden border-2 transition-all cursor-pointer bg-white dark:bg-[#0F1E2E] ${
                      selected
                        ? 'border-[#0B4F7A] dark:border-[#2DD4BF] ring-2 ring-[#0B4F7A]/25'
                        : 'border-[#DCE5EC] dark:border-[#1E344A] hover:border-[#0B4F7A]/60'
                    }`}
                  >
                    <div className="aspect-[16/9] overflow-hidden">
                      <SafeImage
                        src={item.url}
                        alt={item.label}
                        className="w-full h-full object-cover"
                      />
                    </div>
                    <p className="px-2 py-1.5 text-[11px] font-medium text-[#263B4F] dark:text-[#C4D4E2] truncate">
                      {item.label}
                    </p>
                    {selected && (
                      <span className="absolute top-1.5 right-1.5 w-5 h-5 rounded-full bg-[#0B4F7A] dark:bg-[#14B8A6] text-white dark:text-[#041824] flex items-center justify-center">
                        <Check className="w-3 h-3" />
                      </span>
                    )}
                  </button>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Tab 3: Optional Manual HTTPS Link */}
      {activeTab === 'link' && (
        <div className="space-y-1.5">
          <label htmlFor="post-cover" className="sr-only">
            URL Foto Sampul
          </label>
          <input
            id="post-cover"
            type="text"
            inputMode="url"
            value={value}
            onChange={(e) => {
              setInstantPreview(null);
              setUploadMeta(null);
              onChange(e.target.value);
            }}
            placeholder="https://contoh.com/gambar-sampul.jpg"
            className="w-full px-4 py-2.5 text-sm bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] rounded-lg text-[#0B1B2B] dark:text-[#F0F6FA] placeholder:text-[#5E7385] focus:outline-none focus:border-[#0B4F7A] dark:focus:border-[#2DD4BF]"
          />
          <p className="text-xs text-[#475D70] dark:text-[#96AFC4]">
            Opsional jika Anda ingin menempel tautan gambar eksternal berawalan https://.
          </p>
        </div>
      )}

      {uploadMeta && (
        <p role="status" className="text-xs text-emerald-700 dark:text-emerald-300 font-medium">
          {uploadMeta}
        </p>
      )}

      {(uploadError || error) && (
        <p className="text-xs text-red-700 dark:text-red-400" role="alert">
          {uploadError || error}
        </p>
      )}

      {/* Live 16:9 Cover Preview */}
      {previewSrc && !error && (
        <div className="pt-1 max-w-sm">
          <div className="aspect-[16/9] rounded-xl overflow-hidden border border-[#DCE5EC] dark:border-[#1E344A] bg-[#EDF4F8] dark:bg-[#112233]">
            <SafeImage
              src={previewSrc}
              alt={titlePreview || 'Pratinjau foto sampul'}
              fallbackLabel="Gambar tidak dapat dimuat"
              className="w-full h-full object-cover"
            />
          </div>
        </div>
      )}
    </div>
  );
};
