-- ============================================================================
-- MIGRATION 0014: PENOLAKAN & CATATAN REVISI PER INDIKATOR PADA LAPORAN_ISI
-- Sistem Informasi Capaian Kinerja Antara (IKA) PPSDMPU
--
-- Tujuan (AGENTS.md §20.3):
-- 1. Memungkinkan Admin Pusat / Super Admin menandai indikator spesifik yang
--    ditolak beserta catatan revisi per baris data (bukan hanya catatan global).
-- 2. Saat laporan berstatus REJECTED, Admin UPT hanya mengedit baris indikator
--    yang berstatus_review = 'REJECTED'; baris lain ('OK') tetap terkunci.
-- ============================================================================

ALTER TABLE public.laporan_isi
  ADD COLUMN IF NOT EXISTS status_review text NOT NULL DEFAULT 'OK'
    CHECK (status_review IN ('OK', 'REJECTED')),
  ADD COLUMN IF NOT EXISTS catatan_review text;

COMMENT ON COLUMN public.laporan_isi.status_review IS
  'Status verifikasi per baris indikator: OK atau REJECTED';

COMMENT ON COLUMN public.laporan_isi.catatan_review IS
  'Catatan alasan penolakan dari reviewer khusus untuk indikator ini';
