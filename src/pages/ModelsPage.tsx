import { ArrowRight, CheckCircle2, Cpu, AlertTriangle } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';

export function ModelsPage() {
  const { models, providers, navigate } = useApp();

  return (
    <WorkspaceLayout
      title="AI Model Library"
      breadcrumb="PIXORA Engine / Modular Providers & Capabilities"
      actions={
        <button
          type="button"
          onClick={() => navigate('/studio')}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <span>Open Video Studio</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      }
    >
      <div className="space-y-8">
        {/* Provider Health Row */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white">Configured Provider Adapters</h2>
          <div className="grid grid-cols-1 gap-4 md:grid-cols-2">
            {providers.map((p) => (
              <div
                key={p.id}
                className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 flex items-start justify-between gap-4"
              >
                <div className="space-y-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <Cpu className="h-4 w-4 text-sky-400 shrink-0" />
                    <h3 className="text-sm font-semibold text-white truncate">{p.name}</h3>
                  </div>
                  <p className="text-xs text-slate-400">{p.statusMessage}</p>
                  <p className="text-xs font-mono text-slate-500">
                    Env Key: {p.envKeyName} · Free Tier:{' '}
                    {p.isFreeTierSupported ? 'Supported' : 'Paid / API Key'}
                  </p>
                </div>
                <span
                  className={`shrink-0 text-xs font-medium ${
                    p.hasCredentialConfigured && p.enabled ? 'text-emerald-400' : 'text-amber-400'
                  }`}
                >
                  {p.hasCredentialConfigured && p.enabled ? 'Ready' : 'Unconfigured'}
                </span>
              </div>
            ))}
          </div>
        </section>

        {/* Models Capability Matrix */}
        <section className="space-y-3">
          <h2 className="text-sm font-semibold text-white">Available Video Models</h2>
          <div className="grid grid-cols-1 gap-5 lg:grid-cols-2">
            {models.map((m) => (
              <div
                key={m.id}
                className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-3">
                  <div className="flex items-center justify-between gap-3">
                    <span className="font-mono text-xs uppercase text-sky-400">
                      {m.tier} · {m.providerId}
                    </span>
                    <span
                      className={`inline-flex items-center gap-1.5 text-xs font-medium ${
                        m.available ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {m.available ? (
                        <CheckCircle2 className="h-3.5 w-3.5" />
                      ) : (
                        <AlertTriangle className="h-3.5 w-3.5" />
                      )}
                      <span>{m.available ? 'Available Now' : 'Needs Configuration'}</span>
                    </span>
                  </div>

                  <div>
                    <h3 className="font-display text-lg font-semibold text-white">{m.name}</h3>
                    <p className="text-xs text-slate-400 mt-1 leading-relaxed">{m.description}</p>
                  </div>

                  <div className="grid grid-cols-2 gap-3 rounded-lg border border-white/10 bg-[#06070B] p-3 text-xs">
                    <div>
                      <p className="text-slate-500">Single Clip Max</p>
                      <p className="font-mono text-white tabular-nums mt-0.5">{m.maxClipSeconds}s</p>
                    </div>
                    <div>
                      <p className="text-slate-500">Multi-Scene Merge</p>
                      <p className="text-white mt-0.5">
                        {m.supportsMultiSceneExtension ? 'Supported (FFmpeg)' : 'Single Clip'}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Resolutions</p>
                      <p className="font-mono text-white mt-0.5">
                        {m.supportedResolutions.join(', ')}
                      </p>
                    </div>
                    <div>
                      <p className="text-slate-500">Aspect Ratios</p>
                      <p className="font-mono text-white mt-0.5">
                        {m.supportedAspectRatios.join(', ')}
                      </p>
                    </div>
                  </div>

                  <p className="text-xs text-slate-400">
                    Modes: {m.supportedModes.join(' · ')}
                  </p>
                  <p className="text-xs text-slate-500">{m.usageLimitNote}</p>
                </div>

                <div className="flex items-center justify-between border-t border-white/10 pt-3">
                  <span className="text-xs text-slate-400 truncate pr-3">
                    {m.availabilityReason}
                  </span>
                  <button
                    type="button"
                    onClick={() => navigate('/studio')}
                    className="shrink-0 rounded-lg border border-white/15 px-3 py-1.5 text-xs font-medium text-white hover:border-sky-400/50"
                  >
                    Use in Studio
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>
    </WorkspaceLayout>
  );
}
