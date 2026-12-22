import { useCallback, useEffect, useMemo, useState } from 'react';
import {
  BarChart3,
  Download,
  Eye,
  Heart,
  Mail,
  Pencil,
  RefreshCw,
  Trash2,
} from 'lucide-react';
import type { BlogPost } from '../types/blog';
import { getCategoryDisplayLabel } from '../data/seedPosts';
import { formatDateId } from '../utils/blogLogic';
import {
  deleteNewsletterSubscriber,
  fetchAllNewsletterSubscribers,
  fetchAllPostStats,
} from '../lib/firebase';
import {
  buildStudioAnalytics,
  buildSubscribersCsv,
  type NewsletterSubscriberRecord,
} from '../utils/retentionLogic';

interface StudioAnalyticsPanelProps {
  posts: BlogPost[];
  onOpenPost: (post: BlogPost) => void;
  onEditPost: (post: BlogPost) => void;
}

const SOURCE_LABELS: Record<NewsletterSubscriberRecord['source'], string> = {
  home: 'Beranda',
  article: 'Dalam Artikel',
  cashflow: 'Buku Keuangan',
  google: 'Akun Google',
};

export function StudioAnalyticsPanel({
  posts,
  onOpenPost,
  onEditPost,
}: StudioAnalyticsPanelProps) {
  const [viewsByPostId, setViewsByPostId] = useState<Record<string, number>>({});
  const [subscribers, setSubscribers] = useState<NewsletterSubscriberRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [deletingId, setDeletingId] = useState<string | null>(null);
  const [notice, setNotice] = useState('');

  const loadData = useCallback(async () => {
    setLoading(true);
    setNotice('');
    try {
      const [stats, subs] = await Promise.all([
        fetchAllPostStats(),
        fetchAllNewsletterSubscribers(),
      ]);
      setViewsByPostId(stats);
      setSubscribers(subs);
    } catch {
      setNotice('Sebagian data statistik gagal dimuat. Coba klik Muat Ulang.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const analytics = useMemo(
    () => buildStudioAnalytics(posts, viewsByPostId),
    [posts, viewsByPostId]
  );

  const handleDownloadSubscribersCsv = () => {
    if (subscribers.length === 0) return;
    const csv = buildSubscribersCsv(subscribers);
    const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    link.href = url;
    link.download = `pelanggan-buletin-wawasanpraktis-${new Date().toISOString().slice(0, 10)}.csv`;
    link.click();
    URL.revokeObjectURL(url);
  };

  const handleDeleteSubscriber = async (rec: NewsletterSubscriberRecord) => {
    setDeletingId(rec.id);
    setNotice('');
    try {
      await deleteNewsletterSubscriber(rec);
      setSubscribers((prev) => prev.filter((item) => item.id !== rec.id));
      setNotice(`Pelanggan ${rec.email} telah dihapus dari daftar buletin.`);
    } catch {
      setNotice('Gagal menghapus pelanggan. Pastikan koneksi stabil lalu coba lagi.');
    } finally {
      setDeletingId(null);
    }
  };

  return (
    <div className="space-y-8">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            Statistik Pembaca &amp; Pelanggan Buletin
          </h2>
          <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] mt-1">
            Pantau jumlah kunjungan artikel secara real-time dan kelola daftar email pelanggan buletin Anda.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadData()}
          disabled={loading}
          className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-lg transition-colors cursor-pointer disabled:opacity-60"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} aria-hidden="true" />
          <span>{loading ? 'Memuat...' : 'Muat Ulang'}</span>
        </button>
      </div>

      {notice && (
        <div
          role="status"
          className="px-4 py-3 rounded-xl text-xs bg-[#EDF4F8] dark:bg-[#132638] border border-[#B5D0E2] dark:border-[#1A4F66] text-[#0B4F7A] dark:text-[#5EEAD4]"
        >
          {notice}
        </div>
      )}

      {/* 4 KPI Summary Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A6073] dark:text-[#8DA3B6]">
            <span>Total Pembaca Artikel</span>
            <Eye className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
            {analytics.totalViews.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] font-mono text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
            Rata-rata {analytics.avgViewsPerPublished.toLocaleString('id-ID')} / artikel terbit
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A6073] dark:text-[#8DA3B6]">
            <span>Total Apresiasi</span>
            <Heart className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
            {analytics.totalLikes.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
            Dari seluruh tulisan aktif
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A6073] dark:text-[#8DA3B6]">
            <span>Pelanggan Buletin</span>
            <Mail className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#0B4F7A] dark:text-[#2DD4BF] tabular-nums">
            {subscribers.length.toLocaleString('id-ID')}
          </p>
          <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">
            Siap diekspor ke CSV
          </p>
        </div>

        <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl p-5 space-y-1.5">
          <div className="flex items-center justify-between text-xs text-[#4A6073] dark:text-[#8DA3B6]">
            <span>Artikel Terbit</span>
            <BarChart3 className="w-4 h-4 text-[#0B4F7A] dark:text-[#2DD4BF]" aria-hidden="true" />
          </div>
          <p className="font-mono text-2xl font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] tabular-nums">
            {analytics.publishedCount}
          </p>
          <p className="text-[11px] font-mono text-[#5E7385] dark:text-[#8DA3B6] tabular-nums">
            {analytics.draftCount} draf tersimpan
          </p>
        </div>
      </div>

      {/* Article Performance Leaderboard */}
      <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE5EC] dark:border-[#1E344A] flex flex-wrap items-center justify-between gap-2">
          <h3 className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
            Peringkat Kunjungan Artikel ({analytics.rankedPosts.length})
          </h3>
          <span className="text-xs text-[#5E7385] dark:text-[#8DA3B6]">
            Dihitung 1 kali per sesi baca
          </span>
        </div>

        {analytics.rankedPosts.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            Belum ada artikel untuk dianalisis.
          </p>
        ) : (
          <div className="divide-y divide-[#DCE5EC] dark:divide-[#1E344A]">
            {analytics.rankedPosts.map((row, idx) => (
              <div key={row.post.id} className="px-6 py-4 space-y-2.5">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="flex items-start gap-3 min-w-0">
                    <span className="font-mono text-xs font-semibold text-[#5E7385] dark:text-[#8DA3B6] tabular-nums pt-0.5 w-6 shrink-0">
                      #{idx + 1}
                    </span>
                    <div className="min-w-0 space-y-0.5">
                      <button
                        type="button"
                        onClick={() => onOpenPost(row.post)}
                        className="font-display text-base font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] hover:text-[#0B4F7A] dark:hover:text-[#2DD4BF] text-left line-clamp-1 cursor-pointer"
                      >
                        {row.post.title}
                      </button>
                      <div className="flex flex-wrap items-center gap-2 text-[11.5px] text-[#4A6073] dark:text-[#8DA3B6]">
                        <span>{getCategoryDisplayLabel(row.post.category)}</span>
                        <span aria-hidden="true">·</span>
                        <span className="font-mono tabular-nums">{formatDateId(row.post.publishedAt)}</span>
                        {row.post.status === 'draft' && (
                          <>
                            <span aria-hidden="true">·</span>
                            <span className="text-amber-700 dark:text-amber-400 font-medium">Draf</span>
                          </>
                        )}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-4 shrink-0 pl-9 sm:pl-0">
                    <div className="flex items-center gap-3 font-mono text-xs tabular-nums">
                      <span
                        className="inline-flex items-center gap-1 font-semibold text-[#0B4F7A] dark:text-[#2DD4BF]"
                        title="Jumlah pembaca"
                      >
                        <Eye className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{row.views.toLocaleString('id-ID')}</span>
                      </span>
                      <span
                        className="inline-flex items-center gap-1 text-[#4A6073] dark:text-[#8DA3B6]"
                        title="Apresiasi"
                      >
                        <Heart className="w-3.5 h-3.5" aria-hidden="true" />
                        <span>{row.likes.toLocaleString('id-ID')}</span>
                      </span>
                    </div>

                    {row.post.source === 'cloud' && (
                      <button
                        type="button"
                        onClick={() => onEditPost(row.post)}
                        aria-label={`Sunting ${row.post.title}`}
                        className="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium bg-[#F7FAFC] dark:bg-[#07111B] border border-[#DCE5EC] dark:border-[#1E344A] text-[#263B4F] dark:text-[#C4D4E2] hover:border-[#0B4F7A] dark:hover:border-[#2DD4BF] rounded-md cursor-pointer"
                      >
                        <Pencil className="w-3 h-3" aria-hidden="true" />
                        <span>Sunting</span>
                      </button>
                    )}
                  </div>
                </div>

                {/* Relative horizontal bar */}
                <div className="pl-9">
                  <div className="h-1.5 rounded-full bg-[#EDF4F8] dark:bg-[#162B40] overflow-hidden">
                    <div
                      className="h-full rounded-full bg-[#0B4F7A] dark:bg-[#14B8A6] transition-[width] duration-300"
                      style={{ width: `${row.barPct}%` }}
                    />
                  </div>
                </div>
              </div>
            ))}
          </div>
        )}
      </div>

      {/* Newsletter Subscribers Table */}
      <div className="bg-white dark:bg-[#0F1E2E] border border-[#DCE5EC] dark:border-[#1E344A] rounded-2xl overflow-hidden">
        <div className="px-6 py-4 border-b border-[#DCE5EC] dark:border-[#1E344A] flex flex-wrap items-center justify-between gap-3">
          <div>
            <h3 className="font-display text-lg font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
              Pelanggan Buletin Email ({subscribers.length})
            </h3>
            <p className="text-xs text-[#5E7385] dark:text-[#8DA3B6] mt-0.5">
              Otomatis menggabungkan pendaftar langsung dari formulir email dan akun Google tanpa duplikat.
            </p>
          </div>
          <button
            type="button"
            onClick={handleDownloadSubscribersCsv}
            disabled={subscribers.length === 0}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 text-xs font-medium text-white dark:text-[#04252C] bg-[#0B4F7A] hover:bg-[#083A5B] dark:bg-[#14B8A6] dark:hover:bg-[#2DD4BF] disabled:opacity-50 rounded-lg transition-colors whitespace-nowrap cursor-pointer"
          >
            <Download className="w-3.5 h-3.5" aria-hidden="true" />
            <span>Unduh CSV Pelanggan</span>
          </button>
        </div>

        {loading && subscribers.length === 0 ? (
          <p className="p-8 text-center text-sm text-[#4A6073] dark:text-[#8DA3B6]">
            Memuat daftar pelanggan buletin...
          </p>
        ) : subscribers.length === 0 ? (
          <div className="p-10 text-center space-y-2">
            <Mail className="w-7 h-7 mx-auto text-[#5E7385] opacity-60" aria-hidden="true" />
            <p className="text-sm font-medium text-[#0B1B2B] dark:text-[#F0F6FA]">
              Belum ada pelanggan buletin
            </p>
            <p className="text-xs text-[#4A6073] dark:text-[#8DA3B6] max-w-md mx-auto">
              Formulir langganan email kini tampil di halaman Beranda dan di bagian akhir setiap artikel tanpa memerlukan login.
            </p>
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-sm border-collapse">
              <thead>
                <tr className="bg-[#EDF4F8]/70 dark:bg-[#132638] border-b border-[#DCE5EC] dark:border-[#1E344A]">
                  <th scope="col" className="px-5 py-3 text-left text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    Email
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    Topik Pilihan
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA]">
                    Sumber
                  </th>
                  <th scope="col" className="px-4 py-3 text-left text-xs font-semibold text-[#0B1B2B] dark:text-[#F0F6FA] whitespace-nowrap">
                    Tanggal Daftar
                  </th>
                  <th scope="col" className="px-4 py-3 w-14" aria-label="Aksi" />
                </tr>
              </thead>
              <tbody className="divide-y divide-[#DCE5EC]/70 dark:divide-[#1E344A]/80">
                {subscribers.map((rec) => (
                  <tr
                    key={`${rec.collection}-${rec.id}`}
                    className="hover:bg-[#F7FAFC] dark:hover:bg-[#132537] transition-colors"
                  >
                    <td className="px-5 py-3">
                      <p className="font-mono text-xs text-[#0B1B2B] dark:text-[#F0F6FA]">{rec.email}</p>
                      {rec.name && (
                        <p className="text-[11px] text-[#5E7385] dark:text-[#8DA3B6]">{rec.name}</p>
                      )}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#263B4F] dark:text-[#C4D4E2] whitespace-nowrap">
                      {rec.topic}
                    </td>
                    <td className="px-4 py-3 text-xs text-[#4A6073] dark:text-[#8DA3B6] whitespace-nowrap">
                      {SOURCE_LABELS[rec.source] || rec.source}
                    </td>
                    <td className="px-4 py-3 font-mono text-xs text-[#4A6073] dark:text-[#8DA3B6] tabular-nums whitespace-nowrap">
                      {rec.createdAtIso !== '-' ? formatDateId(rec.createdAtIso, 'short') : '-'}
                    </td>
                    <td className="px-4 py-3 text-right">
                      <button
                        type="button"
                        disabled={deletingId === rec.id}
                        onClick={() => void handleDeleteSubscriber(rec)}
                        aria-label={`Hapus pelanggan ${rec.email}`}
                        className="p-1.5 text-[#5E7385] hover:text-red-700 dark:hover:text-red-400 disabled:opacity-40 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
