'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import { createClient } from '@/lib/supabase/client';
import { submitLaporanAction } from '@/app/actions/laporan';
import { cekDibawahTarget, evaluasiMasaBerlaku } from '@/lib/ika/calculations';
import {
  Save,
  Send,
  AlertCircle,
  CheckCircle,
  Info,
  Layers,
  Calendar,
  History,
  MessageSquarePlus,
  AlertTriangle,
  Clock,
  Check,
  TrendingUp,
  TrendingDown,
  Minus,
} from 'lucide-react';
import type { IndikatorNode, PredikatKonversi, Laporan, Periode, Upt } from '@/lib/types';

export interface InputFormValueItem {
  nilai_angka: number | null;
  predikat_id: string | null;
  keterangan?: string | null;
  berlaku_sampai?: string | null;
}

export type InputFormValueMap = Record<string, InputFormValueItem>;

interface LeafNodeWithIka extends IndikatorNode {
  ikaKode?: string;
  ikaNama?: string;
}

interface InputFormViewProps {
  upt: Upt;
  periode: Periode;
  laporan: Laporan | null;
  leafNodes: LeafNodeWithIka[];
  predikatList: PredikatKonversi[];
  initialValues: InputFormValueMap;
  previousValues?: InputFormValueMap;
  previousPeriodeLabel?: string | null;
  allowedIkas?: string[];
}

const IKA_TABS = [
  { kode: 'IKA.01', label: 'IKA.01: Peningkatan SDM', desc: 'Kelulusan, IPK, Sertifikasi & Penyerapan' },
  { kode: 'IKA.02', label: 'IKA.02: Akreditasi Lembaga & Prodi', desc: 'Akreditasi Institusi & Program Studi' },
  { kode: 'IKA.03', label: 'IKA.03: Kebijakan SDM', desc: 'Penyusunan Pedoman & Regulasi' },
  { kode: 'IKA.04', label: 'IKA.04: Kualitas Layanan Diklat', desc: 'Kepuasan, Tenaga Pendidik & Sarpras' },
  { kode: 'IKA.05', label: 'IKA.05: Profesionalisme ASN', desc: 'Indeks Profesionalitas ASN 9 Satker' },
  { kode: 'IKA.06', label: 'IKA.06: Akuntabilitas Kinerja', desc: 'SAKIP, IKPA, Kearsipan & BLU' },
];

