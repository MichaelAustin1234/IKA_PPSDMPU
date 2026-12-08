// lib/ika/calculations.ts
// Engine perhitungan Sistem Informasi IKA PPSDMPU
// Mengacu pada formula Excel Capkin dan aturan AGENTS.md (§2.1 - §2.6)

export interface HasilSkorNode {
  realisasi: number;
  skorNormalisasi: number;
  skorTerbobot: number;
}

/**
 * 1. Normalisasi Nilai Dasar
 * Rumus dasar Excel: Skor = (Nilai - Min) / (Max - Min) * 100
 * @param nilai Nilai realisasi aktual
 * @param min Nilai batas minimum target
 * @param max Nilai batas maksimum target
 * @param cap100 Apakah skor dibatasi maksimal 100 (HANYA TRUE untuk IKA.01, lihat AGENTS.md §2.3)
 */
export function hitungNormalisasi(
  nilai: number,
  min: number,
  max: number,
  cap100: boolean = false
): number {
  if (max <= min) return 0;
  
  // Hitung normalisasi
  let skor = ((nilai - min) / (max - min)) * 100;
  
  // Nilai di bawah min dinilai 0
  if (skor < 0) skor = 0;

  // IKA.01 dibatasi maksimal 100, IKA lain boleh > 100 jika melampaui target
  if (cap100 && skor > 100) {
    skor = 100;
  }

  // Bulatkan 2 angka desimal untuk kepresisian
  return Math.round(skor * 100) / 100;
}

/**
 * 2. Perhitungan Batas Max Dinamis (IKA.01 Komponen C, lihat §2.4)
 * Di Excel: ROUND(refNilai * persentase, 0)
 * Contoh: Max(C.1) = ROUND(Jumlah Lulusan s.d. tahun t * 75%, 0)
 */
export function hitungBatasMaxDinamis(refNilai: number, persen: number): number {
  if (!refNilai || refNilai <= 0) return 0;
  return Math.round(refNilai * persen);
}

/**
 * 3. Validasi Total Bobot Anak = 1.0 (lihat AGENTS.md §2.5)
 * Memastikan total bobot seluruh anak dari satu parent tepat 1.0 (toleransi floating point 0.0001)
 */
export function validasiTotalBobot(bobotList: number[]): { valid: boolean; total: number } {
  const total = bobotList.reduce((acc, b) => acc + b, 0);
  const roundedTotal = Math.round(total * 10000) / 10000;
  return {
    valid: Math.abs(roundedTotal - 1.0) < 0.0001,
    total: roundedTotal,
  };
}

/**
 * 4. Konversi Predikat Resmi ke Nilai Angka (lihat AGENTS.md §2.2)
 * Standar: Unggul=4, A=3.5, Baik Sekali=3, B=2.5, Baik=2, C=1
 */
export const DAFTAR_PREDIKAT_DEFAULT: Record<string, number> = {
  UNGGUL: 4,
  A: 3.5,
  'BAIK SEKALI': 3,
  B: 2.5,
  BAIK: 2,
  C: 1,
};

export function konversiPredikat(
  predikat: string,
  mapKonversi: Record<string, number> = DAFTAR_PREDIKAT_DEFAULT
): number {
  const key = predikat.trim().toUpperCase();
  return mapKonversi[key] ?? 0;
}

// ============================================================================
// KALKULASI SPESIFIK IKA.01 (Indeks Kompetensi SDM Transportasi Udara)
// ============================================================================

export interface InputIka01KomponenA {
  jumlahLulusan: number;
  jumlahLulusanTepatWaktu: number;
  ipk35KeAtas: number;
  ipk30sd35: number;
  ipk275sd30?: number;
  ipkKurang275?: number;
}

/**
 * Kalkulasi IKA.01 Komponen A: Tingkat Kelulusan
 * A.1: Persentase Tepat Waktu = (Tepat Waktu / Total) * 100 [Bobot 0.6, Min 0, Max 100]
 * A.2: Persentase IPK >= 3.0 = ((IPK >=3.5 + IPK 3.0-3.5) / Total) * 100 [Bobot 0.4, Min 80, Max 100]
 */
export function hitungIka01KomponenA(input: InputIka01KomponenA) {
  const { jumlahLulusan, jumlahLulusanTepatWaktu, ipk35KeAtas, ipk30sd35 } = input;
  
  if (!jumlahLulusan || jumlahLulusan <= 0) {
    return { realisasiA1: 0, skorA1: 0, realisasiA2: 0, skorA2: 0, skorKomponenA: 0 };
  }

  // A.1
  const realisasiA1 = (jumlahLulusanTepatWaktu / jumlahLulusan) * 100;
  const skorA1 = hitungNormalisasi(realisasiA1, 0, 100, true);

  // A.2 (IPK >= 3.0, target min 80%, max 100%)
  const totalIpkDiatas3 = ipk35KeAtas + ipk30sd35;
  const realisasiA2 = (totalIpkDiatas3 / jumlahLulusan) * 100;
  const skorA2 = hitungNormalisasi(realisasiA2, 80, 100, true);

  // Komponen A = A.1 * 0.6 + A.2 * 0.4
  const skorKomponenA = Math.round((skorA1 * 0.6 + skorA2 * 0.4) * 100) / 100;

  return {
    realisasiA1: Math.round(realisasiA1 * 100) / 100,
    skorA1,
    realisasiA2: Math.round(realisasiA2 * 100) / 100,
    skorA2,
    skorKomponenA,
  };
}

export interface InputIka01KomponenC {
  totalLulusanSdThnT: number; // C.6 (Leaf Acuan)
  bekerjaKurang6Bln: number;  // C.1 (75%)
  bekerja6sd12Bln: number;    // C.2 (20%)
  bekerja12sd18Bln: number;   // C.3 (3%)
  bekerja18sd24Bln: number;   // C.4 (2%)
}

/**
 * Kalkulasi IKA.01 Komponen C: Tingkat Penyerapan Lulusan
 * Max batas dinamis dihitung dari C.6 (Total Lulusan s.d. Tahun t)
 * Catatan Khusus Excel: Jika C.1 >= 100, maka skor C langsung dikunci = 100
 */
export function hitungIka01KomponenC(input: InputIka01KomponenC) {
  const { totalLulusanSdThnT, bekerjaKurang6Bln, bekerja6sd12Bln, bekerja12sd18Bln, bekerja18sd24Bln } = input;

  if (!totalLulusanSdThnT || totalLulusanSdThnT <= 0) {
    return { skorC1: 0, skorC2: 0, skorC3: 0, skorC4: 0, skorKomponenC: 0 };
  }

  // Batas max dinamis per sub-kategori
  const maxC1 = hitungBatasMaxDinamis(totalLulusanSdThnT, 0.75);
  const maxC2 = hitungBatasMaxDinamis(totalLulusanSdThnT, 0.20);
  const maxC3 = hitungBatasMaxDinamis(totalLulusanSdThnT, 0.03);
  const maxC4 = hitungBatasMaxDinamis(totalLulusanSdThnT, 0.02);

  const skorC1 = hitungNormalisasi(bekerjaKurang6Bln, 0, maxC1, true);
  const skorC2 = hitungNormalisasi(bekerja6sd12Bln, 0, maxC2, true);
  const skorC3 = hitungNormalisasi(bekerja12sd18Bln, 0, maxC3, true);
  const skorC4 = hitungNormalisasi(bekerja18sd24Bln, 0, maxC4, true);

  // Bobot: C.1=0.8, C.2=0.16, C.3=0.024, C.4=0.016 (Total = 1.0)
  let skorKomponenC = skorC1 * 0.8 + skorC2 * 0.16 + skorC3 * 0.024 + skorC4 * 0.016;

  // Aturan Khusus Excel: Jika C.1 >= 100, maka C langsung dikunci = 100
  if (skorC1 >= 100) {
    skorKomponenC = 100;
  } else {
    skorKomponenC = Math.min(100, Math.round(skorKomponenC * 100) / 100);
  }

  return {
    maxC1,
    maxC2,
    maxC3,
    maxC4,
    skorC1,
    skorC2,
    skorC3,
    skorC4,
    skorKomponenC: Math.round(skorKomponenC * 100) / 100,
  };
}

export interface InputIka01KomponenD {
  kompetensi: number; // Skala 0 - 4
  kinerja: number;    // Skala 0 - 4
  etosKerja: number;  // Skala 0 - 4
}

