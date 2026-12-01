'use server';

import { createClient, createAdminClient } from '@/lib/supabase/server';
import { revalidatePath } from 'next/cache';
import { recordAuditLog } from '@/lib/audit';
import { validasiTotalBobot } from '@/lib/ika/calculations';
import type { UserRole, MetodeAgregasi, SkemaAkreditasi } from '@/lib/types';

async function verifySuperAdmin() {
  const supabase = await createClient();
  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    throw new Error('Tidak terautentikasi');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('nama, role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'SUPER_ADMIN') {
    throw new Error('Akses ditolak: Hanya Super Admin yang diizinkan');
  }

  return { user, profile };
}

export interface CreateUserPayload {
  nama: string;
  email: string;
  password: string;
  role: UserRole;
  uptId?: string | null;
}

export interface UpdateUserPayload {
  userId: string;
  nama: string;
  email: string;
  role: UserRole;
  uptId?: string | null;
}

export async function createUserAction(payload: CreateUserPayload) {
  try {
    const { user, profile } = await verifySuperAdmin();

    if (!payload.email || !payload.nama || !payload.password) {
      return { success: false, error: 'Semua kolom wajib diisi.' };
    }

    if (payload.password.length < 6) {
      return { success: false, error: 'Kata sandi minimal 6 karakter.' };
    }

    const adminClient = createAdminClient();

    // 1. Buat user di Supabase Auth
    const { data: newUserRes, error: authErr } = await adminClient.auth.admin.createUser({
      email: payload.email.trim(),
      password: payload.password,
      email_confirm: true,
      user_metadata: { nama: payload.nama.trim() },
    });

    if (authErr) {
      return { success: false, error: authErr.message };
    }

    const newUserId = newUserRes.user.id;

    // 2. Simpan profil ke tabel profiles
    const { error: profileErr } = await adminClient.from('profiles').upsert({
      id: newUserId,
      nama: payload.nama.trim(),
      role: payload.role,
      upt_id: payload.role === 'ADMIN_UPT' ? (payload.uptId || null) : null,
    });

    if (profileErr) {
      await adminClient.auth.admin.deleteUser(newUserId);
      return { success: false, error: profileErr.message };
    }

    // 3. Catat audit log
    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'CREATE_USER',
      targetType: 'USER',
      targetId: newUserId,
      keterangan: `Super Admin membuat akun pengguna baru ${payload.email} (${payload.role})`,
      detail: { email: payload.email, role: payload.role, uptId: payload.uptId },
    });

    revalidatePath('/users');
    revalidatePath('/audit-log');
    return { success: true, userId: newUserId };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

export async function updateUserAction(payload: UpdateUserPayload) {
  try {
    const { user, profile } = await verifySuperAdmin();

    if (!payload.email || !payload.nama) {
      return { success: false, error: 'Nama dan Email wajib diisi.' };
    }

    const adminClient = createAdminClient();

    // 1. Update email di Supabase Auth jika berubah
    const { data: existingUser } = await adminClient.auth.admin.getUserById(payload.userId);
    if (existingUser?.user?.email !== payload.email.trim()) {
      const { error: authErr } = await adminClient.auth.admin.updateUserById(payload.userId, {
        email: payload.email.trim(),
        email_confirm: true,
      });
      if (authErr) {
        return { success: false, error: authErr.message };
      }
    }

    // 2. Update profiles
    const { error: profErr } = await adminClient
      .from('profiles')
      .update({
        nama: payload.nama.trim(),
        role: payload.role,
        upt_id: payload.role === 'ADMIN_UPT' ? (payload.uptId || null) : null,
      })
      .eq('id', payload.userId);

    if (profErr) {
      return { success: false, error: profErr.message };
    }

    // 3. Catat audit log
    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_USER',
      targetType: 'USER',
      targetId: payload.userId,
      keterangan: `Super Admin memperbarui data akun ${payload.email} (${payload.role})`,
      detail: { email: payload.email, role: payload.role, uptId: payload.uptId },
    });

    revalidatePath('/users');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

