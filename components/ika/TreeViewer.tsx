'use client';

import { useState, useMemo } from 'react';
import { useRouter } from 'next/navigation';
import {
  ChevronRight,
  ChevronDown,
  Hash,
  ListFilter,
  Sparkles,
  Sliders,
  Award,
  Layers,
  X,
  CheckCircle2,
  AlertCircle,
  Plus,
  Pencil,
  RefreshCw,
  Search,
  ChevronsDownUp,
  ChevronsUpDown,
} from 'lucide-react';
import {
  updateNodeParametersAction,
  updatePredikatAction,
  createPredikatAction,
  switchSkemaAkreditasiAction,
} from '@/app/actions/admin';
import { validasiTotalBobot, resolveMetodeAgregasi } from '@/lib/ika/calculations';
import type {
  IndikatorNode,
  PredikatKonversi,
  MetodeAgregasi,
  SkemaAkreditasi,
} from '@/lib/types';

interface TreeNodeProps {
  node: IndikatorNode;
  level: number;
  isSuperAdmin: boolean;
  expandedIds: Set<string>;
  isSearching: boolean;
  onToggleExpand: (nodeId: string) => void;
  onEditParams: (node: IndikatorNode) => void;
}

function TreeNodeItem({
  node,
  level,
  isSuperAdmin,
  expandedIds,
  isSearching,
  onToggleExpand,
  onEditParams,
}: TreeNodeProps) {
  const expanded = isSearching ? true : expandedIds.has(node.id);
  const hasChildren = node.children && node.children.length > 0;
  const metode = resolveMetodeAgregasi(node);

  const getLevelBadge = (lvl: string) => {
    switch (lvl) {
      case 'SKA':
        return 'bg-purple-100 text-purple-800 dark:bg-purple-950/80 dark:text-purple-300 border-purple-200';
      case 'IKA':
        return 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/80 dark:text-indigo-300 border-indigo-200';
      case 'KOMPONEN':
        return 'bg-blue-100 text-blue-800 dark:bg-blue-950/80 dark:text-blue-300 border-blue-200';
      case 'SUB':
        return 'bg-sky-100 text-sky-800 dark:bg-sky-950/80 dark:text-sky-300 border-sky-200';
      case 'LEAF':
        return 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border-slate-200';
      default:
        return 'bg-gray-100 text-gray-700';
    }
  };

  const getTipeBadge = (tipe: string) => {
    switch (tipe) {
      case 'ANGKA':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300">
            <Hash className="w-2.5 h-2.5" /> ANGKA
          </span>
        );
      case 'PREDIKAT':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300">
            <ListFilter className="w-2.5 h-2.5" /> PREDIKAT
          </span>
        );
      case 'TURUNAN':
        return (
          <span className="inline-flex items-center gap-1 text-[10px] font-mono px-1.5 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300">
            <Sparkles className="w-2.5 h-2.5" /> TURUNAN
          </span>
        );
    }
  };

  return (
    <div className="flex flex-col">
      <div
        className={`flex flex-wrap items-center justify-between gap-2 py-2 px-3 rounded-xl hover:bg-slate-100/70 dark:hover:bg-slate-800/50 transition-colors ${
          level === 0 ? 'bg-slate-50 dark:bg-slate-900 font-semibold' : ''
        }`}
        style={{ paddingLeft: `${Math.max(12, level * 22)}px` }}
      >
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {hasChildren ? (
            <button
              type="button"
              onClick={() => onToggleExpand(node.id)}
              className="p-1 rounded-md text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              aria-label="Toggle node"
            >
              {expanded ? (
                <ChevronDown className="w-4 h-4" />
              ) : (
                <ChevronRight className="w-4 h-4" />
              )}
            </button>
          ) : (
            <div className="w-6 shrink-0" />
          )}

          <span
            className={`text-[10px] font-bold px-2 py-0.5 rounded-md border shrink-0 ${getLevelBadge(
              node.level
            )}`}
          >
            {node.level}
          </span>

          <span className="font-mono text-xs font-semibold text-indigo-600 dark:text-indigo-400 shrink-0">
            {node.kode}
          </span>

          <span className="text-xs text-slate-800 dark:text-slate-200 truncate">
            {node.nama}
          </span>
        </div>

        <div className="flex flex-wrap items-center gap-2 shrink-0 ml-2">
          {getTipeBadge(node.tipe_input)}
          <span
            className={`text-[10px] font-mono px-1.5 py-0.5 rounded font-semibold ${
              metode === 'SUM'
                ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300'
                : 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300'
            }`}
          >
            {metode}
          </span>
          <span className="text-xs font-mono font-medium text-slate-600 dark:text-slate-300">
            Bobot: {node.bobot}
          </span>
          {node.cap_100 && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-rose-50 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400 font-mono">
              Cap 100
            </span>
          )}
          {isSuperAdmin && node.level !== 'SKA' && (
            <button
              type="button"
              onClick={() => onEditParams(node)}
              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-slate-100 hover:bg-indigo-600 hover:text-white dark:bg-slate-800 dark:hover:bg-indigo-600 text-slate-600 dark:text-slate-300 text-[11px] font-semibold transition-colors"
              title="Edit Parameter Formula (Opsi A)"
            >
              <Sliders className="w-3 h-3" />
              <span>Parameter</span>
            </button>
          )}
        </div>
      </div>

      {hasChildren && expanded && (
        <div className="flex flex-col">
          {node.children!.map((child) => (
            <TreeNodeItem
              key={child.id}
              node={child}
              level={level + 1}
              isSuperAdmin={isSuperAdmin}
              expandedIds={expandedIds}
              isSearching={isSearching}
              onToggleExpand={onToggleExpand}
              onEditParams={onEditParams}
            />
          ))}
        </div>
      )}
    </div>
  );
}

