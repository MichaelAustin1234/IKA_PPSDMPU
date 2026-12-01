import { createClient, createAdminClient } from '@/lib/supabase/server';
import { redirect } from 'next/navigation';
import { UptManagerView, type LeafNodeOption } from '@/components/ika/UptManagerView';
import type { Upt, IndikatorNode } from '@/lib/types';

export default async function UptManagementPage() {
  const supabase = await createClient();
  const adminClient = createAdminClient();

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  const { data: profile } = await supabase
    .from('profiles')
    .select('role')
    .eq('id', user.id)
    .single();

  if (profile?.role !== 'SUPER_ADMIN') {
    redirect('/dashboard');
  }

  const [{ data: uptData }, { data: nodesData }, { data: mappingData }] = await Promise.all([
    adminClient.from('upt').select('*').order('kode'),
    adminClient.from('indikator_node').select('*').order('urutan'),
    adminClient.from('node_upt').select('upt_id, node_id, berlaku').eq('berlaku', true),
  ]);

  const uptList = (uptData as Upt[]) || [];
  const allNodes = (nodesData as IndikatorNode[]) || [];
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));

  // Petakan leaf nodes input manual (ANGKA/PREDIKAT) ke kode IKA masing-masing
  const leafOptions: LeafNodeOption[] = allNodes
    .filter(
      (n) =>
        n.level === 'LEAF' &&
        (n.tipe_input === 'ANGKA' || n.tipe_input === 'PREDIKAT')
    )
    .map((leaf) => {
      let cur: IndikatorNode | undefined = leaf;
      while (cur && cur.level !== 'IKA' && cur.parent_id) {
        cur = nodeMap.get(cur.parent_id);
      }
      return {
        id: leaf.id,
        kode: leaf.kode,
        nama: leaf.nama,
        tipe_input: leaf.tipe_input,
        ikaKode: cur?.kode || 'IKA.01',
      };
    })
    .sort((a, b) => a.ikaKode.localeCompare(b.ikaKode) || a.kode.localeCompare(b.kode));

  // Kelompokkan node_id yang aktif per upt_id
  const mappingByUpt: Record<string, string[]> = {};
  (mappingData || []).forEach((m) => {
    if (!mappingByUpt[m.upt_id]) mappingByUpt[m.upt_id] = [];
    mappingByUpt[m.upt_id].push(m.node_id);
  });

  return (
    <UptManagerView
      uptList={uptList}
      leafOptions={leafOptions}
      mappingByUpt={mappingByUpt}
    />
  );
}
