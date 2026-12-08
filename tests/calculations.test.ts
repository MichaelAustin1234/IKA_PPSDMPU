// tests/calculations.test.ts
import { describe, it, expect } from 'vitest';
import {
  hitungNormalisasi,
  hitungBatasMaxDinamis,
  validasiTotalBobot,
  konversiPredikat,
  hitungIka01KomponenA,
  hitungIka01KomponenC,
  hitungIka01KomponenD,
  hitungTotalIka01,
  hitungIka03KomponenC,
  hitungTotalIka03,
  hitungIka04KomponenB,
  hitungTotalIka04,
  hitungTotalIka05,
  hitungTotalIka06,
  hitungIka02KomponenA,
  hitungIka02KomponenBPerUpt,
  hitungTotalIka02,
  hitungSnapshotLaporan,
  tentukanStatusCapaian,
  hitungRingkasanDashboard,
  cekDibawahTarget,
  evaluasiMasaBerlaku,
  hitungLabelBobotNode,
  hitungAgregasiNasional,
} from '../lib/ika/calculations';

describe('Unit Test Engine Perhitungan IKA (lib/ika/calculations.ts)', () => {
  // Test 1: Normalisasi Dasar
  it('1. Menghitung rumus normalisasi dasar (Nilai - Min) / (Max - Min) * 100', () => {
    // Nilai 75 dengan rentang 0 s.d 100 -> 75%
    expect(hitungNormalisasi(75, 0, 100)).toBe(75);
    // Nilai 90 dengan rentang 80 s.d 100 -> (90 - 80) / (100 - 80) * 100 = 50%
    expect(hitungNormalisasi(90, 80, 100)).toBe(50);
    // Nilai di bawah min dinilai 0
    expect(hitungNormalisasi(10, 20, 100)).toBe(0);
  });

  // Test 2: Aturan Cap 100
  it('2. Memverifikasi cap 100: IKA.01 dibatasi 100, IKA lain tidak dibatasi', () => {
    // Untuk IKA.01 (cap100 = true): Realisasi 120 dari target 100 -> terpotong 100
    expect(hitungNormalisasi(120, 0, 100, true)).toBe(100);
    // Untuk IKA lain (cap100 = false): Realisasi 120 dari target 100 -> 120 (boleh >100)
    expect(hitungNormalisasi(120, 0, 100, false)).toBe(120);
  });

  // Test 3: Batas Max Dinamis
  it('3. Menghitung batas max dinamis berdasarkan leaf acuan (C.6)', () => {
    // Contoh total lulusan s.d. tahun t = 200
    // C.1 (75%) -> ROUND(200 * 0.75, 0) = 150
    expect(hitungBatasMaxDinamis(200, 0.75)).toBe(150);
    // C.2 (20%) -> ROUND(200 * 0.20, 0) = 40
    expect(hitungBatasMaxDinamis(200, 0.20)).toBe(40);
    // C.3 (3%) -> ROUND(200 * 0.03, 0) = 6
    expect(hitungBatasMaxDinamis(200, 0.03)).toBe(6);
    // C.4 (2%) -> ROUND(200 * 0.02, 0) = 4
    expect(hitungBatasMaxDinamis(200, 0.02)).toBe(4);
  });

  // Test 4: Validasi Total Bobot Anak = 1.0
  it('4. Memvalidasi total bobot anak = 1.0 (sukses dan gagal)', () => {
    // Kasus valid: IKA.01 top-level (0.2 + 0.2 + 0.3 + 0.3 = 1.0)
    expect(validasiTotalBobot([0.2, 0.2, 0.3, 0.3]).valid).toBe(true);
    // Kasus valid: Komponen C (0.8 + 0.16 + 0.024 + 0.016 = 1.0)
    expect(validasiTotalBobot([0.8, 0.16, 0.024, 0.016]).valid).toBe(true);
    // Kasus valid: Komponen D (0.4 + 0.3 + 0.3 = 1.0)
    expect(validasiTotalBobot([0.4, 0.3, 0.3]).valid).toBe(true);
    // Kasus tidak valid: total hanya 0.9
    expect(validasiTotalBobot([0.3, 0.3, 0.3]).valid).toBe(false);
  });

  // Test 5: Konversi Predikat Resmi
  it('5. Mengonversi predikat resmi ke angka sesuai predikat_konversi', () => {
    expect(konversiPredikat('Unggul')).toBe(4);
    expect(konversiPredikat('A')).toBe(3.5);
    expect(konversiPredikat('Baik Sekali')).toBe(3);
    expect(konversiPredikat('B')).toBe(2.5);
    expect(konversiPredikat('Baik')).toBe(2);
    expect(konversiPredikat('C')).toBe(1);
    expect(konversiPredikat('Tidak Ada')).toBe(0);
  });

  // Test 6: Komponen A IKA.01 (Tingkat Kelulusan)
  it('6. Menghitung Komponen A IKA.01 (A.1 Tepat Waktu + A.2 IPK >= 3.0)', () => {
    const hasil = hitungIka01KomponenA({
      jumlahLulusan: 100,
      jumlahLulusanTepatWaktu: 85, // 85%
      ipk35KeAtas: 40,
      ipk30sd35: 50, // Total IPK >= 3.0 = 90%
    });

    expect(hasil.realisasiA1).toBe(85);
    expect(hasil.skorA1).toBe(85);
    expect(hasil.realisasiA2).toBe(90);
    // (90 - 80) / (100 - 80) * 100 = 50
    expect(hasil.skorA2).toBe(50);
    // Skor Komponen A = 85 * 0.6 + 50 * 0.4 = 51 + 20 = 71
    expect(hasil.skorKomponenA).toBe(71);
  });

  // Test 7: Komponen C IKA.01 (Tingkat Penyerapan Lulusan) dengan Batas Dinamis
  it('7. Menghitung Komponen C IKA.01 dan penguncian skor = 100 jika C.1 >= 100', () => {
    // Skenario 1: C.1 mencapai target (150 dari target 150 -> skorC1 = 100)
    // Sesuai aturan khusus Excel: Jika C.1 >= 100, Komponen C otomatis = 100
    const hasilTercapai = hitungIka01KomponenC({
      totalLulusanSdThnT: 200,
      bekerjaKurang6Bln: 150, // Max 75% dari 200 = 150 -> 100%
      bekerja6sd12Bln: 20,
      bekerja12sd18Bln: 2,
      bekerja18sd24Bln: 1,
    });
    expect(hasilTercapai.skorC1).toBe(100);
    expect(hasilTercapai.skorKomponenC).toBe(100);

    // Skenario 2: C.1 di bawah 100% (misal 75 dari 150 -> 50%)
    const hasilParsial = hitungIka01KomponenC({
      totalLulusanSdThnT: 200,
      bekerjaKurang6Bln: 75, // 50%
      bekerja6sd12Bln: 20,  // 20 dari 40 = 50%
      bekerja12sd18Bln: 3,   // 3 dari 6 = 50%
      bekerja18sd24Bln: 2,   // 2 dari 4 = 50%
    });
    expect(hasilParsial.skorC1).toBe(50);
    expect(hasilParsial.skorC2).toBe(50);
    // Skor terbobot = 50 * 0.8 + 50 * 0.16 + 50 * 0.024 + 50 * 0.016 = 50
    expect(hasilParsial.skorKomponenC).toBe(50);
  });

  // Test 8: Komponen D IKA.01 (Kepuasan Pengguna Lulusan)
  it('8. Menghitung Komponen D IKA.01 (Skala 0-4 ke 0-100)', () => {
    const hasil = hitungIka01KomponenD({
      kompetensi: 3.6, // 3.6 / 4 * 100 = 90%
      kinerja: 3.2,    // 3.2 / 4 * 100 = 80%
      etosKerja: 4.0,  // 4.0 / 4 * 100 = 100%
    });

    expect(hasil.skorD1).toBe(90);
    expect(hasil.skorD2).toBe(80);
    expect(hasil.skorD3).toBe(100);
    // Skor Komponen D = 90 * 0.4 + 80 * 0.3 + 100 * 0.3 = 36 + 24 + 30 = 90
    expect(hasil.skorKomponenD).toBe(90);
  });

  // Test 9: Total Nilai Akhir IKA.01
  it('9. Menghitung Agregasi Total Akhir IKA.01 (Bobot 0.2, 0.2, 0.3, 0.3)', () => {
    // A: 71, B: 80, C: 100, D: 90
    // Total = 71*0.2 + 80*0.2 + 100*0.3 + 90*0.3
    // Total = 14.2 + 16 + 30 + 27 = 87.2
    const total = hitungTotalIka01(71, 80, 100, 90);
    expect(total).toBe(87.2);
  });

  // Test 10: IKA.03 Komponen C (Turunan 4 Skor IKA.01)
  it('10. Menghitung IKA.03 Komponen C sebagai rata-rata 4 skor IKA.01', () => {
    const skorC = hitungIka03KomponenC(80, 90, 100, 70);
    // (80 + 90 + 100 + 70) / 4 = 85
    expect(skorC).toBe(85);
  });

  // Test 11: Total Nilai Akhir IKA.03
  it('11. Menghitung Total Nilai IKA.03 (Bobot 0.3, 0.3, 0.3, 0.1)', () => {
    // A: 80, B: 90, C: 85, D: 100
    // Total = 80*0.3 + 90*0.3 + 85*0.3 + 100*0.1 = 24 + 27 + 25.5 + 10 = 86.5
    const total = hitungTotalIka03(80, 90, 85, 100);
    expect(total).toBe(86.5);
  });

  // Test 12: IKA.04 Komponen B (Batas Max Dinamis Dosen 95% & 85%)
  it('12. Menghitung IKA.04 Komponen B dengan batas dinamis dosen', () => {
    // Dosen = 100. Max B.1 = 95, Max B.2 = 85
    const hasil = hitungIka04KomponenB({
      totalDosenInstruktur: 100,
      dosenBerkualifikasi: 95, // 100%
      dosenTersertifikasi: 85, // 100%
    });
    expect(hasil.maxB1).toBe(95);
    expect(hasil.maxB2).toBe(85);
    expect(hasil.skorB1).toBe(100);
    expect(hasil.skorB2).toBe(100);
    expect(hasil.skorKomponenB).toBe(100);
  });

  // Test 13: Total IKA.04 & IKA.05
  it('13. Menghitung Total IKA.04 (4 x 0.25) dan IKA.05 (Indeks ASN)', () => {
    const total04 = hitungTotalIka04(80, 85, 90, 95);
    // (80 + 85 + 90 + 95) * 0.25 = 350 * 0.25 = 87.5
    expect(total04).toBe(87.5);

    const total05 = hitungTotalIka05(88.5);
    expect(total05).toBe(88.5);
  });

  // Test 14: Total IKA.06 (Akuntabilitas: SAKIP, IKPA, Kearsipan, BLU)
  it('14. Menghitung Total IKA.06 (SAKIP, IKPA, Kearsipan, BLU x 0.25)', () => {
    // SAKIP: 85, IKPA: 90, Kearsipan: 80, BLU: 4 (skala 5 -> 80)
    // Rata-rata = (85 + 90 + 80 + 80) * 0.25 = 335 * 0.25 = 83.75
    const total06 = hitungTotalIka06(85, 90, 80, 4);
    expect(total06).toBe(83.75);
  });

  // Test 15: IKA.02 Komponen A (Opsi B: Replika Eksak Bug Excel IF tanpa ELSE)
  it('15. Menghitung IKA.02 Komponen A (Opsi B: < 3 dapat bonus +1, >= 3 menghasilkan 0)', () => {
    // Skenario 1: Rata-rata < 3 (misal rata-rata 2.5 -> 2.5 + 1 = 3.5)
    const hasilDibawah3 = hitungIka02KomponenA([2.5, 2.5, 2.5, 2.5, 2.5, 2.5, 2.5]);
    expect(hasilDibawah3.rataRata).toBe(2.5);
    expect(hasilDibawah3.skorKomponenA).toBe(3.5);

    // Skenario 2: Rata-rata >= 3 (misal akreditasi baik 3.5) -> Menghasilkan 0 karena bug Excel tanpa ELSE
    const hasilDiatas3 = hitungIka02KomponenA([3.5, 3.5, 3.5, 3.5, 3.5, 3.5, 3.5]);
    expect(hasilDiatas3.rataRata).toBe(3.5);
    expect(hasilDiatas3.skorKomponenA).toBe(0);
  });

  // Test 16: IKA.02 Komponen B (Opsi B: Kasus Riil Poltekbang Makassar di Excel)
  it('16. Menghitung IKA.02 Komponen B (Opsi B: Poltekbang Makassar rata-rata persis 3.5 -> skor 0)', () => {
    // Kasus riil dari AGENTS.md §2.6: Poltekbang Makassar persis 3.5 -> menghasilkan 0
    const hasilMakassar = hitungIka02KomponenBPerUpt([3.5, 3.5, 3.5, 3.5]);
    expect(hasilMakassar.rataRata).toBe(3.5);
    expect(hasilMakassar.skorUpt).toBe(0);

    // Kasus rata-rata < 3.5 (misal 3.0 -> 3.0 + 0.5 = 3.5)
    const hasilLain = hitungIka02KomponenBPerUpt([3.0, 3.0, 3.0, 3.0]);
    expect(hasilLain.rataRata).toBe(3.0);
    expect(hasilLain.skorUpt).toBe(3.5);
  });

  // Test 17: Total IKA.02
  it('17. Menghitung Total IKA.02 (A 0.3 + B 0.3 + C 0.2 + D 0.2)', () => {
    // A: 3.5 (normalisasi ke skala 100 -> misal skorA = 87.5), B: 80, C: 75, D: 85
    // Total = 87.5*0.3 + 80*0.3 + 75*0.2 + 85*0.2 = 26.25 + 24 + 15 + 17 = 82.25
    const total02 = hitungTotalIka02(87.5, 80, 75, 85);
    expect(total02).toBe(82.25);
  });

  // Test 18: Mesin Snapshot Bottom-Up Pohon Lengkap
  it('18. Menghitung snapshot bottom-up pohon lengkap untuk hasil_hitung', () => {
    const dummyNodes = [
      { id: '1', parent_id: null, kode: 'SKA.01', nama: 'SKA 1', level: 'SKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '2', parent_id: '1', kode: 'IKA.01', nama: 'IKA 1', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '3', parent_id: '2', kode: 'A', nama: 'Komp A', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'TURUNAN' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '4', parent_id: '2', kode: 'B', nama: 'Komp B', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'ANGKA' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '5', parent_id: '3', kode: 'A_LULUS', nama: 'Lulus', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '6', parent_id: '3', kode: 'A.1', nama: 'Sub A.1', level: 'SUB' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: '7', parent_id: '6', kode: 'A_TEPAT', nama: 'Tepat', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
    ];

    const inputMap = {
      '4': { nilai_angka: 80, predikat_id: null },
      '5': { nilai_angka: 100, predikat_id: null },
      '7': { nilai_angka: 90, predikat_id: null },
    };

    const snaps = hitungSnapshotLaporan(dummyNodes, inputMap, {});
    expect(snaps.length).toBe(7);

    const a1Snap = snaps.find((s) => s.node_id === '6');
    expect(a1Snap?.skor_normalisasi).toBe(90);

    const bSnap = snaps.find((s) => s.node_id === '4');
    expect(bSnap?.skor_normalisasi).toBe(80);

    const ikaSnap = snaps.find((s) => s.node_id === '2');
    // A: 90 * 0.5 = 45, B: 80 * 0.5 = 40 -> total = 85
    expect(ikaSnap?.skor_normalisasi).toBe(85);
  });

  // Test 19: Penentuan Status Capaian Dashboard (§19.2)
  it('19. Menentukan status capaian sesuai ambang batas (>=100 Tercapai, 80-99 Mendekati, <80 Kritis)', () => {
    expect(tentukanStatusCapaian(105)).toBe('TERCAPAI');
    expect(tentukanStatusCapaian(100)).toBe('TERCAPAI');
    expect(tentukanStatusCapaian(99.9)).toBe('MENDEKATI');
    expect(tentukanStatusCapaian(80)).toBe('MENDEKATI');
    expect(tentukanStatusCapaian(79.9)).toBe('KRITIS');
    expect(tentukanStatusCapaian(0)).toBe('KRITIS');
  });

  // Test 20: Agregasi Real-Time Dashboard & Drill-Down Komponen (F12 / §20.1)
  it('20. Mengagregasi ringkasan dashboard lintas-UPT & Pusat serta filter per UPT secara akurat', () => {
    const nodes = [
      { id: 'ika4', parent_id: null, kode: 'IKA.04', nama: 'Kualitas Layanan', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 4 },
      { id: 'k4a', parent_id: 'ika4', kode: 'IKA.04.A', nama: 'Kepuasan', level: 'KOMPONEN' as const, bobot: 0.25, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'k4b', parent_id: 'ika4', kode: 'IKA.04.B', nama: 'Dosen', level: 'KOMPONEN' as const, bobot: 0.25, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 2 },
      { id: 'k4c', parent_id: 'ika4', kode: 'IKA.04.C', nama: 'Sarpras', level: 'KOMPONEN' as const, bobot: 0.25, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 3 },
      { id: 'k4d', parent_id: 'ika4', kode: 'IKA.04.D', nama: 'Pusat', level: 'KOMPONEN' as const, bobot: 0.25, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 4 },
      { id: 'ika5', parent_id: null, kode: 'IKA.05', nama: 'IP ASN', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 5 },
      { id: 'u1', parent_id: 'ika5', kode: 'IKA.05.PPIC', nama: 'PPIC', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'u2', parent_id: 'ika5', kode: 'IKA.05.SBY', nama: 'SBY', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 2 },
    ];

    const laporans = [
      { id: 'lap-upt1', upt_id: 'upt-1', status: 'APPROVED' as const },
      { id: 'lap-pusat', upt_id: 'upt-pusat', status: 'SUBMITTED' as const },
    ];

    const hasil = [
      // UPT 1 mengisi komponen A, B, C pada IKA.04 + leaf PPIC pada IKA.05
      { laporan_id: 'lap-upt1', node_id: 'k4a', realisasi: 80, skor_normalisasi: 80, skor_terbobot: 20 },
      { laporan_id: 'lap-upt1', node_id: 'k4b', realisasi: 90, skor_normalisasi: 90, skor_terbobot: 22.5 },
      { laporan_id: 'lap-upt1', node_id: 'k4c', realisasi: 80, skor_normalisasi: 80, skor_terbobot: 20 },
      { laporan_id: 'lap-upt1', node_id: 'u1', realisasi: 90, skor_normalisasi: 90, skor_terbobot: 0 },
      // Pusat mengisi komponen D pada IKA.04 + leaf SBY pada IKA.05
      { laporan_id: 'lap-pusat', node_id: 'k4d', realisasi: 100, skor_normalisasi: 100, skor_terbobot: 25 },
      { laporan_id: 'lap-pusat', node_id: 'u2', realisasi: 80, skor_normalisasi: 80, skor_terbobot: 0 },
    ];

    // Mode ALL (Approved + Submitted): IKA.04 = 20 + 22.5 + 20 + 25 = 87.5; IKA.05 = (90 + 80) / 2 = 85
    const aggAll = hitungRingkasanDashboard(nodes, laporans, hasil, { filterUptId: 'ALL', onlyApproved: false });
    expect(aggAll.totalLaporanTercakup).toBe(2);
    expect(aggAll.summary.find((s) => s.kode === 'IKA.04')?.skor).toBe(87.5);
    expect(aggAll.summary.find((s) => s.kode === 'IKA.05')?.skor).toBe(85);
    expect(aggAll.summary.find((s) => s.kode === 'IKA.04')?.komponen.length).toBe(4);

    // Mode onlyApproved = true: hanya lap-upt1 masuk -> IKA.04 = 20 + 22.5 + 20 = 62.5; IKA.05 = 90
    const aggApproved = hitungRingkasanDashboard(nodes, laporans, hasil, { filterUptId: 'ALL', onlyApproved: true });
    expect(aggApproved.totalLaporanTercakup).toBe(1);
    expect(aggApproved.summary.find((s) => s.kode === 'IKA.04')?.skor).toBe(62.5);
    expect(aggApproved.summary.find((s) => s.kode === 'IKA.05')?.skor).toBe(90);
  });

  // Test 21: Deteksi Realisasi di Bawah Target (Statis & Dinamis §20.2)
  it('21. Mendeteksi realisasi di bawah target statis maupun batas max dinamis', () => {
    // Target statis max_nilai = 100
    const resStatis = cekDibawahTarget(
      { tipe_input: 'ANGKA', max_nilai: 100, max_ref_node_id: null, max_persen: null },
      85
    );
    expect(resStatis.dibawahTarget).toBe(true);
    expect(resStatis.targetNilai).toBe(100);
    expect(resStatis.selisih).toBe(-15);

    // Target tercapai
    const resTercapai = cekDibawahTarget(
      { tipe_input: 'ANGKA', max_nilai: 100, max_ref_node_id: null, max_persen: null },
      100
    );
    expect(resTercapai.dibawahTarget).toBe(false);

    // Target dinamis: 75% dari 200 = 150, realisasi 120 -> dibawah target (-30)
    const resDinamis = cekDibawahTarget(
      { tipe_input: 'ANGKA', max_nilai: null, max_ref_node_id: 'ref-c6', max_persen: 0.75 },
      120,
      { 'ref-c6': { nilai_angka: 200 } }
    );
    expect(resDinamis.dibawahTarget).toBe(true);
    expect(resDinamis.targetNilai).toBe(150);
    expect(resDinamis.selisih).toBe(-30);
  });

  // Test 22: Evaluasi Masa Berlaku Akreditasi (§20.2)
  it('22. Mengevaluasi status masa berlaku akreditasi (Aktif, Segera Berakhir, Kadaluarsa)', () => {
    const refDate = new Date('2026-06-01');
    expect(evaluasiMasaBerlaku('2026-05-01', refDate)?.status).toBe('KADALUARSA');
    expect(evaluasiMasaBerlaku('2026-09-01', refDate)?.status).toBe('SEGERA_BERAKHIR');
    expect(evaluasiMasaBerlaku('2028-06-01', refDate)?.status).toBe('AKTIF');
    expect(evaluasiMasaBerlaku(null, refDate)).toBeNull();
  });

  // Test 23: Label Bobot Indikator untuk Review & Penolakan (§20.3)
  it('23. Menghasilkan label bobot langsung maupun rujukan komponen induk untuk leaf pembantu', () => {
    const map = new Map([
      ['ika1', { id: 'ika1', parent_id: null, kode: 'IKA.01', level: 'IKA' as const, bobot: 1 }],
      ['kompA', { id: 'kompA', parent_id: 'ika1', kode: 'IKA.01.A', level: 'KOMPONEN' as const, bobot: 0.2 }],
      ['leafLulus', { id: 'leafLulus', parent_id: 'kompA', kode: 'A_LULUS', level: 'LEAF' as const, bobot: 0 }],
      ['leafC1', { id: 'leafC1', parent_id: 'kompA', kode: 'C.1', level: 'LEAF' as const, bobot: 0.8 }],
      ['ika5', { id: 'ika5', parent_id: null, kode: 'IKA.05', level: 'IKA' as const, bobot: 1 }],
      ['leafAsn', { id: 'leafAsn', parent_id: 'ika5', kode: 'IKA.05.PPIC', level: 'LEAF' as const, bobot: 0 }],
    ]);

    expect(hitungLabelBobotNode('leafC1', map)).toBe('Bobot 80%');
    expect(hitungLabelBobotNode('leafLulus', map)).toBe('IKA.01.A (Bobot 20%)');
    expect(hitungLabelBobotNode('leafAsn', map)).toBe('Rata-rata IKA.05');
  });

  // Test 24: Agregasi Nasional Pooled SUM-dulu-baru-bobot vs AVG (§20.4)
  it('24. Menjumlahkan data mentah seluruh UPT dulu di heading komponen sebelum dinormalisasi & dibobotkan', () => {
    const nodes = [
      { id: 'ika1', parent_id: null, kode: 'IKA.01', nama: 'IKA 01', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, metode_agregasi: 'SUM' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'kompA', parent_id: 'ika1', kode: 'A', nama: 'Tingkat Kelulusan', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'TURUNAN' as const, metode_agregasi: 'SUM' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'a1', parent_id: 'kompA', kode: 'A.1', nama: 'Tepat Waktu', level: 'SUB' as const, bobot: 1, tipe_input: 'TURUNAN' as const, metode_agregasi: 'SUM' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'lulus', parent_id: 'kompA', kode: 'A_LULUS', nama: 'Jumlah Lulusan', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, metode_agregasi: 'SUM' as const, cap_100: true, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null, urutan: 1 },
      { id: 'tepat', parent_id: 'a1', kode: 'A_TEPAT', nama: 'Tepat Waktu', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, metode_agregasi: 'SUM' as const, cap_100: true, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null, urutan: 2 },
      { id: 'kompD', parent_id: 'ika1', kode: 'D', nama: 'Kepuasan', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'TURUNAN' as const, metode_agregasi: 'AVG' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null, urutan: 2 },
      { id: 'd1', parent_id: 'kompD', kode: 'D.1', nama: 'Kompetensi', level: 'LEAF' as const, bobot: 1, tipe_input: 'ANGKA' as const, metode_agregasi: 'AVG' as const, cap_100: true, min_nilai: 0, max_nilai: 4, max_ref_node_id: null, max_persen: null, urutan: 1 },
    ];

    const upts = [
      { id: 'upt1', kode: 'PPIC', nama: 'PPI Curug' },
      { id: 'upt2', kode: 'SBY', nama: 'Poltekbang Surabaya' },
    ];

    const laporans = [
      { id: 'lap1', upt_id: 'upt1', status: 'APPROVED' as const },
      { id: 'lap2', upt_id: 'upt2', status: 'APPROVED' as const },
    ];

    // PPIC: 300 lulusan, 270 tepat waktu (90%), kepuasan 4.0 (100%)
    // SBY : 100 lulusan, 50 tepat waktu (50%), kepuasan 3.2 (80%)
    // Jika rata-rata per-UPT -> Komponen A = (90+50)/2 = 70%.
    // Tetapi dengan POOLED SUM-dulu-baru-bobot (§20.4):
    // Total lulusan = 300 + 100 = 400; Total tepat waktu = 270 + 50 = 320 -> 320/400 = 80%!
    // Komponen D (AVG): (4.0 + 3.2)/2 = 3.6 -> 3.6/4 * 100 = 90%!
    // Total IKA.01 Nasional = 80*0.5 + 90*0.5 = 85%!
    const isi = [
      { laporan_id: 'lap1', node_id: 'lulus', nilai_angka: 300, predikat_id: null },
      { laporan_id: 'lap1', node_id: 'tepat', nilai_angka: 270, predikat_id: null },
      { laporan_id: 'lap1', node_id: 'd1', nilai_angka: 4.0, predikat_id: null },
      { laporan_id: 'lap2', node_id: 'lulus', nilai_angka: 100, predikat_id: null },
      { laporan_id: 'lap2', node_id: 'tepat', nilai_angka: 50, predikat_id: null },
      { laporan_id: 'lap2', node_id: 'd1', nilai_angka: 3.2, predikat_id: null },
    ];

    const res = hitungAgregasiNasional(nodes, upts, laporans, isi, [], {}, { filterUptId: 'ALL' });
    expect(res.isPooledNational).toBe(true);

    const ika1 = res.summary.find((s) => s.kode === 'IKA.01')!;
    const kompA = ika1.komponen.find((k) => k.kode === 'A')!;
    const kompD = ika1.komponen.find((k) => k.kode === 'D')!;

    expect(kompA.skor).toBe(80);
    expect(kompD.skor).toBe(90);
    expect(ika1.skor).toBe(85);

    // Verifikasi kontribusi per UPT di Komponen A & IKA.01 total = 100% dan PPIC lebih besar dari SBY
    expect(kompA.kontribusiUpt?.length).toBe(2);
    const totalKontribA = (kompA.kontribusiUpt || []).reduce((acc, c) => acc + c.kontribusiPersen, 0);
    expect(Math.round(totalKontribA)).toBe(100);
    expect(kompA.kontribusiUpt?.[0].uptKode).toBe('PPIC');
    expect((kompA.kontribusiUpt?.[0].kontribusiPersen || 0) > (kompA.kontribusiUpt?.[1].kontribusiPersen || 0)).toBe(true);
  });

  // Test 25: Kalibrasi FORMULA_RASIO (IKA.04.A, IKA.04.C, IKA.02.C/D) & TURUNAN (IKA.03.C) sesuai Excel Capkin
  it('25. Mengalibrasi formula rasio IKA.04.A, IKA.04.C, IKA.02.C/D dan turunan otomatis IKA.03.C dari IKA.01', () => {
    const nodes = [
      // IKA.04 (A Kepuasan + C Sarpras)
      { id: 'ika4', parent_id: null, kode: 'IKA.04', nama: 'IKA 04', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k4a', parent_id: 'ika4', kode: 'IKA.04.A', nama: 'Kepuasan', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k4a1', parent_id: 'k4a', kode: 'IKA.04.A.1', nama: 'Jumlah Skor', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k4a2', parent_id: 'k4a', kode: 'IKA.04.A.2', nama: 'Jumlah Responden', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k4c', parent_id: 'ika4', kode: 'IKA.04.C', nama: 'Sarpras', level: 'KOMPONEN' as const, bobot: 0.5, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k4c11', parent_id: 'k4c', kode: 'IKA.04.C.1.1', nama: 'Utama', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k4c12', parent_id: 'k4c', kode: 'IKA.04.C.1.2', nama: 'Penunjang', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k4c21', parent_id: 'k4c', kode: 'IKA.04.C.2.1', nama: 'Utama Layak', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k4c22', parent_id: 'k4c', kode: 'IKA.04.C.2.2', nama: 'Penunjang Layak', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      // IKA.02.C (target max 85%)
      { id: 'ika2', parent_id: null, kode: 'IKA.02', nama: 'IKA 02', level: 'IKA' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k2c', parent_id: 'ika2', kode: 'IKA.02.C', nama: 'Sertifikasi Pelatihan', level: 'KOMPONEN' as const, bobot: 1, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 85, max_ref_node_id: null, max_persen: null },
      { id: 'k2c1', parent_id: 'k2c', kode: 'IKA.02.C.1', nama: 'Tersertifikasi', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      { id: 'k2c2', parent_id: 'k2c', kode: 'IKA.02.C.2', nama: 'Total Program', level: 'LEAF' as const, bobot: 0, tipe_input: 'ANGKA' as const, cap_100: false, min_nilai: 0, max_nilai: null, max_ref_node_id: null, max_persen: null },
      // IKA.01 + IKA.03.C (Turunan)
      { id: 'k1b', parent_id: null, kode: 'B', nama: 'Sertifikasi', level: 'KOMPONEN' as const, bobot: 0.2, tipe_input: 'ANGKA' as const, cap_100: true, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k3c', parent_id: null, kode: 'IKA.03.C', nama: 'Efektivitas', level: 'KOMPONEN' as const, bobot: 0.3, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
      { id: 'k3c2', parent_id: 'k3c', kode: 'IKA.03.C.2', nama: 'Turunan B', level: 'LEAF' as const, bobot: 0.25, tipe_input: 'TURUNAN' as const, cap_100: false, min_nilai: 0, max_nilai: 100, max_ref_node_id: null, max_persen: null },
    ];

    const inputMap = {
      // IKA.04.A: Jumlah skor = 360, Responden = 100 -> rata-rata 3.60 / 4 * 100 = 90%
      k4a1: { nilai_angka: 360, predikat_id: null },
      k4a2: { nilai_angka: 100, predikat_id: null },
      // IKA.04.C: Utama=150, Penunjang=100 (Total=250); Layak: 135 + 90 = 225 -> 225/250 * 100 = 90%
      k4c11: { nilai_angka: 150, predikat_id: null },
      k4c12: { nilai_angka: 100, predikat_id: null },
      k4c21: { nilai_angka: 135, predikat_id: null },
      k4c22: { nilai_angka: 90, predikat_id: null },
      // IKA.02.C: 17 tersertifikasi / 20 total = 85% -> max 85 -> normalisasi = 100%
      k2c1: { nilai_angka: 17, predikat_id: null },
      k2c2: { nilai_angka: 20, predikat_id: null },
      // IKA.01.B manual = 80 -> IKA.03.C.2 otomatis = 80 (terbobot 20)
      k1b: { nilai_angka: 80, predikat_id: null },
    };

    const snaps = hitungSnapshotLaporan(nodes, inputMap, {});
    expect(snaps.find((s) => s.node_id === 'k4a')?.skor_normalisasi).toBe(90);
    expect(snaps.find((s) => s.node_id === 'k4c')?.skor_normalisasi).toBe(90);
    expect(snaps.find((s) => s.node_id === 'ika4')?.skor_normalisasi).toBe(90);
    expect(snaps.find((s) => s.node_id === 'k2c')?.skor_normalisasi).toBe(100);
    expect(snaps.find((s) => s.node_id === 'k3c2')?.skor_normalisasi).toBe(80);
    expect(snaps.find((s) => s.node_id === 'k3c')?.skor_normalisasi).toBe(20);
  });
});


