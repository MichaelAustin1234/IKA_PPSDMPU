'use server';

import { createClient, createAdminClient } from '@/lib/supabase/server';
import { hitungSnapshotLaporan, NodeMetadata } from '@/lib/ika/calculations';
import { revalidatePath } from 'next/cache';
import { recordAuditLog } from '@/lib/audit';

export interface InputValueItem {
  nilai_angka: number | null;
  predikat_id: string | null;
  keterangan?: string | null;
  berlaku_sampai?: string | null;
}

export interface SubmitLaporanPayload {
  laporanId?: string;
  uptId: string;
  periodeId: string;
  values: Record<string, InputValueItem>;
}

/**
 * Mengekstrak pesan error yang informatif baik dari Error JS standar maupun
 * objek PostgrestError Supabase ({ message, details, hint, code }).
 */
function extractErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = String((err as { message: unknown }).message || '').trim();
    if (msg) return msg;
  }
  return fallback;
}

export async function submitLaporanAction(payload: SubmitLaporanPayload) {
  try {
    const supabase = await createClient();
    const adminClient = createAdminClient();

    // 1. Verifikasi user yang sedang login
    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: 'Sesi login telah berakhir. Silakan login kembali.' };
    }

    // Ambil profil user
    const { data: profile } = await supabase
      .from('profiles')
      .select('nama, role, upt_id, upt:upt_id(kode, nama)')
      .eq('id', user.id)
      .single();

    if (!profile) {
      return { success: false, error: 'Profil pengguna tidak ditemukan.' };
    }

    if (profile.role === 'PIMPINAN') {
      return { success: false, error: 'Role Pimpinan bersifat read-only dan tidak dapat mengirim laporan.' };
    }

    if (profile.role === 'SUPER_ADMIN') {
      return { success: false, error: 'Role Super Admin bertugas mengelola sistem dan tidak berwenang mengirim laporan kinerja.' };
    }

    // Jika Admin UPT, pastikan hanya submit untuk UPT miliknya sendiri
    if (profile.role === 'ADMIN_UPT' && profile.upt_id !== payload.uptId) {
      return { success: false, error: 'Anda hanya memiliki hak akses untuk UPT Anda sendiri.' };
    }

    // 2. Pastikan record laporan sudah ada (jika baru, buat dulu sebagai DRAFT agar atomik;
    //    status baru diubah menjadi SUBMITTED setelah laporan_isi & hasil_hitung sukses tersimpan)
    let laporanId = payload.laporanId;
    if (!laporanId) {
      const { data: newLap, error: errLap } = await supabase
        .from('laporan')
        .insert({
          upt_id: payload.uptId,
          periode_id: payload.periodeId,
          status: 'DRAFT',
          submitted_at: null,
        })
        .select('id')
        .single();

      if (errLap) throw errLap;
      laporanId = newLap.id;
    }

    // 3. Simpan isi leaf node ke laporan_isi (termasuk keterangan analisis & masa berlaku akreditasi)
    // Saat disubmit ulang, status_review dan catatan_review direset ke 'OK' agar siap direview kembali
    const validEntries = Object.entries(payload.values).filter(
      ([, v]) => v.nilai_angka !== null || (v.predikat_id !== null && v.predikat_id !== '')
    );

    if (validEntries.length > 0) {
      const rowsFull = validEntries.map(([nodeId, v]) => ({
        laporan_id: laporanId,
        node_id: nodeId,
        nilai_angka: v.nilai_angka,
        predikat_id: v.predikat_id || null,
        keterangan: v.keterangan?.trim() || null,
        berlaku_sampai: v.berlaku_sampai || null,
        status_review: 'OK',
        catatan_review: null,
        sumber: 'MANUAL',
      }));

      const { error: errIsi } = await supabase
        .from('laporan_isi')
        .upsert(rowsFull, { onConflict: 'laporan_id,node_id' });

      if (errIsi) {
        // Fallback aman jika migration 0013 (kolom berlaku_sampai) belum dijalankan di Supabase
        const errMsg = extractErrorMessage(errIsi, '');
        if (errMsg.includes('berlaku_sampai')) {
          const rowsWithoutExpiry = validEntries.map(([nodeId, v]) => ({
            laporan_id: laporanId,
            node_id: nodeId,
            nilai_angka: v.nilai_angka,
            predikat_id: v.predikat_id || null,
            keterangan: v.keterangan?.trim() || null,
            status_review: 'OK',
            catatan_review: null,
            sumber: 'MANUAL',
          }));
          const { error: retryErr } = await supabase
            .from('laporan_isi')
            .upsert(rowsWithoutExpiry, { onConflict: 'laporan_id,node_id' });
          if (retryErr) throw retryErr;
        } else {
          throw errIsi;
        }
      }
    }

    // 4. Hitung snapshot pohon secara bottom-up untuk hasil_hitung
    // Menggunakan adminClient agar memiliki akses menyeluruh untuk membaca master node & predikat
    const [{ data: allNodes }, { data: predikats }] = await Promise.all([
      adminClient.from('indikator_node').select('*'),
      adminClient.from('predikat_konversi').select('*'),
    ]);

    const predikatMap: Record<string, number> = {};
    (predikats || []).forEach((p) => {
      predikatMap[p.id] = Number(p.skor);
    });

    const snapshotItems = hitungSnapshotLaporan(
      (allNodes as NodeMetadata[]) || [],
      payload.values,
      predikatMap
    );

    // 5. Tulis snapshot ke tabel hasil_hitung via adminClient (menjamin konsistensi snapshot sistem)
    const snapshotRows = snapshotItems
      .filter((s) => s.skor_normalisasi !== null || s.realisasi !== null)
      .map((s) => ({
        laporan_id: laporanId,
        node_id: s.node_id,
        realisasi: s.realisasi,
        skor_normalisasi: s.skor_normalisasi,
        skor_terbobot: s.skor_terbobot,
        dihitung_pada: new Date().toISOString(),
      }));

    if (snapshotRows.length > 0) {
      const { error: errHasil } = await adminClient
        .from('hasil_hitung')
        .upsert(snapshotRows, { onConflict: 'laporan_id,node_id' });

      if (errHasil) throw errHasil;
    }

    // 6. Setelah laporan_isi & hasil_hitung sukses tersimpan, barulah kunci status menjadi SUBMITTED
    const { error: errSubmitStatus } = await supabase
      .from('laporan')
      .update({
        status: 'SUBMITTED',
        submitted_at: new Date().toISOString(),
        catatan: null,
      })
      .eq('id', laporanId);

    if (errSubmitStatus) throw errSubmitStatus;

    // 7. Catat ke Audit Log
    const uptRaw = profile.upt as unknown;
    const uptObj = Array.isArray(uptRaw) ? uptRaw[0] : uptRaw;
    const uptKode = uptObj && typeof uptObj === 'object' && 'kode' in uptObj ? String((uptObj as { kode: unknown }).kode) : '';
    const uptInfo = uptKode ? `UPT ${uptKode}` : 'Pusat PPSDMPU';
    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: profile.role,
      action: 'SUBMIT_LAPORAN',
      targetType: 'LAPORAN',
      targetId: laporanId,
      keterangan: `${profile.nama} (${uptInfo}) mengirimkan laporan capaian kinerja triwulan`,
      detail: {
        laporanId,
        uptId: payload.uptId,
        periodeId: payload.periodeId,
        calculatedCount: snapshotRows.length,
      },
    });

    revalidatePath('/input', 'layout');
    revalidatePath('/laporan');
    revalidatePath('/dashboard');
    revalidatePath('/audit-log');

    return {
      success: true,
      laporanId,
      calculatedCount: snapshotRows.length,
    };
  } catch (err: unknown) {
    console.error('submitLaporanAction error:', err);
    const message = extractErrorMessage(err, 'Terjadi kesalahan sistem saat submit laporan.');
    return { success: false, error: message };
  }
}

