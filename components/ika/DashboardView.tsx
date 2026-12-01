'use client';

import { useState, useMemo } from 'react';
import {
  RadarChart,
  Radar,
  PolarGrid,
  PolarAngleAxis,
  PolarRadiusAxis,
  Tooltip,
  ResponsiveContainer,
  PieChart,
  Pie,
  Cell,
  Legend,
} from 'recharts';
import {
  CheckCircle2,
  AlertTriangle,
  AlertOctagon,
  Building,
  TrendingUp,
  ArrowLeft,
  ChevronRight,
  Radar as RadarIcon,
  Info,
  FileCheck2,
  Clock,
  Layers,
  Users,
  Printer,
} from 'lucide-react';
import type { Upt, Periode, Profile } from '@/lib/types';
import {
  hitungAgregasiNasional,
  type NodeMetadata,
  type DashboardLaporanRef,
  type DashboardLaporanIsiRow,
  type DashboardHasilRow,
  type StatusCapaian,
  type UptKontribusiItem,
} from '@/lib/ika/calculations';

interface DashboardViewProps {
  uptList: Upt[];
  periodeList: Periode[];
  currentProfile: Profile;
  allNodes: NodeMetadata[];
  predikatMap: Record<string, number>;
  laporanPeriode: DashboardLaporanRef[];
  laporanIsiPeriode: DashboardLaporanIsiRow[];
  hasilHitungPeriode: DashboardHasilRow[];
  activePeriodeKey?: string;
}

interface RadarPoint {
  axis: string;
  kode: string;
  fullName: string;
  skor: number;
  target: number;
  bobot: number;
  jumlahUptMelapor: number;
  status: StatusCapaian;
}

