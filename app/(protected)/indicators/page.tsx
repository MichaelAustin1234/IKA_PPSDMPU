import { createClient, createAdminClient } from '@/lib/supabase/server';
import { TreeViewer } from '@/components/ika/TreeViewer';
import type { IndikatorNode, PredikatKonversi } from '@/lib/types';

export default async function IndicatorsPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  const [{ data: nodesData }, { data: predikatData }, { data: profileData }] = await Promise.all([
    adminClient.from('indikator_node').select('*').order('urutan'),
    adminClient.from('predikat_konversi').select('*').order('skor', { ascending: false }),
    user
      ? supabase.from('profiles').select('role').eq('id', user.id).single()
      : Promise.resolve({ data: null }),
  ]);

  const nodes = (nodesData as IndikatorNode[]) || [];
  const predikatList = (predikatData as PredikatKonversi[]) || [];
  const isSuperAdmin = profileData?.role === 'SUPER_ADMIN';

  return (
    <div className="space-y-6">
      <div>
        <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
          Kamus Pohon Indikator, Parameter Formula &amp; Kebijakan Akreditasi
        </h1>
        <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
          {isSuperAdmin
            ? 'Kelola parameter kalkulasi (bobot, min/max, agregasi) dan skema konversi predikat akreditasi'
            : 'Daftar hierarki seluruh Sasaran Strategis, IKA, Komponen, Leaf Node, dan tabel konversi predikat'}
        </p>
      </div>

      <TreeViewer
        nodes={nodes}
        predikatList={predikatList}
        isSuperAdmin={isSuperAdmin}
      />
    </div>
  );
}
