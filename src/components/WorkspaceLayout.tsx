import React from 'react';
import {
  Clapperboard,
  Cpu,
  Film,
  FolderKanban,
  History,
  Image as ImageIcon,
  Layers,
  LayoutDashboard,
  LogOut,
  Settings,
  ShieldAlert,
  Sparkles,
  Type,
  User as UserIcon,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../types/index.ts';

interface NavGroup {
  title: string;
  items: Array<{
    label: string;
    to: AppRoute;
    icon: React.ComponentType<{ className?: string }>;
    adminOnly?: boolean;
  }>;
}

const GROUPS: NavGroup[] = [
  {
    title: 'Overview',
    items: [
      { label: 'Dashboard', to: '/dashboard', icon: LayoutDashboard },
      { label: 'My Projects', to: '/projects', icon: FolderKanban },
      { label: 'Video History', to: '/history', icon: History },
    ],
  },
  {
    title: 'Video Studios',
    items: [
      { label: 'AI Video Generator', to: '/studio', icon: Clapperboard },
      { label: 'Text to Video', to: '/text-to-video', icon: Type },
      { label: 'Image to Video', to: '/image-to-video', icon: ImageIcon },
      { label: 'Multi-Image Studio', to: '/multi-image', icon: Layers },
      { label: 'Long Video Creator', to: '/long-video', icon: Film },
      { label: 'Prompt Enhancer', to: '/prompt-enhancer', icon: Wand2 },
    ],
  },
  {
    title: 'Post & Engine',
    items: [
      { label: 'Video Editor', to: '/editor', icon: Sparkles },
      { label: 'AI Model Library', to: '/models', icon: Cpu },
    ],
  },
  {
    title: 'Account',
    items: [
      { label: 'Profile', to: '/profile', icon: UserIcon },
      { label: 'Settings', to: '/settings', icon: Settings },
      { label: 'Admin Dashboard', to: '/admin', icon: ShieldAlert, adminOnly: true },
    ],
  },
];

export function WorkspaceLayout({
  title,
  breadcrumb,
  actions,
  children,
}: {
  title: string;
  breadcrumb: string;
  actions?: React.ReactNode;
  children: React.ReactNode;
}) {
  const { route, navigate, user, logout, language, setLanguage, currency, setCurrency } = useApp();

  return (
    <div className="min-h-[calc(100vh-65px)] bg-[#06070B] flex flex-col lg:flex-row">
      {/* Sidebar */}
      <aside className="w-full lg:w-64 shrink-0 border-b lg:border-b-0 lg:border-r border-white/10 bg-[#0B0E17] p-4 space-y-6">
        <div className="flex items-center justify-between lg:block">
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
              className="rounded-md border border-white/10 bg-[#111626] px-2.5 py-1 text-xs font-medium text-slate-200 hover:border-white/20"
            >
              {language === 'en' ? 'EN · Switch বাংলা' : 'বাংলা · Switch EN'}
            </button>
            <button
              type="button"
              onClick={() => setCurrency(currency === 'USD' ? 'BDT' : 'USD')}
              className="rounded-md border border-white/10 bg-[#111626] px-2.5 py-1 text-xs font-mono text-slate-200 hover:border-white/20"
            >
              {currency}
            </button>
          </div>
        </div>

        <nav className="flex lg:flex-col gap-5 overflow-x-auto lg:overflow-visible pb-2 lg:pb-0">
          {GROUPS.map((group) => {
            const visibleItems = group.items.filter(
              (item) => !item.adminOnly || user?.role === 'admin' || route === '/admin'
            );
            if (!visibleItems.length) return null;
            return (
              <div key={group.title} className="shrink-0 space-y-1">
                <p className="px-2.5 text-xs font-medium text-slate-500">{group.title}</p>
                <div className="flex lg:flex-col gap-1">
                  {visibleItems.map((item) => {
                    const Icon = item.icon;
                    const active = route === item.to;
                    return (
                      <button
                        key={item.to}
                        type="button"
                        onClick={() => navigate(item.to)}
                        className={`flex items-center gap-2.5 rounded-lg px-2.5 py-2 text-sm font-medium transition-colors whitespace-nowrap shrink-0 ${
                          active
                            ? 'bg-gradient-to-r from-violet-600/25 to-blue-600/20 text-white border border-violet-500/40'
                            : 'text-slate-300 hover:bg-white/5 hover:text-white border border-transparent'
                        }`}
                      >
                        <Icon className="h-4 w-4 shrink-0 text-sky-400" />
                        <span>{item.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            );
          })}
        </nav>

        {user && (
          <div className="hidden lg:block border-t border-white/10 pt-4 space-y-3">
            <div className="px-2">
              <p className="text-sm font-medium text-white truncate">{user.name}</p>
              <p className="text-xs text-slate-400 truncate">
                {user.plan} · {user.dailyJobsUsed}/{user.dailyJobLimit} jobs today
              </p>
            </div>
            <button
              type="button"
              onClick={() => void logout()}
              className="flex w-full items-center gap-2 rounded-lg px-2.5 py-2 text-sm text-slate-400 hover:bg-white/5 hover:text-white transition-colors"
            >
              <LogOut className="h-4 w-4" />
              <span>Sign Out</span>
            </button>
          </div>
        )}
      </aside>

      {/* Main Content */}
      <main className="flex-1 min-w-0">
        <div className="border-b border-white/10 bg-[#080A11] px-4 py-4 sm:px-8 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <p className="text-xs text-slate-400">{breadcrumb}</p>
            <h1 className="font-display text-xl sm:text-2xl font-bold tracking-tight text-white truncate">
              {title}
            </h1>
          </div>
          {actions && <div className="flex items-center gap-3 shrink-0">{actions}</div>}
        </div>
        <div className="p-4 sm:p-6 lg:p-8 max-w-7xl">{children}</div>
      </main>
    </div>
  );
}