export async function deleteUserAction(targetUserId: string) {
  try {
    const { user, profile } = await verifySuperAdmin();

    if (user.id === targetUserId) {
      return { success: false, error: 'Anda tidak dapat menghapus akun Anda sendiri yang sedang aktif.' };
    }

    const adminClient = createAdminClient();
    const { data: targetUser } = await adminClient.auth.admin.getUserById(targetUserId);
    const targetEmail = targetUser?.user?.email || targetUserId;

    // 1. Hapus dari tabel profiles
    await adminClient.from('profiles').delete().eq('id', targetUserId);

    // 2. Hapus dari Supabase Auth
    const { error: authErr } = await adminClient.auth.admin.deleteUser(targetUserId);
    if (authErr) {
      return { success: false, error: authErr.message };
    }

    // 3. Catat audit log
    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'DELETE_USER',
      targetType: 'USER',
      targetId: targetUserId,
      keterangan: `Super Admin menghapus akun pengguna ${targetEmail}`,
      detail: { deletedUserId: targetUserId, email: targetEmail },
    });

    revalidatePath('/users');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

export async function resetUserPasswordAction(userId: string, newPassword: string) {
  try {
    const { user, profile } = await verifySuperAdmin();

    if (!newPassword || newPassword.length < 6) {
      return { success: false, error: 'Kata sandi minimal 6 karakter' };
    }

    const adminClient = createAdminClient();
    const { data: targetUser } = await adminClient.auth.admin.getUserById(userId);

    const { error } = await adminClient.auth.admin.updateUserById(userId, {
      password: newPassword,
    });

    if (error) {
      return { success: false, error: error.message };
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'RESET_PASSWORD',
      targetType: 'USER',
      targetId: userId,
      keterangan: `Super Admin mereset kata sandi akun ${targetUser?.user?.email || userId}`,
      detail: { targetUserId: userId, targetEmail: targetUser?.user?.email },
    });

    revalidatePath('/users');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

export async function togglePeriodeStatusAction(
  periodeId: string,
  newStatus: 'BUKA' | 'TUTUP'
) {
  try {
    const { user, profile } = await verifySuperAdmin();

    const adminClient = createAdminClient();
    const { data: existingPeriode } = await adminClient
      .from('periode')
      .select('*')
      .eq('id', periodeId)
      .single();

    const { error } = await adminClient
      .from('periode')
      .update({ status: newStatus })
      .eq('id', periodeId);

    if (error) {
      return { success: false, error: error.message };
    }

    const desc = existingPeriode
      ? `Tahun ${existingPeriode.tahun} TW ${existingPeriode.triwulan}`
      : `ID ${periodeId}`;

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: newStatus === 'BUKA' ? 'BUKA_PERIODE' : 'TUTUP_PERIODE',
      targetType: 'PERIODE',
      targetId: periodeId,
      keterangan: `Super Admin mengubah status masa pengisian ${desc} menjadi ${newStatus}`,
      detail: { periodeId, oldStatus: existingPeriode?.status, newStatus },
    });

    revalidatePath('/periode');
    revalidatePath('/login');
    revalidatePath('/laporan');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

export async function createPeriodeAction(
  tahun: number,
  triwulan: number,
  status: 'BUKA' | 'TUTUP'
) {
  try {
    const { user, profile } = await verifySuperAdmin();

    const adminClient = createAdminClient();
    const { data: newPeriode, error } = await adminClient
      .from('periode')
      .insert({
        tahun,
        triwulan,
        status,
      })
      .select('id')
      .single();

    if (error) {
      return { success: false, error: error.message };
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'CREATE_PERIODE',
      targetType: 'PERIODE',
      targetId: newPeriode?.id,
      keterangan: `Super Admin menambahkan periode baru Tahun ${tahun} Triwulan ${triwulan} (Status: ${status})`,
      detail: { tahun, triwulan, status },
    });

    revalidatePath('/periode');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Terjadi kesalahan sistem';
    return { success: false, error: message };
  }
}

// ============================================================================
// TAHAP 5 (§20.5): MANAJEMEN BALAI/UPT, KEBIJAKAN AKREDITASI, & PARAMETER OPSI A
// ============================================================================

