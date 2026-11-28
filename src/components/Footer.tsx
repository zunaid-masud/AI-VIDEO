import { useApp } from '../context/AppContext.tsx';
import type { AppRoute } from '../types/index.ts';
import { PixoraLogo } from './PixoraLogo.tsx';

export function Footer() {
  const { navigate, language, setLanguage, currency, setCurrency, t } = useApp();

  const linkGroups: Array<{
    heading: string;
    links: Array<{ label: string; to: AppRoute }>;
  }> = [
    {
      heading: 'Creation Studios',
      links: [
        { label: 'AI Video Generator', to: '/studio' },
        { label: 'Text to Video Studio', to: '/text-to-video' },
        { label: 'Image to Video Studio', to: '/image-to-video' },
        { label: 'Multi-Image Video Studio', to: '/multi-image' },
        { label: 'Long Video Creator', to: '/long-video' },
        { label: 'AI Prompt Enhancer', to: '/prompt-enhancer' },
      ],
    },
    {
      heading: 'Platform & Tools',
      links: [
        { label: 'FFmpeg Video Editor', to: '/editor' },
        { label: 'AI Model Library', to: '/models' },
        { label: 'My Projects', to: '/projects' },
        { label: 'Video History', to: '/history' },
        { label: 'Pricing (USD / BDT)', to: '/pricing' },
      ],
    },
    {
      heading: 'Account & Governance',
      links: [
        { label: 'User Dashboard', to: '/dashboard' },
        { label: 'User Profile', to: '/profile' },
        { label: 'Settings', to: '/settings' },
        { label: 'Admin Dashboard', to: '/admin' },
        { label: 'Privacy Policy', to: '/privacy' },
        { label: 'Terms of Service', to: '/terms' },
      ],
    },
  ];

  return (
    <footer className="border-t border-white/10 bg-[#06070B] text-slate-400">
      <div className="mx-auto max-w-7xl px-4 py-12 sm:px-6 lg:px-8">
        <div className="grid grid-cols-1 gap-10 md:grid-cols-4">
          <div className="space-y-4">
            <PixoraLogo size="md" />
            <p className="text-sm leading-relaxed text-slate-400">{t.tagline}</p>
            <div className="flex flex-wrap items-center gap-2 pt-2">
              <div className="inline-flex rounded-lg border border-white/10 bg-[#0B0E17] p-0.5">
                <button
                  type="button"
                  onClick={() => setLanguage('en')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === 'en' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  EN
                </button>
                <button
                  type="button"
                  onClick={() => setLanguage('bn')}
                  className={`rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
                    language === 'bn' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  বাংলা
                </button>
              </div>
              <div className="inline-flex rounded-lg border border-white/10 bg-[#0B0E17] p-0.5">
                <button
                  type="button"
                  onClick={() => setCurrency('USD')}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono transition-colors ${
                    currency === 'USD' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  USD
                </button>
                <button
                  type="button"
                  onClick={() => setCurrency('BDT')}
                  className={`rounded-md px-2.5 py-1 text-xs font-mono transition-colors ${
                    currency === 'BDT' ? 'bg-sky-600 text-white' : 'text-slate-400 hover:text-white'
                  }`}
                >
                  BDT
                </button>
              </div>
            </div>
          </div>

          {linkGroups.map((group) => (
            <div key={group.heading}>
              <h3 className="text-sm font-semibold text-white mb-4">{group.heading}</h3>
              <ul className="space-y-2.5 text-sm">
                {group.links.map((link) => (
                  <li key={link.to}>
                    <a
                      href={link.to}
                      onClick={(e) => {
                        e.preventDefault();
                        navigate(link.to);
                      }}
                      className="hover:text-white transition-colors"
                    >
                      {link.label}
                    </a>
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>

        <div className="mt-12 flex flex-col gap-3 border-t border-white/10 pt-6 text-xs text-slate-500 sm:flex-row sm:items-center sm:justify-between">
          <p>© {new Date().getFullYear()} PIXORA AI. Create Beyond Imagination.</p>
          <p>International Studio Platform · English & বাংলা · USD & BDT</p>
        </div>
      </div>
    </footer>
  );
}
