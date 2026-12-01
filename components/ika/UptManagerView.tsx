'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  createUptAction,
  updateUptAction,
  deleteUptAction,
  saveNodeUptMappingAction,
} from '@/app/actions/admin';
import {
  Building2,
  Plus,
  Pencil,
  Trash2,
  SlidersHorizontal,
  X,
  CheckCircle2,
  XCircle,
  AlertCircle,
  CheckSquare,
  Square,
  AlertTriangle,
} from 'lucide-react';
import type { Upt } from '@/lib/types';

export interface LeafNodeOption {
  id: string;
  kode: string;
  nama: string;
  tipe_input: string;
  ikaKode: string;
}

interface UptManagerViewProps {
  uptList: Upt[];
  leafOptions: LeafNodeOption[];
  mappingByUpt: Record<string, string[]>;
}

const IKA_LIST = ['IKA.01', 'IKA.02', 'IKA.03', 'IKA.04', 'IKA.05', 'IKA.06'];

export function UptManagerView({
  uptList,
  leafOptions,
  mappingByUpt,
}: UptManagerViewProps) {
  const router = useRouter();
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [loading, setLoading] = useState(false);

  // Modal Tambah / Edit / Hapus UPT
  const [showCreateModal, setShowCreateModal] = useState(false);
  const [editingUpt, setEditingUpt] = useState<Upt | null>(null);
  const [deletingUpt, setDeletingUpt] = useState<Upt | null>(null);
  const [formKode, setFormKode] = useState('');
  const [formNama, setFormNama] = useState('');
  const [formAktif, setFormAktif] = useState(true);
  const [cloneFromUptId, setCloneFromUptId] = useState('');

  // Modal Mapping Indikator (node_upt)
  const [mappingUpt, setMappingUpt] = useState<Upt | null>(null);
  const [selectedNodeIds, setSelectedNodeIds] = useState<Set<string>>(new Set());
  const [activeMapTab, setActiveMapTab] = useState<string>('IKA.01');

  const leafByIka = useMemo(() => {
    const grouped: Record<string, LeafNodeOption[]> = {};
    IKA_LIST.forEach((k) => {
      grouped[k] = [];
    });
    leafOptions.forEach((leaf) => {
      if (!grouped[leaf.ikaKode]) grouped[leaf.ikaKode] = [];
      grouped[leaf.ikaKode].push(leaf);
    });
    return grouped;
  }, [leafOptions]);

  const openCreateModal = () => {
    setFormKode('');
    setFormNama('');
    setCloneFromUptId('');
    setShowCreateModal(true);
    setFeedback(null);
  };

  const openEditModal = (upt: Upt) => {
    setEditingUpt(upt);
    setFormKode(upt.kode);
    setFormNama(upt.nama);
    setFormAktif(upt.aktif !== false);
    setFeedback(null);
  };

  const openMappingModal = (upt: Upt) => {
    setMappingUpt(upt);
    setSelectedNodeIds(new Set(mappingByUpt[upt.id] || []));
    setActiveMapTab('IKA.01');
    setFeedback(null);
  };

  const handleCreateUpt = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setFeedback(null);
    try {
      const res = await createUptAction({
        kode: formKode,
        nama: formNama,
        cloneFromUptId: cloneFromUptId || null,
      });
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal menambahkan Balai/UPT' });
        return;
      }
      setShowCreateModal(false);
      setFeedback({
        type: 'success',
        text: `Balai/UPT "${formKode.toUpperCase()}" berhasil ditambahkan${
          res.clonedCount ? ` dengan ${res.clonedCount} indikator yang disalin` : ''
        }.`,
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleUpdateUpt = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingUpt) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await updateUptAction({
        id: editingUpt.id,
        kode: formKode,
        nama: formNama,
        aktif: formAktif,
      });
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal memperbarui Balai/UPT' });
        return;
      }
      setEditingUpt(null);
      setFeedback({ type: 'success', text: `Data Balai/UPT "${formKode.toUpperCase()}" berhasil diperbarui.` });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const handleDeleteUpt = async () => {
    if (!deletingUpt) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await deleteUptAction(deletingUpt.id);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal menghapus Balai/UPT' });
        setDeletingUpt(null);
        return;
      }
      const deletedKode = deletingUpt.kode;
      setDeletingUpt(null);
      setFeedback({
        type: 'success',
        text: `Balai/UPT "${deletedKode}" berhasil dihapus permanen.`,
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  const toggleNodeSelection = (nodeId: string) => {
    setSelectedNodeIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const setAllInActiveTab = (selectAll: boolean) => {
    const tabLeaves = leafByIka[activeMapTab] || [];
    setSelectedNodeIds((prev) => {
      const next = new Set(prev);
      tabLeaves.forEach((leaf) => {
        if (selectAll) next.add(leaf.id);
        else next.delete(leaf.id);
      });
      return next;
    });
  };

  const handleSaveMapping = async () => {
    if (!mappingUpt) return;
    setLoading(true);
    setFeedback(null);
    try {
      const res = await saveNodeUptMappingAction({
        uptId: mappingUpt.id,
        uptKode: mappingUpt.kode,
        activeNodeIds: Array.from(selectedNodeIds),
      });
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal menyimpan mapping indikator' });
        return;
      }
      setMappingUpt(null);
      setFeedback({
        type: 'success',
        text: `Mapping indikator untuk ${mappingUpt.kode} diperbarui (${selectedNodeIds.size} indikator berlaku).`,
      });
      router.refresh();
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-2 border-b border-slate-200 dark:border-slate-800">
        <div>
          <h1 className="text-xl md:text-2xl font-bold tracking-tight text-slate-900 dark:text-white">
            Manajemen Balai / UPT &amp; Keterberlakuan Indikator
          </h1>
          <p className="text-xs md:text-sm text-slate-500 dark:text-slate-400 mt-0.5">
            Tambah atau kelola satuan kerja binaan PPSDMPU serta tentukan indikator IKA yang berlaku pada tiap UPT
          </p>
        </div>

        <button
          type="button"
          onClick={openCreateModal}
          className="inline-flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold text-white bg-indigo-600 hover:bg-indigo-700 shadow-sm shadow-indigo-500/20 transition-colors self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Tambah Balai / UPT Baru</span>
        </button>
      </div>

      {/* Feedback Alert */}
      {feedback && (
        <div
          className={`p-3.5 rounded-xl text-xs flex items-center gap-2 border ${
            feedback.type === 'success'
              ? 'bg-emerald-50 text-emerald-800 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-300 dark:border-emerald-800'
              : 'bg-rose-50 text-rose-800 border-rose-200 dark:bg-rose-950/50 dark:text-rose-300 dark:border-rose-800'
          }`}
        >
          {feedback.type === 'success' ? (
            <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600" />
          ) : (
            <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
          )}
          <span>{feedback.text}</span>
        </div>
      )}

      {/* Table Daftar UPT */}
      <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
        <div className="flex items-center justify-between mb-4">
          <div className="flex items-center gap-2">
            <Building2 className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
            <h2 className="text-sm font-bold text-slate-900 dark:text-white">
              Daftar Satuan Kerja ({uptList.length} Unit)
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Agregasi nasional otomatis menyesuaikan jumlah UPT aktif
          </span>
        </div>

        <div className="overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
              <tr>
                <th className="py-3 px-4 w-40">Kode UPT</th>
                <th className="py-3 px-4">Nama Satuan Kerja / Balai</th>
                <th className="py-3 px-4 text-center w-36">Indikator Berlaku</th>
                <th className="py-3 px-4 text-center w-28">Status</th>
                <th className="py-3 px-4 text-right w-56">Aksi</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
              {uptList.map((upt) => {
                const mappedCount = (mappingByUpt[upt.id] || []).length;
                const isActive = upt.aktif !== false;
                return (
                  <tr
                    key={upt.id}
                    className={`hover:bg-slate-50/70 dark:hover:bg-slate-800/40 ${
                      !isActive ? 'opacity-60' : ''
                    }`}
                  >
                    <td className="py-3.5 px-4 font-mono font-bold text-indigo-600 dark:text-indigo-400">
                      {upt.kode}
                    </td>
                    <td className="py-3.5 px-4 font-medium text-slate-900 dark:text-slate-100">
                      {upt.nama}
                    </td>
                    <td className="py-3.5 px-4 text-center font-mono">
                      <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold">
                        {mappedCount} leaf
                      </span>
                    </td>
                    <td className="py-3.5 px-4 text-center">
                      {isActive ? (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
                          <CheckCircle2 className="w-3 h-3" /> Aktif
                        </span>
                      ) : (
                        <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[11px] font-semibold bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400">
                          <XCircle className="w-3 h-3" /> Nonaktif
                        </span>
                      )}
                    </td>
                    <td className="py-3.5 px-4 text-right">
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          onClick={() => openMappingModal(upt)}
                          className="px-2.5 py-1 rounded-lg bg-indigo-50 hover:bg-indigo-100 dark:bg-indigo-950/60 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 font-semibold text-[11px] inline-flex items-center gap-1 transition-colors"
                        >
                          <SlidersHorizontal className="w-3 h-3" />
                          Atur Indikator
                        </button>
                        <button
                          type="button"
                          onClick={() => openEditModal(upt)}
                          className="px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-[11px] inline-flex items-center gap-1 transition-colors"
                        >
                          <Pencil className="w-3 h-3" />
                          Edit
                        </button>
                        {upt.kode.toUpperCase() !== 'PPSDMPU' && (
                          <button
                            type="button"
                            onClick={() => {
                              setDeletingUpt(upt);
                              setFeedback(null);
                            }}
                            className="px-2 py-1 rounded-lg bg-rose-50 hover:bg-rose-100 dark:bg-rose-950/50 dark:hover:bg-rose-900/60 text-rose-600 dark:text-rose-400 font-medium text-[11px] inline-flex items-center gap-1 transition-colors"
                            title="Hapus Balai/UPT"
                          >
                            <Trash2 className="w-3 h-3" />
                            Hapus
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
      </div>

      {/* Modal Tambah Balai / UPT */}
      {showCreateModal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Tambah Balai / UPT Baru
              </h3>
              <button
                onClick={() => setShowCreateModal(false)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleCreateUpt} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kode UPT <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formKode}
                  onChange={(e) => setFormKode(e.target.value)}
                  placeholder="Contoh: BALAI_PENERBANGAN_BARU"
                  className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap Balai / UPT <span className="text-rose-500">*</span>
                </label>
                <input
                  type="text"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  placeholder="Contoh: Balai Pendidikan dan Pelatihan Penerbangan ..."
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Salin Pola Indikator dari UPT Acuan (Opsional)
                </label>
                <select
                  value={cloneFromUptId}
                  onChange={(e) => setCloneFromUptId(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                >
                  <option value="">Kosong (Atur manual setelah dibuat)</option>
                  {uptList.map((u) => (
                    <option key={u.id} value={u.id}>
                      Salin dari {u.kode} — {u.nama} ({(mappingByUpt[u.id] || []).length} leaf)
                    </option>
                  ))}
                </select>
                <p className="text-[11px] text-slate-400 mt-1">
                  Pilih acuan (misal PPIC untuk Politeknik/Akademi, atau BP3 untuk Balai Diklat) agar indikator langsung terpetakan.
                </p>
              </div>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setShowCreateModal(false)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {loading ? 'Menyimpan...' : 'Simpan Balai/UPT'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Edit Balai / UPT */}
      {editingUpt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                Edit Balai / UPT: {editingUpt.kode}
              </h3>
              <button
                onClick={() => setEditingUpt(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleUpdateUpt} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Kode UPT
                </label>
                <input
                  type="text"
                  required
                  value={formKode}
                  onChange={(e) => setFormKode(e.target.value)}
                  className="w-full px-3 py-2 text-xs font-mono uppercase rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Lengkap Balai / UPT
                </label>
                <input
                  type="text"
                  required
                  value={formNama}
                  onChange={(e) => setFormNama(e.target.value)}
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
                />
              </div>
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={formAktif}
                  onChange={(e) => setFormAktif(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  UPT Aktif dalam pelaporan &amp; perhitungan periode berjalan
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setEditingUpt(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={loading}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {loading ? 'Menyimpan...' : 'Simpan Perubahan'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* Modal Mapping Indikator (node_upt) */}
      {mappingUpt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-3xl w-full max-h-[86vh] flex flex-col shadow-xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Mapping Indikator Berlaku: {mappingUpt.kode} — {mappingUpt.nama}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  Total terpilih: <strong>{selectedNodeIds.size}</strong> dari {leafOptions.length} leaf indikator
                </p>
              </div>
              <button
                onClick={() => setMappingUpt(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            {/* IKA Sub-tabs */}
            <div className="px-4 pt-3 pb-2 border-b border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-1">
                {IKA_LIST.map((ika) => {
                  const list = leafByIka[ika] || [];
                  const countSelected = list.filter((l) => selectedNodeIds.has(l.id)).length;
                  return (
                    <button
                      key={ika}
                      type="button"
                      onClick={() => setActiveMapTab(ika)}
                      className={`px-2.5 py-1 rounded-lg text-xs font-semibold border transition-colors ${
                        activeMapTab === ika
                          ? 'bg-indigo-600 text-white border-indigo-600'
                          : 'bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700'
                      }`}
                    >
                      {ika} ({countSelected}/{list.length})
                    </button>
                  );
                })}
              </div>

              <div className="flex items-center gap-1.5 text-[11px]">
                <button
                  type="button"
                  onClick={() => setAllInActiveTab(true)}
                  className="px-2 py-1 rounded-lg bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 font-semibold hover:bg-emerald-100"
                >
                  Pilih Semua
                </button>
                <button
                  type="button"
                  onClick={() => setAllInActiveTab(false)}
                  className="px-2 py-1 rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300 font-semibold hover:bg-slate-200"
                >
                  Kosongkan
                </button>
              </div>
            </div>

            {/* Checklist Leaf Nodes */}
            <div className="p-4 overflow-y-auto flex-1 space-y-1.5">
              {(leafByIka[activeMapTab] || []).map((leaf) => {
                const checked = selectedNodeIds.has(leaf.id);
                return (
                  <button
                    key={leaf.id}
                    type="button"
                    onClick={() => toggleNodeSelection(leaf.id)}
                    className={`w-full text-left flex items-center gap-3 p-2.5 rounded-xl border text-xs transition-colors ${
                      checked
                        ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                        : 'bg-white dark:bg-slate-900 border-slate-200/70 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/40'
                    }`}
                  >
                    {checked ? (
                      <CheckSquare className="w-4 h-4 text-indigo-600 dark:text-indigo-400 shrink-0" />
                    ) : (
                      <Square className="w-4 h-4 text-slate-300 dark:text-slate-600 shrink-0" />
                    )}
                    <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 w-32 shrink-0">
                      {leaf.kode}
                    </span>
                    <span className="text-slate-800 dark:text-slate-200 flex-1">{leaf.nama}</span>
                    <span className="text-[10px] font-mono px-1.5 py-0.5 rounded bg-slate-100 dark:bg-slate-800 text-slate-500">
                      {leaf.tipe_input}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="p-4 border-t border-slate-200 dark:border-slate-800 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setMappingUpt(null)}
                className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
              >
                Batal
              </button>
              <button
                type="button"
                onClick={handleSaveMapping}
                disabled={loading}
                className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
              >
                {loading ? 'Menyimpan...' : `Simpan Mapping (${selectedNodeIds.size} Leaf)`}
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Modal Konfirmasi Hapus Balai / UPT */}
      {deletingUpt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-lg bg-rose-100 dark:bg-rose-950/80 flex items-center justify-center text-rose-600 dark:text-rose-400">
                  <AlertTriangle className="w-4 h-4" />
                </div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Hapus Balai / UPT Permanen?
                </h3>
              </div>
              <button
                onClick={() => setDeletingUpt(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-5 space-y-3 text-xs text-slate-600 dark:text-slate-300">
              <p>
                Anda akan menghapus satuan kerja{' '}
                <strong className="font-mono text-slate-900 dark:text-white">
                  {deletingUpt.kode}
                </strong>{' '}
                ({deletingUpt.nama}) beserta mapping indikatornya.
              </p>
              <p className="p-3 rounded-xl bg-amber-50 dark:bg-amber-950/40 border border-amber-200/70 dark:border-amber-800/50 text-[11px] text-amber-800 dark:text-amber-300">
                <strong>Proteksi Histori:</strong> Jika UPT ini sudah pernah memiliki laporan kinerja atau akun Admin UPT terkait, sistem akan otomatis menolak penghapusan permanen — gunakan <strong>Edit → Nonaktifkan</strong> agar data historis tetap aman.
              </p>

              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => setDeletingUpt(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="button"
                  onClick={handleDeleteUpt}
                  disabled={loading}
                  className="px-4 py-2 rounded-xl bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold disabled:opacity-50 inline-flex items-center gap-1.5"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>{loading ? 'Menghapus...' : 'Ya, Hapus Permanen'}</span>
                </button>
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
