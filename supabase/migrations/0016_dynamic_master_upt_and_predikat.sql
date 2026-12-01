-- ============================================================================
-- MIGRATION 0016: MASTER DINAMIS BALAI/UPT & PERALIHAN KEBIJAKAN AKREDITASI
-- Sistem Informasi Capaian Kinerja Antara (IKA) PPSDMPU
--
-- Tujuan (AGENTS.md §20.5):
-- 1. Menambah kolom `aktif` pada tabel `upt` agar Balai/UPT baru bisa ditambah
--    dan UPT lama bisa dinonaktifkan tanpa merusak histori laporan.
-- 2. Menambah kolom `skema` ('LAMA' | 'BARU') dan `aktif` pada `predikat_konversi`
--    untuk mendukung peralihan kebijakan akreditasi (Terakreditasi Unggul,
--    Terakreditasi, Tidak Terakreditasi) yang bobot skornya dapat diedit Super Admin.
-- ============================================================================

-- 1. Kolom status aktif pada tabel upt
ALTER TABLE public.upt
  ADD COLUMN IF NOT EXISTS aktif boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.upt.aktif IS
  'Menandakan apakah Balai/UPT masih aktif dalam pelaporan & agregasi berjalan';

-- 2. Kolom skema kebijakan & status aktif pada tabel predikat_konversi
ALTER TABLE public.predikat_konversi
  ADD COLUMN IF NOT EXISTS skema text NOT NULL DEFAULT 'LAMA'
    CHECK (skema IN ('LAMA', 'BARU')),
  ADD COLUMN IF NOT EXISTS aktif boolean NOT NULL DEFAULT true;

COMMENT ON COLUMN public.predikat_konversi.skema IS
  'Skema kebijakan akreditasi: LAMA (Unggul/A/Baik Sekali/B/Baik/C) atau BARU (Terakreditasi Unggul/Terakreditasi/Tidak Terakreditasi)';

-- 3. Seed awal skema akreditasi BARU (nonaktif dulu hingga Super Admin mengaktifkannya saat kebijakan berlaku)
-- Skor default dapat diubah kapan saja oleh Super Admin melalui menu Pohon Indikator -> Kebijakan Akreditasi
INSERT INTO public.predikat_konversi (jenis, predikat, skor, skema, aktif)
SELECT 'AKREDITASI', v.predikat, v.skor, 'BARU', false
FROM (
  VALUES
    ('Terakreditasi Unggul', 4.0),
    ('Terakreditasi', 3.0),
    ('Tidak Terakreditasi', 0.0)
) AS v(predikat, skor)
WHERE NOT EXISTS (
  SELECT 1
  FROM public.predikat_konversi p
  WHERE p.skema = 'BARU' AND UPPER(p.predikat) = UPPER(v.predikat)
);