export async function createUptAction(payload: {
  kode: string;
  nama: string;
  cloneFromUptId?: string | null;
}) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const kode = payload.kode.trim().toUpperCase().replace(/\s+/g, '_');
    const nama = payload.nama.trim();

    if (!kode || !nama) {
      return { success: false, error: 'Kode dan Nama Balai/UPT wajib diisi.' };
    }

    const adminClient = createAdminClient();
    const { data: newUpt, error } = await adminClient
      .from('upt')
      .insert({ kode, nama, aktif: true })
      .select('id, kode, nama')
      .single();

    if (error) return { success: false, error: error.message };

    // Salin pola keterberlakuan indikator (node_upt) dari UPT acuan jika dipilih
    let clonedCount = 0;
    if (payload.cloneFromUptId && newUpt?.id) {
      const { data: sourceMappings } = await adminClient
        .from('node_upt')
        .select('node_id')
        .eq('upt_id', payload.cloneFromUptId)
        .eq('berlaku', true);

      if (sourceMappings && sourceMappings.length > 0) {
        const rows = sourceMappings.map((m) => ({
          node_id: m.node_id,
          upt_id: newUpt.id,
          berlaku: true,
        }));
        const { error: mapErr } = await adminClient.from('node_upt').insert(rows);
        if (!mapErr) clonedCount = rows.length;
      }
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'CREATE_UPT',
      targetType: 'UPT',
      targetId: newUpt.id,
      keterangan: `Super Admin menambahkan Balai/UPT baru ${kode} - ${nama} (${clonedCount} indikator disalin)`,
      detail: { kode, nama, cloneFromUptId: payload.cloneFromUptId || null, clonedCount },
    });

    revalidatePath('/upt');
    revalidatePath('/users');
    revalidatePath('/dashboard');
    revalidatePath('/audit-log');
    return { success: true, uptId: newUpt.id, clonedCount };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menambah Balai/UPT';
    return { success: false, error: message };
  }
}

export async function updateUptAction(payload: {
  id: string;
  kode: string;
  nama: string;
  aktif: boolean;
}) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const kode = payload.kode.trim().toUpperCase().replace(/\s+/g, '_');
    const nama = payload.nama.trim();

    if (!kode || !nama) {
      return { success: false, error: 'Kode dan Nama Balai/UPT wajib diisi.' };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from('upt')
      .update({ kode, nama, aktif: payload.aktif })
      .eq('id', payload.id);

    if (error) return { success: false, error: error.message };

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_UPT',
      targetType: 'UPT',
      targetId: payload.id,
      keterangan: `Super Admin memperbarui Balai/UPT ${kode} - ${nama} (Aktif: ${payload.aktif ? 'Ya' : 'Tidak'})`,
      detail: { kode, nama, aktif: payload.aktif },
    });

    revalidatePath('/upt');
    revalidatePath('/users');
    revalidatePath('/dashboard');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui Balai/UPT';
    return { success: false, error: message };
  }
}

export async function deleteUptAction(uptId: string) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const adminClient = createAdminClient();

    // Ambil info UPT terlebih dahulu
    const { data: targetUpt, error: fetchErr } = await adminClient
      .from('upt')
      .select('id, kode, nama')
      .eq('id', uptId)
      .single();

    if (fetchErr || !targetUpt) {
      return { success: false, error: 'Data Balai/UPT tidak ditemukan.' };
    }

    // Lindungi unit Pusat PPSDMPU dari penghapusan
    if (targetUpt.kode.toUpperCase() === 'PPSDMPU') {
      return {
        success: false,
        error: 'Unit Pusat PPSDMPU tidak dapat dihapus karena merupakan satuan kerja pembina utama.',
      };
    }

    // Cek relasi laporan & pengguna agar data historis tidak rusak
    const [{ count: laporanCount }, { count: profileCount }] = await Promise.all([
      adminClient
        .from('laporan')
        .select('id', { count: 'exact', head: true })
        .eq('upt_id', uptId),
      adminClient
        .from('profiles')
        .select('id', { count: 'exact', head: true })
        .eq('upt_id', uptId),
    ]);

    if ((laporanCount ?? 0) > 0 || (profileCount ?? 0) > 0) {
      const reasons: string[] = [];
      if ((laporanCount ?? 0) > 0) reasons.push(`${laporanCount} laporan kinerja`);
      if ((profileCount ?? 0) > 0) reasons.push(`${profileCount} akun pengguna`);
      return {
        success: false,
        error: `Balai/UPT "${targetUpt.kode}" tidak dapat dihapus permanen karena masih terhubung dengan ${reasons.join(' dan ')}. Silakan gunakan Edit → Nonaktifkan untuk menjaga keutuhan data historis.`,
      };
    }

    // Bersihkan tabel relasi opsional sebelum menghapus UPT
    await Promise.all([
      adminClient.from('node_upt').delete().eq('upt_id', uptId),
      adminClient.from('upt_api_config').delete().eq('upt_id', uptId),
      adminClient.from('sync_log').delete().eq('upt_id', uptId),
    ]);

    const { error: delErr } = await adminClient.from('upt').delete().eq('id', uptId);
    if (delErr) {
      return { success: false, error: delErr.message };
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'DELETE_UPT',
      targetType: 'UPT',
      targetId: uptId,
      keterangan: `Super Admin menghapus Balai/UPT ${targetUpt.kode} - ${targetUpt.nama}`,
      detail: { kode: targetUpt.kode, nama: targetUpt.nama },
    });

    revalidatePath('/upt');
    revalidatePath('/users');
    revalidatePath('/dashboard');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menghapus Balai/UPT';
    return { success: false, error: message };
  }
}

