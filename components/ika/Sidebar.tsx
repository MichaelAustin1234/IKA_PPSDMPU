'use client';

import Link from 'next/link';
import Image from 'next/image';
import { usePathname, useRouter } from 'next/navigation';
import {
  LayoutDashboard,
  FileSpreadsheet,
  Table,
  Layers,
  LogOut,
  Building2,
  ShieldCheck,
  UserCheck,
  Users,
  CalendarClock,
  History,
} from 'lucide-react';
import { createClient } from '@/lib/supabase/client';
import type { Profile } from '@/lib/types';

interface SidebarProps {
  profile: Profile | null;
  activePeriode?: string;
  collapsed?: boolean;
  onCloseMobile?: () => void;
}

export function Sidebar({
  profile,
  activePeriode = '2026-Q2',
  collapsed = false,
  onCloseMobile,
}: SidebarProps) {
  const pathname = usePathname();
  const router = useRouter();
  const supabase = createClient();

  const handleLogout = async () => {
    await supabase.auth.signOut();
    router.push('/login');
    router.refresh();
  };

  const getLaporanLabel = (role?: string) => {
    if (role === 'ADMIN_UPT') return 'Status Laporan';
    if (role === 'PIMPINAN' || role === 'SUPER_ADMIN') return 'Monitoring Laporan';
    return 'Verifikasi Laporan';
  };

  const menuItems = [
    {
      label: 'Dashboard',
      href: '/dashboard',
      icon: LayoutDashboard,
      roles: ['ADMIN_UPT', 'ADMIN_PUSAT', 'SUPER_ADMIN', 'PIMPINAN'],
    },
    {
      label: 'Input Data IKA',
      href: `/input/${activePeriode}`,
      icon: FileSpreadsheet,
      roles: ['ADMIN_UPT'],
    },
    {
      label: 'Input Data Pusat',
      href: `/input/${activePeriode}`,
      icon: FileSpreadsheet,
      roles: ['ADMIN_PUSAT'],
    },
    {
      label: 'Manajemen Pengguna',
      href: '/users',
      icon: Users,
      roles: ['SUPER_ADMIN'],
    },
    {
      label: 'Manajemen Balai / UPT',
      href: '/upt',
      icon: Building2,
      roles: ['SUPER_ADMIN'],
    },
    {
      label: 'Pengaturan Periode',
      href: '/periode',
      icon: CalendarClock,
      roles: ['SUPER_ADMIN'],
    },
    {
      label: 'Audit Trail',
      href: '/audit-log',
      icon: History,
      roles: ['SUPER_ADMIN'],
    },
    {
      label: getLaporanLabel(profile?.role),
      href: '/laporan',
      icon: Table,
      roles: ['ADMIN_UPT', 'ADMIN_PUSAT', 'SUPER_ADMIN', 'PIMPINAN'],
    },
    {
      label: 'Pohon Indikator',
      href: '/indicators',
      icon: Layers,
      roles: ['SUPER_ADMIN', 'ADMIN_PUSAT', 'PIMPINAN', 'ADMIN_UPT'],
    },
  ];

  const filteredMenuItems = profile
    ? menuItems.filter((item) => item.roles.includes(profile.role))
    : menuItems;

  return (
    <aside
      className={`${
        collapsed ? 'w-[72px]' : 'w-64'
      } h-full flex flex-col justify-between bg-white dark:bg-slate-900 border-r border-slate-200 dark:border-slate-800 transition-all duration-200 ease-in-out overflow-hidden`}
    >
      {/* Top Header / Branding */}
      <div className="flex flex-col min-h-0 flex-1">
        <div
          className={`h-16 flex items-center shrink-0 border-b border-slate-100 dark:border-slate-800/60 ${
            collapsed ? 'justify-center px-2' : 'gap-3 px-5'
          }`}
        >
          <div
            className="w-9 h-9 relative p-1 rounded-xl bg-slate-50 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 flex items-center justify-center shrink-0 shadow-2xs"
            title={collapsed ? 'IKA PPSDMPU' : undefined}
          >
            <Image
              src="/logo-ppsdmpu.png"
              alt="Logo PPSDMPU"
              width={28}
              height={28}
              className="object-contain"
              priority
            />
          </div>
          {!collapsed && (
            <div className="flex flex-col min-w-0">
              <span className="font-extrabold text-sm tracking-tight text-slate-900 dark:text-white whitespace-nowrap">
                IKA PPSDMPU
              </span>
              <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 truncate">
                Sistem Kinerja Antara
              </span>
            </div>
          )}
        </div>

        {/* Navigation Menu */}
        <nav className={`flex-1 overflow-y-auto space-y-1 ${collapsed ? 'p-2' : 'p-3'}`}>
          {filteredMenuItems.map((item) => {
            const Icon = item.icon;
            const isActive =
              pathname === item.href ||
              (item.href !== '/dashboard' && pathname.startsWith(item.href));
            return (
              <Link
                key={item.href}
                href={item.href}
                onClick={onCloseMobile}
                title={collapsed ? item.label : undefined}
                aria-label={item.label}
                className={`flex items-center rounded-xl text-sm font-medium transition-all ${
                  collapsed ? 'justify-center px-0 py-2.5' : 'gap-3 px-3.5 py-2.5'
                } ${
                  isActive
                    ? 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 font-semibold'
                    : 'text-slate-600 hover:text-slate-900 hover:bg-slate-100/70 dark:text-slate-400 dark:hover:text-slate-200 dark:hover:bg-slate-800/60'
                }`}
              >
                <Icon
                  className={`w-4 h-4 shrink-0 ${
                    isActive
                      ? 'text-indigo-600 dark:text-indigo-400'
                      : 'text-slate-400 dark:text-slate-500'
                  }`}
                />
                {!collapsed && <span className="truncate">{item.label}</span>}
              </Link>
            );
          })}
        </nav>
      </div>

      {/* Footer Profile & Logout */}
      <div
        className={`border-t border-slate-100 dark:border-slate-800/60 space-y-2.5 shrink-0 ${
          collapsed ? 'p-2.5' : 'p-4'
        }`}
      >
        {/* User Card */}
        {profile && (
          <div
            className={`rounded-xl bg-slate-50 dark:bg-slate-800/40 border border-slate-200/60 dark:border-slate-700/40 ${
              collapsed ? 'p-1.5 flex justify-center' : 'p-2.5'
            }`}
            title={
              collapsed
                ? `${profile.nama} (${
                    profile.role === 'ADMIN_UPT' && profile.upt?.kode
                      ? profile.upt.kode
                      : profile.role.replace('_', ' ')
                  })`
                : undefined
            }
          >
            <div className={`flex items-center ${collapsed ? 'justify-center' : 'gap-2.5'}`}>
              <div className="w-8 h-8 rounded-lg bg-indigo-100 dark:bg-indigo-950/80 flex items-center justify-center text-indigo-700 dark:text-indigo-300 shrink-0">
                {profile.role === 'SUPER_ADMIN' || profile.role === 'ADMIN_PUSAT' ? (
                  <ShieldCheck className="w-4 h-4" />
                ) : profile.role === 'ADMIN_UPT' ? (
                  <Building2 className="w-4 h-4" />
                ) : (
                  <UserCheck className="w-4 h-4" />
                )}
              </div>
              {!collapsed && (
                <div className="flex-1 min-w-0">
                  <p className="text-xs font-semibold text-slate-800 dark:text-slate-200 truncate">
                    {profile.nama}
                  </p>
                  <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                    {profile.role === 'ADMIN_UPT' && profile.upt?.nama
                      ? profile.upt.kode
                      : profile.role.replace('_', ' ')}
                  </p>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Action buttons */}
        <div className="pt-0.5">
          <button
            onClick={handleLogout}
            type="button"
            className={`w-full flex items-center justify-center rounded-xl text-xs font-semibold text-rose-600 dark:text-rose-400 bg-rose-50/70 dark:bg-rose-950/30 hover:bg-rose-100/80 dark:hover:bg-rose-950/60 border border-rose-200/60 dark:border-rose-900/50 transition-colors cursor-pointer ${
              collapsed ? 'p-2' : 'gap-1.5 px-3 py-2'
            }`}
            title="Keluar dari Sistem"
            aria-label="Keluar dari Sistem"
          >
            <LogOut className="w-3.5 h-3.5 shrink-0" />
            {!collapsed && <span>Keluar dari Sistem</span>}
          </button>
        </div>
      </div>
    </aside>
  );
}