/**
 * Kalkulasi IKA.01 Komponen D: Tingkat Kepuasan Pengguna Lulusan
 * D.1: Kompetensi (Bobot 0.4, Skala 0-4 dinormalisasi ke 0-100)
 * D.2: Kinerja (Bobot 0.3, Skala 0-4 dinormalisasi ke 0-100)
 * D.3: Etos Kerja (Bobot 0.3, Skala 0-4 dinormalisasi ke 0-100)
 */
export function hitungIka01KomponenD(input: InputIka01KomponenD) {
  const skorD1 = hitungNormalisasi(input.kompetensi, 0, 4, true);
  const skorD2 = hitungNormalisasi(input.kinerja, 0, 4, true);
  const skorD3 = hitungNormalisasi(input.etosKerja, 0, 4, true);

  const skorKomponenD = Math.round((skorD1 * 0.4 + skorD2 * 0.3 + skorD3 * 0.3) * 100) / 100;

  return {
    skorD1,
    skorD2,
    skorD3,
    skorKomponenD: Math.min(100, skorKomponenD),
  };
}

/**
 * Agregasi Total Nilai Akhir IKA.01
 * Bobot: A (0.2) + B (0.2) + C (0.3) + D (0.3) = 1.0
 * Cap 100 aktif untuk IKA.01 (lihat AGENTS.md §2.3)
 */
export function hitungTotalIka01(
  skorA: number,
  skorB: number,
  skorC: number,
  skorD: number
): number {
  const total = skorA * 0.2 + skorB * 0.2 + skorC * 0.3 + skorD * 0.3;
  return Math.min(100, Math.round(total * 100) / 100);
}

// ============================================================================
// KALKULASI IKA.03 (Indeks Kebijakan Pengembangan SDM Transportasi Udara)
// Catatan: cap_100 = false (tidak dibatasi 100, lihat §2.3)
// ============================================================================

/**
 * Komponen C IKA.03: Turunan dari 4 skor komponen IKA.01 (A, B, C, D)
 * Rata-rata terbobot masing-masing 0.25 (lihat AGENTS.md §2.2)
 */
export function hitungIka03KomponenC(
  skorIka01A: number,
  skorIka01B: number,
  skorIka01C: number,
  skorIka01D: number
): number {
  const rataRata = (skorIka01A + skorIka01B + skorIka01C + skorIka01D) / 4;
  return Math.round(rataRata * 100) / 100;
}

/**
 * Total Akhir IKA.03
 * Bobot: A (0.3) + B (0.3) + C (0.3) + D (0.1) = 1.0
 * Tanpa cap 100
 */
export function hitungTotalIka03(
  skorA: number,
  skorB: number,
  skorC: number,
  skorD: number
): number {
  const total = skorA * 0.3 + skorB * 0.3 + skorC * 0.3 + skorD * 0.1;
  return Math.round(total * 100) / 100;
}

// ============================================================================
// KALKULASI IKA.04 (Indeks Kualitas Layanan Diklat SDM)
// Catatan: cap_100 = false (tidak dibatasi 100, lihat §2.3)
// ============================================================================

export interface InputIka04KomponenB {
  totalDosenInstruktur: number; // B.3 (Leaf Acuan)
  dosenBerkualifikasi: number;  // B.1 (95%)
  dosenTersertifikasi: number;  // B.2 (85%)
}

/**
 * Komponen B IKA.04: Tingkat Sertifikasi Tenaga Pendidik
 * Batas max dinamis dihitung dari B.3 (Jumlah Dosen/Instruktur)
 * Max(B.1) = 95% * B.3, Max(B.2) = 85% * B.3
 */
export function hitungIka04KomponenB(input: InputIka04KomponenB) {
  const { totalDosenInstruktur, dosenBerkualifikasi, dosenTersertifikasi } = input;
  if (!totalDosenInstruktur || totalDosenInstruktur <= 0) {
    return { skorB1: 0, skorB2: 0, skorKomponenB: 0 };
  }

  const maxB1 = hitungBatasMaxDinamis(totalDosenInstruktur, 0.95);
  const maxB2 = hitungBatasMaxDinamis(totalDosenInstruktur, 0.85);

  const skorB1 = hitungNormalisasi(dosenBerkualifikasi, 0, maxB1, false);
  const skorB2 = hitungNormalisasi(dosenTersertifikasi, 0, maxB2, false);

  const skorKomponenB = Math.round((skorB1 * 0.5 + skorB2 * 0.5) * 100) / 100;

  return { maxB1, maxB2, skorB1, skorB2, skorKomponenB };
}

/**
 * Total Akhir IKA.04
 * 4 Komponen x Bobot 0.25 (Total = 1.0)
 */
export function hitungTotalIka04(
  skorA: number,
  skorB: number,
  skorC: number,
  skorD: number
): number {
  const total = (skorA + skorB + skorC + skorD) * 0.25;
  return Math.round(total * 100) / 100;
}

// ============================================================================
// KALKULASI IKA.05 (Indeks Profesionalisme ASN)
// ============================================================================

export function hitungTotalIka05(nilaiAsnUpt: number): number {
  return hitungNormalisasi(nilaiAsnUpt, 0, 100, false);
}

// ============================================================================
// KALKULASI IKA.06 (Indeks Akuntabilitas)
// 4 Komponen x Bobot 0.25 (Total = 1.0)
// ============================================================================

export function hitungTotalIka06(
  skorSakip: number,
  skorIkpa: number,
  skorKearsipan: number,
  skorMaturitasBlu: number
): number {
  const skorBluNormal = skorMaturitasBlu <= 5 ? (skorMaturitasBlu / 5) * 100 : skorMaturitasBlu;
  const total = (skorSakip + skorIkpa + skorKearsipan + skorBluNormal) * 0.25;
  return Math.round(total * 100) / 100;
}


// ============================================================================
// KALKULASI IKA.02 (Indeks Akreditasi dan Sertifikasi Lembaga Diklat)
// Menerapkan OPSI B: Replika Eksak Formula Excel Sumber (lihat AGENTS.md §2.6)
// ============================================================================

/**
 * Komponen A IKA.02: Akreditasi Institusi
 * Formula Excel sumber: IF(rata-rata < 3, rata-rata + 1) tanpa ELSE -> menghasilkan 0 jika >= 3
 */
export function hitungIka02KomponenA(nilai7Upt: number[]): { rataRata: number; skorKomponenA: number } {
  if (nilai7Upt.length === 0) return { rataRata: 0, skorKomponenA: 0 };
  const rataRata = nilai7Upt.reduce((a, b) => a + b, 0) / nilai7Upt.length;
  // Opsi B: jika rataRata < 3 dapat bonus +1, jika >= 3 menghasilkan 0 (replika bug Excel asli)
  const skorKomponenA = rataRata < 3 ? rataRata + 1 : 0;
  return {
    rataRata: Math.round(rataRata * 100) / 100,
    skorKomponenA: Math.round(skorKomponenA * 100) / 100,
  };
}

/**
 * Komponen B IKA.02: Akreditasi Program Studi per UPT
 * Formula Excel sumber: IF(rata-rata < 3.5, rata-rata + 0.5) tanpa ELSE -> menghasilkan 0 jika >= 3.5
 */
export function hitungIka02KomponenBPerUpt(nilaiProdi: number[]): { rataRata: number; skorUpt: number } {
  if (nilaiProdi.length === 0) return { rataRata: 0, skorUpt: 0 };
  const rataRata = nilaiProdi.reduce((a, b) => a + b, 0) / nilaiProdi.length;
  // Opsi B: jika rataRata < 3.5 dapat bonus +0.5, jika >= 3.5 menghasilkan 0 (replika bug Excel asli)
  const skorUpt = rataRata < 3.5 ? rataRata + 0.5 : 0;
  return {
    rataRata: Math.round(rataRata * 100) / 100,
    skorUpt: Math.round(skorUpt * 100) / 100,
  };
}

/**
 * Total Akhir IKA.02
 * Bobot: A (0.3) + B (0.3) + C (0.2) + D (0.2) = 1.0
 * Tanpa cap 100 (lihat AGENTS.md §2.3)
 */
export function hitungTotalIka02(
  skorA: number,
  skorB: number,
  skorC: number,
  skorD: number
): number {
  const total = skorA * 0.3 + skorB * 0.3 + skorC * 0.2 + skorD * 0.2;
  return Math.round(total * 100) / 100;
}

// ============================================================================
// MESIN KALKULASI POHON LENGKAP & GENERASI SNAPSHOT (F10)
// ============================================================================

export interface SnapshotItem {
  node_id: string;
  realisasi: number | null;
  skor_normalisasi: number | null;
  skor_terbobot: number | null;
}

