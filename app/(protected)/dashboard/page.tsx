import { cookies } from 'next/headers';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { DashboardView } from '@/components/ika/DashboardView';
import type { Upt, Periode, Profile } from '@/lib/types';
import type {
  NodeMetadata,
  DashboardLaporanRef,
  DashboardHasilRow,
} from '@/lib/ika/calculations';

export default async function DashboardPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();
  const cookieStore = await cookies();
  const activePeriodeKey = cookieStore.get('active_periode')?.value || '2026-Q2';

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 1. Fetch data master UPT, Periode, Profil User, dan Pohon Indikator
  const [
    { data: uptData },
    { data: periodeData },
    { data: profileData },
    { data: nodesData },
  ] = await Promise.all([
    adminClient.from('upt').select('*').order('kode'),
    adminClient.from('periode').select('*').order('tahun').order('triwulan'),
    user
      ? supabase.from('profiles').select('*, upt:upt_id(*)').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    adminClient
      .from('indikator_node')
      .select(
        'id, parent_id, kode, nama, level, bobot, tipe_input, cap_100, min_nilai, max_nilai, max_ref_node_id, max_persen, urutan'
      )
      .order('urutan'),
  ]);

  const uptList: Upt[] = (uptData as Upt[]) || [];
  const periodeList: Periode[] = (periodeData as Periode[]) || [];
  const currentProfile: Profile = profileData
    ? {
        id: profileData.id,
        nama: profileData.nama,
        role: profileData.role,
        upt_id: profileData.upt_id,
        upt: profileData.upt ?? undefined,
      }
    : {
        id: user?.id || 'guest',
        nama: user?.email?.split('@')[0] || 'User',
        role: 'PIMPINAN',
        upt_id: null,
      };

  // Tentukan periode aktif sesuai sesi login
  const activePeriode =
    periodeList.find((p) => `${p.tahun}-Q${p.triwulan}` === activePeriodeKey) ||
    periodeList.find((p) => p.status === 'BUKA') ||
    periodeList[0];

  // Saring hanya node level IKA beserta anak langsungnya (KOMPONEN / unit IKA.05) agar payload ringkas
  const rawNodes = (nodesData as NodeMetadata[]) || [];
  const ikaIds = new Set(rawNodes.filter((n) => n.level === 'IKA').map((n) => n.id));
  const dashboardNodes = rawNodes.filter(
    (n) => n.level === 'IKA' || (n.parent_id !== null && ikaIds.has(n.parent_id))
  );
  const dashboardNodeIds = dashboardNodes.map((n) => n.id);

  // 2. Fetch data laporan & hasil_hitung real-time untuk periode aktif
  let laporanPeriode: DashboardLaporanRef[] = [];
  let hasilHitungPeriode: DashboardHasilRow[] = [];

  if (activePeriode) {
    let laporanQuery = adminClient
      .from('laporan')
      .select('id, upt_id, status')
      .eq('periode_id', activePeriode.id);

    // Enforcing data scoping: Admin UPT hanya menerima data milik UPT sendiri
    if (currentProfile.role === 'ADMIN_UPT' && currentProfile.upt_id) {
      laporanQuery = laporanQuery.eq('upt_id', currentProfile.upt_id);
    }

    const { data: lapData } = await laporanQuery;
    laporanPeriode = (lapData as DashboardLaporanRef[]) || [];

    const laporanIds = laporanPeriode.map((l) => l.id);
    if (laporanIds.length > 0 && dashboardNodeIds.length > 0) {
      const { data: hasilData } = await adminClient
        .from('hasil_hitung')
        .select('laporan_id, node_id, realisasi, skor_normalisasi, skor_terbobot')
        .in('laporan_id', laporanIds)
        .in('node_id', dashboardNodeIds);

      hasilHitungPeriode = (hasilData as DashboardHasilRow[]) || [];
    }
  }

  return (
    <DashboardView
      uptList={uptList}
      periodeList={periodeList}
      currentProfile={currentProfile}
      dashboardNodes={dashboardNodes}
      laporanPeriode={laporanPeriode}
      hasilHitungPeriode={hasilHitungPeriode}
      activePeriodeKey={activePeriodeKey}
    />
  );
}