export interface RejectedItemNote {
  isiId: string;
  nodeId: string;
  kode?: string;
  catatan: string;
}

/**
 * Memproses verifikasi laporan (Setujui atau Tolak dengan catatan revisi global & per indikator §20.3)
 * Mencatat hasil verifikasi ke Audit Trail secara transparan.
 */
export async function reviewLaporanAction(
  laporanId: string,
  status: 'APPROVED' | 'REJECTED',
  catatan?: string,
  rejectedItems?: RejectedItemNote[]
) {
  try {
    const supabase = await createClient();
    const adminClient = createAdminClient();

    const {
      data: { user },
      error: userErr,
    } = await supabase.auth.getUser();

    if (userErr || !user) {
      return { success: false, error: 'Sesi login telah berakhir.' };
    }

    const { data: profile } = await supabase
      .from('profiles')
      .select('nama, role')
      .eq('id', user.id)
      .single();

    if (!profile || (profile.role !== 'ADMIN_PUSAT' && profile.role !== 'SUPER_ADMIN')) {
      return { success: false, error: 'Hanya Admin Pusat dan Super Admin yang berwenang memverifikasi laporan.' };
    }

    const validRejectedItems = (rejectedItems || []).filter((item) => item.isiId);

    // Susun ringkasan catatan global pada header laporan
    let globalCatatan: string | null = null;
    if (status === 'REJECTED') {
      const trimmed = catatan?.trim() || '';
      if (trimmed) {
        globalCatatan = trimmed;
      } else if (validRejectedItems.length > 0) {
        const kodeList = validRejectedItems
          .map((i) => i.kode || i.nodeId)
          .slice(0, 5)
          .join(', ');
        const suffix = validRejectedItems.length > 5 ? ', dll.' : '';
        globalCatatan = `Perlu perbaikan pada ${validRejectedItems.length} indikator (${kodeList}${suffix}).`;
      } else {
        globalCatatan = 'Perlu perbaikan data.';
      }
    }

    const { data: lap, error: lapErr } = await adminClient
      .from('laporan')
      .update({
        status,
        reviewed_by: user.id,
        catatan: globalCatatan,
      })
      .eq('id', laporanId)
      .select('*, upt:upt_id(*), periode:periode_id(*)')
      .single();

    if (lapErr) throw lapErr;

    // Reset status_review seluruh item laporan ini ke 'OK' terlebih dahulu
    const { error: resetErr } = await adminClient
      .from('laporan_isi')
      .update({
        status_review: 'OK',
        catatan_review: null,
      })
      .eq('laporan_id', laporanId);

    if (resetErr) throw resetErr;

    // Jika REJECTED dengan indikator spesifik, tandai setiap baris yang ditolak beserta catatannya
    if (status === 'REJECTED' && validRejectedItems.length > 0) {
      await Promise.all(
        validRejectedItems.map((item) =>
          adminClient
            .from('laporan_isi')
            .update({
              status_review: 'REJECTED',
              catatan_review: item.catatan.trim() || globalCatatan || 'Perlu perbaikan data.',
            })
            .eq('id', item.isiId)
            .eq('laporan_id', laporanId)
        )
      );
    }

    const uptKode = lap?.upt?.kode || 'UPT';
    const periodeDesc = lap?.periode ? `Tahun ${lap.periode.tahun} TW ${lap.periode.triwulan}` : '';

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: profile.role,
      action: status === 'APPROVED' ? 'APPROVE_LAPORAN' : 'REJECT_LAPORAN',
      targetType: 'LAPORAN',
      targetId: laporanId,
      keterangan:
        status === 'APPROVED'
          ? `${profile.nama} menyetujui laporan ${uptKode} (${periodeDesc})`
          : `${profile.nama} menolak laporan ${uptKode} (${periodeDesc}). Catatan: ${globalCatatan}`,
      detail: {
        laporanId,
        status,
        catatan: globalCatatan,
        rejectedItemsCount: validRejectedItems.length,
        rejectedItems: validRejectedItems.map((i) => ({
          kode: i.kode,
          catatan: i.catatan.trim(),
        })),
        uptKode,
      },
    });

    revalidatePath('/laporan');
    revalidatePath('/input', 'layout');
    revalidatePath('/audit-log');
    revalidatePath('/dashboard');
    return { success: true };
  } catch (err: unknown) {
    console.error('reviewLaporanAction error:', err);
    const message = extractErrorMessage(
      err,
      'Terjadi kesalahan sistem saat memproses verifikasi laporan.'
    );
    return { success: false, error: message };
  }
}

/**
 * Mengambil daftar periode untuk dropdown halaman login (publik/server action)
 * Menggunakan adminClient agar dapat dibaca sebelum pengguna login.
 */
export async function getDaftarPeriodeAction() {
  try {
    const adminClient = createAdminClient();
    const { data: periodes, error } = await adminClient
      .from('periode')
      .select('id, tahun, triwulan, status')
      .order('tahun', { ascending: false })
      .order('triwulan', { ascending: false });

    if (error) throw error;
    return { success: true, data: periodes || [] };
  } catch (err) {
    console.error('Gagal mengambil daftar periode:', err);
    return { success: false, data: [] };
  }
}

