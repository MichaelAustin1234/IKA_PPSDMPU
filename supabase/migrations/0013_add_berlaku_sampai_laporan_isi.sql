-- ============================================================================
-- MIGRATION 0013: TAMBAH KOLOM MASA BERLAKU AKREDITASI PADA LAPORAN_ISI
-- Sistem Informasi Capaian Kinerja Antara (IKA) PPSDMPU
--
-- Tujuan (AGENTS.md §20.2):
-- Mendukung pencatatan tanggal berakhir/masa berlaku (berlaku_sampai) untuk
-- indikator bertipe PREDIKAT (misal: Akreditasi Institusi & Program Studi)
-- karena akreditasi berlaku jangka panjang (tidak berubah setiap triwulan).
-- Catatan: Kolom `keterangan` untuk analisis target sudah tersedia di laporan_isi.
-- ============================================================================

ALTER TABLE public.laporan_isi
  ADD COLUMN IF NOT EXISTS berlaku_sampai date;

COMMENT ON COLUMN public.laporan_isi.berlaku_sampai IS
  'Tanggal berakhir masa berlaku akreditasi/sertifikasi (khusus node bertipe PREDIKAT)';