interface TreeViewerProps {
  nodes: IndikatorNode[];
  predikatList?: PredikatKonversi[];
  isSuperAdmin?: boolean;
}

export function TreeViewer({
  nodes,
  predikatList = [],
  isSuperAdmin = false,
}: TreeViewerProps) {
  const router = useRouter();
  const [activeTab, setActiveTab] = useState<'POHON' | 'PREDIKAT'>('POHON');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [expandedIds, setExpandedIds] = useState<Set<string>>(
    () => new Set(nodes.filter((n) => n.level === 'SKA' || n.level === 'IKA').map((n) => n.id))
  );
  const [feedback, setFeedback] = useState<{ type: 'success' | 'error'; text: string } | null>(
    null
  );
  const [saving, setSaving] = useState(false);

  // State Modal Editor Parameter Opsi A (§20.5)
  const [editingNode, setEditingNode] = useState<IndikatorNode | null>(null);
  const [paramMin, setParamMin] = useState<string>('');
  const [paramMax, setParamMax] = useState<string>('');
  const [paramMaxPersen, setParamMaxPersen] = useState<string>('');
  const [paramCap100, setParamCap100] = useState<boolean>(false);
  const [paramMetode, setParamMetode] = useState<MetodeAgregasi>('SUM');
  const [siblingDrafts, setSiblingDrafts] = useState<
    { id: string; kode: string; nama: string; bobot: string }[]
  >([]);

  // State Modal Edit / Tambah Predikat Akreditasi (§20.5)
  const [editingPredikat, setEditingPredikat] = useState<PredikatKonversi | null>(null);
  const [showAddPredikat, setShowAddPredikat] = useState(false);
  const [predName, setPredName] = useState('');
  const [predSkor, setPredSkor] = useState('0');
  const [predSkema, setPredSkema] = useState<SkemaAkreditasi>('BARU');
  const [predAktif, setPredAktif] = useState(true);

  // Susun pohon berjenjang
  const rootNodes = useMemo(() => {
    const nodeMap = new Map<string, IndikatorNode>();
    const roots: IndikatorNode[] = [];

    nodes.forEach((n) => {
      nodeMap.set(n.id, { ...n, children: [] });
    });

    nodes.forEach((n) => {
      const current = nodeMap.get(n.id)!;
      if (n.parent_id && nodeMap.has(n.parent_id)) {
        nodeMap.get(n.parent_id)!.children!.push(current);
      } else {
        roots.push(current);
      }
    });

    return roots;
  }, [nodes]);

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const isSearching = normalizedQuery.length > 0;

  // Saring pohon berdasarkan pencarian kode/nama (pertahankan seluruh cabang induk dari node yang cocok)
  const { visibleRoots, matchedCount } = useMemo(() => {
    if (!isSearching) {
      return { visibleRoots: rootNodes, matchedCount: nodes.length };
    }

    let count = 0;
    function filterBranch(node: IndikatorNode): IndikatorNode | null {
      const selfMatch =
        node.kode.toLowerCase().includes(normalizedQuery) ||
        node.nama.toLowerCase().includes(normalizedQuery);
      const filteredChildren = (node.children || [])
        .map(filterBranch)
        .filter((c): c is IndikatorNode => c !== null);

      if (selfMatch) count += 1;
      if (selfMatch || filteredChildren.length > 0) {
        return { ...node, children: filteredChildren };
      }
      return null;
    }

    const filtered = rootNodes
      .map(filterBranch)
      .filter((r): r is IndikatorNode => r !== null);
    return { visibleRoots: filtered, matchedCount: count };
  }, [rootNodes, nodes.length, isSearching, normalizedQuery]);

  const handleToggleExpand = (nodeId: string) => {
    setExpandedIds((prev) => {
      const next = new Set(prev);
      if (next.has(nodeId)) next.delete(nodeId);
      else next.add(nodeId);
      return next;
    });
  };

  const handleExpandAll = () => {
    const parentIds = new Set(nodes.filter((n) => n.level !== 'LEAF').map((n) => n.id));
    setExpandedIds(parentIds);
  };

  const handleCollapseAll = () => {
    setExpandedIds(new Set());
  };

  const openEditParamModal = (node: IndikatorNode) => {
    setEditingNode(node);
    setParamMin(node.min_nilai !== null && node.min_nilai !== undefined ? String(node.min_nilai) : '');
    setParamMax(node.max_nilai !== null && node.max_nilai !== undefined ? String(node.max_nilai) : '');
    setParamMaxPersen(
      node.max_persen !== null && node.max_persen !== undefined ? String(node.max_persen) : ''
    );
    setParamCap100(Boolean(node.cap_100));
    setParamMetode(resolveMetodeAgregasi(node));

    // Kumpulkan semua saudara dengan parent_id yang sama untuk validasi wajib total bobot = 1.0 (§2.5)
    const siblings = nodes
      .filter((n) => n.parent_id === node.parent_id && n.level === node.level)
      .sort((a, b) => (a.urutan ?? 0) - (b.urutan ?? 0) || a.kode.localeCompare(b.kode));

    setSiblingDrafts(
      siblings.map((s) => ({
        id: s.id,
        kode: s.kode,
        nama: s.nama,
        bobot: String(s.bobot ?? 0),
      }))
    );
    setFeedback(null);
  };

  // Validasi live total bobot saudara = 1.0 (§2.5)
  const siblingWeightCheck = useMemo(() => {
    const nums = siblingDrafts.map((s) => {
      const n = Number(s.bobot.replace(',', '.'));
      return isNaN(n) ? 0 : n;
    });
    const hasAnyWeight = nums.some((n) => n > 0);
    if (!hasAnyWeight) {
      return { required: false, valid: true, total: 0 };
    }
    const res = validasiTotalBobot(nums);
    return { required: true, valid: res.valid, total: res.total };
  }, [siblingDrafts]);

  const handleSaveNodeParams = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingNode) return;

    if (siblingWeightCheck.required && !siblingWeightCheck.valid) {
      return;
    }

    setSaving(true);
    setFeedback(null);
    try {
      const parseOptNum = (s: string) => {
        if (s.trim() === '') return null;
        const n = Number(s.replace(',', '.'));
        return isNaN(n) ? null : n;
      };

      const res = await updateNodeParametersAction({
        nodeId: editingNode.id,
        min_nilai: parseOptNum(paramMin),
        max_nilai: parseOptNum(paramMax),
        max_persen: parseOptNum(paramMaxPersen),
        cap_100: paramCap100,
        metode_agregasi: paramMetode,
        siblingWeights: siblingDrafts.map((s) => ({
          id: s.id,
          bobot: Number(s.bobot.replace(',', '.')) || 0,
        })),
      });

      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal menyimpan parameter' });
        return;
      }

      setEditingNode(null);
      setFeedback({
        type: 'success',
        text: `Parameter formula untuk node ${editingNode.kode} berhasil diperbarui & tervalidasi.`,
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  // Deteksi skema akreditasi mana yang sedang aktif saat ini
  const activeSkema: SkemaAkreditasi = useMemo(() => {
    const hasActiveBaru = predikatList.some((p) => p.skema === 'BARU' && p.aktif !== false);
    return hasActiveBaru ? 'BARU' : 'LAMA';
  }, [predikatList]);

  const handleSwitchSkema = async (target: SkemaAkreditasi) => {
    setSaving(true);
    setFeedback(null);
    try {
      const res = await switchSkemaAkreditasiAction(target);
      if (!res.success) {
        setFeedback({ type: 'error', text: res.error || 'Gagal mengalihkan skema akreditasi' });
        return;
      }
      setFeedback({
        type: 'success',
        text: `Kebijakan akreditasi aktif berhasil dialihkan ke Skema ${target}. Data laporan historis tetap aman.`,
      });
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  const handleSavePredikat = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setFeedback(null);
    try {
      const skorNum = Number(predSkor.replace(',', '.'));
      if (editingPredikat) {
        const res = await updatePredikatAction({
          id: editingPredikat.id,
          predikat: predName,
          skor: isNaN(skorNum) ? 0 : skorNum,
          aktif: predAktif,
        });
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error || 'Gagal memperbarui predikat' });
          return;
        }
        setEditingPredikat(null);
        setFeedback({ type: 'success', text: `Predikat "${predName}" berhasil diperbarui.` });
      } else {
        const res = await createPredikatAction({
          predikat: predName,
          skor: isNaN(skorNum) ? 0 : skorNum,
          skema: predSkema,
          aktif: predAktif,
        });
        if (!res.success) {
          setFeedback({ type: 'error', text: res.error || 'Gagal menambahkan predikat' });
          return;
        }
        setShowAddPredikat(false);
        setFeedback({ type: 'success', text: `Predikat baru "${predName}" berhasil ditambahkan.` });
      }
      router.refresh();
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-4">
      {/* Top Tabs: Pohon Indikator vs Kebijakan Akreditasi */}
      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          onClick={() => setActiveTab('POHON')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
            activeTab === 'POHON'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Layers className="w-3.5 h-3.5" />
          Pohon Indikator &amp; Parameter ({nodes.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('PREDIKAT')}
          className={`inline-flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-semibold border transition-all ${
            activeTab === 'PREDIKAT'
              ? 'bg-indigo-600 text-white border-indigo-600 shadow-xs'
              : 'bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800'
          }`}
        >
          <Award className="w-3.5 h-3.5" />
          Kebijakan &amp; Predikat Akreditasi ({predikatList.length})
        </button>
      </div>

      {/* Feedback Banner */}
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

      {/* TAB 1: POHON INDIKATOR & EDITOR PARAMETER OPSI A */}
      {activeTab === 'POHON' && (
        <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2 pb-4 mb-3 border-b border-slate-200 dark:border-slate-800">
            <div>
              <h2 className="text-base font-bold text-slate-900 dark:text-white">
                Struktur Pohon Indikator Kinerja Antara (IKA)
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Struktur berjenjang SKA → IKA → Komponen → Sub-Komponen → Leaf Node (Total: {nodes.length} Node)
              </p>
            </div>
            {isSuperAdmin && (
              <span className="text-[11px] px-2.5 py-1 rounded-lg bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold">
                Mode Editor Parameter Opsi A Aktif
              </span>
            )}
          </div>

          {/* Search & Buka/Tutup Semua Toolbar */}
          <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-2.5 mb-3">
            <div className="relative flex-1 max-w-md">
              <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
              <input
                type="text"
                value={searchQuery}
                onChange={(e) => setSearchQuery(e.target.value)}
                placeholder="Cari kode atau nama indikator (mis. IKA.04.B, Dosen, Akreditasi)..."
                className="w-full pl-8 pr-8 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-800/70 border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-hidden focus:ring-2 focus:ring-indigo-500"
              />
              {searchQuery && (
                <button
                  type="button"
                  onClick={() => setSearchQuery('')}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
                  aria-label="Hapus pencarian"
                >
                  <X className="w-3.5 h-3.5" />
                </button>
              )}
            </div>

            <div className="flex items-center gap-1.5 shrink-0">
              {isSearching && (
                <span className="text-[11px] font-mono text-indigo-600 dark:text-indigo-400 mr-1">
                  {matchedCount} cocok
                </span>
              )}
              <button
                type="button"
                onClick={handleExpandAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold transition-colors"
              >
                <ChevronsUpDown className="w-3.5 h-3.5" />
                Buka Semua
              </button>
              <button
                type="button"
                onClick={handleCollapseAll}
                className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-600 dark:text-slate-300 text-[11px] font-semibold transition-colors"
              >
                <ChevronsDownUp className="w-3.5 h-3.5" />
                Tutup Semua
              </button>
            </div>
          </div>

          <div className="divide-y divide-slate-100 dark:divide-slate-800/40">
            {visibleRoots.length === 0 ? (
              <div className="py-10 text-center text-xs text-slate-400">
                Tidak ada indikator yang cocok dengan kata kunci &ldquo;{searchQuery}&rdquo;.
              </div>
            ) : (
              visibleRoots.map((root) => (
                <TreeNodeItem
                  key={root.id}
                  node={root}
                  level={0}
                  isSuperAdmin={isSuperAdmin}
                  expandedIds={expandedIds}
                  isSearching={isSearching}
                  onToggleExpand={handleToggleExpand}
                  onEditParams={openEditParamModal}
                />
              ))
            )}
          </div>
        </div>
      )}

      {/* TAB 2: KEBIJAKAN & MASTER PREDIKAT AKREDITASI (§20.5) */}
      {activeTab === 'PREDIKAT' && (
        <div className="space-y-4">
          {/* Card Switcher Kebijakan Lama vs Baru */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs flex flex-col md:flex-row md:items-center justify-between gap-4">
            <div>
              <span className="text-[10px] font-bold uppercase tracking-wider px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300">
                Peralihan Kebijakan Penilaian Akreditasi
              </span>
              <h2 className="text-sm font-bold text-slate-900 dark:text-white mt-1.5">
                Skema Aktif Saat Ini:{' '}
                <span className="text-indigo-600 dark:text-indigo-400">
                  {activeSkema === 'BARU'
                    ? 'Skema Baru (Terakreditasi Unggul / Terakreditasi / Tidak Terakreditasi)'
                    : 'Skema Lama (Unggul / A / Baik Sekali / B / Baik / C)'}
                </span>
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                Dropdown input Admin UPT otomatis mengikuti skema aktif. Laporan periode sebelumnya tetap aman menggunakan snapshot histori.
              </p>
            </div>

            {isSuperAdmin && (
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  disabled={saving || activeSkema === 'LAMA'}
                  onClick={() => handleSwitchSkema('LAMA')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 disabled:opacity-45"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Aktifkan Skema Lama
                </button>
                <button
                  type="button"
                  disabled={saving || activeSkema === 'BARU'}
                  onClick={() => handleSwitchSkema('BARU')}
                  className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl text-xs font-semibold bg-indigo-600 hover:bg-indigo-700 text-white disabled:opacity-45 shadow-xs"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Aktifkan Skema Baru
                </button>
              </div>
            )}
          </div>

          {/* Tabel Daftar Predikat & Skor Konversi */}
          <div className="p-5 rounded-2xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs">
            <div className="flex items-center justify-between mb-4">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Tabel Konversi Predikat ke Skor Numerik
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  Bobot skor konversi tiap predikat dapat disesuaikan sewaktu-waktu oleh Super Admin sesuai kebijakan resmi
                </p>
              </div>
              {isSuperAdmin && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingPredikat(null);
                    setPredName('');
                    setPredSkor('0');
                    setPredSkema('BARU');
                    setPredAktif(false);
                    setShowAddPredikat(true);
                  }}
                  className="inline-flex items-center gap-1 px-3 py-1.5 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold"
                >
                  <Plus className="w-3.5 h-3.5" />
                  Tambah Predikat
                </button>
              )}
            </div>

            <div className="overflow-x-auto">
              <table className="w-full text-left text-xs">
                <thead className="bg-slate-50 dark:bg-slate-800/60 text-slate-500 dark:text-slate-400 font-semibold border-y border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-3 px-4">Predikat Akreditasi</th>
                    <th className="py-3 px-4 text-center">Skema Kebijakan</th>
                    <th className="py-3 px-4 text-right">Skor Konversi</th>
                    <th className="py-3 px-4 text-center">Status di Form Input</th>
                    {isSuperAdmin && <th className="py-3 px-4 text-right">Aksi</th>}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {predikatList.map((p) => {
                    const isAct = p.aktif !== false;
                    return (
                      <tr key={p.id} className={!isAct ? 'opacity-60' : ''}>
                        <td className="py-3 px-4 font-semibold text-slate-900 dark:text-slate-100">
                          {p.predikat}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-md font-mono text-[10px] font-bold ${
                              p.skema === 'BARU'
                                ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/70 dark:text-indigo-300'
                                : 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'
                            }`}
                          >
                            {p.skema || 'LAMA'}
                          </span>
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-bold text-indigo-600 dark:text-indigo-400">
                          {p.skor}
                        </td>
                        <td className="py-3 px-4 text-center">
                          <span
                            className={`px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                              isAct
                                ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                                : 'bg-slate-100 text-slate-500 dark:bg-slate-800 dark:text-slate-400'
                            }`}
                          >
                            {isAct ? 'Aktif' : 'Nonaktif'}
                          </span>
                        </td>
                        {isSuperAdmin && (
                          <td className="py-3 px-4 text-right">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingPredikat(p);
                                setPredName(p.predikat);
                                setPredSkor(String(p.skor));
                                setPredSkema(p.skema || 'LAMA');
                                setPredAktif(p.aktif !== false);
                              }}
                              className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 font-medium text-[11px]"
                            >
                              <Pencil className="w-3 h-3" />
                              Edit Skor
                            </button>
                          </td>
                        )}
                      </tr>
                    );
                  })}
                </tbody>
              </table>
            </div>
          </div>
        </div>
      )}

      {/* MODAL EDITOR PARAMETER FORMULA OPSI A (§20.5) */}
      {editingNode && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-xl w-full max-h-[88vh] flex flex-col shadow-xl">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <div>
                <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                  Edit Parameter Formula — {editingNode.kode}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {editingNode.nama} ({editingNode.level})
                </p>
              </div>
              <button
                onClick={() => setEditingNode(null)}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <form onSubmit={handleSaveNodeParams} className="p-5 overflow-y-auto flex-1 space-y-5">
              {/* Parameter Normalisasi & Agregasi */}
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Min Nilai
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramMin}
                    onChange={(e) => setParamMin(e.target.value)}
                    placeholder="0"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Max Nilai (Statis)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramMax}
                    onChange={(e) => setParamMax(e.target.value)}
                    placeholder="Kosong jika dinamis"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Max Persen (Dinamis)
                  </label>
                  <input
                    type="text"
                    inputMode="decimal"
                    value={paramMaxPersen}
                    onChange={(e) => setParamMaxPersen(e.target.value)}
                    placeholder="mis. 0.75"
                    className="w-full px-3 py-1.5 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-300 mb-1">
                    Metode Agregasi Lintas UPT
                  </label>
                  <select
                    value={paramMetode}
                    onChange={(e) => setParamMetode(e.target.value as MetodeAgregasi)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="SUM">SUM (Jumlahkan seluruh UPT dulu)</option>
                    <option value="AVG">AVG (Rata-rata antar UPT)</option>
                  </select>
                </div>

                <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer self-end">
                  <input
                    type="checkbox"
                    checked={paramCap100}
                    onChange={(e) => setParamCap100(e.target.checked)}
                    className="rounded text-indigo-600 focus:ring-indigo-500"
                  />
                  <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                    Batasi Skor Maks 100 (Cap 100)
                  </span>
                </label>
              </div>

              {/* Pembobotan Saudara + Validasi Wajib Total = 1,0 (§2.5) */}
              {siblingDrafts.length > 0 && (
                <div className="space-y-2.5 pt-3 border-t border-slate-200 dark:border-slate-800">
                  <div className="flex items-center justify-between">
                    <div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                        Pembobotan Node Satu Induk
                      </h4>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Jika berbobot, total bobot seluruh anak pada induk yang sama wajib tepat 1,0
                      </p>
                    </div>
                    {siblingWeightCheck.required && (
                      <span
                        className={`px-2.5 py-1 rounded-lg text-xs font-mono font-bold ${
                          siblingWeightCheck.valid
                            ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300'
                            : 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300'
                        }`}
                      >
                        Total: {siblingWeightCheck.total} {siblingWeightCheck.valid ? '✓' : '≠ 1.0'}
                      </span>
                    )}
                  </div>

                  <div className="space-y-1.5 max-h-48 overflow-y-auto pr-1">
                    {siblingDrafts.map((sib, idx) => (
                      <div
                        key={sib.id}
                        className={`flex items-center justify-between gap-3 p-2 rounded-xl border text-xs ${
                          sib.id === editingNode.id
                            ? 'bg-indigo-50/70 dark:bg-indigo-950/30 border-indigo-200 dark:border-indigo-800'
                            : 'bg-slate-50/60 dark:bg-slate-800/40 border-slate-200/70 dark:border-slate-800'
                        }`}
                      >
                        <div className="min-w-0 flex-1">
                          <span className="font-mono font-bold text-indigo-600 dark:text-indigo-400 mr-1.5">
                            {sib.kode}
                          </span>
                          <span className="text-slate-700 dark:text-slate-300 truncate">
                            {sib.nama}
                          </span>
                        </div>
                        <input
                          type="text"
                          inputMode="decimal"
                          value={sib.bobot}
                          onChange={(e) => {
                            const val = e.target.value;
                            setSiblingDrafts((prev) =>
                              prev.map((item, i) => (i === idx ? { ...item, bobot: val } : item))
                            );
                          }}
                          className="w-20 px-2.5 py-1 text-right font-mono text-xs rounded-lg bg-white dark:bg-slate-900 border border-slate-300 dark:border-slate-700"
                        />
                      </div>
                    ))}
                  </div>
                </div>
              )}

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-200 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setEditingNode(null)}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving || (siblingWeightCheck.required && !siblingWeightCheck.valid)}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-45"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Parameter'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* MODAL EDIT / TAMBAH PREDIKAT AKREDITASI */}
      {(editingPredikat || showAddPredikat) && (
        <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-950/60 backdrop-blur-xs">
          <div className="bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-2xl max-w-md w-full shadow-xl overflow-hidden">
            <div className="p-4 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                {editingPredikat ? `Edit Predikat: ${editingPredikat.predikat}` : 'Tambah Predikat Akreditasi'}
              </h3>
              <button
                onClick={() => {
                  setEditingPredikat(null);
                  setShowAddPredikat(false);
                }}
                className="p-1 rounded-lg text-slate-400 hover:text-slate-600"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <form onSubmit={handleSavePredikat} className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nama Predikat
                </label>
                <input
                  type="text"
                  required
                  value={predName}
                  onChange={(e) => setPredName(e.target.value)}
                  placeholder="Contoh: Terakreditasi Unggul"
                  className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Skor Konversi
                </label>
                <input
                  type="text"
                  inputMode="decimal"
                  required
                  value={predSkor}
                  onChange={(e) => setPredSkor(e.target.value)}
                  placeholder="Contoh: 4"
                  className="w-full px-3 py-2 text-xs font-mono rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                />
              </div>
              {!editingPredikat && (
                <div>
                  <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                    Skema Kebijakan
                  </label>
                  <select
                    value={predSkema}
                    onChange={(e) => setPredSkema(e.target.value as SkemaAkreditasi)}
                    className="w-full px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-800 border border-slate-200 dark:border-slate-700"
                  >
                    <option value="BARU">BARU (Kebijakan Terbaru)</option>
                    <option value="LAMA">LAMA (Kebijakan Sebelumnya)</option>
                  </select>
                </div>
              )}
              <label className="flex items-center gap-2.5 p-3 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700 cursor-pointer">
                <input
                  type="checkbox"
                  checked={predAktif}
                  onChange={(e) => setPredAktif(e.target.checked)}
                  className="rounded text-indigo-600 focus:ring-indigo-500"
                />
                <span className="text-xs font-medium text-slate-800 dark:text-slate-200">
                  Tampilkan di dropdown form input Admin UPT
                </span>
              </label>
              <div className="flex justify-end gap-2 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setEditingPredikat(null);
                    setShowAddPredikat(false);
                  }}
                  className="px-3.5 py-2 rounded-xl border border-slate-200 dark:border-slate-700 text-xs font-semibold text-slate-600 dark:text-slate-300"
                >
                  Batal
                </button>
                <button
                  type="submit"
                  disabled={saving}
                  className="px-4 py-2 rounded-xl bg-indigo-600 hover:bg-indigo-700 text-white text-xs font-semibold disabled:opacity-50"
                >
                  {saving ? 'Menyimpan...' : 'Simpan Predikat'}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
