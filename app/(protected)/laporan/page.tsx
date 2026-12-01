import { cookies } from 'next/headers';
import { createClient, createAdminClient } from '@/lib/supabase/server';
import { LaporanListView } from '@/components/ika/LaporanListView';
import { hitungLabelBobotNode, type NodeMetadata } from '@/lib/ika/calculations';
import type { Laporan, Periode, Profile } from '@/lib/types';
import { redirect } from 'next/navigation';

export default async function LaporanPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();
  const cookieStore = await cookies();
  const activePeriodeKey = cookieStore.get('active_periode')?.value || '2026-Q2';

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profileData } = await supabase
    .from('profiles')
    .select('*, upt:upt_id(*)')
    .eq('id', user.id)
    .single();

  const isSuperOrPimpinan =
    profileData?.role === 'SUPER_ADMIN' ||
    profileData?.role === 'ADMIN_PUSAT' ||
    profileData?.role === 'PIMPINAN';

  const [{ data: laporanData }, { data: periodeData }, { data: nodesData }] = await Promise.all([
    (isSuperOrPimpinan ? adminClient : supabase)
      .from('laporan')
      .select('*, upt:upt_id(*)')
      .order('submitted_at', { ascending: false }),
    adminClient.from('periode').select('*').order('tahun').order('triwulan'),
    adminClient.from('indikator_node').select('id, parent_id, kode, level, bobot'),
  ]);

  const laporanList = (laporanData as Laporan[]) || [];
  const periodeList = (periodeData as Periode[]) || [];

  // Bangun peta label bobot untuk setiap indikator (termasuk rujukan komponen induk §20.3)
  const rawNodes = (nodesData as Pick<NodeMetadata, 'id' | 'parent_id' | 'kode' | 'level' | 'bobot'>[]) || [];
  const nodeMap = new Map(rawNodes.map((n) => [n.id, n]));
  const nodeBobotLabelMap: Record<string, string> = {};
  rawNodes.forEach((n) => {
    nodeBobotLabelMap[n.id] = hitungLabelBobotNode(n.id, nodeMap);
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
        id: user.id,
        nama: user.email?.split('@')[0] || 'User',
        role: 'PIMPINAN',
        upt_id: null,
      };

  return (
    <LaporanListView
      laporanList={laporanList}
      periodeList={periodeList}
      currentProfile={currentProfile}
      activePeriodeKey={activePeriodeKey}
      nodeBobotLabelMap={nodeBobotLabelMap}
    />
  );
}