export interface InputItemData {
  nilai_angka: number | null;
  predikat_id: string | null;
}

export interface NodeMetadata {
  id: string;
  parent_id: string | null;
  kode: string;
  nama: string;
  level: 'SKA' | 'IKA' | 'KOMPONEN' | 'SUB' | 'LEAF';
  bobot: number;
  tipe_input: 'ANGKA' | 'PREDIKAT' | 'TURUNAN';
  metode_agregasi?: 'SUM' | 'AVG';
  cap_100: boolean;
  min_nilai: number | null;
  max_nilai: number | null;
  max_ref_node_id: string | null;
  max_persen: number | null;
  urutan?: number;
}

/**
 * Menghitung seluruh node pohon dari data isian (laporan_isi) secara bottom-up.
 * Menghasilkan daftar record snapshot untuk disimpan ke tabel hasil_hitung.
 */
export function hitungSnapshotLaporan(
  allNodes: NodeMetadata[],
  inputMap: Record<string, InputItemData>,
  predikatMap: Record<string, number>
): SnapshotItem[] {
  const nodeMap = new Map<string, NodeMetadata>(allNodes.map((n) => [n.id, n]));
  const nodeByKode = new Map<string, NodeMetadata>(allNodes.map((n) => [n.kode, n]));

  // Kelompokkan children per parent_id
  const childrenMap = new Map<string, NodeMetadata[]>();
  allNodes.forEach((node) => {
    if (node.parent_id) {
      const arr = childrenMap.get(node.parent_id) || [];
      arr.push(node);
      childrenMap.set(node.parent_id, arr);
    }
  });

  const resultMap = new Map<string, SnapshotItem>();

  // Helper untuk mengambil nilai numerik mentah leaf node
  function getRawLeafValue(node: NodeMetadata): number | null {
    const input = inputMap[node.id];
    if (!input) return null;

    if (node.tipe_input === 'ANGKA') {
      return input.nilai_angka !== null && input.nilai_angka !== undefined ? Number(input.nilai_angka) : null;
    }
    if (node.tipe_input === 'PREDIKAT' && input.predikat_id) {
      return predikatMap[input.predikat_id] ?? null;
    }
    return null;
  }

  // 1. Evaluasi seluruh LEAF nodes input langsung (kecuali TURUNAN seperti IKA.03.C.1-C.4) terlebih dahulu
  allNodes
    .filter((n) => n.level === 'LEAF' && n.tipe_input !== 'TURUNAN')
    .forEach((leaf) => {
      const rawVal = getRawLeafValue(leaf);
      let normalSkor: number | null = null;

      if (rawVal !== null) {
        // Tentukan nilai max (apakah dinamis atau statis)
        let maxVal = leaf.max_nilai ?? 100;
        if (leaf.max_ref_node_id && leaf.max_persen) {
          const refNode = nodeMap.get(leaf.max_ref_node_id);
          const refVal = refNode ? getRawLeafValue(refNode) ?? 0 : 0;
          maxVal = hitungBatasMaxDinamis(refVal, leaf.max_persen);
        }

        const minVal = leaf.min_nilai ?? 0;
        normalSkor = hitungNormalisasi(rawVal, minVal, maxVal, leaf.cap_100);
      }

      const bobot = Number(leaf.bobot) || 0;
      const skorTerbobot = normalSkor !== null ? Math.round(normalSkor * bobot * 100) / 100 : null;

      resultMap.set(leaf.id, {
        node_id: leaf.id,
        realisasi: rawVal,
        skor_normalisasi: normalSkor,
        skor_terbobot: skorTerbobot,
      });
    });

  // 2. Evaluasi node rekursif bottom-up untuk SUB, KOMPONEN, IKA, dan SKA
  function evaluateNode(nodeId: string): SnapshotItem {
    if (resultMap.has(nodeId)) {
      return resultMap.get(nodeId)!;
    }

    const node = nodeMap.get(nodeId);
    if (!node) {
      return { node_id: nodeId, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
    }

    // =========================================================================
    // KASUS KHUSUS FORMULA_RASIO & TURUNAN SESUAI EXCEL CAPKIN (kamus_data_leaf_node_ika.csv)
    // =========================================================================

    // Helper lokal untuk membangun SnapshotItem dari realisasi rasio
    const makeRatioSnap = (
      realisasiRaw: number,
      defaultMin: number,
      defaultMax: number,
      defaultBobot: number
    ): SnapshotItem => {
      const minVal = node.min_nilai !== null && node.min_nilai !== undefined ? Number(node.min_nilai) : defaultMin;
      const maxVal = node.max_nilai !== null && node.max_nilai !== undefined ? Number(node.max_nilai) : defaultMax;
      const skorNormal = hitungNormalisasi(realisasiRaw, minVal, maxVal, node.cap_100);
      const bobot = Number(node.bobot) || defaultBobot;
      const res: SnapshotItem = {
        node_id: node.id,
        realisasi: Math.round(realisasiRaw * 100) / 100,
        skor_normalisasi: skorNormal,
        skor_terbobot: Math.round(skorNormal * bobot * 100) / 100,
      };
      resultMap.set(node.id, res);
      return res;
    };

    // --- IKA.01 Komponen A: A.1 (Tepat Waktu) & A.2 (IPK >= 3.0) ---
    if (node.kode === 'A.1') {
      const lulusNode = nodeByKode.get('A_LULUS');
      const tepatNode = nodeByKode.get('A_TEPAT');
      const lulusVal = lulusNode ? getRawLeafValue(lulusNode) : null;
      const tepatVal = tepatNode ? getRawLeafValue(tepatNode) : null;

      if (lulusVal && lulusVal > 0 && tepatVal !== null) {
        return makeRatioSnap((tepatVal / lulusVal) * 100, 0, 100, 0.6);
      }
    }

    if (node.kode === 'A.2') {
      const lulusNode = nodeByKode.get('A_LULUS');
      const ipk35Node = nodeByKode.get('A_IPK_35');
      const ipk30Node = nodeByKode.get('A_IPK_30');
      const lulusVal = lulusNode ? getRawLeafValue(lulusNode) : null;
      const ipk35 = ipk35Node ? getRawLeafValue(ipk35Node) ?? 0 : 0;
      const ipk30 = ipk30Node ? getRawLeafValue(ipk30Node) ?? 0 : 0;

      if (lulusVal && lulusVal > 0) {
        return makeRatioSnap(((ipk35 + ipk30) / lulusVal) * 100, 80, 100, 0.4);
      }
    }

    // --- IKA.01 Komponen B: Sertifikasi Kompetensi (Manual override per §2.6, atau turunan B.1 & B.2) ---
    if (node.kode === 'B.1.1') {
      const lulusNode = nodeByKode.get('A_LULUS');
      const nasNode = nodeByKode.get('B1_NASIONAL');
      const lulusVal = lulusNode ? getRawLeafValue(lulusNode) : null;
      const nasVal = nasNode ? getRawLeafValue(nasNode) : null;
      if (lulusVal && lulusVal > 0 && nasVal !== null) {
        return makeRatioSnap((nasVal / lulusVal) * 100, 0, 95, 0.8);
      }
    }

    if (node.kode === 'B.1.2') {
      const lulusNode = nodeByKode.get('A_LULUS');
      const intNode = nodeByKode.get('B1_INTERNASIONAL');
      const lulusVal = lulusNode ? getRawLeafValue(lulusNode) : null;
      const intVal = intNode ? getRawLeafValue(intNode) : null;
      if (lulusVal && lulusVal > 0 && intVal !== null) {
        return makeRatioSnap((intVal / lulusVal) * 100, 0, 5, 0.2);
      }
    }

    if (node.kode === 'B.2.1' || node.kode === 'B.2.2' || node.kode === 'B.2.3') {
      const pesertaNode = nodeByKode.get('B2_PESERTA');
      const pesertaVal = pesertaNode ? getRawLeafValue(pesertaNode) : null;
      const leafKode =
        node.kode === 'B.2.1'
          ? 'B2_LULUS_NAS'
          : node.kode === 'B.2.2'
          ? 'B2_LULUS_INT'
          : 'B2_LULUS_NON';
      const numNode = nodeByKode.get(leafKode);
      const numVal = numNode ? getRawLeafValue(numNode) : null;
      const defMax = node.kode === 'B.2.1' ? 20 : node.kode === 'B.2.2' ? 10 : 70;
      const defBobot = node.kode === 'B.2.1' ? 0.2 : node.kode === 'B.2.2' ? 0.1 : 0.7;
      if (pesertaVal && pesertaVal > 0 && numVal !== null) {
        return makeRatioSnap((numVal / pesertaVal) * 100, 0, defMax, defBobot);
      }
    }

    if (node.kode === 'B' && node.level === 'KOMPONEN') {
      // Sesuai AGENTS.md §2.6: jika nilai B diinput manual, gunakan nilai manual; jika tidak, agregasi dari B.1 & B.2
      const manualVal = getRawLeafValue(node);
      if (manualVal !== null) {
        return makeRatioSnap(manualVal, 0, 100, 0.2);
      }
    }

    // --- IKA.01 Komponen C (aturan cap jika C.1 >= 100) ---
    if (node.kode === 'C' && node.level === 'KOMPONEN') {
      const c1Node = nodeByKode.get('C.1');
      const c1Snap = c1Node ? evaluateNode(c1Node.id) : null;
      const children = childrenMap.get(node.id) || [];
      const childSnaps = children.map((c) => evaluateNode(c.id));

      if (c1Snap && c1Snap.skor_normalisasi !== null && c1Snap.skor_normalisasi >= 100) {
        const bobot = Number(node.bobot) || 0.3;
        const res: SnapshotItem = {
          node_id: node.id,
          realisasi: 100,
          skor_normalisasi: 100,
          skor_terbobot: Math.round(100 * bobot * 100) / 100,
        };
        resultMap.set(node.id, res);
        return res;
      }

      // Normal akumulasi terbobot
      let sumSkor = 0;
      let hasData = false;
      childSnaps.forEach((cs) => {
        if (cs.skor_terbobot !== null) {
          sumSkor += cs.skor_terbobot;
          hasData = true;
        }
      });

      const normalSkor = hasData ? Math.min(100, Math.round(sumSkor * 100) / 100) : null;
      const bobot = Number(node.bobot) || 0.3;
      const res: SnapshotItem = {
        node_id: node.id,
        realisasi: normalSkor,
        skor_normalisasi: normalSkor,
        skor_terbobot: normalSkor !== null ? Math.round(normalSkor * bobot * 100) / 100 : null,
      };
      resultMap.set(node.id, res);
      return res;
    }

    // --- IKA.02 Komponen A & B: Rata-rata antar kampus yang melapor (dinamis tidak rusak jika parsial/tambah UPT) ---
    if (node.kode === 'IKA.02.A' || node.kode === 'IKA.02.B') {
      const children = childrenMap.get(node.id) || [];
      const childSnaps = children.map((c) => evaluateNode(c.id));
      const validSnaps = childSnaps.filter((cs) => cs.skor_normalisasi !== null);
      const avgNormal =
        validSnaps.length > 0
          ? Math.round(
              (validSnaps.reduce((acc, cs) => acc + (cs.skor_normalisasi || 0), 0) /
                validSnaps.length) *
                100
            ) / 100
          : null;
      const bobot = Number(node.bobot) || 0.3;
      const res: SnapshotItem = {
        node_id: node.id,
        realisasi: avgNormal,
        skor_normalisasi: avgNormal,
        skor_terbobot: avgNormal !== null ? Math.round(avgNormal * bobot * 100) / 100 : null,
      };
      resultMap.set(node.id, res);
      return res;
    }

    // --- IKA.02 Komponen C: Tingkat Sertifikasi Program Pelatihan (C.1 / C.2 * 100, target max 85%) ---
    if (node.kode === 'IKA.02.C') {
      const c1 = nodeByKode.get('IKA.02.C.1');
      const c2 = nodeByKode.get('IKA.02.C.2');
      const v1 = c1 ? getRawLeafValue(c1) : null;
      const v2 = c2 ? getRawLeafValue(c2) : null;
      if (v2 && v2 > 0 && v1 !== null) {
        return makeRatioSnap((v1 / v2) * 100, 0, 85, 0.2);
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // --- IKA.02 Komponen D: Tingkat Sertifikasi Tenaga Kerja ((D.1.1 + D.1.2) / D.2 * 100, target max 85%) ---
    if (node.kode === 'IKA.02.D') {
      const d11 = nodeByKode.get('IKA.02.D.1.1');
      const d12 = nodeByKode.get('IKA.02.D.1.2');
      const d2 = nodeByKode.get('IKA.02.D.2');
      const v11 = d11 ? getRawLeafValue(d11) : null;
      const v12 = d12 ? getRawLeafValue(d12) : null;
      const v2 = d2 ? getRawLeafValue(d2) : null;
      if (v2 && v2 > 0 && (v11 !== null || v12 !== null)) {
        return makeRatioSnap((((v11 ?? 0) + (v12 ?? 0)) / v2) * 100, 0, 85, 0.2);
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // --- IKA.03 Komponen A, B, D: FORMULA_RASIO (Skor / Jumlah Aspek * 100) ---
    if (node.kode === 'IKA.03.A' || node.kode === 'IKA.03.B' || node.kode === 'IKA.03.D') {
      const n1 = nodeByKode.get(`${node.kode}.1`);
      const n2 = nodeByKode.get(`${node.kode}.2`);
      const v1 = n1 ? getRawLeafValue(n1) : null;
      const v2 = n2 ? getRawLeafValue(n2) : null;
      const defBobot = node.kode === 'IKA.03.D' ? 0.1 : 0.3;
      if (v2 && v2 > 0 && v1 !== null) {
        return makeRatioSnap((v1 / v2) * 100, 0, 100, defBobot);
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // --- IKA.03 Komponen C.1 - C.4: TURUNAN otomatis dari 4 skor komponen IKA.01 (A, B, C, D) (§2.2) ---
    if (
      node.kode === 'IKA.03.C.1' ||
      node.kode === 'IKA.03.C.2' ||
      node.kode === 'IKA.03.C.3' ||
      node.kode === 'IKA.03.C.4'
    ) {
      const sourceKodeMap: Record<string, string> = {
        'IKA.03.C.1': 'A',
        'IKA.03.C.2': 'B',
        'IKA.03.C.3': 'C',
        'IKA.03.C.4': 'D',
      };
      const sourceNode = nodeByKode.get(sourceKodeMap[node.kode]);
      const sourceSnap = sourceNode ? evaluateNode(sourceNode.id) : null;
      if (sourceSnap && sourceSnap.skor_normalisasi !== null) {
        const val = sourceSnap.skor_normalisasi;
        const bobot = Number(node.bobot) || 0.25;
        const res: SnapshotItem = {
          node_id: node.id,
          realisasi: val,
          skor_normalisasi: val,
          skor_terbobot: Math.round(val * bobot * 100) / 100,
        };
        resultMap.set(node.id, res);
        return res;
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // --- IKA.04 Komponen A: Kepuasan Peserta Didik (Jumlah Skor A.1 / Jumlah Responden A.2) ---
    if (node.kode === 'IKA.04.A') {
      const a1 = nodeByKode.get('IKA.04.A.1');
      const a2 = nodeByKode.get('IKA.04.A.2');
      const skorTotal = a1 ? getRawLeafValue(a1) : null;
      const responden = a2 ? getRawLeafValue(a2) : null;
      if (responden && responden > 0 && skorTotal !== null) {
        const rataRata = skorTotal / responden;
        // Jika rata-rata berada pada skala survei 0-4 (standar PPSDMPU), konversi ke persen 0-100
        const realisasiPersen = rataRata <= 4 ? (rataRata / 4) * 100 : rataRata;
        return makeRatioSnap(realisasiPersen, 0, 100, 0.25);
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // --- IKA.04 Komponen C: Kelayakan Sarpras ((C.2.1 + C.2.2) / (C.1.1 + C.1.2) * 100) ---
    if (node.kode === 'IKA.04.C') {
      const c11 = nodeByKode.get('IKA.04.C.1.1');
      const c12 = nodeByKode.get('IKA.04.C.1.2');
      const c21 = nodeByKode.get('IKA.04.C.2.1');
      const c22 = nodeByKode.get('IKA.04.C.2.2');
      const v11 = c11 ? getRawLeafValue(c11) : null;
      const v12 = c12 ? getRawLeafValue(c12) : null;
      const v21 = c21 ? getRawLeafValue(c21) : null;
      const v22 = c22 ? getRawLeafValue(c22) : null;
      const totalSarpras = (v11 ?? 0) + (v12 ?? 0);
      const totalLayak = (v21 ?? 0) + (v22 ?? 0);
      if (totalSarpras > 0 && (v21 !== null || v22 !== null)) {
        return makeRatioSnap((totalLayak / totalSarpras) * 100, 0, 100, 0.25);
      }
      const emptyRes: SnapshotItem = { node_id: node.id, realisasi: null, skor_normalisasi: null, skor_terbobot: null };
      resultMap.set(node.id, emptyRes);
      return emptyRes;
    }

    // Cek jika node ini adalah TURUNAN lintas-IKA (IKA.03.C bergantung pada IKA.01)
    if (node.kode === 'IKA.03.C') {
      const children = childrenMap.get(node.id) || [];
      const childSnaps = children.map((c) => evaluateNode(c.id));
      const validSnaps = childSnaps.filter((cs) => cs.skor_normalisasi !== null);
      const sumWeighted = validSnaps.reduce((acc, cs) => acc + (cs.skor_terbobot || 0), 0);
      const finalNormal = validSnaps.length > 0 ? Math.round(sumWeighted * 100) / 100 : null;
      const bobot = Number(node.bobot) || 0.3;
      const res: SnapshotItem = {
        node_id: node.id,
        realisasi: finalNormal,
        skor_normalisasi: finalNormal,
        skor_terbobot: finalNormal !== null ? Math.round(finalNormal * bobot * 100) / 100 : null,
      };
      resultMap.set(node.id, res);
      return res;
    }

    // Default agregasi rekursif: Nilai parent = jumlah skor terbobot seluruh anak-anaknya
    const children = childrenMap.get(node.id) || [];
    if (children.length === 0) {
      // Leaf yang belum dievaluasi
      const rawVal = getRawLeafValue(node);
      const res: SnapshotItem = {
        node_id: node.id,
        realisasi: rawVal,
        skor_normalisasi: rawVal,
        skor_terbobot: rawVal !== null ? Math.round(rawVal * Number(node.bobot) * 100) / 100 : null,
      };
      resultMap.set(node.id, res);
      return res;
    }

    const childSnaps = children.map((c) => evaluateNode(c.id));
    let sumSkor = 0;
    let hasData = false;

    // Cek apakah anak-anaknya memiliki bobot total > 0
    const totalChildWeight = children.reduce((acc, c) => acc + (Number(c.bobot) || 0), 0);

    if (totalChildWeight > 0) {
      childSnaps.forEach((cs) => {
        if (cs.skor_terbobot !== null) {
          sumSkor += cs.skor_terbobot;
          hasData = true;
        }
      });
    } else {
      // Jika bobot anak = 0 (misalnya prodi atau leaf rata-rata), gunakan rata-rata sederhana
      const validSnaps = childSnaps.filter((cs) => cs.skor_normalisasi !== null);
      if (validSnaps.length > 0) {
        sumSkor = validSnaps.reduce((acc, cs) => acc + (cs.skor_normalisasi || 0), 0) / validSnaps.length;
        hasData = true;
      }
    }

    let finalNormal = hasData ? Math.round(sumSkor * 100) / 100 : null;
    if (finalNormal !== null && node.cap_100 && finalNormal > 100) {
      finalNormal = 100;
    }

    const bobot = Number(node.bobot) || 1.0;
    const skorTerbobot = finalNormal !== null ? Math.round(finalNormal * bobot * 100) / 100 : null;

    const res: SnapshotItem = {
      node_id: node.id,
      realisasi: finalNormal,
      skor_normalisasi: finalNormal,
      skor_terbobot: skorTerbobot,
    };
    resultMap.set(node.id, res);
    return res;
  }

  // Evaluasi seluruh node pohon
  allNodes.forEach((node) => {
    evaluateNode(node.id);
  });

  return Array.from(resultMap.values());
}

// ============================================================================
// AGREGASI DASHBOARD REAL-TIME & DRILL-DOWN RADAR (F12 / Tahap 1 §20.1)
// ============================================================================

export type StatusCapaian = 'TERCAPAI' | 'MENDEKATI' | 'KRITIS';

/**
 * Menentukan status pewarnaan capaian berdasarkan ambang batas AGENTS.md §19.2:
 * - Tercapai: >= 100%
 * - Mendekati: 80% s.d. 99,99%
 * - Kritis: < 80%
 * Catatan: Murni untuk pewarnaan status, tidak mengubah cap-100 IKA.01.
 */
export function tentukanStatusCapaian(skor: number): StatusCapaian {
  if (skor >= 100) return 'TERCAPAI';
  if (skor >= 80) return 'MENDEKATI';
  return 'KRITIS';
}

export interface DashboardLaporanRef {
  id: string;
  upt_id: string;
  status: 'DRAFT' | 'SUBMITTED' | 'APPROVED' | 'REJECTED';
}

export interface DashboardHasilRow {
  laporan_id: string;
  node_id: string;
  realisasi: number | null;
  skor_normalisasi: number | null;
  skor_terbobot: number | null;
}

export interface DashboardKomponenItem {
  nodeId: string;
  kode: string;
  shortLabel: string;
  nama: string;
  bobot: number;
  metodeAgregasi: 'SUM' | 'AVG';
  skor: number;
  skorTerbobot: number;
  jumlahUptMelapor: number;
  hasData: boolean;
  status: StatusCapaian;
  kontribusiUpt?: UptKontribusiItem[];
}

export interface UptKontribusiItem {
  uptId: string;
  uptKode: string;
  uptNama: string;
  nilaiMentah: number | null;
  skorUpt: number;
  kontribusiPersen: number;
  sumbanganPoin: number;
}

export interface DashboardIkaSummary {
  nodeId: string;
  kode: string;
  nama: string;
  bobot: number;
  skor: number;
  skorTerbobot: number;
  jumlahUptMelapor: number;
  hasData: boolean;
  status: StatusCapaian;
  komponen: DashboardKomponenItem[];
  kontribusiUpt?: UptKontribusiItem[];
}

export interface DashboardLaporanIsiRow {
  laporan_id: string;
  node_id: string;
  nilai_angka: number | null;
  predikat_id: string | null;
}

export interface DashboardUptRef {
  id: string;
  kode: string;
  nama: string;
}

/**
 * Mempersingkat kode komponen untuk label sumbu Radar Chart agar rapi dibaca.
 * Contoh: "IKA.01.A" -> "Komp. A", "IKA.05.PPIC" -> "PPIC"
 */
function buatLabelSingkatRadar(kode: string, nama: string): string {
  const parts = kode.split('.');
  const last = parts[parts.length - 1] || kode;
  if (/^[A-Z]$/.test(last)) {
    return `Komp. ${last}`;
  }
  if (last.length <= 14) return last;
  return nama.length > 14 ? `${nama.slice(0, 13)}…` : nama;
}

/**
 * Menghitung ringkasan capaian 6 IKA dan detail komponennya secara real-time
 * dari snapshot hasil_hitung pada periode aktif.
 *
 * - Jika filterUptId === 'ALL': mengagregasi tiap komponen dari seluruh UPT yang
 *   melaporkan komponen tersebut, lalu menjumlahkan skor terbobot ke level IKA
 *   (agar IKA lintas-UPT & Pusat seperti IKA.03, IKA.04, IKA.05 tetap akurat).
 * - Jika filterUptId adalah UUID UPT spesifik: mengambil skor dari laporan UPT itu.
 */
export function hitungRingkasanDashboard(
  allNodes: NodeMetadata[],
  laporanList: DashboardLaporanRef[],
  hasilList: DashboardHasilRow[],
  options: {
    filterUptId?: string;
    onlyApproved?: boolean;
  } = {}
): {
  summary: DashboardIkaSummary[];
  totalLaporanTercakup: number;
  totalApproved: number;
  totalSubmitted: number;
} {
  const { filterUptId = 'ALL', onlyApproved = false } = options;

  // Filter laporan sesuai UPT & status
  const scopedLaporan = laporanList.filter((lap) => {
    const matchUpt = filterUptId === 'ALL' ? true : lap.upt_id === filterUptId;
    if (!matchUpt) return false;
    if (onlyApproved) return lap.status === 'APPROVED';
    return lap.status === 'APPROVED' || lap.status === 'SUBMITTED';
  });

  const allowedLaporanIds = new Set(scopedLaporan.map((l) => l.id));
  const totalApproved = laporanList.filter(
    (l) => (filterUptId === 'ALL' || l.upt_id === filterUptId) && l.status === 'APPROVED'
  ).length;
  const totalSubmitted = laporanList.filter(
    (l) => (filterUptId === 'ALL' || l.upt_id === filterUptId) && l.status === 'SUBMITTED'
  ).length;

  // Indeks hasil_hitung per node_id untuk laporan yang masuk cakupan
  const hasilByNode = new Map<string, DashboardHasilRow[]>();
  hasilList.forEach((row) => {
    if (!allowedLaporanIds.has(row.laporan_id)) return;
    if (row.skor_normalisasi === null || row.skor_normalisasi === undefined) return;
    const arr = hasilByNode.get(row.node_id) || [];
    arr.push(row);
    hasilByNode.set(row.node_id, arr);
  });

  // Ambil 6 node IKA utama berurutan (IKA.01 .. IKA.06)
  const ikaNodes = allNodes
    .filter((n) => n.level === 'IKA')
    .sort((a, b) => a.kode.localeCompare(b.kode));

  const summary: DashboardIkaSummary[] = ikaNodes.map((ika) => {
    // Anak langsung IKA (KOMPONEN untuk IKA.01-04 & 06, atau LEAF unit untuk IKA.05)
    const childNodes = allNodes
      .filter((n) => n.parent_id === ika.id)
      .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0) || a.kode.localeCompare(b.kode));

    const totalChildWeight = childNodes.reduce((acc, c) => acc + (Number(c.bobot) || 0), 0);

    const komponen: DashboardKomponenItem[] = childNodes.map((child) => {
      const rows = hasilByNode.get(child.id) || [];
      const hasData = rows.length > 0;
      const avgSkor = hasData
        ? Math.round(
            (rows.reduce((acc, r) => acc + Number(r.skor_normalisasi || 0), 0) / rows.length) * 100
          ) / 100
        : 0;

      const bobot = Number(child.bobot) || 0;
      const effectiveWeight =
        totalChildWeight > 0 ? bobot : childNodes.length > 0 ? 1 / childNodes.length : 0;
      const skorTerbobot = hasData ? Math.round(avgSkor * effectiveWeight * 100) / 100 : 0;

      return {
        nodeId: child.id,
        kode: child.kode,
        shortLabel: buatLabelSingkatRadar(child.kode, child.nama),
        nama: child.nama,
        bobot: Math.round(effectiveWeight * 10000) / 10000,
        metodeAgregasi: child.metode_agregasi || (child.tipe_input === 'PREDIKAT' ? 'AVG' : 'SUM'),
        skor: avgSkor,
        skorTerbobot,
        jumlahUptMelapor: rows.length,
        hasData,
        status: tentukanStatusCapaian(avgSkor),
      };
    });

    // Hitung skor IKA dari komponen yang memiliki data
    const activeKomponen = komponen.filter((k) => k.hasData);
    const uniqueLaporanIdsForIka = new Set<string>();
    childNodes.forEach((c) => {
      (hasilByNode.get(c.id) || []).forEach((r) => uniqueLaporanIdsForIka.add(r.laporan_id));
    });
    (hasilByNode.get(ika.id) || []).forEach((r) => uniqueLaporanIdsForIka.add(r.laporan_id));

    let ikaSkor = 0;
    let ikaHasData = activeKomponen.length > 0;

    if (ikaHasData) {
      if (totalChildWeight > 0) {
        // Agregasi terbobot dari komponen anak (IKA.01, 02, 03, 04, 06)
        ikaSkor =
          Math.round(activeKomponen.reduce((acc, k) => acc + k.skorTerbobot, 0) * 100) / 100;
      } else {
        // Rata-rata sederhana antar unit yang melapor (IKA.05)
        ikaSkor =
          Math.round(
            (activeKomponen.reduce((acc, k) => acc + k.skor, 0) / activeKomponen.length) * 100
          ) / 100;
      }
    } else {
      // Fallback jika hanya node IKA yang ada di hasil_hitung tanpa komponen
      const directRows = hasilByNode.get(ika.id) || [];
      if (directRows.length > 0) {
        ikaHasData = true;
        ikaSkor =
          Math.round(
            (directRows.reduce((acc, r) => acc + Number(r.skor_normalisasi || 0), 0) /
              directRows.length) *
              100
          ) / 100;
      }
    }

    if (ika.cap_100 && ikaSkor > 100) {
      ikaSkor = 100;
    }

    const ikaBobot = Number(ika.bobot) || 1;
    const ikaSkorTerbobot = ikaHasData ? Math.round(ikaSkor * ikaBobot * 100) / 100 : 0;

    return {
      nodeId: ika.id,
      kode: ika.kode,
      nama: ika.nama,
      bobot: ikaBobot,
      skor: ikaSkor,
      skorTerbobot: ikaSkorTerbobot,
      jumlahUptMelapor: uniqueLaporanIdsForIka.size,
      hasData: ikaHasData,
      status: tentukanStatusCapaian(ikaSkor),
      komponen,
    };
  });

  return {
    summary,
    totalLaporanTercakup: scopedLaporan.length,
    totalApproved,
    totalSubmitted,
  };
}

// ============================================================================
// HELPER UX INPUT PELAPORAN: CEK TARGET & MASA BERLAKU AKREDITASI (§20.2)
// ============================================================================

export interface HasilCekTarget {
  dibawahTarget: boolean;
  targetNilai: number | null;
  selisih: number | null;
}

/**
 * Mengecek apakah nilai realisasi numerik pada suatu leaf node berada di bawah target.
 * Digunakan untuk menyorot kolom Analisis / Keterangan Penyebab di form input (§20.2).
 * Mendukung batas max statis (max_nilai) maupun dinamis (max_ref_node_id * max_persen).
 */
export function cekDibawahTarget(
  node: Pick<NodeMetadata, 'tipe_input' | 'max_nilai' | 'max_ref_node_id' | 'max_persen'>,
  nilaiAngka: number | null | undefined,
  nilaiPerNode?: Record<string, { nilai_angka: number | null }>
): HasilCekTarget {
  if (node.tipe_input !== 'ANGKA' || nilaiAngka === null || nilaiAngka === undefined) {
    return { dibawahTarget: false, targetNilai: null, selisih: null };
  }

  let targetNilai: number | null = null;

  if (node.max_ref_node_id && node.max_persen && nilaiPerNode) {
    const refVal = nilaiPerNode[node.max_ref_node_id]?.nilai_angka;
    if (refVal !== null && refVal !== undefined && refVal > 0) {
      targetNilai = hitungBatasMaxDinamis(refVal, Number(node.max_persen));
    }
  } else if (node.max_nilai !== null && node.max_nilai !== undefined && Number(node.max_nilai) > 0) {
    targetNilai = Number(node.max_nilai);
  }

  if (targetNilai === null || targetNilai <= 0) {
    return { dibawahTarget: false, targetNilai: null, selisih: null };
  }

  const selisih = Math.round((nilaiAngka - targetNilai) * 100) / 100;
  return {
    dibawahTarget: nilaiAngka < targetNilai,
    targetNilai,
    selisih,
  };
}

export type StatusMasaBerlaku = 'AKTIF' | 'SEGERA_BERAKHIR' | 'KADALUARSA';

/**
 * Mengevaluasi status masa berlaku akreditasi/sertifikasi berdasarkan tanggal berlaku_sampai.
 * - KADALUARSA: hari tersisa < 0
 * - SEGERA_BERAKHIR: hari tersisa <= 180 hari (6 bulan)
 * - AKTIF: hari tersisa > 180 hari
 */
export function evaluasiMasaBerlaku(
  berlakuSampai: string | null | undefined,
  referensiTanggal: Date = new Date()
): { status: StatusMasaBerlaku; sisaHari: number } | null {
  if (!berlakuSampai) return null;
  const expiry = new Date(`${berlakuSampai}T23:59:59`);
  if (isNaN(expiry.getTime())) return null;

  const refStart = new Date(
    referensiTanggal.getFullYear(),
    referensiTanggal.getMonth(),
    referensiTanggal.getDate()
  );
  const diffMs = expiry.getTime() - refStart.getTime();
  const sisaHari = Math.floor(diffMs / (1000 * 60 * 60 * 24));

  if (sisaHari < 0) {
    return { status: 'KADALUARSA', sisaHari };
  }
  if (sisaHari <= 180) {
    return { status: 'SEGERA_BERAKHIR', sisaHari };
  }
  return { status: 'AKTIF', sisaHari };
}

/**
 * Menghasilkan label bobot yang informatif untuk ditampilkan pada setiap baris
 * indikator saat review/penolakan maupun pengisian form (§20.3).
 * - Jika node memiliki bobot > 0, tampilkan bobot langsung (mis. "Bobot 20%").
 * - Jika leaf node merupakan pembantu (bobot = 0, mis. A_LULUS / prodi), telusuri
 *   parent KOMPONEN atau SUB terdekat agar pengguna tetap melihat bobot dampaknya.
 */
export function hitungLabelBobotNode(
  nodeId: string,
  nodeMap: Map<string, Pick<NodeMetadata, 'id' | 'parent_id' | 'kode' | 'level' | 'bobot'>>
): string {
  const node = nodeMap.get(nodeId);
  if (!node) return 'Bobot -';

  const ownBobot = Number(node.bobot) || 0;
  if (ownBobot > 0) {
    const pct = Math.round(ownBobot * 1000) / 10;
    return `Bobot ${pct}%`;
  }

  // Telusuri ke atas hingga menemukan SUB/KOMPONEN dengan bobot > 0
  let cur = node.parent_id ? nodeMap.get(node.parent_id) : undefined;
  while (cur) {
    const parentBobot = Number(cur.bobot) || 0;
    if ((cur.level === 'SUB' || cur.level === 'KOMPONEN') && parentBobot > 0) {
      const pct = Math.round(parentBobot * 1000) / 10;
      return `${cur.kode} (Bobot ${pct}%)`;
    }
    if (cur.level === 'IKA') {
      return `Rata-rata ${cur.kode}`;
    }
    cur = cur.parent_id ? nodeMap.get(cur.parent_id) : undefined;
  }

  return 'Bobot 0%';
}

// ============================================================================
// AGREGASI NASIONAL POOLED (SUM/AVG DI HEADING KOMPONEN) & KONTRIBUSI UPT (§20.4)
// ============================================================================

/**
 * Menentukan apakah sebuah node menggunakan metode agregasi AVG atau SUM.
 * Default mengikuti kolom metode_agregasi; jika belum diisi (sebelum migration 0015),
 * otomatis mendeteksi node PREDIKAT, IKA.01.D, IKA.02.A/B, IKA.05, dan IKA.06 sebagai AVG.
 */
export function resolveMetodeAgregasi(node: Pick<NodeMetadata, 'kode' | 'level' | 'tipe_input' | 'metode_agregasi'>): 'SUM' | 'AVG' {
  if (node.metode_agregasi === 'SUM' || node.metode_agregasi === 'AVG') {
    return node.metode_agregasi;
  }
  if (
    node.tipe_input === 'PREDIKAT' ||
    ['D', 'D.1', 'D.2', 'D.3'].includes(node.kode) ||
    (node.kode === 'B' && node.level === 'KOMPONEN') ||
    node.kode.startsWith('IKA.02.A') ||
    node.kode.startsWith('IKA.02.B') ||
    node.kode.startsWith('IKA.05') ||
    node.kode.startsWith('IKA.06')
  ) {
    return 'AVG';
  }
  return 'SUM';
}

/**
 * Menghitung agregasi nasional secara pooled (gabungkan data mentah seluruh UPT
 * terlebih dahulu berdasarkan metode_agregasi SUM/AVG, baru dinormalisasi dan
 * dibobotkan di heading komponen), sekaligus menghitung % kontribusi tiap UPT
 * terhadap setiap komponen dan IKA (§20.4).
 *
 * Jika filterUptId spesifik (bukan 'ALL') atau tidak ada data mentah laporan_isi,
 * otomatis mendelegasikan ke hitungRingkasanDashboard per UPT.
 */
export function hitungAgregasiNasional(
  allNodes: NodeMetadata[],
  uptList: DashboardUptRef[],
  laporanList: DashboardLaporanRef[],
  laporanIsiList: DashboardLaporanIsiRow[],
  hasilList: DashboardHasilRow[],
  predikatMap: Record<string, number>,
  options: {
    filterUptId?: string;
    onlyApproved?: boolean;
  } = {}
): {
  summary: DashboardIkaSummary[];
  totalLaporanTercakup: number;
  totalApproved: number;
  totalSubmitted: number;
  isPooledNational: boolean;
} {
  const { filterUptId = 'ALL', onlyApproved = false } = options;

  // Untuk filter 1 UPT spesifik, gunakan snapshot per-UPT langsung
  if (filterUptId !== 'ALL') {
    const perUpt = hitungRingkasanDashboard(allNodes, laporanList, hasilList, {
      filterUptId,
      onlyApproved,
    });
    return { ...perUpt, isPooledNational: false };
  }

  // Filter laporan yang masuk cakupan agregasi nasional
  const scopedLaporan = laporanList.filter((lap) =>
    onlyApproved ? lap.status === 'APPROVED' : lap.status === 'APPROVED' || lap.status === 'SUBMITTED'
  );
  const totalApproved = laporanList.filter((l) => l.status === 'APPROVED').length;
  const totalSubmitted = laporanList.filter((l) => l.status === 'SUBMITTED').length;

  const allowedLaporanIds = new Set(scopedLaporan.map((l) => l.id));
  const scopedIsi = laporanIsiList.filter((row) => allowedLaporanIds.has(row.laporan_id));

  // Jika tidak ada data mentah laporan_isi, fallback ke hasil_hitung
  if (scopedIsi.length === 0) {
    const fallback = hitungRingkasanDashboard(allNodes, laporanList, hasilList, {
      filterUptId: 'ALL',
      onlyApproved,
    });
    return { ...fallback, isPooledNational: false };
  }

  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const uptMap = new Map(uptList.map((u) => [u.id, u]));
  const lapToUpt = new Map(scopedLaporan.map((l) => [l.id, l.upt_id]));

  // Petakan anak-anak tiap parent untuk penelusuran subtree per komponen
  const childrenMap = new Map<string, NodeMetadata[]>();
  allNodes.forEach((n) => {
    if (n.parent_id) {
      const arr = childrenMap.get(n.parent_id) || [];
      arr.push(n);
      childrenMap.set(n.parent_id, arr);
    }
  });

  function getDescendantIds(rootId: string): Set<string> {
    const ids = new Set<string>([rootId]);
    const stack = [rootId];
    while (stack.length > 0) {
      const cur = stack.pop()!;
      const kids = childrenMap.get(cur) || [];
      kids.forEach((k) => {
        ids.add(k.id);
        stack.push(k.id);
      });
    }
    return ids;
  }

  // 1. Gabungkan data mentah seluruh UPT per node_id menggunakan SUM atau AVG
  const rawByNode = new Map<string, { uptId: string; val: number }[]>();
  scopedIsi.forEach((row) => {
    const node = nodeMap.get(row.node_id);
    if (!node) return;

    let numericVal: number | null = null;
    if (node.tipe_input === 'PREDIKAT' && row.predikat_id) {
      numericVal = predikatMap[row.predikat_id] ?? null;
    } else if (row.nilai_angka !== null && row.nilai_angka !== undefined) {
      numericVal = Number(row.nilai_angka);
    }

    if (numericVal === null) return;
    const uptId = lapToUpt.get(row.laporan_id);
    if (!uptId) return;

    const list = rawByNode.get(row.node_id) || [];
    list.push({ uptId, val: numericVal });
    rawByNode.set(row.node_id, list);
  });

  // Buat inputMap gabungan nasional untuk hitungSnapshotLaporan
  // Untuk PREDIKAT yang sudah dikonversi ke skor numerik rata-rata, simpan ke nilai_angka
  // dan buat salinan node dengan tipe_input = 'ANGKA' agar hitungSnapshotLaporan membacanya langsung.
  const pooledNodes: NodeMetadata[] = allNodes.map((n) =>
    n.tipe_input === 'PREDIKAT' ? { ...n, tipe_input: 'ANGKA' as const, max_nilai: n.max_nilai ?? 4, min_nilai: n.min_nilai ?? 0 } : n
  );

  const pooledInputMap: Record<string, InputItemData> = {};
  rawByNode.forEach((entries, nodeId) => {
    const node = nodeMap.get(nodeId);
    if (!node || entries.length === 0) return;

    const metode = resolveMetodeAgregasi(node);
    const aggregatedVal =
      metode === 'AVG'
        ? Math.round((entries.reduce((acc, e) => acc + e.val, 0) / entries.length) * 10000) / 10000
        : Math.round(entries.reduce((acc, e) => acc + e.val, 0) * 10000) / 10000;

    pooledInputMap[nodeId] = {
      nilai_angka: aggregatedVal,
      predikat_id: null,
    };
  });

  // 2. Jalankan mesin kalkulasi pohon pada data gabungan nasional (SUM/AVG dulu, baru bobot di heading komponen!)
  const pooledSnaps = hitungSnapshotLaporan(pooledNodes, pooledInputMap, predikatMap);
  const pooledSnapMap = new Map(pooledSnaps.map((s) => [s.node_id, s]));

  // Indeks hasil_hitung lokal per (uptId, nodeId) untuk membaca skor lokal tiap UPT
  const localSkorMap = new Map<string, number>();
  hasilList.forEach((h) => {
    if (!allowedLaporanIds.has(h.laporan_id)) return;
    const uptId = lapToUpt.get(h.laporan_id);
    if (!uptId || h.skor_normalisasi === null) return;
    localSkorMap.set(`${uptId}:${h.node_id}`, Number(h.skor_normalisasi));
  });

  // 3. Susun DashboardIkaSummary + Kontribusi per UPT untuk tiap IKA & Heading Komponen
  const ikaNodes = allNodes
    .filter((n) => n.level === 'IKA')
    .sort((a, b) => a.kode.localeCompare(b.kode));

  const summary: DashboardIkaSummary[] = ikaNodes.map((ika) => {
    const childNodes = (childrenMap.get(ika.id) || []).sort(
      (a, b) => (a.urutan ?? 0) - (b.urutan ?? 0) || a.kode.localeCompare(b.kode)
    );
    const totalChildWeight = childNodes.reduce((acc, c) => acc + (Number(c.bobot) || 0), 0);

    const ikaReportingUpts = new Set<string>();
    const ikaUptPointAccumulator = new Map<string, { poin: number; rawSum: number; skorList: number[] }>();

    const komponen: DashboardKomponenItem[] = childNodes.map((child) => {
      const descendants = getDescendantIds(child.id);
      const metodeKomp = resolveMetodeAgregasi(child);

      // Kumpulkan UPT yang menginput data di subtree komponen ini
      const uptRawTotals = new Map<string, number>();
      descendants.forEach((descId) => {
        const entries = rawByNode.get(descId) || [];
        entries.forEach(({ uptId, val }) => {
          ikaReportingUpts.add(uptId);
          uptRawTotals.set(uptId, (uptRawTotals.get(uptId) || 0) + val);
        });
      });

      const pooledSnap = pooledSnapMap.get(child.id);
      // Untuk node TURUNAN lintas-IKA (seperti IKA.03.C), hasData mengikuti pooledSnap meskipun
      // tidak ada input leaf langsung di bawah IKA.03.C (karena otomatis diturunkan dari IKA.01).
      const isCrossIkaTurunan = child.kode === 'IKA.03.C';
      const hasData =
        (uptRawTotals.size > 0 || isCrossIkaTurunan) &&
        pooledSnap !== undefined &&
        pooledSnap.skor_normalisasi !== null;

      const skor = hasData ? Number(pooledSnap!.skor_normalisasi) : 0;
      const bobot = Number(child.bobot) || 0;
      const effectiveWeight =
        totalChildWeight > 0 ? bobot : childNodes.length > 0 ? 1 / childNodes.length : 0;
      const skorTerbobot = hasData ? Math.round(skor * effectiveWeight * 100) / 100 : 0;

      // Hitung kontribusi per UPT pada heading komponen ini
      const reportingUptIds = Array.from(uptRawTotals.keys());
      let kontribusiUpt: UptKontribusiItem[] = [];

      if (reportingUptIds.length > 0) {
        // Basis proporsi: untuk SUM pakai total nilai mentah; untuk AVG pakai skor lokal UPT (atau nilai mentah)
        const rawWeights = reportingUptIds.map((uptId) => {
          const localSkor = localSkorMap.get(`${uptId}:${child.id}`);
          const rawTotal = uptRawTotals.get(uptId) || 0;
          const basis =
            metodeKomp === 'SUM'
              ? Math.max(0, rawTotal)
              : Math.max(0, localSkor !== undefined ? localSkor : rawTotal);
          return {
            uptId,
            rawTotal: Math.round(rawTotal * 100) / 100,
            localSkor: localSkor !== undefined ? localSkor : Math.round(rawTotal * 100) / 100,
            basis,
          };
        });

        const totalBasis = rawWeights.reduce((acc, w) => acc + w.basis, 0);

        kontribusiUpt = rawWeights
          .map((w) => {
            const uptInfo = uptMap.get(w.uptId);
            const share =
              totalBasis > 0 ? w.basis / totalBasis : 1 / rawWeights.length;
            const kontribusiPersen = Math.round(share * 1000) / 10;
            const sumbanganPoin = Math.round(skorTerbobot * share * 100) / 100;

            // Akumulasikan kontribusi UPT ke level IKA induk
            const prevAcc = ikaUptPointAccumulator.get(w.uptId) || {
              poin: 0,
              rawSum: 0,
              skorList: [],
            };
            prevAcc.poin += sumbanganPoin;
            prevAcc.rawSum += w.rawTotal;
            prevAcc.skorList.push(w.localSkor);
            ikaUptPointAccumulator.set(w.uptId, prevAcc);

            return {
              uptId: w.uptId,
              uptKode: uptInfo?.kode || w.uptId.slice(0, 6),
              uptNama: uptInfo?.nama || 'UPT',
              nilaiMentah: w.rawTotal,
              skorUpt: w.localSkor,
              kontribusiPersen,
              sumbanganPoin,
            };
          })
          .sort((a, b) => b.kontribusiPersen - a.kontribusiPersen);
      }

      return {
        nodeId: child.id,
        kode: child.kode,
        shortLabel: buatLabelSingkatRadar(child.kode, child.nama),
        nama: child.nama,
        bobot: Math.round(effectiveWeight * 10000) / 10000,
        metodeAgregasi: metodeKomp,
        skor,
        skorTerbobot,
        jumlahUptMelapor: reportingUptIds.length,
        hasData,
        status: tentukanStatusCapaian(skor),
        kontribusiUpt,
      };
    });

    // Hitung skor total IKA dari komponen yang memiliki data
    const activeKomponen = komponen.filter((k) => k.hasData);
    const ikaHasData = activeKomponen.length > 0;
    let ikaSkor = 0;

    if (ikaHasData) {
      if (totalChildWeight > 0) {
        ikaSkor =
          Math.round(activeKomponen.reduce((acc, k) => acc + k.skorTerbobot, 0) * 100) / 100;
      } else {
        ikaSkor =
          Math.round(
            (activeKomponen.reduce((acc, k) => acc + k.skor, 0) / activeKomponen.length) * 100
          ) / 100;
      }
    }

    if (ika.cap_100 && ikaSkor > 100) {
      ikaSkor = 100;
    }

    // Ringkas kontribusi per UPT di level IKA
    const totalIkaPoin = Array.from(ikaUptPointAccumulator.values()).reduce(
      (acc, v) => acc + v.poin,
      0
    );
    const ikaKontribusiUpt: UptKontribusiItem[] = Array.from(
      ikaUptPointAccumulator.entries()
    )
      .map(([uptId, acc]) => {
        const uptInfo = uptMap.get(uptId);
        const share =
          totalIkaPoin > 0
            ? acc.poin / totalIkaPoin
            : ikaUptPointAccumulator.size > 0
            ? 1 / ikaUptPointAccumulator.size
            : 0;
        const avgSkorUpt =
          acc.skorList.length > 0
            ? Math.round(
                (acc.skorList.reduce((s, v) => s + v, 0) / acc.skorList.length) * 100
              ) / 100
            : 0;

        return {
          uptId,
          uptKode: uptInfo?.kode || uptId.slice(0, 6),
          uptNama: uptInfo?.nama || 'UPT',
          nilaiMentah: Math.round(acc.rawSum * 100) / 100,
          skorUpt: avgSkorUpt,
          kontribusiPersen: Math.round(share * 1000) / 10,
          sumbanganPoin: Math.round(acc.poin * 100) / 100,
        };
      })
      .sort((a, b) => b.kontribusiPersen - a.kontribusiPersen);

    const ikaBobot = Number(ika.bobot) || 1;
    return {
      nodeId: ika.id,
      kode: ika.kode,
      nama: ika.nama,
      bobot: ikaBobot,
      skor: ikaSkor,
      skorTerbobot: ikaHasData ? Math.round(ikaSkor * ikaBobot * 100) / 100 : 0,
      jumlahUptMelapor: ikaReportingUpts.size,
      hasData: ikaHasData,
      status: tentukanStatusCapaian(ikaSkor),
      komponen,
      kontribusiUpt: ikaKontribusiUpt,
    };
  });

  return {
    summary,
    totalLaporanTercakup: scopedLaporan.length,
    totalApproved,
    totalSubmitted,
    isPooledNational: true,
  };
}







