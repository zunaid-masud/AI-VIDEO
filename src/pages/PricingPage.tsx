import { Check } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatCurrency } from '../i18n.ts';

export function PricingPage() {
  const { currency, setCurrency, settings, navigate, user } = useApp();
  const bdtRate = settings?.bdtExchangeRate || 120;

  const tiers = [
    {
      name: 'Free Mode',
      audience: 'For testing & open-source inference',
      usd: 0,
      cadence: 'forever',
      limits: [
        `${settings?.freeDailyJobLimit || 5} generation jobs per day`,
        `Up to ${settings?.freeMaxDurationSeconds || 15}s max clip duration`,
        'Open-source models (Wan 2.1 / LTX-Video) subject to provider quota',
        '480p & 720p export · FFmpeg timeline editor included',
      ],
      cta: user ? 'Open Studio' : 'Start Free',
      highlight: false,
    },
    {
      name: 'Creator',
      audience: 'For solo filmmakers & marketers',
      usd: 19,
      cadence: 'per month',
      limits: [
        '60 generation jobs per day',
        'Multi-scene storyboard videos up to 5 minutes',
        '1080p HD export · Voiceover & SRT subtitle burn-in',
        'Priority Google Veo / Omni Flash routing (with billing key)',
      ],
      cta: 'Choose Creator',
      highlight: false,
    },
    {
      name: 'Pro Studio',
      audience: 'For commercial agencies & production teams',
      usd: 49,
      cadence: 'per month',
      limits: [
        '250 generation jobs per day',
        'Long-form storyboard generation up to 30 minutes',
        '2K & 4K export · Multi-image character & product locking',
        'Dedicated self-hosted GPU worker bridge support',
      ],
      cta: 'Choose Pro Studio',
      highlight: true,
    },
    {
      name: 'Enterprise',
      audience: 'For broadcasters & custom GPU clusters',
      usd: 149,
      cadence: 'per month',
      limits: [
        'Custom daily job limits & dedicated queue',
        'Up to 60-minute multi-scene FFmpeg assembly',
        'Private VPC / RunPod / Modal GPU inference connectors',
        'Admin audit logs, user quotas & custom SLAs',
      ],
      cta: 'Configure Enterprise',
      highlight: false,
    },
  ];

  return (
    <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 space-y-12">
      <div className="flex flex-col gap-6 sm:flex-row sm:items-end sm:justify-between">
        <div className="max-w-2xl space-y-3">
          <p className="text-xs font-medium text-sky-400">International Pricing · USD & BDT</p>
          <h1 className="font-display text-3xl sm:text-5xl font-bold tracking-tight text-white">
            Transparent Plans Without Hidden Compute Claims
          </h1>
          <p className="text-sm sm:text-base text-slate-300">
            Free Mode runs genuinely free open-source adapters within real quota limits. Upgrade or connect your own GPU worker as production scales.
          </p>
        </div>

        <div className="inline-flex rounded-lg border border-white/10 bg-[#0B0E17] p-1 self-start">
          <button
            type="button"
            onClick={() => setCurrency('USD')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-mono font-medium transition-colors ${
              currency === 'USD' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            USD ($)
          </button>
          <button
            type="button"
            onClick={() => setCurrency('BDT')}
            className={`rounded-md px-3.5 py-1.5 text-xs font-mono font-medium transition-colors ${
              currency === 'BDT' ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
            }`}
          >
            BDT (৳)
          </button>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-6 md:grid-cols-2 lg:grid-cols-4">
        {tiers.map((tier) => (
          <div
            key={tier.name}
            className={`rounded-2xl border p-6 flex flex-col justify-between gap-6 ${
              tier.highlight
                ? 'border-violet-500/60 bg-[#0F1322]'
                : 'border-white/10 bg-[#0B0E17]'
            }`}
          >
            <div className="space-y-4">
              <div>
                <h2 className="font-display text-lg font-semibold text-white">{tier.name}</h2>
                <p className="text-xs text-slate-400 mt-1">{tier.audience}</p>
              </div>

              <div className="flex items-baseline gap-1.5">
                <span className="font-mono text-3xl font-bold text-white tabular-nums">
                  {formatCurrency(tier.usd, currency, bdtRate)}
                </span>
                <span className="text-xs text-slate-400">/ {tier.cadence}</span>
              </div>

              <ul className="space-y-2.5 border-t border-white/10 pt-4 text-xs text-slate-300">
                {tier.limits.map((line) => (
                  <li key={line} className="flex items-start gap-2">
                    <Check className="h-3.5 w-3.5 text-sky-400 shrink-0 mt-0.5" />
                    <span>{line}</span>
                  </li>
                ))}
              </ul>
            </div>

            <button
              type="button"
              onClick={() => navigate(user ? '/studio' : '/register')}
              className={`w-full rounded-xl py-2.5 text-sm font-semibold transition-colors ${
                tier.highlight
                  ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white hover:brightness-110'
                  : 'border border-white/15 bg-[#111626] text-white hover:border-sky-400/50'
              }`}
            >
              {tier.cta}
            </button>
          </div>
        ))}
      </div>

      <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 text-xs text-slate-400 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
        <span>
          Bangladesh & International Checkout Ready · Conversion reference: 1 USD ≈ {bdtRate} BDT (configurable by Admin).
        </span>
        <span className="font-mono text-slate-300">
          Free Mode Limit: {settings?.freeDailyJobLimit || 5} jobs/day · {settings?.freeMaxDurationSeconds || 15}s max
        </span>
      </div>
    </div>
  );
}
