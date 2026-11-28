import React, { useRef, useState } from 'react';
import {
  ArrowRight,
  ChevronDown,
  Clapperboard,
  Cpu,
  Film,
  ImagePlus,
  Layers,
  ShieldCheck,
  Sliders,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { formatCurrency } from '../i18n.ts';
import type { GenerationMode } from '../types/index.ts';
import { ImageWithFallback } from '../components/ImageWithFallback.tsx';
import { PixoraLogo } from '../components/PixoraLogo.tsx';

const HERO_IMAGE = '/src/assets/images/pixora_hero_cinema_1795865567834.jpg';
const STUDIO_SUITE_IMAGE = '/src/assets/images/pixora_studio_preview_1795865569772.jpg';

const BLUEPRINT_GALLERY: Array<{
  title: string;
  mode: GenerationMode;
  category: string;
  duration: string;
  aspect: string;
  image: string;
  prompt: string;
}> = [
  {
    title: 'Chronograph Basalt Commercial',
    mode: 'product-ad',
    category: 'Product Advertisement',
    duration: '10s · 1080p',
    aspect: '16:9',
    image: '/src/assets/images/showcase_product_watch_1795865568286.jpg',
    prompt:
      'Macro commercial shot of a brushed steel mechanical chronograph watch resting on wet dark basalt stone, slow 35mm orbital push-in, crisp diffused rim lighting, subtle mist drifting across metallic reflections.',
  },
  {
    title: 'Brutalist Atrium Editorial',
    mode: 'fashion-commercial',
    category: 'Fashion Commercial',
    duration: '15s · 4K',
    aspect: '16:9',
    image: '/src/assets/images/showcase_fashion_editorial_1795865568664.jpg',
    prompt:
      'High-fashion runway commercial inside a monolithic dark concrete atrium, model walking forward in structured obsidian coat beneath a sharp cobalt skylight beam, smooth Steadicam tracking shot.',
  },
  {
    title: 'Blue Hour Glass Metropolis',
    mode: 'cinematic',
    category: 'Cinematic Aerial',
    duration: '30s Multi-Scene',
    aspect: '16:9',
    image: '/src/assets/images/showcase_scifi_city_1795865569274.jpg',
    prompt:
      'Sweeping aerial cinema glide over a rain-washed glass metropolis at twilight blue hour, violet and electric blue street reflections shimmering on wet rooftops, anamorphic lens depth.',
  },
  {
    title: 'Bioluminescent Abyss Macro',
    mode: 'ai-story',
    category: 'Documentary Story',
    duration: '10s · 720p',
    aspect: '16:9',
    image: '/src/assets/images/showcase_nature_macro_1795865569850.jpg',
    prompt:
      'Underwater macro cinema shot of translucent bioluminescent jellyfish drifting through pitch-black abyssal water, sapphire and soft violet internal glow, delicate particulate suspension.',
  },
];

const FAQS = [
  {
    q: 'How does PIXORA AI generate long videos up to 60 minutes?',
    a: 'No single diffusion model generates 60 minutes in one forward pass. PIXORA AI uses Gemini to break your script into sequential 5–15 second scenes with strict visual continuity, routes each clip to the selected AI adapter, and merges them seamlessly using FFmpeg on the processing backend.',
  },
  {
    q: 'What is included in Free Mode?',
    a: 'Free Mode prioritizes open-source video models (such as Wan 2.1 and LTX-Video via Hugging Face or a self-hosted GPU worker) and enforces transparent daily quotas configured by your administrator. We never claim unlimited free generation unless your backend infrastructure supports it.',
  },
  {
    q: 'Which image and audio formats are supported?',
    a: 'Reference uploads support JPG, JPEG, PNG, and WEBP up to the server upload limit. Video timelines and exports output H.264 MP4 with AAC audio tracks (MP3/WAV voiceovers and background scores).',
  },
  {
    q: 'Can this application be deployed to GitHub and Vercel?',
    a: 'Yes. Short API routes, auth, and database requests are designed for serverless deployment, while heavy FFmpeg rendering and GPU inference offload cleanly to the dedicated worker included in the repository.',
  },
];

export function HomePage() {
  const { navigate, t, models, currency, settings, setStudioDraft, language } = useApp();
  const [heroPrompt, setHeroPrompt] = useState('');
  const [droppedFile, setDroppedFile] = useState<{
    name: string;
    mime: string;
    dataUrl: string;
  } | null>(null);
  const [dragActive, setDragActive] = useState(false);
  const [uploadError, setUploadError] = useState<string | null>(null);
  const [openFaq, setOpenFaq] = useState<number | null>(0);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleImageFile = (file: File) => {
    setUploadError(null);
    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    if (!allowed.includes(file.type.toLowerCase())) {
      setUploadError('Please upload JPG, JPEG, PNG, or WEBP images only.');
      return;
    }
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        setDroppedFile({
          name: file.name,
          mime: file.type,
          dataUrl: reader.result,
        });
      }
    };
    reader.readAsDataURL(file);
  };

  const handleTryNow = (e: React.FormEvent) => {
    e.preventDefault();
    setStudioDraft({
      prompt: heroPrompt.trim(),
      mode: droppedFile ? 'image-to-video' : 'text-to-video',
      previewImageDataUrl: droppedFile?.dataUrl,
      previewImageName: droppedFile?.name,
      previewImageMime: droppedFile?.mime,
    });
    navigate(droppedFile ? '/image-to-video' : '/studio');
  };

  const bdtRate = settings?.bdtExchangeRate || 120;

  return (
    <div className="bg-[#06070B] text-slate-100">
      {/* Hero Section */}
      <section className="relative overflow-hidden border-b border-white/10 studio-grid-bg">
        <div className="mx-auto max-w-7xl px-4 py-14 sm:px-6 lg:px-8 lg:py-20">
          <div className="grid grid-cols-1 gap-10 lg:grid-cols-12 lg:items-stretch">
            {/* Left Column: Brand + Headline + Interactive Launcher */}
            <div className="lg:col-span-7 flex flex-col justify-between space-y-6">
              <div className="space-y-4">
                <div className="flex items-center gap-4">
                  <PixoraLogo size="lg" />
                  <span className="text-xs font-medium text-sky-400">
                    {t.tagline}
                  </span>
                </div>

                <h1 className="font-display text-4xl sm:text-5xl lg:text-[3.5rem] font-extrabold tracking-tight leading-[1.08] text-white text-balance">
                  {t.heroHeadline}
                </h1>

                <p className="max-w-2xl text-base sm:text-lg leading-relaxed text-slate-300">
                  {t.heroSubhead}
                </p>
              </div>

              {/* Interactive Prompt + Image Dropzone Launcher */}
              <form
                onSubmit={handleTryNow}
                className="rounded-2xl border border-white/10 bg-[#0B0E17]/90 p-4 sm:p-5 space-y-4"
              >
                <label htmlFor="hero-prompt" className="sr-only">
                  Video generation prompt
                </label>
                <textarea
                  id="hero-prompt"
                  rows={3}
                  value={heroPrompt}
                  onChange={(e) => setHeroPrompt(e.target.value)}
                  placeholder={t.promptPlaceholder}
                  className="w-full resize-none rounded-xl border border-white/10 bg-[#06070B] px-4 py-3 text-sm sm:text-base text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />

                <div
                  onDragOver={(e) => {
                    e.preventDefault();
                    setDragActive(true);
                  }}
                  onDragLeave={() => setDragActive(false)}
                  onDrop={(e) => {
                    e.preventDefault();
                    setDragActive(false);
                    const file = e.dataTransfer.files?.[0];
                    if (file) handleImageFile(file);
                  }}
                  onClick={() => fileInputRef.current?.click()}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
                  }}
                  className={`flex items-center justify-between gap-4 rounded-xl border border-dashed px-4 py-3 cursor-pointer transition-colors ${
                    dragActive
                      ? 'border-sky-400 bg-sky-500/10'
                      : 'border-white/15 bg-[#080B13] hover:border-white/30'
                  }`}
                >
                  <input
                    ref={fileInputRef}
                    type="file"
                    accept="image/jpeg,image/jpg,image/png,image/webp"
                    className="hidden"
                    onChange={(e) => {
                      const file = e.target.files?.[0];
                      if (file) handleImageFile(file);
                    }}
                  />

                  {droppedFile ? (
                    <div className="flex items-center gap-3 min-w-0">
                      <img
                        src={droppedFile.dataUrl}
                        alt={droppedFile.name}
                        className="h-10 w-16 rounded-md object-cover border border-white/10 shrink-0"
                      />
                      <div className="min-w-0">
                        <p className="text-sm font-medium text-white truncate">{droppedFile.name}</p>
                        <p className="text-xs text-slate-400">Ready for Image-to-Video Studio</p>
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center gap-3 text-slate-400">
                      <Upload className="h-4 w-4 text-sky-400 shrink-0" />
                      <span className="text-xs sm:text-sm">{t.dropImagesHere}</span>
                    </div>
                  )}

                  <span className="text-xs font-medium text-sky-400 whitespace-nowrap shrink-0">
                    {droppedFile ? 'Replace' : 'Browse'}
                  </span>
                </div>

                {uploadError && (
                  <p className="text-xs text-rose-400">{uploadError}</p>
                )}

                <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div className="flex flex-wrap items-center gap-3 text-xs text-slate-400">
                    <button
                      type="button"
                      onClick={() => navigate('/text-to-video')}
                      className="hover:text-white transition-colors"
                    >
                      Text to Video
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => navigate('/image-to-video')}
                      className="hover:text-white transition-colors"
                    >
                      Image to Video
                    </button>
                    <span aria-hidden="true">·</span>
                    <button
                      type="button"
                      onClick={() => navigate('/long-video')}
                      className="hover:text-white transition-colors"
                    >
                      Long Video (up to 60m)
                    </button>
                  </div>

                  <button
                    type="submit"
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-6 py-2.5 text-sm font-semibold text-white transition-transform duration-150 hover:brightness-110 active:scale-[0.98] whitespace-nowrap shrink-0"
                  >
                    <span>{t.tryNow}</span>
                    <ArrowRight className="h-4 w-4" />
                  </button>
                </div>
              </form>
            </div>

            {/* Right Column: Dominant 16:9 Cinema Hero Visual */}
            <div className="lg:col-span-5 flex flex-col">
              <div className="relative flex-1 min-h-[300px] overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E17]">
                <ImageWithFallback
                  src={HERO_IMAGE}
                  alt="PIXORA AI Cinema Production Stage"
                  className="h-full w-full object-cover"
                />
                <div className="absolute inset-0 bg-gradient-to-t from-[#06070B]/95 via-[#06070B]/30 to-transparent" />
                <div className="absolute bottom-0 left-0 right-0 p-6 space-y-2">
                  <p className="text-xs font-medium text-sky-400">
                    9 Studio Modes · 480p to 4K · FFmpeg Post-Production
                  </p>
                  <p className="font-display text-lg font-semibold text-white">
                    Modular AI Video Pipeline
                  </p>
                  <p className="text-xs text-slate-300 leading-relaxed">
                    Google Veo / Omni Flash, Open-Source Wan 2.1 & LTX-Video, or your own GPU inference cluster.
                  </p>
                </div>
              </div>
            </div>
          </div>

          {/* 4-Column Capability Strip below hero split */}
          <div className="mt-10 grid grid-cols-2 gap-4 sm:grid-cols-4 border-t border-white/10 pt-8">
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">9 Modes</p>
              <p className="text-xs text-slate-400 mt-1">Text, Image, Sequence & Story</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">5s – 60m</p>
              <p className="text-xs text-slate-400 mt-1">Multi-Scene Storyboard Merge</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">480p – 4K</p>
              <p className="text-xs text-slate-400 mt-1">8 Cinema Aspect Ratios</p>
            </div>
            <div>
              <p className="font-mono text-2xl font-semibold text-white tabular-nums">
                {formatCurrency(0, currency, bdtRate)} Free Tier
              </p>
              <p className="text-xs text-slate-400 mt-1">
                {settings?.freeDailyJobLimit || 5} Daily Jobs · Open Models
              </p>
            </div>
          </div>
        </div>
      </section>

      {/* Capabilities Asymmetric Bento Grid */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-medium text-sky-400 mb-2">01. Studio Architecture</p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white text-balance">
            Built for Complete Film Production, Not One-Off Clips
          </h2>
        </div>

        <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 flex flex-col justify-between gap-6">
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sky-400">
                <Clapperboard className="h-5 w-5" />
                <span className="text-sm font-semibold text-white">
                  12-Parameter Cinema Prompt Architecture
                </span>
              </div>
              <p className="text-sm sm:text-base text-slate-300 leading-relaxed max-w-2xl">
                Control main action, negative exclusions, camera rig movement, lens angle, motion intensity, lighting setup, visual grade, character consistency, product fidelity, background set, and foley sound instructions — or convert a rough idea automatically with Gemini Prompt Enhancer.
              </p>
            </div>
            <div className="flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => navigate('/prompt-enhancer')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111626] px-4 py-2 text-sm font-medium text-white hover:border-sky-400/50 transition-colors"
              >
                <Wand2 className="h-4 w-4 text-sky-400" />
                <span>Open Prompt Enhancer</span>
              </button>
              <button
                type="button"
                onClick={() => navigate('/studio')}
                className="inline-flex items-center gap-2 rounded-lg border border-white/15 px-4 py-2 text-sm font-medium text-slate-200 hover:bg-white/5 transition-colors"
              >
                <span>Launch Video Studio</span>
              </button>
            </div>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-violet-400">
                <Layers className="h-5 w-5" />
                <span className="text-sm font-semibold text-white">Multi-Image & First-to-Last</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Upload up to 6 reference images (JPG, PNG, WEBP) to lock character identity, product packaging, or interpolate between starting and ending keyframes.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/multi-image')}
              className="inline-flex items-center gap-2 text-sm font-medium text-sky-400 hover:text-sky-300"
            >
              <span>Open Multi-Image Studio</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 flex flex-col justify-between gap-5">
            <div className="space-y-3">
              <div className="flex items-center gap-3 text-sky-400">
                <Film className="h-5 w-5" />
                <span className="text-sm font-semibold text-white">Honest Long-Form Pipeline</span>
              </div>
              <p className="text-sm text-slate-300 leading-relaxed">
                Generate 30-second to 60-minute projects through automated storyboard decomposition, sequential clip synthesis, and server-side FFmpeg concatenation.
              </p>
            </div>
            <button
              type="button"
              onClick={() => navigate('/long-video')}
              className="inline-flex items-center gap-2 text-sm font-medium text-sky-400 hover:text-sky-300"
            >
              <span>Open Long Video Creator</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="lg:col-span-2 rounded-2xl border border-white/10 bg-[#0B0E17] overflow-hidden grid grid-cols-1 md:grid-cols-2">
            <div className="p-6 sm:p-8 flex flex-col justify-between gap-4">
              <div className="space-y-3">
                <div className="flex items-center gap-3 text-sky-400">
                  <Sliders className="h-5 w-5" />
                  <span className="text-sm font-semibold text-white">
                    Integrated FFmpeg Timeline Editor
                  </span>
                </div>
                <p className="text-sm text-slate-300 leading-relaxed">
                  Trim clip in/out points, reorder scenes, attach MP3/WAV voiceovers and music, burn in SRT subtitles or title overlays, and export clean H.264 MP4 files.
                </p>
              </div>
              <button
                type="button"
                onClick={() => navigate('/editor')}
                className="inline-flex items-center gap-2 rounded-lg bg-[#111626] border border-white/15 px-4 py-2 text-sm font-medium text-white hover:border-sky-400/50 w-fit"
              >
                <span>Open Video Editor</span>
                <ArrowRight className="h-4 w-4" />
              </button>
            </div>
            <div className="min-h-[200px]">
              <ImageWithFallback
                src={STUDIO_SUITE_IMAGE}
                alt="PIXORA AI Color Grading and Timeline Suite"
                className="h-full w-full object-cover"
              />
            </div>
          </div>
        </div>
      </section>

      {/* AI Model Hub Showcase (Live Availability) */}
      <section className="border-y border-white/10 bg-[#080A11]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="flex flex-col gap-4 sm:flex-row sm:items-end sm:justify-between mb-10">
            <div>
              <p className="text-xs font-medium text-sky-400 mb-2">02. Real Provider Status</p>
              <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
                {t.modelsTitle}
              </h2>
            </div>
            <button
              type="button"
              onClick={() => navigate('/models')}
              className="inline-flex items-center gap-2 text-sm font-medium text-sky-400 hover:text-sky-300 whitespace-nowrap"
            >
              <span>Inspect Full Model Library</span>
              <ArrowRight className="h-4 w-4" />
            </button>
          </div>

          <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
            {models.slice(0, 6).map((model) => (
              <div
                key={model.id}
                className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 flex flex-col justify-between gap-4"
              >
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-mono text-slate-400 uppercase">{model.tier}</span>
                    <span
                      className={`font-medium ${
                        model.available ? 'text-emerald-400' : 'text-amber-400'
                      }`}
                    >
                      {model.available ? 'Configured & Ready' : 'Requires Configuration'}
                    </span>
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">
                    {model.name}
                  </h3>
                  <p className="text-xs text-slate-400 leading-relaxed">{model.description}</p>
                </div>

                <div className="border-t border-white/10 pt-3 flex items-center justify-between text-xs text-slate-400 font-mono tabular-nums">
                  <span>Max {model.maxClipSeconds}s/clip</span>
                  <span>{model.supportedResolutions.join(' · ')}</span>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Curated Frame Blueprints Gallery */}
      <section className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="max-w-2xl mb-10">
          <p className="text-xs font-medium text-sky-400 mb-2">03. Prompt Blueprints</p>
          <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
            {t.galleryTitle}
          </h2>
          <p className="text-sm text-slate-400 mt-2">
            Reference style frames and tested cinema prompts ready to load into your workspace.
          </p>
        </div>

        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
          {BLUEPRINT_GALLERY.map((item) => (
            <div
              key={item.title}
              className="group overflow-hidden rounded-2xl border border-white/10 bg-[#0B0E17] flex flex-col"
            >
              <div className="aspect-video overflow-hidden bg-[#06070B]">
                <ImageWithFallback
                  src={item.image}
                  alt={item.title}
                  className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-[1.03]"
                />
              </div>
              <div className="p-5 flex-1 flex flex-col justify-between gap-4">
                <div className="space-y-2">
                  <div className="flex items-center gap-2 text-xs text-slate-400">
                    <span>{item.category}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono tabular-nums">{item.duration}</span>
                    <span aria-hidden="true">·</span>
                    <span className="font-mono">{item.aspect}</span>
                  </div>
                  <h3 className="font-display text-lg font-semibold text-white">{item.title}</h3>
                  <p className="text-xs text-slate-400 leading-relaxed line-clamp-2">{item.prompt}</p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setStudioDraft({ prompt: item.prompt, mode: item.mode });
                    navigate('/studio');
                  }}
                  className="inline-flex items-center gap-2 text-sm font-medium text-sky-400 hover:text-sky-300 w-fit"
                >
                  <span>Load Blueprint in Studio</span>
                  <ArrowRight className="h-4 w-4" />
                </button>
              </div>
            </div>
          ))}
        </div>
      </section>

      {/* How It Works */}
      <section className="border-y border-white/10 bg-[#080A11]">
        <div className="mx-auto max-w-7xl px-4 py-16 sm:px-6 lg:px-8">
          <div className="max-w-2xl mb-10">
            <p className="text-xs font-medium text-sky-400 mb-2">04. Production Workflow</p>
            <h2 className="font-display text-2xl sm:text-4xl font-bold tracking-tight text-white">
              {t.howItWorksTitle}
            </h2>
          </div>

          <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-4">
            {[
              {
                num: '01.',
                icon: ImagePlus,
                title: 'Upload & Brief',
                body: 'Write a brief or drop JPG, PNG, or WEBP reference frames for character and product consistency.',
              },
              {
                num: '02.',
                icon: Wand2,
                title: 'Enhance & Plan',
                body: 'Gemini expands your brief into 12 cinematic parameters and splits long durations into a storyboard.',
              },
              {
                num: '03.',
                icon: Cpu,
                title: 'Synthesize Clips',
                body: 'Route generation to Google Veo / Omni Flash, open-source HF models, or your own GPU server.',
              },
              {
                num: '04.',
                icon: ShieldCheck,
                title: 'FFmpeg Cut & Export',
                body: 'Trim, arrange scenes, sync voiceover & subtitles, and export a single H.264 MP4.',
              },
            ].map((step) => {
              const Icon = step.icon;
              return (
                <div key={step.num} className="rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-3">
                  <div className="flex items-center justify-between text-sky-400">
                    <span className="font-mono text-sm font-semibold">{step.num}</span>
                    <Icon className="h-4 w-4" />
                  </div>
                  <h3 className="font-display text-base font-semibold text-white">{step.title}</h3>
                  <p className="text-sm text-slate-400 leading-relaxed">{step.body}</p>
                </div>
              );
            })}
          </div>
        </div>
      </section>

      {/* FAQ */}
      <section className="mx-auto max-w-4xl px-4 py-16 sm:px-6 lg:px-8">
        <div className="mb-10">
          <p className="text-xs font-medium text-sky-400 mb-2">05. Clarity & Infrastructure</p>
          <h2 className="font-display text-2xl sm:text-3xl font-bold tracking-tight text-white">
            {t.faqTitle}
          </h2>
          {language === 'bn' && (
            <p className="text-sm text-slate-400 mt-2">
              বাংলাদেশ এবং আন্তর্জাতিক ব্যবহারকারীদের জন্য USD ও BDT সাপোর্টসহ সম্পূর্ণ স্টুডিও প্ল্যাটফর্ম।
            </p>
          )}
        </div>

        <div className="divide-y divide-white/10 border-y border-white/10">
          {FAQS.map((item, idx) => {
            const isOpen = openFaq === idx;
            return (
              <div key={item.q} className="py-4">
                <button
                  type="button"
                  onClick={() => setOpenFaq(isOpen ? null : idx)}
                  className="flex w-full items-center justify-between gap-4 text-left text-base font-medium text-white py-1"
                >
                  <span>{item.q}</span>
                  <ChevronDown
                    className={`h-4 w-4 shrink-0 text-slate-400 transition-transform ${
                      isOpen ? 'rotate-180 text-sky-400' : ''
                    }`}
                  />
                </button>
                {isOpen && (
                  <p className="mt-3 text-sm text-slate-300 leading-relaxed pr-8">{item.a}</p>
                )}
              </div>
            );
          })}
        </div>
      </section>
    </div>
  );
}