export function DashboardView({
  uptList,
  periodeList,
  currentProfile,
  allNodes,
  predikatMap,
  laporanPeriode,
  laporanIsiPeriode,
  hasilHitungPeriode,
  activePeriodeKey,
}: DashboardViewProps) {
  const [selectedUpt, setSelectedUpt] = useState<string>(
    currentProfile.role === 'ADMIN_UPT' && currentProfile.upt_id
      ? currentProfile.upt_id
      : 'ALL'
  );

  // Mode Radar: 'ALL_IKA' untuk Ringkasan 6 IKA, atau kode IKA spesifik ('IKA.01'..'IKA.06') untuk Drill-Down Detail
  const [radarMode, setRadarMode] = useState<string>('ALL_IKA');

  // Pilihan heading komponen untuk melihat kontribusi UPT spesifik (atau 'TOTAL_IKA' untuk total IKA terpilih)
  const [selectedKomponenForKontribusi, setSelectedKomponenForKontribusi] =
    useState<string>('TOTAL_IKA');

  // Filter status laporan: false = Approved + Submitted (real-time), true = hanya Approved
  const [onlyApproved, setOnlyApproved] = useState<boolean>(false);

  const currentPeriode =
    periodeList.find((p) => `${p.tahun}-Q${p.triwulan}` === activePeriodeKey) ||
    periodeList.find((p) => p.status === 'BUKA') ||
    periodeList[0];

  // Kalkulasi agregat nasional pooled (SUM/AVG di heading komponen) & kontribusi UPT (§20.4)
  const { summary, totalLaporanTercakup, totalApproved, totalSubmitted, isPooledNational } = useMemo(
    () =>
      hitungAgregasiNasional(
        allNodes,
        uptList,
        laporanPeriode,
        laporanIsiPeriode,
        hasilHitungPeriode,
        predikatMap,
        {
          filterUptId: selectedUpt,
          onlyApproved,
        }
      ),
    [
      allNodes,
      uptList,
      laporanPeriode,
      laporanIsiPeriode,
      hasilHitungPeriode,
      predikatMap,
      selectedUpt,
      onlyApproved,
    ]
  );

  const handleSelectRadarMode = (mode: string) => {
    setRadarMode(mode);
    setSelectedKomponenForKontribusi('TOTAL_IKA');
  };

  // IKA yang sedang dipilih dalam mode Detail (null jika mode Ringkasan 6 IKA)
  const selectedIkaDetail = useMemo(
    () => (radarMode === 'ALL_IKA' ? null : summary.find((s) => s.kode === radarMode) || null),
    [radarMode, summary]
  );

  // Item aktif untuk metrik & donut
  const activeItems = useMemo(() => {
    if (selectedIkaDetail) {
      return selectedIkaDetail.komponen.map((k) => ({
        kode: k.kode,
        nama: k.nama,
        skor: k.skor,
        status: k.status,
        hasData: k.hasData,
      }));
    }
    return summary.map((s) => ({
      kode: s.kode,
      nama: s.nama,
      skor: s.skor,
      status: s.status,
      hasData: s.hasData,
    }));
  }, [selectedIkaDetail, summary]);

  const rataRataCapaian = useMemo(() => {
    if (selectedIkaDetail) return selectedIkaDetail.skor;
    const withData = summary.filter((s) => s.hasData);
    if (withData.length === 0) return 0;
    return (
      Math.round((withData.reduce((acc, item) => acc + item.skor, 0) / withData.length) * 10) / 10
    );
  }, [selectedIkaDetail, summary]);

  const totalTercapai = activeItems.filter((s) => s.hasData && s.status === 'TERCAPAI').length;
  const totalMendekati = activeItems.filter((s) => s.hasData && s.status === 'MENDEKATI').length;
  const totalKritis = activeItems.filter((s) => s.hasData && s.status === 'KRITIS').length;
  const totalBelumAdaData = activeItems.filter((s) => !s.hasData).length;
  const totalTerisi = activeItems.length - totalBelumAdaData;

  // Data untuk Radar Chart
  const radarData: RadarPoint[] = useMemo(() => {
    if (selectedIkaDetail) {
      return selectedIkaDetail.komponen.map((k) => ({
        axis: k.shortLabel,
        kode: k.kode,
        fullName: k.nama,
        skor: k.skor,
        target: 100,
        bobot: k.bobot,
        jumlahUptMelapor: k.jumlahUptMelapor,
        status: k.status,
      }));
    }
    return summary.map((s) => ({
      axis: s.kode,
      kode: s.kode,
      fullName: s.nama,
      skor: s.skor,
      target: 100,
      bobot: s.bobot,
      jumlahUptMelapor: s.jumlahUptMelapor,
      status: s.status,
    }));
  }, [selectedIkaDetail, summary]);

  const maxRadarDomain = useMemo(() => {
    const highest = Math.max(100, ...radarData.map((d) => d.skor));
    return Math.ceil(highest / 20) * 20;
  }, [radarData]);

  // Daftar kontribusi UPT aktif pada Panel Kontribusi Nasional (§20.4)
  const activeKontribusiList: {
    title: string;
    subtitle: string;
    items: UptKontribusiItem[];
  } | null = useMemo(() => {
    if (selectedUpt !== 'ALL' || !isPooledNational || !selectedIkaDetail) return null;

    if (selectedKomponenForKontribusi === 'TOTAL_IKA') {
      return {
        title: `Kontribusi per UPT terhadap ${selectedIkaDetail.kode}`,
        subtitle:
          'Akumulasi sumbangan poin terbobot tiap UPT dari seluruh heading komponen (data mentah digabung dulu lalu dibobotkan)',
        items: selectedIkaDetail.kontribusiUpt || [],
      };
    }

    const komp = selectedIkaDetail.komponen.find(
      (k) => k.nodeId === selectedKomponenForKontribusi
    );
    if (!komp) return null;

    return {
      title: `Kontribusi per UPT — ${komp.kode} (${komp.nama})`,
      subtitle:
        komp.metodeAgregasi === 'SUM'
          ? `Metode SUM: data mentah seluruh UPT dijumlahkan dulu di heading komponen (Bobot ${Math.round(komp.bobot * 100)}%)`
          : `Metode AVG: skor/predikat seluruh UPT dirata-ratakan di heading komponen (Bobot ${Math.round(komp.bobot * 100)}%)`,
      items: komp.kontribusiUpt || [],
    };
  }, [selectedUpt, isPooledNational, selectedIkaDetail, selectedKomponenForKontribusi]);

  const pieData = [
    { name: 'Tercapai (≥100%)', value: totalTercapai, color: '#10B981' },
    { name: 'Mendekati (80-99%)', value: totalMendekati, color: '#F59E0B' },
    { name: 'Kritis (<80%)', value: totalKritis, color: '#EF4444' },
    { name: 'Belum Ada Data', value: totalBelumAdaData, color: '#94A3B8' },
  ].filter((p) => p.value > 0);

  const getStatusBadge = (status: StatusCapaian, hasData: boolean) => {
    if (!hasData) {
      return (
        <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-medium whitespace-nowrap bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400 border border-slate-200/70 dark:border-slate-700/60">
          Belum Ada Data
        </span>
      );
    }
    switch (status) {
      case 'TERCAPAI':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/40">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0" /> Tercapai
          </span>
        );
      case 'MENDEKATI':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/40">
            <AlertTriangle className="w-3.5 h-3.5 shrink-0" /> Mendekati
          </span>
        );
      case 'KRITIS':
        return (
          <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-semibold whitespace-nowrap bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/40">
            <AlertOctagon className="w-3.5 h-3.5 shrink-0" /> Kritis
          </span>
        );
    }
  };

  const getProgressBarColor = (status: StatusCapaian, hasData: boolean) => {
    if (!hasData) return 'bg-slate-300 dark:bg-slate-700';
    if (status === 'TERCAPAI') return 'bg-emerald-500';
    if (status === 'MENDEKATI') return 'bg-amber-500';
    return 'bg-rose-500';
  };

  const selectedUptObj = uptList.find((u) => u.id === selectedUpt);

  return (
    <div className="space-y-5">
      {/* Top Header & Filter Strip (anti-terpotong di semua lebar layar) */}
      <div className="space-y-3 pb-3 border-b border-slate-200 dark:border-slate-800">
        {/* Baris 1: Judul Utama Penuh + Tombol Cetak */}
        <div className="flex flex-col sm:flex-row sm:items-start justify-between gap-2">
          <div>
            <h1 className="text-lg md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
              Dashboard Capaian Kinerja Antara (IKA)
            </h1>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {selectedUpt === 'ALL'
                ? 'Ringkasan gabungan seluruh UPT dihitung dari heading komponen beserta kontribusi tiap UPT'
                : `Monitoring real-time capaian unit: ${selectedUptObj?.nama || currentProfile.upt?.nama || 'UPT'}`}
            </p>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {currentPeriode && (
              <span className="hidden print:inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-mono font-semibold bg-emerald-50 text-emerald-700 border border-emerald-200">
                Tahun {currentPeriode.tahun} - TW {currentPeriode.triwulan}
              </span>
            )}
            <button
              type="button"
              onClick={() => window.print()}
              className="print:hidden inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-600 dark:hover:text-indigo-400 transition-colors shadow-2xs whitespace-nowrap"
              title="Cetak atau Simpan Ringkasan Dashboard sebagai PDF"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>Cetak / PDF</span>
            </button>
          </div>
        </div>

        {/* Baris 2: Filter Controls & Mode Indicator (1 baris sejajar & lega) */}
        <div className="flex flex-wrap items-center justify-between gap-2 print:hidden">
          <div className="flex flex-wrap items-center gap-2">
            {currentProfile.role !== 'ADMIN_UPT' && (
              <div className="flex items-center gap-2 px-3 py-1.5 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 text-xs shadow-2xs">
                <Building className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                <select
                  value={selectedUpt}
                  onChange={(e) => setSelectedUpt(e.target.value)}
                  className="bg-transparent text-slate-800 dark:text-slate-200 font-medium focus:outline-hidden cursor-pointer max-w-[230px]"
                >
                  <option value="ALL" className="dark:bg-slate-900">
                    Semua UPT (Agregat Nasional)
                  </option>
                  {uptList.map((upt) => (
                    <option key={upt.id} value={upt.id} className="dark:bg-slate-900">
                      {upt.kode} - {upt.nama}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {/* Toggle Status Data */}
            <div className="inline-flex items-center p-0.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 border border-slate-200 dark:border-slate-700 text-[11px] shrink-0">
              <button
                type="button"
                onClick={() => setOnlyApproved(false)}
                className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  !onlyApproved
                    ? 'bg-white dark:bg-slate-900 text-indigo-600 dark:text-indigo-400 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Semua Terkirim ({totalApproved + totalSubmitted})
              </button>
              <button
                type="button"
                onClick={() => setOnlyApproved(true)}
                className={`px-2.5 py-1 rounded-lg font-semibold whitespace-nowrap transition-all ${
                  onlyApproved
                    ? 'bg-white dark:bg-slate-900 text-emerald-600 dark:text-emerald-400 shadow-2xs'
                    : 'text-slate-500 dark:text-slate-400 hover:text-slate-700 dark:hover:text-slate-200'
                }`}
              >
                Hanya Approved ({totalApproved})
              </button>
            </div>
          </div>

          {isPooledNational && (
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-[11px] font-semibold bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300 border border-indigo-200/70 dark:border-indigo-800/60 whitespace-nowrap">
              <Layers className="w-3 h-3" />
              Agregasi Gabungan UPT (SUM/AVG)
            </span>
          )}
        </div>
      </div>

      {/* Empty State Notice */}
      {totalLaporanTercakup === 0 && (
        <div className="p-4 rounded-2xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/70 dark:border-indigo-800/50 flex items-start gap-3 text-xs text-indigo-900 dark:text-indigo-200">
          <Info className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
          <div>
            <p className="font-semibold">
              Belum ada laporan{' '}
              {onlyApproved ? 'berstatus Approved' : 'yang disubmit atau disetujui'} pada periode ini.
            </p>
            <p className="text-indigo-700/80 dark:text-indigo-300/80 mt-0.5">
              Grafik, skor gabungan nasional, dan kontribusi per UPT akan terisi otomatis secara real-time segera setelah laporan dikirimkan.
            </p>
          </div>
        </div>
      )}

      {/* Metric Cards Row (ramping agar Radar Chart tampil utuh above the fold) */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-xs font-medium">
              {selectedIkaDetail ? `Skor ${selectedIkaDetail.kode}` : 'Rata-Rata Capaian'}
            </span>
            <TrendingUp className="w-4 h-4 text-indigo-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-slate-900 dark:text-white">
              {rataRataCapaian}%
            </span>
            <span className="text-xs font-semibold text-indigo-600 dark:text-indigo-400 whitespace-nowrap">
              {totalTerisi}/{activeItems.length} Terisi
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-xs font-medium">Tercapai (≥ 100%)</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-emerald-600 dark:text-emerald-400">
              {totalTercapai}
            </span>
            <span className="text-xs text-slate-400">
              {selectedIkaDetail ? 'Komponen' : 'Indikator'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-xs font-medium">Mendekati (80 - 99%)</span>
            <AlertTriangle className="w-4 h-4 text-amber-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-amber-600 dark:text-amber-400">
              {totalMendekati}
            </span>
            <span className="text-xs text-slate-400">
              {selectedIkaDetail ? 'Komponen' : 'Indikator'}
            </span>
          </div>
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 mb-1.5">
            <span className="text-xs font-medium">Kritis (&lt; 80%)</span>
            <AlertOctagon className="w-4 h-4 text-rose-500" />
          </div>
          <div className="flex items-baseline gap-2">
            <span className="text-2xl sm:text-3xl font-extrabold text-rose-600 dark:text-rose-400">
              {totalKritis}
            </span>
            <span className="text-xs text-slate-400">
              {selectedIkaDetail ? 'Komponen' : 'Indikator'}
            </span>
          </div>
        </div>
      </div>

      {/* Visualisasi Charts (Radar Chart + Donut Distribution) */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        <div className="lg:col-span-2 p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 mb-4">
            <div className="flex items-center gap-2">
              <div className="w-8 h-8 rounded-xl bg-indigo-50 dark:bg-indigo-950/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400 shrink-0">
                <RadarIcon className="w-4 h-4" />
              </div>
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  {selectedIkaDetail
                    ? `Radar Detail Komponen — ${selectedIkaDetail.kode}`
                    : 'Radar Capaian 6 Indikator Kinerja Antara (IKA.01 – IKA.06)'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  {selectedIkaDetail
                    ? selectedIkaDetail.nama
                    : 'Pilih salah satu IKA di bawah untuk melihat detail komponen & kontribusi tiap UPT'}
                </p>
              </div>
            </div>
          </div>

          {/* Mode Switcher Pills (swipe horizontal di mobile, 1 baris rapi di desktop) */}
          <div className="flex flex-nowrap overflow-x-auto sm:flex-wrap items-center gap-1.5 mb-3 pb-3 border-b border-slate-100 dark:border-slate-800/80 scrollbar-none">
            <button
              type="button"
              onClick={() => handleSelectRadarMode('ALL_IKA')}
              className={`px-3 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all border ${
                radarMode === 'ALL_IKA'
                  ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs shadow-indigo-500/20'
                  : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
              }`}
            >
              Semua IKA (1–6)
            </button>
            {summary.map((ika) => {
              const isSelected = radarMode === ika.kode;
              return (
                <button
                  key={ika.kode}
                  type="button"
                  onClick={() => handleSelectRadarMode(ika.kode)}
                  className={`px-2.5 py-1.5 rounded-xl text-xs font-semibold whitespace-nowrap shrink-0 transition-all border ${
                    isSelected
                      ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs shadow-indigo-500/20'
                      : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400 dark:hover:border-indigo-500'
                  }`}
                >
                  {ika.kode}
                </button>
              );
            })}
          </div>

          {/* Radar Chart Canvas (angle 30° bebas tabrakan + vertex dots) */}
          <div className="h-72 sm:h-80 w-full">
            {radarData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <RadarChart cx="50%" cy="50%" outerRadius="78%" data={radarData}>
                  <PolarGrid stroke="#94A3B8" strokeOpacity={0.28} />
                  <PolarAngleAxis
                    dataKey="axis"
                    tick={{ fill: '#64748B', fontSize: 12, fontWeight: 600 }}
                  />
                  <PolarRadiusAxis
                    angle={30}
                    domain={[0, maxRadarDomain]}
                    tick={{ fill: '#94A3B8', fontSize: 10 }}
                    tickCount={5}
                  />
                  <Radar
                    name="Target (100%)"
                    dataKey="target"
                    stroke="#10B981"
                    strokeWidth={1.5}
                    strokeDasharray="4 4"
                    fill="none"
                  />
                  <Radar
                    name="Skor Capaian (%)"
                    dataKey="skor"
                    stroke="#4F46E5"
                    strokeWidth={2.5}
                    fill="#4F46E5"
                    fillOpacity={0.26}
                    dot={{ r: 4, fill: '#4F46E5', stroke: '#ffffff', strokeWidth: 1.5 }}
                    activeDot={{ r: 6, fill: '#4338CA', stroke: '#ffffff', strokeWidth: 2 }}
                  />
                  <Legend wrapperStyle={{ fontSize: '12px', paddingTop: '8px' }} />
                  <Tooltip
                    content={({ active, payload }) => {
                      if (!active || !payload || payload.length === 0) return null;
                      const pt = payload[0].payload as RadarPoint;
                      return (
                        <div className="rounded-xl bg-slate-900 border border-slate-700 p-3 shadow-lg text-xs text-slate-100 max-w-xs">
                          <p className="font-bold text-indigo-300">{pt.kode}</p>
                          <p className="text-slate-300 text-[11px] mb-2 leading-snug">
                            {pt.fullName}
                          </p>
                          <div className="space-y-1 border-t border-slate-700/80 pt-1.5 font-mono text-[11px]">
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">Capaian:</span>
                              <span className="font-bold text-white">{pt.skor}%</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">Target Acuan:</span>
                              <span className="text-emerald-400">100%</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">Bobot:</span>
                              <span>{Math.round(pt.bobot * 100)}%</span>
                            </div>
                            <div className="flex justify-between gap-4">
                              <span className="text-slate-400">Laporan Masuk:</span>
                              <span>{pt.jumlahUptMelapor} unit</span>
                            </div>
                          </div>
                        </div>
                      );
                    }}
                  />
                </RadarChart>
              </ResponsiveContainer>
            ) : (
              <div className="h-full flex items-center justify-center text-xs text-slate-400">
                Struktur indikator belum tersedia.
              </div>
            )}
          </div>
        </div>

        {/* Donut Distribution & Reporting Progress */}
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col justify-between">
          <div>
            <h2 className="text-sm font-bold text-slate-900 dark:text-white mb-1">
              Distribusi Status Capaian
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mb-2">
              {selectedIkaDetail
                ? `Berdasarkan komponen pada ${selectedIkaDetail.kode}`
                : 'Berdasarkan 6 IKA pada periode aktif'}
            </p>
          </div>

          <div className="relative h-52 w-full flex items-center justify-center">
            {pieData.length > 0 ? (
              <>
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={pieData}
                      cx="50%"
                      cy="50%"
                      innerRadius={54}
                      outerRadius={78}
                      paddingAngle={4}
                      dataKey="value"
                    >
                      {pieData.map((entry, index) => (
                        <Cell key={`pie-cell-${index}`} fill={entry.color} />
                      ))}
                    </Pie>
                    <Tooltip
                      contentStyle={{
                        backgroundColor: '#0f172a',
                        borderRadius: '12px',
                        borderColor: '#334155',
                        fontSize: '12px',
                        color: '#fff',
                      }}
                    />
                  </PieChart>
                </ResponsiveContainer>
                <div className="pointer-events-none absolute inset-0 flex flex-col items-center justify-center">
                  <span className="text-xl font-extrabold text-slate-900 dark:text-white leading-none">
                    {totalTerisi}/{activeItems.length}
                  </span>
                  <span className="text-[10px] font-semibold text-slate-400 dark:text-slate-500 mt-1 uppercase tracking-wider">
                    Terisi
                  </span>
                </div>
              </>
            ) : (
              <p className="text-xs text-slate-400">Belum ada data</p>
            )}
          </div>

          <div className="space-y-2 pt-3 border-t border-slate-100 dark:border-slate-800/60 text-xs">
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" /> Tercapai (≥100%)
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">{totalTercapai}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-amber-500" /> Mendekati (80–99%)
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">{totalMendekati}</span>
            </div>
            <div className="flex items-center justify-between">
              <span className="flex items-center gap-1.5 text-slate-600 dark:text-slate-300">
                <span className="w-2.5 h-2.5 rounded-full bg-rose-500" /> Kritis (&lt;80%)
              </span>
              <span className="font-semibold text-slate-900 dark:text-white">{totalKritis}</span>
            </div>
            {totalBelumAdaData > 0 && (
              <div className="flex items-center justify-between">
                <span className="flex items-center gap-1.5 text-slate-500 dark:text-slate-400">
                  <span className="w-2.5 h-2.5 rounded-full bg-slate-400" /> Belum Ada Data
                </span>
                <span className="font-semibold text-slate-600 dark:text-slate-300">
                  {totalBelumAdaData}
                </span>
              </div>
            )}

            <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800/60 grid grid-cols-2 gap-2">
              <div className="p-2 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-200/50 dark:border-emerald-900/50">
                <div className="flex items-center gap-1 text-[10px] text-emerald-700 dark:text-emerald-400 font-medium">
                  <FileCheck2 className="w-3 h-3" /> Approved
                </div>
                <p className="text-base font-bold text-emerald-700 dark:text-emerald-300 mt-0.5">
                  {totalApproved}
                </p>
              </div>
              <div className="p-2 rounded-xl bg-indigo-50/70 dark:bg-indigo-950/30 border border-indigo-200/50 dark:border-indigo-900/50">
                <div className="flex items-center gap-1 text-[10px] text-indigo-700 dark:text-indigo-400 font-medium">
                  <Clock className="w-3 h-3" /> Submitted
                </div>
                <p className="text-base font-bold text-indigo-700 dark:text-indigo-300 mt-0.5">
                  {totalSubmitted}
                </p>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Tabel Rincian: Ringkasan 6 IKA ATAU Detail Komponen IKA Terpilih */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs space-y-5">
        {selectedIkaDetail ? (
          <>
            <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
              <div>
                <button
                  type="button"
                  onClick={() => handleSelectRadarMode('ALL_IKA')}
                  className="inline-flex items-center gap-1 text-xs font-semibold text-indigo-600 dark:text-indigo-400 hover:underline mb-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  Kembali ke Ringkasan 6 IKA
                </button>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Rincian Heading Komponen {selectedIkaDetail.kode} — {selectedIkaDetail.nama}
                </h2>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-xs text-slate-500 dark:text-slate-400">Total Skor IKA:</span>
                <span className="text-base font-extrabold text-indigo-600 dark:text-indigo-400 font-mono">
                  {selectedIkaDetail.hasData ? `${selectedIkaDetail.skor}%` : '-'}
                </span>
                {getStatusBadge(selectedIkaDetail.status, selectedIkaDetail.hasData)}
              </div>
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Kode</th>
                    <th className="py-3 px-4">Heading Komponen / Unit</th>
                    <th className="py-3 px-4 text-center">Agregasi</th>
                    <th className="py-3 px-4 text-center">Bobot</th>
                    <th className="py-3 px-4 text-center">Laporan Masuk</th>
                    <th className="py-3 px-4 text-right w-44">Skor Capaian</th>
                    <th className="py-3 px-4 text-right">Skor Terbobot</th>
                    <th className="py-3 px-4 text-center">Status</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {selectedIkaDetail.komponen.map((komp) => {
                    const isActiveKomp = selectedKomponenForKontribusi === komp.nodeId;
                    return (
                      <tr
                        key={komp.nodeId}
                        onClick={() =>
                          selectedUpt === 'ALL' &&
                          isPooledNational &&
                          setSelectedKomponenForKontribusi(komp.nodeId)
                        }
                        className={`transition-colors ${
                          selectedUpt === 'ALL' && isPooledNational ? 'cursor-pointer' : ''
                        } ${
                          isActiveKomp
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/30'
                            : 'hover:bg-slate-50/70 dark:hover:bg-slate-800/40'
                        }`}
                      >
                        <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {komp.kode}
                        </td>
                        <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                          {komp.nama}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span
                            className={`inline-block px-2 py-0.5 rounded-md font-mono text-[10px] font-semibold ${
                              komp.metodeAgregasi === 'SUM'
                                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                                : 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
                            }`}
                          >
                            {komp.metodeAgregasi}
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          <span className="inline-block px-2 py-0.5 rounded-md font-mono text-[11px] font-semibold bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            {Math.round(komp.bobot * 100)}%
                          </span>
                        </td>
                        <td className="py-3.5 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                          {komp.jumlahUptMelapor} unit
                        </td>
                        <td className="py-3.5 px-4 text-right">
                          <div className="flex items-center justify-end gap-2.5">
                            <div className="w-20 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                              <div
                                className={`h-full rounded-full ${getProgressBarColor(komp.status, komp.hasData)}`}
                                style={{ width: `${Math.min(100, komp.skor)}%` }}
                              />
                            </div>
                            <span className="font-bold text-slate-900 dark:text-white font-mono w-14">
                              {komp.hasData ? `${komp.skor}%` : '-'}
                            </span>
                          </div>
                        </td>
                        <td className="py-3.5 px-4 text-right font-mono font-semibold text-slate-700 dark:text-slate-300">
                          {komp.hasData ? komp.skorTerbobot : '-'}
                        </td>
                        <td className="py-3.5 px-4 text-center">
                          {getStatusBadge(komp.status, komp.hasData)}
                        </td>
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>

            {/* Panel Kontribusi per UPT pada Mode Agregat Nasional (§20.4) */}
            {activeKontribusiList && (
              <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/70 flex items-center justify-center text-indigo-600 dark:text-indigo-400">
                      <Users className="w-3.5 h-3.5" />
                    </div>
                    <div>
                      <h3 className="text-xs font-bold text-slate-900 dark:text-white">
                        {activeKontribusiList.title}
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        {activeKontribusiList.subtitle}
                      </p>
                    </div>
                  </div>

                  {/* Pill Switcher Kontribusi Total IKA vs per Heading Komponen (1 baris utuh tanpa orphan) */}
                  <div className="flex flex-nowrap overflow-x-auto items-center gap-1.5 shrink-0 max-w-full pb-0.5 scrollbar-none">
                    <button
                      type="button"
                      onClick={() => setSelectedKomponenForKontribusi('TOTAL_IKA')}
                      className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                        selectedKomponenForKontribusi === 'TOTAL_IKA'
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      Total {selectedIkaDetail.kode}
                    </button>
                    {selectedIkaDetail.komponen.map((k) => (
                      <button
                        key={k.nodeId}
                        type="button"
                        onClick={() => setSelectedKomponenForKontribusi(k.nodeId)}
                        className={`px-2 py-1 rounded-lg text-[11px] font-semibold border whitespace-nowrap shrink-0 transition-colors ${
                          selectedKomponenForKontribusi === k.nodeId
                            ? 'bg-indigo-600 text-white border-indigo-600'
                            : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-indigo-400'
                        }`}
                      >
                        {k.shortLabel}
                      </button>
                    ))}
                  </div>
                </div>

                {activeKontribusiList.items.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    Belum ada UPT yang mengirimkan data pada bagian ini.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {activeKontribusiList.items.map((item) => (
                      <div
                        key={item.uptId}
                        className="p-3 rounded-xl bg-slate-50/80 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/70 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs">
                          <div className="min-w-0">
                            <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mr-1.5">
                              {item.uptKode}
                            </span>
                            <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                              {item.uptNama}
                            </span>
                          </div>
                          <span className="shrink-0 font-mono font-extrabold text-indigo-700 dark:text-indigo-300">
                            {item.kontribusiPersen}%
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                          <div
                            className="h-full rounded-full bg-indigo-600 dark:bg-indigo-400 transition-all"
                            style={{ width: `${Math.min(100, item.kontribusiPersen)}%` }}
                          />
                        </div>
                        <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 font-mono">
                          <span>Sumbangan Poin: +{item.sumbanganPoin}</span>
                          <span>Skor Lokal UPT: {item.skorUpt}%</span>
                        </div>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            )}
          </>
        ) : (
          <>
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tabel Rincian 6 Indikator Kinerja Antara (IKA)
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Klik salah satu baris IKA untuk melihat radar komponen &amp; porsi kontribusi masing-masing UPT
                </p>
              </div>
            </div>
            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Kode</th>
                    <th className="py-3 px-4">Nama Indikator</th>
                    <th className="py-3 px-4 text-center">Komponen</th>
                    <th className="py-3 px-4 text-center">UPT Melapor</th>
                    <th className="py-3 px-4 text-right w-44">Skor Capaian</th>
                    <th className="py-3 px-4 text-center">Status</th>
                    <th className="py-3 px-4 text-right">Detail</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {summary.map((item) => (
                    <tr
                      key={item.kode}
                      onClick={() => handleSelectRadarMode(item.kode)}
                      className="hover:bg-indigo-50/40 dark:hover:bg-slate-800/60 transition-colors cursor-pointer group"
                    >
                      <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                        {item.kode}
                      </td>
                      <td className="py-3.5 px-4">
                        <p className="font-medium text-slate-900 dark:text-slate-100">{item.nama}</p>
                        {isPooledNational && item.kontribusiUpt && item.kontribusiUpt.length > 0 && (
                          <div className="mt-1 flex flex-wrap items-center gap-1">
                            {item.kontribusiUpt.slice(0, 3).map((c) => (
                              <span
                                key={c.uptId}
                                className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300"
                              >
                                {c.uptKode} {c.kontribusiPersen}%
                              </span>
                            ))}
                            {item.kontribusiUpt.length > 3 && (
                              <span className="text-[10px] text-slate-400">
                                +{item.kontribusiUpt.length - 3} lainnya
                              </span>
                            )}
                          </div>
                        )}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                        {item.komponen.length}
                      </td>
                      <td className="py-3.5 px-4 text-center font-mono text-slate-600 dark:text-slate-300">
                        {item.jumlahUptMelapor} unit
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <div className="flex items-center justify-end gap-2.5">
                          <div className="w-20 h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${getProgressBarColor(item.status, item.hasData)}`}
                              style={{ width: `${Math.min(100, item.skor)}%` }}
                            />
                          </div>
                          <span className="font-bold text-slate-900 dark:text-white font-mono w-14">
                            {item.hasData ? `${item.skor}%` : '-'}
                          </span>
                        </div>
                      </td>
                      <td className="py-3.5 px-4 text-center">
                        {getStatusBadge(item.status, item.hasData)}
                      </td>
                      <td className="py-3.5 px-4 text-right">
                        <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-indigo-600 dark:text-indigo-400 group-hover:translate-x-0.5 transition-transform">
                          Detail <ChevronRight className="w-3.5 h-3.5" />
                        </span>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </>
        )}
      </div>
    </div>
  );
}