export async function saveNodeUptMappingAction(payload: {
  uptId: string;
  uptKode: string;
  activeNodeIds: string[];
}) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const adminClient = createAdminClient();

    // Hapus mapping lama untuk UPT ini lalu simpan mapping berlaku = true terbaru
    const { error: delErr } = await adminClient
      .from('node_upt')
      .delete()
      .eq('upt_id', payload.uptId);

    if (delErr) return { success: false, error: delErr.message };

    if (payload.activeNodeIds.length > 0) {
      const uniqueIds = Array.from(new Set(payload.activeNodeIds));
      const rows = uniqueIds.map((nodeId) => ({
        node_id: nodeId,
        upt_id: payload.uptId,
        berlaku: true,
      }));
      const { error: insErr } = await adminClient.from('node_upt').insert(rows);
      if (insErr) return { success: false, error: insErr.message };
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_NODE_UPT',
      targetType: 'UPT',
      targetId: payload.uptId,
      keterangan: `Super Admin memperbarui mapping indikator berlaku untuk ${payload.uptKode} (${payload.activeNodeIds.length} indikator aktif)`,
      detail: { uptKode: payload.uptKode, activeCount: payload.activeNodeIds.length },
    });

    revalidatePath('/upt');
    revalidatePath('/input');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menyimpan mapping indikator UPT';
    return { success: false, error: message };
  }
}

export async function updatePredikatAction(payload: {
  id: string;
  predikat: string;
  skor: number;
  aktif: boolean;
}) {
  try {
    const { user, profile } = await verifySuperAdmin();
    if (!payload.predikat.trim()) {
      return { success: false, error: 'Nama predikat wajib diisi.' };
    }
    if (isNaN(payload.skor) || payload.skor < 0) {
      return { success: false, error: 'Skor konversi harus berupa angka >= 0.' };
    }

    const adminClient = createAdminClient();
    const { error } = await adminClient
      .from('predikat_konversi')
      .update({
        predikat: payload.predikat.trim(),
        skor: payload.skor,
        aktif: payload.aktif,
      })
      .eq('id', payload.id);

    if (error) return { success: false, error: error.message };

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_PREDIKAT',
      targetType: 'PREDIKAT',
      targetId: payload.id,
      keterangan: `Super Admin memperbarui predikat "${payload.predikat.trim()}" dengan skor konversi ${payload.skor}`,
      detail: { predikat: payload.predikat.trim(), skor: payload.skor, aktif: payload.aktif },
    });

    revalidatePath('/indicators');
    revalidatePath('/input');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui predikat';
    return { success: false, error: message };
  }
}

export async function createPredikatAction(payload: {
  predikat: string;
  skor: number;
  skema: SkemaAkreditasi;
  aktif: boolean;
}) {
  try {
    const { user, profile } = await verifySuperAdmin();
    if (!payload.predikat.trim()) {
      return { success: false, error: 'Nama predikat wajib diisi.' };
    }

    const adminClient = createAdminClient();
    const { data, error } = await adminClient
      .from('predikat_konversi')
      .insert({
        jenis: 'AKREDITASI',
        predikat: payload.predikat.trim(),
        skor: payload.skor,
        skema: payload.skema,
        aktif: payload.aktif,
      })
      .select('id')
      .single();

    if (error) return { success: false, error: error.message };

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'CREATE_PREDIKAT',
      targetType: 'PREDIKAT',
      targetId: data?.id,
      keterangan: `Super Admin menambahkan predikat akreditasi "${payload.predikat.trim()}" (Skema ${payload.skema}, Skor ${payload.skor})`,
      detail: payload,
    });

    revalidatePath('/indicators');
    revalidatePath('/input');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal menambah predikat';
    return { success: false, error: message };
  }
}

