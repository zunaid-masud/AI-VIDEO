export function PrivacyPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium text-sky-400 mb-2">Legal · PIXORA AI</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Privacy Policy</h1>
        <p className="text-xs text-slate-400 mt-2">Effective Date: November 2026</p>
      </div>

      <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">1. Data We Collect</h2>
          <p>
            PIXORA AI stores account details (name, email address, preferred language and currency), project metadata, saved prompt specifications, uploaded reference media, and generated MP4 metadata inside the configured database and object storage.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">2. AI Provider Processing</h2>
          <p>
            When you enhance a prompt or submit a video generation job, your prompt and selected reference images are transmitted exclusively via server-side API routes to the AI provider you selected (such as Google Gemini / Veo, Hugging Face Inference, or an administrator-configured GPU worker). API credentials are never exposed in client-side browser bundles.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">3. Media Storage & Deletion</h2>
          <p>
            Uploaded JPG, PNG, WEBP, MP4, MP3, and WAV files are stored in isolated storage paths accessible only to the owning account and authorized administrators. You may delete your uploaded media, projects, and exported videos at any time from your workspace.
          </p>
        </section>
      </div>
    </div>
  );
}

export function TermsPage() {
  return (
    <div className="mx-auto max-w-4xl px-4 py-14 sm:px-6 lg:px-8 space-y-6">
      <div className="border-b border-white/10 pb-6">
        <p className="text-xs font-medium text-sky-400 mb-2">Legal · PIXORA AI</p>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-white">Terms of Service</h1>
        <p className="text-xs text-slate-400 mt-2">Effective Date: November 2026</p>
      </div>

      <div className="space-y-5 text-sm text-slate-300 leading-relaxed">
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">1. Platform Usage & Quotas</h2>
          <p>
            Free Mode access is subject to daily generation quotas, maximum clip duration limits, and third-party open-source inference availability. Long-form video generation operates via multi-scene storyboard synthesis and FFmpeg concatenation.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">2. Content Responsibility</h2>
          <p>
            Users retain responsibility for uploaded reference media and prompts. Generating deceptive impersonation media, non-consensual likenesses, or unlawful material is strictly prohibited and may result in account suspension by platform administrators.
          </p>
        </section>
        <section className="space-y-2">
          <h2 className="text-base font-semibold text-white">3. Service Availability</h2>
          <p>
            External AI model availability depends on configured API keys, billing tiers, and connected GPU processing workers. PIXORA AI transparently reports upstream provider status and errors.
          </p>
        </section>
      </div>
    </div>
  );
}
