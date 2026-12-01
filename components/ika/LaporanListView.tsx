'use client';

import { useState } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { reviewLaporanAction, type RejectedItemNote } from '@/app/actions/laporan';
import {
  CheckCircle2,
  XCircle,
  Clock,
  FileText,
  Check,
  X,
  ShieldAlert,
  Eye,
  Calendar,
  AlertTriangle,
  MessageSquare,
  Scale,
} from 'lucide-react';
import type { Laporan, Profile, Periode, StatusReviewItem } from '@/lib/types';

interface LaporanListViewProps {
  laporanList: Laporan[];
  periodeList: Periode[];
  currentProfile: Profile;
  activePeriodeKey?: string;
  nodeBobotLabelMap?: Record<string, string>;
}

interface LaporanIsiDetail {
  id: string;
  node_id: string;
  nilai_angka: number | null;
  keterangan?: string | null;
  berlaku_sampai?: string | null;
  status_review?: StatusReviewItem;
  catatan_review?: string | null;
  sumber: string;
  node?: {
    id: string;
    kode: string;
    nama: string;
    bobot?: number;
    tipe_input: string;
  };
  predikat?: {
    predikat: string;
    skor: number;
  };
}

export function LaporanListView({
  laporanList,
  periodeList,
  currentProfile,
  activePeriodeKey,
  nodeBobotLabelMap = {},
}: LaporanListViewProps) {
  const router = useRouter();

  const currentPeriode =
    periodeList.find((p) => `${p.tahun}-Q${p.triwulan}` === activePeriodeKey) ||
    periodeList.find((p) => p.status === 'BUKA') ||
    periodeList[0];

  const [actionLoading, setActionLoading] = useState<string | null>(null);

  // Modal Review State
  const [reviewModalLaporan, setReviewModalLaporan] = useState<Laporan | null>(null);
  const [reviewItems, setReviewItems] = useState<LaporanIsiDetail[]>([]);
  const [loadingItems, setLoadingItems] = useState<boolean>(false);

  // State penolakan spesifik per baris indikator di dalam Modal Review (§20.3)
  // Key = laporan_isi.id, Value = catatan alasan penolakan untuk baris tersebut
  const [flaggedRejections, setFlaggedRejections] = useState<Record<string, string>>({});
  const [reviewGlobalNote, setReviewGlobalNote] = useState<string>('');

  // Modal Tolak Cepat (dari tombol "Tolak" di tabel utama — tetap mendukung catatan global)
  const [rejectModalLaporan, setRejectModalLaporan] = useState<Laporan | null>(null);
  const [rejectCatatan, setRejectCatatan] = useState<string>('');
  const [pageFeedback, setPageFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const [modalError, setModalError] = useState<string | null>(null);

  const canReview =
    currentProfile.role === 'ADMIN_PUSAT' || currentProfile.role === 'SUPER_ADMIN';

  const handleReview = async (
    laporanId: string,
    status: 'APPROVED' | 'REJECTED',
    catatan?: string,
    rejectedItems?: RejectedItemNote[]
  ) => {
    setActionLoading(laporanId);
    setPageFeedback(null);
    setModalError(null);
    try {
      const res = await reviewLaporanAction(laporanId, status, catatan, rejectedItems);
      if (!res.success) {
        const errText = res.error || 'Gagal memperbarui status laporan';
        if (reviewModalLaporan?.id === laporanId) {
          setModalError(errText);
        } else {
          setPageFeedback({ type: 'error', text: errText });
        }
        return;
      }

      if (reviewModalLaporan?.id === laporanId) {
        setReviewModalLaporan(null);
        setFlaggedRejections({});
        setReviewGlobalNote('');
        setModalError(null);
      }
      if (rejectModalLaporan?.id === laporanId) {
        setRejectModalLaporan(null);
        setRejectCatatan('');
      }
      setPageFeedback({
        type: 'success',
        text:
          status === 'APPROVED'
            ? 'Laporan berhasil disetujui dan masuk ke perhitungan status Approved.'
            : 'Penolakan laporan dan catatan revisi berhasil dikirim ke Admin UPT.',
      });
      router.refresh();
    } catch (err) {
      console.error('Gagal memperbarui status laporan:', err);
      setPageFeedback({ type: 'error', text: 'Terjadi kesalahan jaringan saat memproses verifikasi.' });
    } finally {
      setActionLoading(null);
    }
  };

  const openReviewModal = async (lap: Laporan) => {
    setReviewModalLaporan(lap);
    setFlaggedRejections({});
    setReviewGlobalNote('');
    setModalError(null);
    setLoadingItems(true);
    try {
      const supabase = createClient();
      const { data } = await supabase
        .from('laporan_isi')
        .select('*, node:node_id(*), predikat:predikat_id(*)')
        .eq('laporan_id', lap.id);

      const items = (data as LaporanIsiDetail[]) || [];
      items.sort((a, b) => (a.node?.kode || '').localeCompare(b.node?.kode || ''));
      setReviewItems(items);
    } catch (err) {
      console.error('Gagal mengambil rincian laporan:', err);
    } finally {
      setLoadingItems(false);
    }
  };

  const toggleFlagItem = (isiId: string) => {
    setFlaggedRejections((prev) => {
      const next = { ...prev };
      if (isiId in next) {
        delete next[isiId];
      } else {
        next[isiId] = '';
      }
      return next;
    });
  };

  const updateFlagNote = (isiId: string, note: string) => {
    setFlaggedRejections((prev) => ({
      ...prev,
      [isiId]: note,
    }));
  };

  const submitPerItemRejection = () => {
    if (!reviewModalLaporan) return;
    setModalError(null);
    const flaggedEntries = Object.entries(flaggedRejections);
    if (flaggedEntries.length === 0) {
      setModalError('Pilih minimal satu indikator yang ingin ditolak terlebih dahulu.');
      return;
    }

    // Pastikan setiap indikator yang ditandai memiliki catatan agar Admin UPT jelas harus memperbaiki apa
    const missingNote = flaggedEntries.some(([, note]) => note.trim() === '');
    if (missingNote && reviewGlobalNote.trim() === '') {
      setModalError(
        'Mohon isi catatan penolakan pada setiap indikator yang ditandai (atau isi catatan ringkasan tambahan di bawah).'
      );
      return;
    }

    const rejectedItems: RejectedItemNote[] = flaggedEntries.map(([isiId, note]) => {
      const found = reviewItems.find((item) => item.id === isiId);
      return {
        isiId,
        nodeId: found?.node_id || '',
        kode: found?.node?.kode,
        catatan: note.trim() || reviewGlobalNote.trim(),
      };
    });

    handleReview(reviewModalLaporan.id, 'REJECTED', reviewGlobalNote, rejectedItems);
  };

  const filteredLaporan = laporanList.filter((l) =>
    currentPeriode ? l.periode_id === currentPeriode.id : true
  );

  const flaggedCount = Object.keys(flaggedRejections).length;

  const getStatusBadge = (status: string) => {
    switch (status) {
      case 'APPROVED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60">
            <CheckCircle2 className="w-3.5 h-3.5" /> Approved
          </span>
        );
      case 'SUBMITTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60">
            <Clock className="w-3.5 h-3.5" /> Menunggu Review
          </span>
        );
      case 'REJECTED':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60">
            <XCircle className="w-3.5 h-3.5" /> Rejected
          </span>
        );
      default:
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
            <FileText className="w-3.5 h-3.5" /> Draft
          </span>
        );
    }
  };

  const getBobotLabel = (item: LaporanIsiDetail) => {
    const nodeId = item.node?.id || item.node_id;
    if (nodeId && nodeBobotLabelMap[nodeId]) {
      return nodeBobotLabelMap[nodeId];
    }
    if (item.node?.bobot && Number(item.node.bobot) > 0) {
      return `Bobot ${Math.round(Number(item.node.bobot) * 100)}%`;
    }
    return 'Bobot Induk';
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Laporan Kinerja Antara &amp; Persetujuan
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Daftar pengiriman laporan triwulan dari satuan kerja binaan PPSDMPU
          </p>
        </div>

        {/* Info Periode Sesi Login (Read-Only) */}
        {currentPeriode && (
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs shadow-2xs">
            <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="font-semibold text-slate-800 dark:text-slate-200">
              Tahun {currentPeriode.tahun} - Triwulan {currentPeriode.triwulan}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-medium">
              {currentPeriode.status}
            </span>
          </div>
        )}
      </div>

      {/* Inline Feedback Banner (pengganti browser alert) */}
      {pageFeedback && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center justify-between gap-2 border ${
            pageFeedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
          }`}
        >
          <div className="flex items-center gap-2">
            {pageFeedback.type === 'success' ? (
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
            ) : (
              <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
            )}
            <span>{pageFeedback.text}</span>
          </div>
          <button
            type="button"
            onClick={() => setPageFeedback(null)}
            className="p-1 rounded-md opacity-70 hover:opacity-100"
            aria-label="Tutup notifikasi"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      )}

      {/* Table Laporan */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-4">
          Status Pengiriman Laporan UPT
        </h2>

        {filteredLaporan.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            <ShieldAlert className="w-8 h-8 text-slate-300 dark:text-slate-600 mx-auto mb-2" />
            Belum ada laporan yang disubmit pada periode ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4">Kode UPT</th>
                  <th className="py-3 px-4">Nama Satuan Kerja (UPT)</th>
                  <th className="py-3 px-4">Waktu Submit</th>
                  <th className="py-3 px-4 text-center">Status</th>
                  <th className="py-3 px-4 text-right">Rincian Data</th>
                  {canReview && <th className="py-3 px-4 text-right">Aksi Persetujuan</th>}
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {filteredLaporan.map((l) => (
                  <tr key={l.id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/40">
                    <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {l.upt?.kode}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {l.upt?.nama}
                    </td>
                    <td className="py-3.5 px-4 text-slate-500 dark:text-slate-400 font-mono text-[11px]">
                      {l.submitted_at
                        ? new Date(l.submitted_at).toLocaleDateString('id-ID', {
                            day: 'numeric',
                            month: 'short',
                            year: 'numeric',
                            hour: '2-digit',
                            minute: '2-digit',
                          })
                        : '-'}
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {getStatusBadge(l.status)}
                      {l.status === 'REJECTED' && l.catatan && (
                        <div className="mt-1.5 flex items-start justify-center gap-1 text-[11px] text-rose-600 dark:text-rose-400 font-medium max-w-xs mx-auto text-left">
                          <MessageSquare className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                          <span className="line-clamp-2" title={l.catatan}>
                            {l.catatan}
                          </span>
                        </div>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <button
                        onClick={() => openReviewModal(l)}
                        className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-[11px] inline-flex items-center gap-1 transition-colors"
                      >
                        <Eye className="w-3 h-3" />
                        <span>{canReview && l.status === 'SUBMITTED' ? 'Review & Verifikasi' : 'Lihat Rincian'}</span>
                      </button>
                    </td>
                    {canReview && (
                      <td className="py-3.5 px-4 text-right">
                        {l.status === 'SUBMITTED' ? (
                          <div className="flex items-center justify-end gap-1.5">
                            <button
                              onClick={() => handleReview(l.id, 'APPROVED')}
                              disabled={actionLoading === l.id}
                              className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-medium text-[11px] flex items-center gap-1 transition-colors disabled:opacity-50"
                              title="Setujui Laporan"
                            >
                              <Check className="w-3 h-3" />
                              <span>Setujui</span>
                            </button>
                            <button
                              onClick={() => openReviewModal(l)}
                              disabled={actionLoading === l.id}
                              className="px-2.5 py-1 rounded-lg bg-rose-600 hover:bg-rose-700 text-white font-medium text-[11px] flex items-center gap-1 transition-colors disabled:opacity-50"
                              title="Pilih indikator yang ditolak dan beri catatan"
                            >
                              <X className="w-3 h-3" />
                              <span>Tolak</span>
                            </button>
                          </div>
                        ) : (
                          <span className="text-[11px] text-slate-400 italic">Selesai diproses</span>
                        )}
                      </td>
                    )}
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Modal Review Rincian Laporan + Penolakan per Indikator (§20.3) */}
      {reviewModalLaporan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-4xl w-full max-h-[88vh] flex flex-col shadow-xl">
            {/* Modal Header */}
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between gap-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Rincian &amp; Verifikasi Data: {reviewModalLaporan.upt?.nama}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Status:{' '}
                  <strong className="text-indigo-600 dark:text-indigo-400">
                    {reviewModalLaporan.status}
                  </strong>
                  {canReview && reviewModalLaporan.status === 'SUBMITTED' && (
                    <span className="ml-2 text-slate-400">
                      • Centang <strong>Tolak</strong> pada indikator yang bermasalah untuk memberi catatan revisi spesifik
                    </span>
                  )}
                </p>
              </div>
              <button
                onClick={() => setReviewModalLaporan(null)}
                className="p-1 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-500"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* Modal Body */}
            <div className="p-4 overflow-y-auto flex-1 space-y-4">
              {modalError && (
                <div className="p-3 rounded-xl bg-rose-50 dark:bg-rose-950/50 border border-rose-200 dark:border-rose-800 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <AlertTriangle className="w-4 h-4 shrink-0 text-rose-600" />
                    <span>{modalError}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setModalError(null)}
                    className="p-0.5 rounded hover:bg-rose-100 dark:hover:bg-rose-900"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
              {loadingItems ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Memuat rincian data...
                </div>
              ) : reviewItems.length === 0 ? (
                <div className="py-8 text-center text-xs text-slate-400">
                  Belum ada isian data nilai untuk laporan ini (Draft kosong saat disubmit).
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left text-xs">
                    <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 font-semibold border-y border-slate-200 dark:border-slate-800">
                      <tr>
                        <th className="py-2.5 px-3 w-40">Kode &amp; Label Bobot</th>
                        <th className="py-2.5 px-3">Nama Indikator &amp; Catatan</th>
                        <th className="py-2.5 px-3 text-right w-40">Nilai / Predikat</th>
                        {canReview && reviewModalLaporan.status === 'SUBMITTED' && (
                          <th className="py-2.5 px-3 text-center w-28">Verifikasi</th>
                        )}
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {reviewItems.map((item) => {
                        const isFlagged = item.id in flaggedRejections;
                        const wasRejected = item.status_review === 'REJECTED';
                        const bobotLabel = getBobotLabel(item);

                        return (
                          <tr
                            key={item.id}
                            className={`transition-colors ${
                              isFlagged || wasRejected
                                ? 'bg-rose-50/70 dark:bg-rose-950/25'
                                : ''
                            }`}
                          >
                            {/* Kolom 1: Kode + Label Bobot */}
                            <td className="py-3 px-3 align-top">
                              <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                                {item.node?.kode}
                              </div>
                              <span
                                className={`mt-1 inline-flex items-center gap-1 px-1.5 py-0.5 rounded-md text-[10px] font-mono font-semibold ${
                                  isFlagged || wasRejected
                                    ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/80 dark:text-rose-300 border border-rose-200 dark:border-rose-800'
                                    : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                                }`}
                              >
                                <Scale className="w-2.5 h-2.5" />
                                {bobotLabel}
                              </span>
                            </td>

                            {/* Kolom 2: Nama Indikator, Analisis UPT, & Catatan Penolakan */}
                            <td className="py-3 px-3 align-top">
                              <div className="flex items-start gap-2">
                                <p className="font-medium text-slate-900 dark:text-slate-100">
                                  {item.node?.nama}
                                </p>
                                {(isFlagged || wasRejected) && (
                                  <span className="shrink-0 px-1.5 py-0.5 rounded text-[10px] font-bold bg-rose-600 text-white">
                                    DITOLAK
                                  </span>
                                )}
                              </div>

                              {/* Analisis penyebab dari Admin UPT */}
                              {item.keterangan && (
                                <p className="mt-1.5 text-[11px] text-amber-800 dark:text-amber-300 bg-amber-50 dark:bg-amber-950/40 px-2.5 py-1.5 rounded-lg border border-amber-200/60 dark:border-amber-800/50">
                                  <strong>Analisis UPT:</strong> {item.keterangan}
                                </p>
                              )}

                              {/* Tampilkan catatan penolakan historis jika laporan berstatus REJECTED */}
                              {wasRejected && item.catatan_review && !isFlagged && (
                                <p className="mt-1.5 text-[11px] text-rose-700 dark:text-rose-300 bg-rose-100/70 dark:bg-rose-950/60 px-2.5 py-1.5 rounded-lg border border-rose-200 dark:border-rose-800">
                                  <strong>Catatan Penolakan:</strong> {item.catatan_review}
                                </p>
                              )}

                              {/* Kotak input catatan penolakan khusus indikator yang ditandai reviewer */}
                              {isFlagged && canReview && reviewModalLaporan.status === 'SUBMITTED' && (
                                <div className="mt-2">
                                  <label className="block text-[10px] font-semibold text-rose-700 dark:text-rose-300 mb-1">
                                    Catatan Penolakan untuk {item.node?.kode} ({bobotLabel}) *
                                  </label>
                                  <textarea
                                    rows={2}
                                    value={flaggedRejections[item.id]}
                                    onChange={(e) => updateFlagNote(item.id, e.target.value)}
                                    placeholder={`Jelaskan alasan penolakan untuk ${item.node?.kode}...`}
                                    className="w-full px-2.5 py-1.5 rounded-lg text-[11px] bg-white dark:bg-slate-900 border border-rose-300 dark:border-rose-700 text-slate-900 dark:text-slate-100 focus:outline-hidden focus:ring-2 focus:ring-rose-500 resize-none"
                                  />
                                </div>
                              )}
                            </td>

                            {/* Kolom 3: Nilai / Predikat + Masa Berlaku */}
                            <td className="py-3 px-3 text-right font-mono font-semibold align-top">
                              <div className="text-slate-900 dark:text-white">
                                {item.predikat
                                  ? `${item.predikat.predikat} (Skor: ${item.predikat.skor})`
                                  : item.nilai_angka !== null
                                  ? item.nilai_angka
                                  : '-'}
                              </div>
                              {item.berlaku_sampai && (
                                <div className="text-[10px] font-normal text-slate-500 mt-0.5">
                                  s.d. {item.berlaku_sampai}
                                </div>
                              )}
                            </td>

                            {/* Kolom 4: Toggle Tolak per Indikator */}
                            {canReview && reviewModalLaporan.status === 'SUBMITTED' && (
                              <td className="py-3 px-3 text-center align-top">
                                <button
                                  type="button"
                                  onClick={() => toggleFlagItem(item.id)}
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border transition-colors inline-flex items-center gap-1 ${
                                    isFlagged
                                      ? 'bg-rose-600 text-white border-rose-600 hover:bg-rose-700'
                                      : 'bg-white dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-rose-400 hover:text-rose-600'
                                  }`}
                                >
                                  <X className="w-3 h-3" />
                                  {isFlagged ? 'Batal' : 'Tolak'}
                                </button>
                              </td>
                            )}
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}

              {/* Kotak catatan ringkasan tambahan jika ada indikator yang ditandai untuk ditolak */}
              {canReview && reviewModalLaporan.status === 'SUBMITTED' && flaggedCount > 0 && (
                <div className="p-3.5 rounded-xl bg-rose-50/80 dark:bg-rose-950/30 border border-rose-200 dark:border-rose-800/70 space-y-2">
                  <div className="flex items-center gap-2 text-xs font-bold text-rose-700 dark:text-rose-300">
                    <AlertTriangle className="w-4 h-4 shrink-0" />
                    <span>
                      {flaggedCount} indikator ditandai untuk ditolak. Admin UPT nanti hanya perlu memperbaiki indikator tersebut.
                    </span>
                  </div>
                  <input
                    type="text"
                    value={reviewGlobalNote}
                    onChange={(e) => setReviewGlobalNote(e.target.value)}
                    placeholder="Catatan ringkasan tambahan (opsional)..."
                    className="w-full px-3 py-1.5 rounded-lg text-xs bg-white dark:bg-slate-900 border border-rose-200 dark:border-rose-800 text-slate-900 dark:text-white focus:outline-hidden focus:ring-2 focus:ring-rose-500"
                  />
                </div>
              )}
            </div>

            {/* Modal Footer */}
            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <button
                onClick={() => setReviewModalLaporan(null)}
                className="px-3 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Tutup
              </button>

              {canReview && reviewModalLaporan.status === 'SUBMITTED' && (
                <div className="flex flex-wrap items-center gap-2">
                  {flaggedCount > 0 ? (
                    <button
                      onClick={submitPerItemRejection}
                      disabled={actionLoading === reviewModalLaporan.id}
                      className="px-4 py-1.5 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold flex items-center gap-1.5 disabled:opacity-50 shadow-xs"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>Tolak {flaggedCount} Indikator Terpilih</span>
                    </button>
                  ) : (
                    <button
                      onClick={() => {
                        setRejectModalLaporan(reviewModalLaporan);
                        setRejectCatatan('');
                        setReviewModalLaporan(null);
                      }}
                      disabled={actionLoading === reviewModalLaporan.id}
                      className="px-3 py-1.5 rounded-xl border border-rose-300 dark:border-rose-800 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/50 text-xs font-semibold flex items-center gap-1 disabled:opacity-50"
                    >
                      <X className="w-3.5 h-3.5" />
                      Tolak Semua (Umum)
                    </button>
                  )}

                  <button
                    onClick={() => handleReview(reviewModalLaporan.id, 'APPROVED')}
                    disabled={actionLoading === reviewModalLaporan.id || flaggedCount > 0}
                    title={
                      flaggedCount > 0
                        ? 'Batalkan tanda penolakan indikator terlebih dahulu untuk menyetujui laporan'
                        : 'Setujui seluruh laporan'
                    }
                    className="px-3.5 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-xs font-semibold flex items-center gap-1 disabled:opacity-40"
                  >
                    <Check className="w-3.5 h-3.5" />
                    Setujui Laporan
                  </button>
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Modal Tolak Umum (fallback jika reviewer menolak keseluruhan laporan tanpa item spesifik) */}
      {rejectModalLaporan && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/80 flex items-center justify-center text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Tolak Laporan (Umum)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    {rejectModalLaporan.upt?.nama || 'UPT'}
                  </p>
                </div>
              </div>
              <button
                onClick={() => setRejectModalLaporan(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                handleReview(rejectModalLaporan.id, 'REJECTED', rejectCatatan);
              }}
              className="p-5 space-y-4"
            >
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                  Catatan Revisi untuk Admin UPT <span className="text-rose-500">*</span>
                </label>
                <textarea
                  required
                  rows={4}
                  value={rejectCatatan}
                  onChange={(e) => setRejectCatatan(e.target.value)}
                  placeholder="Contoh: Seluruh dokumen pendukung belum sesuai periode triwulan berjalan. Harap periksa kembali."
                  className="w-full p-3 text-xs rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-rose-500 text-slate-900 dark:text-white placeholder:text-slate-400 resize-none"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setRejectModalLaporan(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={actionLoading === rejectModalLaporan.id}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 transition-colors flex items-center gap-1.5"
                >
                  <X className="w-3.5 h-3.5" />
                  <span>Kirim Penolakan</span>
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
