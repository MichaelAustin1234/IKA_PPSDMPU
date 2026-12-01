import { createClient, createAdminClient } from '@/lib/supabase/server';
import {
  InputFormView,
  type InputFormValueMap,
  type ItemReviewStatusMap,
} from '@/components/ika/InputFormView';
import { hitungLabelBobotNode } from '@/lib/ika/calculations';
import type { IndikatorNode, PredikatKonversi, Laporan, Upt, Periode } from '@/lib/types';
import { redirect } from 'next/navigation';

export default async function InputPeriodePage({
  params,
}: {
  params: Promise<{ periode: string }>;
}) {
  const { periode: periodeParam } = await params;
  const supabase = await createClient();
  const adminClient = createAdminClient();

  // Parsing parameter periode (format: 2026-Q2 atau id)
  let tahun = 2026;
  let triwulan = 2;
  if (periodeParam.includes('-Q')) {
    const parts = periodeParam.split('-Q');
    tahun = parseInt(parts[0], 10) || 2026;
    triwulan = parseInt(parts[1], 10) || 2;
  }

  const {
    data: { user },
  } = await supabase.auth.getUser();

  if (!user) {
    redirect('/login');
  }

  // 1. Ambil data profil & UPT
  const { data: profile } = await supabase
    .from('profiles')
    .select('*, upt:upt_id(*)')
    .eq('id', user.id)
    .single();

  // Pimpinan bersifat read-only dan Super Admin fokus pada administrasi sistem
  if (profile?.role === 'PIMPINAN' || profile?.role === 'SUPER_ADMIN') {
    redirect('/dashboard');
  }

  const isPusat = profile?.role === 'ADMIN_PUSAT';
  let upt: Upt | null = profile?.upt ?? null;

  if (isPusat && !upt) {
    const { data: ppsdmpuUpt } = await adminClient
      .from('upt')
      .select('*')
      .eq('kode', 'PPSDMPU')
      .single();
    upt = ppsdmpuUpt as Upt;
  }

  // Pembagian kewenangan: UPT mengisi IKA.01, 02, 04. Pusat mengisi IKA.03, 05, 06.
  const allowedIkas = isPusat
    ? ['IKA.03', 'IKA.05', 'IKA.06']
    : ['IKA.01', 'IKA.02', 'IKA.04'];

  // 2. Ambil daftar periode & periode aktif
  const { data: allPeriodes } = await adminClient
    .from('periode')
    .select('*')
    .order('tahun')
    .order('triwulan');

  const periodeList = (allPeriodes as Periode[]) || [];

  let periode = periodeList.find((p) => p.tahun === tahun && p.triwulan === triwulan);
  if (!periode) {
    periode = periodeList.find((p) => p.status === 'BUKA') || periodeList[0];
  }

  if (!periode || !upt) {
    return (
      <div className="p-8 text-center text-slate-500">
        Data periode atau UPT belum tersedia. Silakan hubungi Administrator.
      </div>
    );
  }

  // 3. Ambil whitelist node_upt, pohon indikator, dan master predikat secara paralel
  const [{ data: nodeUptData }, { data: allNodesData }, { data: predikatData }] =
    await Promise.all([
      adminClient
        .from('node_upt')
        .select('node_id')
        .eq('upt_id', upt.id)
        .eq('berlaku', true),
      adminClient.from('indikator_node').select('*'),
      adminClient
        .from('predikat_konversi')
        .select('*')
        .order('skor', { ascending: false }),
    ]);

  const allowedNodeIds = new Set((nodeUptData ?? []).map((nu) => nu.node_id));
  const allNodes = (allNodesData as IndikatorNode[]) || [];
  const nodeMap = new Map(allNodes.map((n) => [n.id, n]));
  const allPredikats = (predikatData as PredikatKonversi[]) || [];
  // Tampilkan hanya predikat dari skema kebijakan yang sedang aktif (§20.5)
  const predikatList = allPredikats.filter((p) => p.aktif !== false);

  // Ambil leaf nodes yang diinput (ANGKA atau PREDIKAT) & berlaku untuk UPT ini
  const leafNodes = allNodes
    .filter(
      (n) =>
        n.level === 'LEAF' &&
        (n.tipe_input === 'ANGKA' || n.tipe_input === 'PREDIKAT') &&
        allowedNodeIds.has(n.id)
    )
    .map((leaf) => {
      let cur: IndikatorNode | undefined = leaf;
      while (cur && cur.level !== 'IKA' && cur.parent_id) {
        cur = nodeMap.get(cur.parent_id);
      }
      return {
        ...leaf,
        ikaKode: cur?.kode || 'IKA.01',
        ikaNama: cur?.nama || 'Indikator Kinerja Antara',
        bobotLabel: hitungLabelBobotNode(leaf.id, nodeMap),
      };
    })
    .sort((a, b) => {
      if ((a.ikaKode || '') !== (b.ikaKode || '')) {
        return (a.ikaKode || '').localeCompare(b.ikaKode || '');
      }
      return (a.urutan ?? 0) - (b.urutan ?? 0);
    });

  // 4. Cek laporan periode saat ini
  const { data: laporanData } = await supabase
    .from('laporan')
    .select('*')
    .eq('upt_id', upt.id)
    .eq('periode_id', periode.id)
    .single();

  const laporan = laporanData as Laporan | null;

  // 5. Ambil nilai periode ini & status review per indikator (jika ada)
  const initialValues: InputFormValueMap = {};
  const reviewStatusMap: ItemReviewStatusMap = {};
  if (laporan) {
    const { data: isiData } = await supabase
      .from('laporan_isi')
      .select('*')
      .eq('laporan_id', laporan.id);

    isiData?.forEach((isi) => {
      initialValues[isi.node_id] = {
        nilai_angka: isi.nilai_angka,
        predikat_id: isi.predikat_id,
        keterangan: isi.keterangan ?? null,
        berlaku_sampai: isi.berlaku_sampai ?? null,
      };
      reviewStatusMap[isi.node_id] = {
        status_review: isi.status_review === 'REJECTED' ? 'REJECTED' : 'OK',
        catatan_review: isi.catatan_review ?? null,
      };
    });
  }

  // 6. Cari laporan triwulan sebelumnya (Carry-Forward & Sandingan §20.2)
  // Cari seluruh periode yang lebih awal dari periode aktif, urut terbaru dulu
  const earlierPeriodes = periodeList
    .filter(
      (p) =>
        p.tahun < periode.tahun ||
        (p.tahun === periode.tahun && p.triwulan < periode.triwulan)
    )
    .sort((a, b) => b.tahun - a.tahun || b.triwulan - a.triwulan);

  let previousPeriodeLabel: string | null = null;
  const previousValues: InputFormValueMap = {};

  if (earlierPeriodes.length > 0) {
    const earlierIds = earlierPeriodes.map((p) => p.id);
    const { data: prevLaporans } = await supabase
      .from('laporan')
      .select('id, periode_id')
      .eq('upt_id', upt.id)
      .in('periode_id', earlierIds);

    if (prevLaporans && prevLaporans.length > 0) {
      // Pilih periode sebelumnya yang paling dekat dan memiliki laporan
      const prevLapByPeriode = new Map(prevLaporans.map((l) => [l.periode_id, l.id]));
      const matchedPrevPeriode = earlierPeriodes.find((p) => prevLapByPeriode.has(p.id));

      if (matchedPrevPeriode) {
        previousPeriodeLabel = `${matchedPrevPeriode.tahun} TW ${matchedPrevPeriode.triwulan}`;
        const prevLapId = prevLapByPeriode.get(matchedPrevPeriode.id)!;

        const { data: prevIsiData } = await supabase
          .from('laporan_isi')
          .select('*')
          .eq('laporan_id', prevLapId);

        prevIsiData?.forEach((isi) => {
          previousValues[isi.node_id] = {
            nilai_angka: isi.nilai_angka,
            predikat_id: isi.predikat_id,
            keterangan: isi.keterangan ?? null,
            berlaku_sampai: isi.berlaku_sampai ?? null,
          };
        });
      }
    }
  }

  return (
    <InputFormView
      upt={upt}
      periode={periode}
      laporan={laporan}
      leafNodes={leafNodes}
      predikatList={predikatList}
      initialValues={initialValues}
      reviewStatusMap={reviewStatusMap}
      previousValues={previousValues}
      previousPeriodeLabel={previousPeriodeLabel}
      allowedIkas={allowedIkas}
    />
  );
}