export function InputFormView({
  upt,
  periode,
  laporan,
  leafNodes,
  predikatList,
  initialValues,
  previousValues = {},
  previousPeriodeLabel = null,
  allowedIkas,
}: InputFormViewProps) {
  const router = useRouter();

  // Tab yang diperbolehkan untuk role ini
  const visibleTabs = useMemo(() => {
    if (!allowedIkas || allowedIkas.length === 0) return IKA_TABS;
    return IKA_TABS.filter((tab) => allowedIkas.includes(tab.kode));
  }, [allowedIkas]);

  // Carry-Forward (§20.2): Untuk node yang belum disimpan pada periode ini,
  // pre-fill otomatis dari triwulan sebelumnya & tandai sebagai inherited (gaya abu-abu)
  const initialMerged = useMemo(() => {
    const merged: InputFormValueMap = { ...initialValues };
    const inherited = new Set<string>();

    leafNodes.forEach((node) => {
      const existing = initialValues[node.id];
      const hasExisting =
        existing &&
        (existing.nilai_angka !== null ||
          (existing.predikat_id !== null && existing.predikat_id !== ''));

      const prev = previousValues[node.id];
      const hasPrev =
        prev &&
        (prev.nilai_angka !== null ||
          (prev.predikat_id !== null && prev.predikat_id !== ''));

      if (!hasExisting && hasPrev) {
        merged[node.id] = {
          nilai_angka: prev.nilai_angka,
          predikat_id: prev.predikat_id,
          berlaku_sampai: prev.berlaku_sampai ?? null,
          // Keterangan analisis bersifat per periode, tidak disalin otomatis
          keterangan: null,
        };
        inherited.add(node.id);
      }
    });

    return { merged, inherited };
  }, [initialValues, previousValues, leafNodes]);

  const [values, setValues] = useState<InputFormValueMap>(initialMerged.merged);
  const [inheritedIds, setInheritedIds] = useState<Set<string>>(initialMerged.inherited);
  const [expandedNotes, setExpandedNotes] = useState<Set<string>>(() => {
    const open = new Set<string>();
    Object.entries(initialValues).forEach(([id, v]) => {
      if (v.keterangan && v.keterangan.trim() !== '') {
        open.add(id);
      }
    });
    return open;
  });

  const [saving, setSaving] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [statusMsg, setStatusMsg] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [activeIka, setActiveIka] = useState<string>(
    allowedIkas && allowedIkas.length > 0 ? allowedIkas[0] : 'IKA.01'
  );

  const isReadOnly = laporan?.status === 'SUBMITTED' || laporan?.status === 'APPROVED';

  const predikatMapById = useMemo(
    () => new Map(predikatList.map((p) => [p.id, p])),
    [predikatList]
  );

  // Hitung jumlah isian per IKA
  const ikaCounts = useMemo(() => {
    const counts: Record<string, { filled: number; total: number }> = {};
    IKA_TABS.forEach((tab) => {
      counts[tab.kode] = { filled: 0, total: 0 };
    });

    leafNodes.forEach((node) => {
      const ikaKey = node.ikaKode || 'IKA.01';
      if (!counts[ikaKey]) counts[ikaKey] = { filled: 0, total: 0 };
      counts[ikaKey].total += 1;

      const val = values[node.id];
      if (
        val &&
        (val.nilai_angka !== null || (val.predikat_id !== null && val.predikat_id !== ''))
      ) {
        counts[ikaKey].filled += 1;
      }
    });

    return counts;
  }, [leafNodes, values]);

  // Leaf nodes khusus tab aktif
  const currentLeafNodes = useMemo(() => {
    return leafNodes.filter((n) => (n.ikaKode || 'IKA.01') === activeIka);
  }, [leafNodes, activeIka]);

  const markConfirmed = (nodeId: string) => {
    setInheritedIds((prev) => {
      if (!prev.has(nodeId)) return prev;
      const next = new Set(prev);
      next.delete(nodeId);
      return next;
    });
  };

  const handleInputChange = (
    nodeId: string,
    field: 'nilai_angka' | 'predikat_id' | 'keterangan' | 'berlaku_sampai',
    val: string
  ) => {
    markConfirmed(nodeId);

    if (field === 'nilai_angka') {
      let parsedNumber: number | null = null;
      if (val.trim() !== '') {
        // Normalisasi koma menjadi titik untuk desimal lokal Indonesia (misal: "3,85" -> "3.85")
        const normalized = val.replace(',', '.');
        const num = Number(normalized);
        parsedNumber = isNaN(num) ? null : num;
      }
      setValues((prev) => ({
        ...prev,
        [nodeId]: {
          nilai_angka: parsedNumber,
          predikat_id: prev[nodeId]?.predikat_id ?? null,
          keterangan: prev[nodeId]?.keterangan ?? null,
          berlaku_sampai: prev[nodeId]?.berlaku_sampai ?? null,
        },
      }));
      return;
    }

    setValues((prev) => ({
      ...prev,
      [nodeId]: {
        nilai_angka: prev[nodeId]?.nilai_angka ?? null,
        predikat_id: prev[nodeId]?.predikat_id ?? null,
        keterangan: prev[nodeId]?.keterangan ?? null,
        berlaku_sampai: prev[nodeId]?.berlaku_sampai ?? null,
        [field]: val === '' ? null : val,
      },
    }));
  };

  const toggleNoteField = (nodeId: string) => {
    setExpandedNotes((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) {
        next.delete(nodeId);
      } else {
        next.add(nodeId);
      }
      return next;
    });
  };

  const handleSave = async (isSubmit: boolean = false) => {
    setStatusMsg(null);

    const totalFilled = Object.values(values).filter(
      (v) => v.nilai_angka !== null || (v.predikat_id !== null && v.predikat_id !== '')
    ).length;

    if (isSubmit && totalFilled === 0) {
      setStatusMsg({
        type: 'error',
        text: 'Mohon isi minimal satu data indikator sebelum mengirimkan (submit) laporan.',
      });
      return;
    }

    if (isSubmit) {
      setSubmitting(true);
      try {
        const res = await submitLaporanAction({
          laporanId: laporan?.id,
          uptId: upt.id,
          periodeId: periode.id,
          values,
        });

        if (!res.success) {
          throw new Error(res.error);
        }

        // Semua nilai yang disubmit otomatis terkonfirmasi untuk periode ini
        setInheritedIds(new Set());
        setStatusMsg({
          type: 'success',
          text: `Laporan berhasil disubmit (${totalFilled} indikator) dan kalkulasi otomatis ${res.calculatedCount} node tersimpan! Menunggu persetujuan Super Admin.`,
        });

        router.refresh();
      } catch (err: unknown) {
        const msg = err instanceof Error ? err.message : 'Gagal mengirimkan laporan';
        setStatusMsg({ type: 'error', text: msg });
      } finally {
        setSubmitting(false);
      }
      return;
    }

    setSaving(true);
    try {
      const supabase = createClient();

      // 1. Dapatkan atau buat laporan record
      let laporanId = laporan?.id;
      if (!laporanId) {
        const { data: newLap, error: errLap } = await supabase
          .from('laporan')
          .insert({
            upt_id: upt.id,
            periode_id: periode.id,
            status: 'DRAFT',
            submitted_at: null,
          })
          .select('id')
          .single();

        if (errLap) throw errLap;
        laporanId = newLap.id;
      } else {
        await supabase
          .from('laporan')
          .update({
            status: 'DRAFT',
            submitted_at: null,
          })
          .eq('id', laporanId);
      }

      // 2. Simpan isi leaf node yang terisi ke laporan_isi
      const rowsToUpsert = Object.entries(values)
        .filter(
          ([, v]) => v.nilai_angka !== null || (v.predikat_id !== null && v.predikat_id !== '')
        )
        .map(([nodeId, v]) => ({
          laporan_id: laporanId,
          node_id: nodeId,
          nilai_angka: v.nilai_angka,
          predikat_id: v.predikat_id,
          keterangan: v.keterangan?.trim() || null,
          berlaku_sampai: v.berlaku_sampai || null,
          sumber: 'MANUAL',
        }));

      if (rowsToUpsert.length > 0) {
        const { error: errIsi } = await supabase
          .from('laporan_isi')
          .upsert(rowsToUpsert, { onConflict: 'laporan_id,node_id' });

        if (errIsi) throw errIsi;
      }

      setInheritedIds(new Set());
      setStatusMsg({
        type: 'success',
        text: `Draft formulir berhasil disimpan (${totalFilled} indikator terisi).`,
      });

      router.refresh();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Gagal menyimpan draft';
      setStatusMsg({ type: 'error', text: msg });
    } finally {
      setSaving(false);
    }
  };

  // Hitung berapa indikator di tab aktif yang masih berstatus warisan abu-abu
  const activeInheritedCount = useMemo(
    () => currentLeafNodes.filter((n) => inheritedIds.has(n.id)).length,
    [currentLeafNodes, inheritedIds]
  );

  return (
    <div className="space-y-6">
      {/* Top Header Card */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-mono px-2 py-0.5 rounded-md font-bold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/80 dark:text-indigo-300">
              {upt.kode}
            </span>
            <span className="text-xs text-slate-500 dark:text-slate-400">{upt.nama}</span>
          </div>
          <h1 className="text-lg md:text-xl font-bold text-slate-900 dark:text-white mt-1">
            Formulir Pengisian Capaian Kinerja Antara (IKA)
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Status Laporan:{' '}
            <span className="font-semibold text-indigo-600 dark:text-indigo-400">
              {laporan?.status ?? 'DRAFT'}
            </span>
            {previousPeriodeLabel && (
              <span className="ml-2 text-slate-400">
                • Sandingan aktif: <strong className="text-slate-600 dark:text-slate-300">{previousPeriodeLabel}</strong>
              </span>
            )}
          </p>
        </div>

        {/* Periode Info & Action Buttons */}
        <div className="flex flex-wrap items-center gap-3">
          <div className="flex items-center gap-2 px-3.5 py-2 rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700">
            <Calendar className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0" />
            <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
              Tahun {periode.tahun} - Triwulan {periode.triwulan}
            </span>
            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 font-medium">
              {periode.status}
            </span>
          </div>

          {!isReadOnly && (
            <div className="flex items-center gap-2">
              <button
                onClick={() => handleSave(false)}
                disabled={saving || submitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-slate-700 dark:text-slate-200 bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 transition-colors disabled:opacity-50"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{saving ? 'Menyimpan...' : 'Simpan Draft'}</span>
              </button>
              <button
                onClick={() => handleSave(true)}
                disabled={saving || submitting}
                className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 transition-colors shadow-sm shadow-indigo-500/20 disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{submitting ? 'Mengirim...' : 'Submit Laporan'}</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Status Feedback Banner */}
      {statusMsg && (
        <div
          className={`p-4 rounded-xl text-xs flex items-center gap-2.5 border ${
            statusMsg.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
          }`}
        >
          {statusMsg.type === 'success' ? (
            <CheckCircle className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{statusMsg.text}</span>
        </div>
      )}

      {/* Read-only Banner */}
      {isReadOnly && (
        <div className="p-4 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200 dark:border-amber-800/60 text-xs text-amber-800 dark:text-amber-300 flex items-center gap-2.5">
          <Info className="w-4 h-4 shrink-0 text-amber-600" />
          <span>
            Laporan ini berstatus <strong>{laporan?.status}</strong> dan terkunci untuk pengeditan.
            Hubungi Administrator jika butuh revisi data.
          </span>
        </div>
      )}

      {/* Carry-Forward Notice Banner (jika ada nilai yang disalin dari periode sebelumnya) */}
      {!isReadOnly && previousPeriodeLabel && inheritedIds.size > 0 && (
        <div className="p-3.5 rounded-xl bg-slate-100/90 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 text-xs text-slate-700 dark:text-slate-300 flex flex-col sm:flex-row sm:items-center justify-between gap-2">
          <div className="flex items-start gap-2.5">
            <History className="w-4 h-4 shrink-0 text-slate-500 dark:text-slate-400 mt-0.5" />
            <span>
              <strong>{inheritedIds.size} indikator</strong> diisi otomatis dari periode{' '}
              <strong>{previousPeriodeLabel}</strong> (ditandai kotak{' '}
              <span className="px-1.5 py-0.5 rounded bg-slate-200 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-mono text-[10px]">
                abu-abu
              </span>
              ). Ubah hanya data yang mengalami perubahan, atau langsung simpan/konfirmasi jika tetap sama.
            </span>
          </div>
          {activeInheritedCount > 0 && (
            <button
              type="button"
              onClick={() => {
                setInheritedIds((prev) => {
                  const next = new Set(prev);
                  currentLeafNodes.forEach((n) => next.delete(n.id));
                  return next;
                });
              }}
              className="shrink-0 inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-600 text-[11px] font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 transition-colors"
            >
              <Check className="w-3 h-3 text-emerald-600" />
              Konfirmasi Semua di Tab Ini
            </button>
          )}
        </div>
      )}

      {/* Tabs Navigasi IKA Sesuai Role */}
      <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
        {visibleTabs.map((tab) => {
          const isActive = activeIka === tab.kode;
          const count = ikaCounts[tab.kode] || { filled: 0, total: 0 };
          return (
            <button
              key={tab.kode}
              onClick={() => setActiveIka(tab.kode)}
              className={`flex items-center gap-2 px-4 py-2.5 rounded-xl text-xs font-semibold whitespace-nowrap transition-all border ${
                isActive
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-sm shadow-indigo-500/20'
                  : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
              }`}
            >
              <Layers className="w-3.5 h-3.5 shrink-0" />
              <span>{tab.label}</span>
              <span
                className={`text-[10px] font-mono px-1.5 py-0.5 rounded-md ${
                  isActive
                    ? 'bg-white/20 text-white'
                    : count.filled > 0
                    ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                }`}
              >
                {count.filled}/{count.total}
              </span>
            </button>
          );
        })}
      </div>

      {/* Input Table */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              {IKA_TABS.find((t) => t.kode === activeIka)?.desc} ({activeIka})
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              Isi realisasi data mentah triwulanan di bawah ini — sandingan periode lalu ditampilkan otomatis
            </p>
          </div>
          <span className="text-xs font-mono text-slate-400">
            {currentLeafNodes.length} indikator
          </span>
        </div>

        {currentLeafNodes.length === 0 ? (
          <div className="py-12 text-center text-xs text-slate-400">
            Tidak ada indikator input manual untuk kategori ini.
          </div>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
                <tr>
                  <th className="py-3 px-4 w-36">Kode &amp; Bobot</th>
                  <th className="py-3 px-4">Nama Indikator &amp; Analisis Target</th>
                  <th className="py-3 px-4 w-44 text-right">
                    Periode Lalu
                    {previousPeriodeLabel && (
                      <span className="block text-[10px] font-mono font-normal text-slate-400">
                        ({previousPeriodeLabel})
                      </span>
                    )}
                  </th>
                  <th className="py-3 px-4 w-60 text-right">
                    Periode Ini
                    <span className="block text-[10px] font-mono font-normal text-indigo-500 dark:text-indigo-400">
                      ({periode.tahun} TW {periode.triwulan})
                    </span>
                  </th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {currentLeafNodes.map((node) => {
                  const nodeVal = values[node.id] || {
                    nilai_angka: null,
                    predikat_id: null,
                    keterangan: null,
                    berlaku_sampai: null,
                  };
                  const prevVal = previousValues[node.id];
                  const isInherited = inheritedIds.has(node.id);

                  // Evaluasi apakah realisasi di bawah target (untuk analisis penyebab §20.2)
                  const targetCheck = cekDibawahTarget(node, nodeVal.nilai_angka, values);
                  const showNoteBox =
                    targetCheck.dibawahTarget ||
                    expandedNotes.has(node.id) ||
                    Boolean(nodeVal.keterangan && nodeVal.keterangan.trim() !== '');

                  // Evaluasi masa berlaku untuk node PREDIKAT
                  const expiryInfo =
                    node.tipe_input === 'PREDIKAT'
                      ? evaluasiMasaBerlaku(nodeVal.berlaku_sampai)
                      : null;

                  // Hitung delta numerik dibanding periode lalu
                  const deltaAngka =
                    node.tipe_input === 'ANGKA' &&
                    prevVal?.nilai_angka !== null &&
                    prevVal?.nilai_angka !== undefined &&
                    nodeVal.nilai_angka !== null &&
                    nodeVal.nilai_angka !== undefined
                      ? Math.round((nodeVal.nilai_angka - prevVal.nilai_angka) * 100) / 100
                      : null;

                  const prevPredikat =
                    prevVal?.predikat_id ? predikatMapById.get(prevVal.predikat_id) : null;

                  return (
                    <tr
                      key={node.id}
                      className={`align-top transition-colors ${
                        targetCheck.dibawahTarget
                          ? 'bg-amber-50/40 dark:bg-amber-950/15'
                          : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                      }`}
                    >
                      {/* Kolom 1: Kode & Bobot */}
                      <td className="py-3.5 px-4">
                        <div className="font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {node.kode}
                        </div>
                        <div className="mt-1 flex flex-wrap items-center gap-1">
                          <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400">
                            {node.tipe_input}
                          </span>
                          {Number(node.bobot) > 0 && (
                            <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-300 font-semibold">
                              Bobot {Math.round(Number(node.bobot) * 100)}%
                            </span>
                          )}
                        </div>
                      </td>

                      {/* Kolom 2: Nama Indikator + Analisis Target */}
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">
                          {node.nama}
                        </p>
                        {node.catatan && (
                          <p className="text-[11px] text-slate-400 dark:text-slate-500 italic mt-0.5">
                            {node.catatan}
                          </p>
                        )}

                        {/* Info Target & Peringatan Di Bawah Target */}
                        {targetCheck.targetNilai !== null && (
                          <div className="mt-1.5 flex flex-wrap items-center gap-2 text-[11px]">
                            <span className="text-slate-500 dark:text-slate-400">
                              Target:{' '}
                              <strong className="font-mono text-slate-700 dark:text-slate-200">
                                {targetCheck.targetNilai}
                              </strong>
                            </span>
                            {targetCheck.dibawahTarget && (
                              <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-100 text-amber-800 dark:bg-amber-950/80 dark:text-amber-300 border border-amber-300/60 dark:border-amber-800">
                                <AlertTriangle className="w-3 h-3" />
                                Di bawah target ({targetCheck.selisih}) — Isi analisis penyebab
                              </span>
                            )}
                          </div>
                        )}

                        {/* Input Analisis / Keterangan Penyebab (§20.2) */}
                        {showNoteBox ? (
                          <div className="mt-2">
                            <label className="block text-[10px] font-semibold text-slate-500 dark:text-slate-400 mb-1">
                              {targetCheck.dibawahTarget
                                ? 'Analisis Penyebab Tidak Memenuhi Target'
                                : 'Catatan / Analisis Capaian'}
                            </label>
                            <textarea
                              rows={2}
                              disabled={isReadOnly}
                              value={nodeVal.keterangan ?? ''}
                              onChange={(e) =>
                                handleInputChange(node.id, 'keterangan', e.target.value)
                              }
                              placeholder={
                                targetCheck.dibawahTarget
                                  ? 'Jelaskan kendala/penyebab realisasi belum memenuhi target (misal: kuota diklat ditunda, pendaftar kurang, dsb.)...'
                                  : 'Tambahkan catatan/analisis capaian jika diperlukan...'
                              }
                              className={`w-full px-2.5 py-1.5 rounded-lg text-[11px] border focus:outline-hidden focus:ring-2 resize-none disabled:opacity-60 ${
                                targetCheck.dibawahTarget && !(nodeVal.keterangan?.trim())
                                  ? 'bg-amber-50/70 dark:bg-amber-950/30 border-amber-300 dark:border-amber-700 text-slate-900 dark:text-slate-100 focus:ring-amber-500'
                                  : 'bg-slate-50 dark:bg-slate-800/70 border-slate-200 dark:border-slate-700 text-slate-800 dark:text-slate-200 focus:ring-indigo-500'
                              }`}
                            />
                          </div>
                        ) : (
                          !isReadOnly && (
                            <button
                              type="button"
                              onClick={() => toggleNoteField(node.id)}
                              className="mt-1.5 inline-flex items-center gap-1 text-[11px] font-medium text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                            >
                              <MessageSquarePlus className="w-3 h-3" />
                              Tambah analisis / keterangan
                            </button>
                          )
                        )}
                      </td>

                      {/* Kolom 3: Sandingan Periode Lalu */}
                      <td className="py-3.5 px-4 text-right">
                        {prevVal &&
                        (prevVal.nilai_angka !== null || prevPredikat !== null) ? (
                          <div className="space-y-1">
                            <div className="font-mono text-xs font-semibold text-slate-400 dark:text-slate-500">
                              {node.tipe_input === 'PREDIKAT'
                                ? prevPredikat
                                  ? `${prevPredikat.predikat} (${prevPredikat.skor})`
                                  : '-'
                                : prevVal.nilai_angka}
                            </div>

                            {/* Indikator selisih vs periode lalu */}
                            {deltaAngka !== null && (
                              <div className="flex justify-end">
                                {deltaAngka > 0 ? (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-emerald-600 dark:text-emerald-400">
                                    <TrendingUp className="w-3 h-3" />+{deltaAngka}
                                  </span>
                                ) : deltaAngka < 0 ? (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono font-semibold text-rose-600 dark:text-rose-400">
                                    <TrendingDown className="w-3 h-3" />
                                    {deltaAngka}
                                  </span>
                                ) : (
                                  <span className="inline-flex items-center gap-0.5 text-[10px] font-mono text-slate-400">
                                    <Minus className="w-3 h-3" />
                                    Tetap
                                  </span>
                                )}
                              </div>
                            )}

                            {prevVal.berlaku_sampai && (
                              <div className="text-[10px] text-slate-400 font-mono">
                                s.d. {prevVal.berlaku_sampai}
                              </div>
                            )}
                          </div>
                        ) : (
                          <span className="text-slate-300 dark:text-slate-600 font-mono">-</span>
                        )}
                      </td>

                      {/* Kolom 4: Input Periode Ini (+ Masa Berlaku untuk PREDIKAT) */}
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex flex-col items-end gap-1.5">
                          {node.tipe_input === 'ANGKA' ? (
                            <input
                              type="text"
                              inputMode="decimal"
                              disabled={isReadOnly}
                              value={
                                nodeVal.nilai_angka !== null && nodeVal.nilai_angka !== undefined
                                  ? nodeVal.nilai_angka
                                  : ''
                              }
                              onChange={(e) =>
                                handleInputChange(node.id, 'nilai_angka', e.target.value)
                              }
                              placeholder={node.max_nilai ? `Maks: ${node.max_nilai}` : '0'}
                              className={`w-40 px-3 py-1.5 rounded-lg text-right font-mono text-xs border focus:ring-2 focus:ring-indigo-500 focus:outline-hidden disabled:opacity-50 transition-colors ${
                                isInherited
                                  ? 'bg-slate-100/90 dark:bg-slate-800/40 text-slate-400 dark:text-slate-400 border-dashed border-slate-300 dark:border-slate-600'
                                  : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700'
                              }`}
                            />
                          ) : node.tipe_input === 'PREDIKAT' ? (
                            <>
                              <select
                                disabled={isReadOnly}
                                value={nodeVal.predikat_id ?? ''}
                                onChange={(e) =>
                                  handleInputChange(node.id, 'predikat_id', e.target.value)
                                }
                                className={`w-48 px-2.5 py-1.5 rounded-lg text-xs border focus:ring-2 focus:ring-indigo-500 focus:outline-hidden disabled:opacity-50 transition-colors ${
                                  isInherited
                                    ? 'bg-slate-100/90 dark:bg-slate-800/40 text-slate-400 dark:text-slate-400 border-dashed border-slate-300 dark:border-slate-600'
                                    : 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white border-slate-200 dark:border-slate-700'
                                }`}
                              >
                                <option value="">Pilih Predikat</option>
                                {predikatList.map((p) => (
                                  <option key={p.id} value={p.id}>
                                    {p.predikat} (Skor: {p.skor})
                                  </option>
                                ))}
                              </select>

                              {/* Input Masa Berlaku Akreditasi (§20.2) */}
                              <div className="w-48 text-left">
                                <label className="flex items-center gap-1 text-[10px] text-slate-500 dark:text-slate-400 mb-0.5">
                                  <Clock className="w-3 h-3" />
                                  Masa Berlaku s.d.
                                </label>
                                <input
                                  type="date"
                                  disabled={isReadOnly}
                                  value={nodeVal.berlaku_sampai ?? ''}
                                  onChange={(e) =>
                                    handleInputChange(node.id, 'berlaku_sampai', e.target.value)
                                  }
                                  className="w-full px-2 py-1 rounded-lg text-[11px] font-mono bg-slate-50 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 focus:ring-2 focus:ring-indigo-500 focus:outline-hidden disabled:opacity-50"
                                />
                              </div>

                              {/* Badge Status Masa Berlaku */}
                              {expiryInfo && (
                                <span
                                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                                    expiryInfo.status === 'KADALUARSA'
                                      ? 'bg-rose-100 text-rose-700 dark:bg-rose-950/70 dark:text-rose-300'
                                      : expiryInfo.status === 'SEGERA_BERAKHIR'
                                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-950/70 dark:text-amber-300'
                                      : 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/70 dark:text-emerald-300'
                                  }`}
                                >
                                  {expiryInfo.status === 'KADALUARSA'
                                    ? `Kadaluarsa (${Math.abs(expiryInfo.sisaHari)} hari lalu)`
                                    : expiryInfo.status === 'SEGERA_BERAKHIR'
                                    ? `Segera berakhir (${expiryInfo.sisaHari} hari lagi)`
                                    : `Aktif (${Math.floor(expiryInfo.sisaHari / 30)} bln lagi)`}
                                </span>
                              )}
                            </>
                          ) : (
                            <span className="text-slate-400 italic">Dihitung otomatis</span>
                          )}

                          {/* Label & tombol konfirmasi cepat untuk nilai warisan abu-abu */}
                          {isInherited && !isReadOnly && (
                            <button
                              type="button"
                              onClick={() => markConfirmed(node.id)}
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-slate-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors"
                              title="Klik untuk menandai bahwa nilai periode ini memang tetap sama"
                            >
                              <History className="w-3 h-3" />
                              Salinan lalu • Klik konfirmasi
                            </button>
                          )}
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>
    </div>
  );
}