export async function switchSkemaAkreditasiAction(targetSkema: SkemaAkreditasi) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const adminClient = createAdminClient();

    const otherSkema: SkemaAkreditasi = targetSkema === 'BARU' ? 'LAMA' : 'BARU';

    const [{ error: errOn }, { error: errOff }] = await Promise.all([
      adminClient.from('predikat_konversi').update({ aktif: true }).eq('skema', targetSkema),
      adminClient.from('predikat_konversi').update({ aktif: false }).eq('skema', otherSkema),
    ]);

    if (errOn) return { success: false, error: errOn.message };
    if (errOff) return { success: false, error: errOff.message };

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'SWITCH_SKEMA_AKREDITASI',
      targetType: 'PREDIKAT',
      targetId: targetSkema,
      keterangan: `Super Admin mengalihkan kebijakan predikat akreditasi aktif ke Skema ${targetSkema}`,
      detail: { activeSkema: targetSkema, deactivatedSkema: otherSkema },
    });

    revalidatePath('/indicators');
    revalidatePath('/input');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal mengalihkan skema akreditasi';
    return { success: false, error: message };
  }
}

export interface UpdateNodeParametersPayload {
  nodeId: string;
  min_nilai: number | null;
  max_nilai: number | null;
  max_persen: number | null;
  cap_100: boolean;
  metode_agregasi: MetodeAgregasi;
  /** Pembaruan bobot untuk seluruh saudara di bawah parent yang sama (wajib total = 1.0 jika berbobot) */
  siblingWeights?: { id: string; bobot: number }[];
}

/**
 * Editor Parameter Formula Opsi A (AGENTS.md §2.5 & §20.5).
 * Memvalidasi wajib total bobot seluruh anak per parent = 1,0 sebelum menyimpan.
 */
export async function updateNodeParametersAction(payload: UpdateNodeParametersPayload) {
  try {
    const { user, profile } = await verifySuperAdmin();
    const adminClient = createAdminClient();

    const { data: targetNode, error: fetchErr } = await adminClient
      .from('indikator_node')
      .select('id, kode, nama, parent_id, bobot')
      .eq('id', payload.nodeId)
      .single();

    if (fetchErr || !targetNode) {
      return { success: false, error: 'Node indikator tidak ditemukan.' };
    }

    // Validasi wajib total bobot saudara = 1.0 jika ada pembobotan saudara (§2.5)
    if (payload.siblingWeights && payload.siblingWeights.length > 0) {
      const weights = payload.siblingWeights.map((s) => Number(s.bobot) || 0);
      const hasAnyWeight = weights.some((w) => w > 0);
      if (hasAnyWeight) {
        const check = validasiTotalBobot(weights);
        if (!check.valid) {
          return {
            success: false,
            error: `Validasi bobot gagal: Total bobot seluruh anak pada induk yang sama harus tepat 1,0 (saat ini: ${check.total}).`,
          };
        }
      }
    }

    // 1. Update parameter utama node terpilih
    const { error: updErr } = await adminClient
      .from('indikator_node')
      .update({
        min_nilai: payload.min_nilai,
        max_nilai: payload.max_nilai,
        max_persen: payload.max_persen,
        cap_100: payload.cap_100,
        metode_agregasi: payload.metode_agregasi,
      })
      .eq('id', payload.nodeId);

    if (updErr) return { success: false, error: updErr.message };

    // 2. Update bobot seluruh saudara secara konsisten
    if (payload.siblingWeights && payload.siblingWeights.length > 0) {
      await Promise.all(
        payload.siblingWeights.map((sw) =>
          adminClient.from('indikator_node').update({ bobot: sw.bobot }).eq('id', sw.id)
        )
      );
    }

    await recordAuditLog({
      userId: user.id,
      userEmail: user.email || '',
      userNama: profile.nama,
      role: 'SUPER_ADMIN',
      action: 'UPDATE_FORMULA_PARAM',
      targetType: 'INDIKATOR_NODE',
      targetId: payload.nodeId,
      keterangan: `Super Admin memperbarui parameter formula node ${targetNode.kode} (${targetNode.nama})`,
      detail: {
        kode: targetNode.kode,
        min_nilai: payload.min_nilai,
        max_nilai: payload.max_nilai,
        max_persen: payload.max_persen,
        cap_100: payload.cap_100,
        metode_agregasi: payload.metode_agregasi,
        siblingWeights: payload.siblingWeights || [],
      },
    });

    revalidatePath('/indicators');
    revalidatePath('/dashboard');
    revalidatePath('/input');
    revalidatePath('/audit-log');
    return { success: true };
  } catch (err: unknown) {
    const message = err instanceof Error ? err.message : 'Gagal memperbarui parameter indikator';
    return { success: false, error: message };
  }
}
