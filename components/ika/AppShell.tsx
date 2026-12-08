'use client';

import { useState } from 'react';
import Image from 'next/image';
import { Menu, X, PanelLeftClose, PanelLeftOpen } from 'lucide-react';
import { Sidebar } from './Sidebar';
import { ThemeToggle } from './ThemeToggle';
import type { Profile } from '@/lib/types';

interface AppShellProps {
  profile: Profile | null;
  activePeriode?: string;
  children: React.ReactNode;
}

export function AppShell({ profile, activePeriode = '2026-Q2', children }: AppShellProps) {
  const [mobileOpen, setMobileOpen] = useState(false);
  const [desktopCollapsed, setDesktopCollapsed] = useState(false);

  return (
    <div className="flex h-screen h-dvh overflow-hidden bg-slate-50 dark:bg-slate-950 print:h-auto print:overflow-visible print:bg-white">
      {/* Desktop Sidebar (hidden on mobile & print, visible md+, dapat dibuka/tutup) */}
      <div className="hidden md:flex h-full shrink-0 print:hidden">
        <Sidebar
          profile={profile}
          activePeriode={activePeriode}
          collapsed={desktopCollapsed}
        />
      </div>

      {/* Mobile Drawer Backdrop */}
      {mobileOpen && (
        <div
          className="fixed inset-0 z-40 bg-slate-950/60 backdrop-blur-xs md:hidden print:hidden"
          onClick={() => setMobileOpen(false)}
        />
      )}

      {/* Mobile Sliding Drawer */}
      <div
        aria-hidden={!mobileOpen}
        className={`fixed inset-y-0 left-0 z-50 transform md:hidden print:hidden transition-transform duration-300 ease-in-out ${
          mobileOpen
            ? 'translate-x-0 visible'
            : '-translate-x-full invisible pointer-events-none'
        }`}
      >
        <div className="relative h-full flex">
          <Sidebar
            profile={profile}
            activePeriode={activePeriode}
            onCloseMobile={() => setMobileOpen(false)}
          />
          {mobileOpen && (
            <button
              type="button"
              onClick={() => setMobileOpen(false)}
              className="absolute top-3.5 -right-12 p-2 rounded-xl bg-white/95 dark:bg-slate-900/95 text-slate-700 dark:text-slate-200 shadow-md border border-slate-200/80 dark:border-slate-700/80"
              aria-label="Tutup Menu"
            >
              <X className="w-5 h-5" />
            </button>
          )}
        </div>
      </div>

      {/* Main Content Area */}
      <div className="flex-1 flex flex-col min-w-0 overflow-y-auto overscroll-y-contain print:overflow-visible">
        {/* Desktop Topbar */}
        <header className="hidden md:flex print:hidden items-center justify-between px-6 h-14 bg-white/80 dark:bg-slate-900/80 backdrop-blur-xs border-b border-slate-200/60 dark:border-slate-800/60 shrink-0 sticky top-0 z-10">
          <div className="flex items-center gap-3">
            <button
              type="button"
              onClick={() => setDesktopCollapsed((prev) => !prev)}
              className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-slate-400 dark:hover:text-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
              title={desktopCollapsed ? 'Buka Menu Sidebar' : 'Tutup Menu Sidebar'}
              aria-label={desktopCollapsed ? 'Buka Menu Sidebar' : 'Tutup Menu Sidebar'}
            >
              {desktopCollapsed ? (
                <PanelLeftOpen className="w-4 h-4" />
              ) : (
                <PanelLeftClose className="w-4 h-4" />
              )}
            </button>
            <div className="h-4 w-px bg-slate-200 dark:bg-slate-800" />
            <div className="flex items-center gap-2">
              <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200">
                Sesi Pelaporan: Tahun {activePeriode.replace('-Q', ' - Triwulan ')}
              </span>
            </div>
          </div>
          <div className="flex items-center gap-3">
            <ThemeToggle showLabel />
          </div>
        </header>

        {/* Mobile Topbar */}
        <header className="md:hidden print:hidden flex items-center justify-between px-4 h-14 bg-white dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800 shrink-0">
          <div className="flex items-center gap-2">
            <button
              onClick={() => setMobileOpen(true)}
              className="p-1.5 rounded-lg text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              aria-label="Buka Menu"
            >
              <Menu className="w-5 h-5" />
            </button>
            <div className="flex items-center gap-2">
              <div className="w-6 h-6 relative flex items-center justify-center shrink-0">
                <Image
                  src="/logo-ppsdmpu.png"
                  alt="Logo PPSDMPU"
                  width={22}
                  height={22}
                  className="object-contain"
                />
              </div>
              <span className="font-bold text-sm text-slate-900 dark:text-white">IKA PPSDMPU</span>
            </div>
          </div>
          <div className="flex items-center gap-2">
            <span className="text-[11px] font-semibold text-emerald-600 dark:text-emerald-400">
              {activePeriode}
            </span>
            <ThemeToggle />
          </div>
        </header>

        {/* Page Content */}
        <main className="flex-1 p-4 md:p-6 lg:p-8 pb-[max(1.25rem,env(safe-area-inset-bottom))] max-w-7xl w-full mx-auto">
          {children}
        </main>
      </div>
    </div>
  );
}
