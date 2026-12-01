import { cookies } from 'next/headers';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { DashboardView } from '@/components/ika/DashboardView';
import type { Upt, Periode, Profile } from '@/lib/types';
import type {
  NodeMetadata,
  DashboardLaporanRef,
  DashboardHasilRow,
  DashboardLaporanIsiRow,
} from '@/lib/ika/calculations';

export default async function DashboardPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();
  const cookieStore = await cookies();
  const activePeriodeKey = cookieStore.get('active_periode')?.value || '2026-Q2';

  const {
    data: { user },
  } = await supabase.auth.getUser();

  // 1. Fetch data master UPT, Periode, Profil User, Pohon Indikator lengkap, & Master Predikat
  const [
    { data: uptData },
    { data: periodeData },
    { data: profileData },
    { data: nodesData },
    { data: predikatData },
  ] = await Promise.all([
    adminClient.from('upt').select('*').order('kode'),
    adminClient.from('periode').select('*').order('tahun').order('triwulan'),
    user
      ? supabase.from('profiles').select('*, upt:upt_id(*)').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
    adminClient.from('indikator_node').select('*').order('urutan'),
    adminClient.from('predikat_konversi').select('id, skor'),
  ]);

  const uptList: Upt[] = (uptData as Upt[]) || [];
  const periodeList: Periode[] = (periodeData as Periode[]) || [];
  const allNodes: NodeMetadata[] = (nodesData as NodeMetadata[]) || [];

  const predikatMap: Record<string, number> = {};
  (predikatData || []).forEach((p) => {
    predikatMap[p.id] = Number(p.skor);
  });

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

  // 2. Fetch data laporan, laporan_isi mentah (untuk agregasi pooled nasional §20.4), & hasil_hitung
  let laporanPeriode: DashboardLaporanRef[] = [];
  let laporanIsiPeriode: DashboardLaporanIsiRow[] = [];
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
    if (laporanIds.length > 0) {
      const ikaIds = new Set(allNodes.filter((n) => n.level === 'IKA').map((n) => n.id));
      const summaryNodeIds = allNodes
        .filter((n) => n.level === 'IKA' || (n.parent_id !== null && ikaIds.has(n.parent_id)))
        .map((n) => n.id);

      const [{ data: isiData }, { data: hasilData }] = await Promise.all([
        adminClient
          .from('laporan_isi')
          .select('laporan_id, node_id, nilai_angka, predikat_id')
          .in('laporan_id', laporanIds),
        summaryNodeIds.length > 0
          ? adminClient
              .from('hasil_hitung')
              .select('laporan_id, node_id, realisasi, skor_normalisasi, skor_terbobot')
              .in('laporan_id', laporanIds)
              .in('node_id', summaryNodeIds)
          : Promise.resolve({ data: [] }),
      ]);

      laporanIsiPeriode = (isiData as DashboardLaporanIsiRow[]) || [];
      hasilHitungPeriode = (hasilData as DashboardHasilRow[]) || [];
    }
  }

  return (
    <DashboardView
      uptList={uptList}
      periodeList={periodeList}
      currentProfile={currentProfile}
      allNodes={allNodes}
      predikatMap={predikatMap}
      laporanPeriode={laporanPeriode}
      laporanIsiPeriode={laporanIsiPeriode}
      hasilHitungPeriode={hasilHitungPeriode}
      activePeriodeKey={activePeriodeKey}
    />
  );
}
