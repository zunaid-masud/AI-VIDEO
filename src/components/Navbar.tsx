import { Menu, X } from 'lucide-react';
import { useState } from 'react';
import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../types/index.ts';
import { PixoraLogo } from './PixoraLogo.tsx';

export function Navbar() {
  const { route, navigate, user, t, language, setLanguage, currency, setCurrency } = useApp();
  const [mobileOpen, setMobileOpen] = useState(false);

  const navItems: Array<{ label: string; to: AppRoute }> = [
    { label: t.navStudio, to: '/studio' },
    { label: t.navModels, to: '/models' },
    { label: t.navEditor, to: '/editor' },
    { label: t.navProjects, to: '/projects' },
    { label: t.navPricing, to: '/pricing' },
  ];

  const handleNav = (to: AppRoute) => {
    setMobileOpen(false);
    navigate(to);
  };

  return (
    <header className="sticky top-0 z-40 border-b border-white/10 glass-surface">
      <div className="mx-auto flex max-w-7xl items-center justify-between gap-8 px-4 py-3.5 sm:px-6 lg:px-8">
        {/* Zone 1: Single-line Brand Wordmark */}
        <a
          href="/"
          onClick={(e) => {
            e.preventDefault();
            handleNav('/');
          }}
          className="focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400 rounded-md"
        >
          <PixoraLogo size="md" />
        </a>

        {/* Zone 2: 5 concise single-line nav links */}
        <nav className="hidden md:flex items-center gap-7 text-sm font-medium text-slate-300">
          {navItems.map((item) => {
            const active = route === item.to;
            return (
              <a
                key={item.to}
                href={item.to}
                onClick={(e) => {
                  e.preventDefault();
                  handleNav(item.to);
                }}
                className={`whitespace-nowrap shrink-0 py-1 transition-colors border-b-2 ${
                  active
                    ? 'border-sky-400 text-white'
                    : 'border-transparent hover:text-white hover:border-white/30'
                }`}
              >
                {item.label}
              </a>
            );
          })}
        </nav>

        {/* Zone 3: 1 primary action + mobile menu trigger */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={() => handleNav(user ? '/dashboard' : '/login')}
            className="hidden md:inline-flex items-center justify-center rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-semibold text-white transition-transform duration-150 hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-sky-400"
          >
            {user ? t.dashboard : t.signIn}
          </button>

          <button
            type="button"
            aria-label={mobileOpen ? 'Close navigation menu' : 'Open navigation menu'}
            onClick={() => setMobileOpen((prev) => !prev)}
            className="inline-flex md:hidden items-center justify-center rounded-lg border border-white/10 bg-[#111626] p-2.5 text-slate-200 hover:bg-white/10"
          >
            {mobileOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </div>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="md:hidden border-t border-white/10 bg-[#0B0E17] px-4 py-4 space-y-3">
          <div className="grid grid-cols-2 gap-2">
            {navItems.map((item) => (
              <button
                key={item.to}
                type="button"
                onClick={() => handleNav(item.to)}
                className={`rounded-lg px-3 py-2.5 text-left text-sm font-medium transition-colors ${
                  route === item.to
                    ? 'bg-violet-600/20 text-white border border-violet-500/40'
                    : 'text-slate-300 hover:bg-white/5'
                }`}
              >
                {item.label}
              </button>
            ))}
            <button
              type="button"
              onClick={() => handleNav('/prompt-enhancer')}
              className="rounded-lg px-3 py-2.5 text-left text-sm font-medium text-slate-300 hover:bg-white/5"
            >
              Prompt Enhancer
            </button>
          </div>

          <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-3">
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={() => setLanguage(language === 'en' ? 'bn' : 'en')}
                className="rounded-md border border-white/10 px-2.5 py-1.5 text-xs font-medium text-slate-200"
              >
                {language === 'en' ? 'বাংলা' : 'English'}
              </button>
              <button
                type="button"
                onClick={() => setCurrency(currency === 'USD' ? 'BDT' : 'USD')}
                className="rounded-md border border-white/10 px-2.5 py-1.5 text-xs font-mono text-slate-200"
              >
                {currency}
              </button>
            </div>
            <button
              type="button"
              onClick={() => handleNav(user ? '/dashboard' : '/login')}
              className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-semibold text-white whitespace-nowrap"
            >
              {user ? t.dashboard : t.signIn}
            </button>
          </div>
        </div>
      )}
    </header>
  );
}
