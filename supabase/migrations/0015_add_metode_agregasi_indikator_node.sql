-- ============================================================================
-- MIGRATION 0015: TAMBAH METODE AGREGASI (SUM / AVG) PADA INDIKATOR_NODE
-- Sistem Informasi Capaian Kinerja Antara (IKA) PPSDMPU
--
-- Tujuan (AGENTS.md §20.4):
-- Mendukung agregasi nasional lintas UPT berdasarkan jenis data tiap node:
-- - 'SUM': Data kuantitas/cacah (lulusan, peserta, dosen, jumlah skor & responden,
--          sarpras) dijumlahkan dulu seluruh UPT di heading komponen, baru
--          dinormalisasi dan dikalikan bobot.
-- - 'AVG': Data skor/indeks/predikat (akreditasi, kepuasan 0-4, IP ASN,
--          SAKIP/IKPA/Kearsipan/BLU) dirata-ratakan antar UPT aktif yang berlaku.
-- ============================================================================

ALTER TABLE public.indikator_node
  ADD COLUMN IF NOT EXISTS metode_agregasi text NOT NULL DEFAULT 'SUM'
    CHECK (metode_agregasi IN ('SUM', 'AVG'));

COMMENT ON COLUMN public.indikator_node.metode_agregasi IS
  'Metode agregasi nasional lintas UPT: SUM (jumlahkan data mentah dulu) atau AVG (rata-rata)';

-- Set metode_agregasi = 'AVG' untuk node bertipe PREDIKAT dan indikator berbasis indeks/skor
UPDATE public.indikator_node
SET metode_agregasi = 'AVG'
WHERE tipe_input = 'PREDIKAT'
   OR kode IN ('D', 'D.1', 'D.2', 'D.3')
   OR (kode = 'B' AND level = 'KOMPONEN')
   OR kode LIKE 'IKA.02.A%'
   OR kode LIKE 'IKA.02.B%'
   OR kode LIKE 'IKA.05%'
   OR kode LIKE 'IKA.06%';
