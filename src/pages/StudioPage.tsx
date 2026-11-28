import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  Clapperboard,
  Film,
  Loader2,
  Sliders,
  Trash2,
  Upload,
  Wand2,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { formatDuration } from '../i18n.ts';
import type {
  AdvancedPromptSpec,
  AspectRatio,
  GenerationJob,
  GenerationMode,
  Project,
  StoryboardScene,
  UploadedMedia,
  VideoResolution,
} from '../types/index.ts';

const ALL_MODES: Array<{ id: GenerationMode; label: string }> = [
  { id: 'text-to-video', label: 'Text to Video' },
  { id: 'image-to-video', label: 'Image to Video' },
  { id: 'multi-image-to-video', label: 'Multiple Images to Video' },
  { id: 'image-sequence', label: 'Image Sequence to Video' },
  { id: 'first-last-frame', label: 'First Frame to Last Frame' },
  { id: 'product-ad', label: 'Product Advertisement' },
  { id: 'fashion-commercial', label: 'Fashion Commercial' },
  { id: 'cinematic', label: 'Cinematic Video' },
  { id: 'ai-story', label: 'AI Story Video' },
];

const DURATION_PRESETS = [
  { label: '5s', seconds: 5 },
  { label: '10s', seconds: 10 },
  { label: '15s', seconds: 15 },
  { label: '30s', seconds: 30 },
  { label: '1m', seconds: 60 },
  { label: '2m', seconds: 120 },
  { label: '5m', seconds: 300 },
  { label: '10m', seconds: 600 },
  { label: '15m', seconds: 900 },
  { label: '30m', seconds: 1800 },
  { label: '60m', seconds: 3600 },
];

const DEFAULT_PROMPT_SPEC: AdvancedPromptSpec = {
  mainPrompt: '',
  negativePrompt: 'blurry, low-res, distorted anatomy, flickering text, watermark',
  cameraMovement: 'Slow cinematic dolly-in',
  cameraAngle: 'Eye-level 35mm anamorphic',
  motionIntensity: 'moderate',
  lighting: 'Soft directional key light with cool cobalt rim',
  visualStyle: 'Photorealistic cinema film grade',
  sceneDescription: '',
  characterConsistency: '',
  productConsistency: '',
  background: '',
  soundInstructions: 'Subtle atmospheric synth pad and natural room foley',
};

export function StudioPage({
  initialMode,
  pageTitle,
  breadcrumb,
  isLongVideoFocus = false,
}: {
  initialMode: GenerationMode;
  pageTitle: string;
  breadcrumb: string;
  isLongVideoFocus?: boolean;
}) {
  const {
    user,
    navigate,
    models,
    apiFetch,
    language,
    studioDraft,
    setStudioDraft,
    settings,
    t,
  } = useApp();

  const [mode, setMode] = useState<GenerationMode>(studioDraft?.mode || initialMode);
  const [selectedModelId, setSelectedModelId] = useState<string>('');
  const [resolution, setResolution] = useState<VideoResolution>('720p');
  const [aspectRatio, setAspectRatio] = useState<AspectRatio>('16:9');
  const [customWidth, setCustomWidth] = useState<number>(1280);
  const [customHeight, setCustomHeight] = useState<number>(720);
  const [durationSeconds, setDurationSeconds] = useState<number>(isLongVideoFocus ? 60 : 5);
  const [customDurationInput, setCustomDurationInput] = useState<string>('');
  const [spec, setSpec] = useState<AdvancedPromptSpec>(() => ({
    ...DEFAULT_PROMPT_SPEC,
    mainPrompt: studioDraft?.prompt || '',
  }));
  const [showAdvanced, setShowAdvanced] = useState(true);

  const [projects, setProjects] = useState<Project[]>([]);
  const [projectId, setProjectId] = useState<string>('');
  const [uploadedMedia, setUploadedMedia] = useState<UploadedMedia[]>([]);
  const [selectedMediaIds, setSelectedMediaIds] = useState<string[]>([]);
  const [dragActive, setDragActive] = useState(false);

  const [enhancing, setEnhancing] = useState(false);
  const [planningStoryboard, setPlanningStoryboard] = useState(false);
  const [generating, setGenerating] = useState(false);
  const [compilingSequence, setCompilingSequence] = useState(false);
  const [plannedScenes, setPlannedScenes] = useState<StoryboardScene[]>([]);
  const [activeJob, setActiveJob] = useState<GenerationJob | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusNotice, setStatusNotice] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  const pollTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (pollTimerRef.current !== null) {
        window.clearTimeout(pollTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    setMode(studioDraft?.mode || initialMode);
    if (studioDraft?.prompt) {
      setSpec((prev) => ({ ...prev, mainPrompt: studioDraft.prompt || prev.mainPrompt }));
    }
  }, [initialMode, studioDraft]);

  // Select default compatible model (prefer Free FFmpeg Motion on image-based modes unless user explicitly chose another)
  const compatibleModels = useMemo(() => {
    return models.filter((m) => m.enabled && m.supportedModes.includes(mode));
  }, [models, mode]);

  const activeModel = useMemo(() => {
    const explicit = compatibleModels.find((m) => m.id === selectedModelId);
    if (explicit) return explicit;
    const isImageMode =
      mode === 'image-to-video' ||
      mode === 'multi-image-to-video' ||
      mode === 'image-sequence' ||
      mode === 'first-last-frame';
    if (isImageMode) {
      const freeImg = compatibleModels.find((m) => m.available && m.tier === 'free');
      if (freeImg) return freeImg;
    }
    return (
      compatibleModels.find((m) => m.available) ||
      compatibleModels[0] ||
      models[0]
    );
  }, [compatibleModels, selectedModelId, models, mode]);

  useEffect(() => {
    if (activeModel) {
      if (!activeModel.supportedResolutions.includes(resolution)) {
        setResolution(activeModel.supportedResolutions[0] || '720p');
      }
      if (!activeModel.supportedAspectRatios.includes(aspectRatio)) {
        setAspectRatio(activeModel.supportedAspectRatios[0] || '16:9');
      }
    }
  }, [activeModel, resolution, aspectRatio]);

  // Load user's uploaded media & projects
  useEffect(() => {
    if (!user) return;
    let cancelled = false;
    (async () => {
      try {
        const [mRes, pRes] = await Promise.all([
          apiFetch<{ media: UploadedMedia[] }>('/api/media'),
          apiFetch<{ projects: Project[] }>('/api/projects'),
        ]);
        if (!cancelled) {
          setUploadedMedia(mRes.media.filter((m) => m.kind === 'image'));
          setProjects(pRes.projects);
        }
      } catch {
        // ignore
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [user, apiFetch]);

  // Auto-upload draft image passed from Homepage if signed in
  useEffect(() => {
    if (!user || !studioDraft?.previewImageDataUrl || !studioDraft.previewImageName) return;
    const draftCopy = { ...studioDraft };
    setStudioDraft(null);
    (async () => {
      try {
        const res = await apiFetch<{ media: UploadedMedia }>('/api/media/upload', {
          method: 'POST',
          body: JSON.stringify({
            filename: draftCopy.previewImageName,
            mimeType: draftCopy.previewImageMime || 'image/png',
            dataBase64: draftCopy.previewImageDataUrl,
          }),
        });
        setUploadedMedia((prev) => [res.media, ...prev]);
        setSelectedMediaIds((prev) => [res.media.id, ...prev]);
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'Failed to upload draft image.');
      }
    })();
  }, [user, studioDraft, setStudioDraft, apiFetch]);

  const handleUploadFiles = async (files: FileList | null) => {
    if (!files || files.length === 0) return;
    if (!user) {
      setStatusError('Please sign in first to upload and store reference images.');
      return;
    }
    setStatusError(null);

    const allowed = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp'];
    for (const file of Array.from(files)) {
      if (!allowed.includes(file.type.toLowerCase())) {
        setStatusError(`Unsupported file "${file.name}". Allowed: JPG, JPEG, PNG, WEBP.`);
        continue;
      }
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      try {
        const res = await apiFetch<{ media: UploadedMedia }>('/api/media/upload', {
          method: 'POST',
          body: JSON.stringify({
            filename: file.name,
            mimeType: file.type,
            dataBase64,
          }),
        });
        setUploadedMedia((prev) => [res.media, ...prev]);
        setSelectedMediaIds((prev) => [...prev, res.media.id]);
      } catch (err) {
        setStatusError(err instanceof Error ? err.message : 'Upload failed.');
      }
    }
  };

  const handleEnhancePrompt = async () => {
    if (!spec.mainPrompt.trim()) {
      setStatusError('Enter an initial idea in Main Prompt before enhancing.');
      return;
    }
    setEnhancing(true);
    setStatusError(null);
    setStatusNotice(null);
    try {
      const res = await apiFetch<{ spec: AdvancedPromptSpec }>('/api/ai/enhance-prompt', {
        method: 'POST',
        body: JSON.stringify({
          rawPrompt: spec.mainPrompt,
          mode,
          language,
        }),
      });
      setSpec(res.spec);
      setStatusNotice('Prompt expanded into a 12-field production brief via Gemini.');
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Prompt enhancement failed.');
    } finally {
      setEnhancing(false);
    }
  };

  const handlePlanStoryboard = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!spec.mainPrompt.trim()) {
      setStatusError('Enter a main prompt first to plan a multi-scene storyboard.');
      return;
    }
    setPlanningStoryboard(true);
    setStatusError(null);
    setStatusNotice(null);
    try {
      const res = await apiFetch<{ scenes: StoryboardScene[] }>('/api/ai/plan-storyboard', {
        method: 'POST',
        body: JSON.stringify({
          promptSpec: spec,
          totalDurationSeconds: durationSeconds,
          maxClipSeconds: activeModel?.maxClipSeconds || 10,
        }),
      });
      setPlannedScenes(res.scenes);
      setStatusNotice(
        `Storyboard planned: ${res.scenes.length} sequential scenes totaling ${formatDuration(durationSeconds)}.`
      );
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Storyboard planning failed.');
    } finally {
      setPlanningStoryboard(false);
    }
  };

  const pollJobUntilDone = async (jobId: string) => {
    try {
      const res = await apiFetch<{ job: GenerationJob }>(`/api/jobs/${jobId}`);
      const job = res.job;
      setActiveJob(job);

      if (job.status === 'completed') {
        setGenerating(false);
        setStatusNotice('Video generation completed and saved to your Video History.');
        return;
      }
      if (job.status === 'failed') {
        setGenerating(false);
        setStatusError(job.errorMessage || 'Video generation failed.');
        return;
      }

      pollTimerRef.current = window.setTimeout(() => {
        void pollJobUntilDone(jobId);
      }, 1500);
    } catch (err) {
      setGenerating(false);
      setStatusError(err instanceof Error ? err.message : 'Lost connection while tracking job.');
    }
  };

  const handleGenerate = async () => {
    if (!user) {
      setStudioDraft({ prompt: spec.mainPrompt, mode });
      navigate('/login');
      return;
    }
    if (!activeModel) {
      setStatusError('No compatible AI model is enabled for this generation mode.');
      return;
    }
    if (activeModel.providerId === 'local-ffmpeg') {
      if (selectedMediaIds.length === 0) {
        setStatusError(
          'Upload and select at least 1 reference image (JPG, PNG, or WEBP) above to render with PIXORA FFmpeg Motion Engine.'
        );
        return;
      }
    } else if (!spec.mainPrompt.trim()) {
      setStatusError('Main prompt is required before generating.');
      return;
    }

    if (pollTimerRef.current !== null) {
      window.clearTimeout(pollTimerRef.current);
      pollTimerRef.current = null;
    }

    setGenerating(true);
    setStatusError(null);
    setStatusNotice(null);
    setActiveJob(null);

    try {
      const res = await apiFetch<{ job: GenerationJob }>('/api/jobs/generate', {
        method: 'POST',
        body: JSON.stringify({
          projectId: projectId || null,
          mode,
          modelId: activeModel.id,
          durationSeconds,
          resolution,
          aspectRatio,
          customWidth: aspectRatio === 'custom' ? customWidth : null,
          customHeight: aspectRatio === 'custom' ? customHeight : null,
          promptSpec: spec,
          referenceMediaIds: selectedMediaIds,
        }),
      });
      setActiveJob(res.job);
      if (res.job.status === 'completed') {
        setGenerating(false);
        setStatusNotice('Video generation completed and saved to your Video History.');
      } else if (res.job.status === 'failed') {
        setGenerating(false);
        setStatusError(res.job.errorMessage || 'Video generation failed.');
      } else {
        pollTimerRef.current = window.setTimeout(() => {
          void pollJobUntilDone(res.job.id);
        }, 1200);
      }
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Video generation failed.');
      setGenerating(false);
    }
  };

  const handleCompileImageSequence = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (selectedMediaIds.length === 0) {
      setStatusError('Select at least one uploaded image to compile an FFmpeg sequence MP4.');
      return;
    }
    setCompilingSequence(true);
    setStatusError(null);
    setStatusNotice(null);
    try {
      const res = await apiFetch<{ video: { url: string; title: string } }>(
        '/api/editor/image-sequence',
        {
          method: 'POST',
          body: JSON.stringify({
            title: spec.mainPrompt.slice(0, 60) || 'Image Sequence Render',
            mediaIds: selectedMediaIds,
            secondsPerImage: 3,
            resolution: resolution === '480p' ? '480p' : resolution === '1080p' ? '1080p' : '720p',
          }),
        }
      );
      setStatusNotice(`FFmpeg Image Sequence compiled (${res.video.title}).`);
      setActiveJob({
        id: 'ffmpeg-seq',
        userId: user.id,
        projectId: projectId || null,
        mode: 'image-sequence',
        modelId: 'ffmpeg-sequence',
        providerId: 'local-ffmpeg',
        status: 'completed',
        durationSeconds: selectedMediaIds.length * 3,
        resolution,
        aspectRatio,
        promptSpec: spec,
        referenceMediaIds: selectedMediaIds,
        isLongVideo: false,
        sceneCount: selectedMediaIds.length,
        outputVideoUrl: res.video.url,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'FFmpeg sequence export failed.');
    } finally {
      setCompilingSequence(false);
    }
  };

  const toggleMediaSelection = (id: string) => {
    setSelectedMediaIds((prev) =>
      prev.includes(id) ? prev.filter((item) => item !== id) : [...prev, id]
    );
  };

  const handleDeleteMedia = async (id: string) => {
    try {
      await apiFetch(`/api/media/${id}`, { method: 'DELETE' });
      setUploadedMedia((prev) => prev.filter((m) => m.id !== id));
      setSelectedMediaIds((prev) => prev.filter((item) => item !== id));
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'Failed to delete media.');
    }
  };

  const isMultiScene = activeModel ? durationSeconds > activeModel.maxClipSeconds : durationSeconds > 15;

  return (
    <WorkspaceLayout
      title={pageTitle}
      breadcrumb={breadcrumb}
      actions={
        <button
          type="button"
          onClick={() => navigate('/history')}
          className="rounded-lg border border-white/10 bg-[#111626] px-3.5 py-2 text-xs font-medium text-slate-200 hover:border-white/20 whitespace-nowrap"
        >
          View Video History
        </button>
      }
    >
      <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
        {/* Left Control Column */}
        <div className="xl:col-span-7 space-y-6">
          {/* Generation Mode Selector */}
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3">
            <div className="flex items-center justify-between">
              <h2 className="text-sm font-semibold text-white">Generation Mode</h2>
              {projects.length > 0 && (
                <select
                  value={projectId}
                  onChange={(e) => setProjectId(e.target.value)}
                  className="rounded-lg border border-white/10 bg-[#06070B] px-3 py-1.5 text-xs text-slate-200 focus:border-sky-400 focus:outline-none"
                >
                  <option value="">No Project (Standalone)</option>
                  {projects.map((p) => (
                    <option key={p.id} value={p.id}>
                      Project: {p.title}
                    </option>
                  ))}
                </select>
              )}
            </div>
            <div className="flex flex-wrap gap-1.5">
              {ALL_MODES.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setMode(m.id)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-medium transition-colors whitespace-nowrap ${
                    mode === m.id
                      ? 'bg-gradient-to-r from-violet-600 to-blue-600 text-white'
                      : 'bg-[#111626] text-slate-300 hover:text-white border border-white/10'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          {/* Reference Image Drag & Drop Upload */}
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
            <div className="flex items-center justify-between">
              <div>
                <h2 className="text-sm font-semibold text-white">
                  Reference Frames & Storyboard Images
                </h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  Supports JPG, JPEG, PNG, WEBP · Selected: {selectedMediaIds.length}
                </p>
              </div>
              {mode === 'image-sequence' && selectedMediaIds.length > 0 && (
                <button
                  type="button"
                  disabled={compilingSequence}
                  onClick={() => void handleCompileImageSequence()}
                  className="inline-flex items-center gap-2 rounded-lg border border-sky-500/40 bg-sky-500/10 px-3 py-1.5 text-xs font-medium text-sky-300 hover:bg-sky-500/20 disabled:opacity-50"
                >
                  {compilingSequence ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Film className="h-3.5 w-3.5" />}
                  <span>FFmpeg Sequence MP4</span>
                </button>
              )}
            </div>

            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragActive(true);
              }}
              onDragLeave={() => setDragActive(false)}
              onDrop={(e) => {
                e.preventDefault();
                setDragActive(false);
                void handleUploadFiles(e.dataTransfer.files);
              }}
              onClick={() => fileInputRef.current?.click()}
              role="button"
              tabIndex={0}
              onKeyDown={(e) => {
                if (e.key === 'Enter' || e.key === ' ') fileInputRef.current?.click();
              }}
              className={`rounded-xl border border-dashed p-5 text-center cursor-pointer transition-colors ${
                dragActive
                  ? 'border-sky-400 bg-sky-500/10'
                  : 'border-white/15 bg-[#06070B] hover:border-white/30'
              }`}
            >
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept="image/jpeg,image/jpg,image/png,image/webp"
                className="hidden"
                onChange={(e) => void handleUploadFiles(e.target.files)}
              />
              <Upload className="h-5 w-5 text-sky-400 mx-auto mb-2" />
              <p className="text-sm text-slate-200 font-medium">
                Drop reference images here or click to upload
              </p>
              <p className="text-xs text-slate-500 mt-1">
                {mode === 'first-last-frame'
                  ? 'Select 2 images: first frame and last frame for interpolation.'
                  : 'Select up to 6 reference images for character, product, or scene continuity.'}
              </p>
            </div>

            {uploadedMedia.length > 0 && (
              <div className="grid grid-cols-3 sm:grid-cols-4 md:grid-cols-5 gap-3">
                {uploadedMedia.map((media) => {
                  const selected = selectedMediaIds.includes(media.id);
                  const orderIndex = selectedMediaIds.indexOf(media.id);
                  return (
                    <div
                      key={media.id}
                      className={`group relative rounded-lg overflow-hidden border ${
                        selected ? 'border-sky-400 ring-1 ring-sky-400' : 'border-white/10'
                      }`}
                    >
                      <button
                        type="button"
                        onClick={() => toggleMediaSelection(media.id)}
                        className="block w-full aspect-video bg-[#06070B]"
                      >
                        <img
                          src={media.url}
                          alt={media.originalName}
                          className="h-full w-full object-cover"
                        />
                      </button>
                      {selected && (
                        <span className="absolute top-1 left-1 rounded bg-sky-500 px-1.5 py-0.5 font-mono text-[10px] font-semibold text-white">
                          #{orderIndex + 1}
                        </span>
                      )}
                      <button
                        type="button"
                        aria-label={`Remove ${media.originalName}`}
                        onClick={() => void handleDeleteMedia(media.id)}
                        className="absolute top-1 right-1 rounded bg-black/70 p-1 text-slate-300 opacity-0 group-hover:opacity-100 hover:text-rose-400 transition-opacity"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 12-Part Advanced Prompt System */}
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">Cinema Prompt Architecture</h2>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAdvanced((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-white/10 px-3 py-1.5 text-xs text-slate-300 hover:text-white"
                >
                  <Sliders className="h-3.5 w-3.5" />
                  <span>{showAdvanced ? 'Hide 12 Fields' : 'Show 12 Fields'}</span>
                </button>
                <button
                  type="button"
                  disabled={enhancing}
                  onClick={() => void handleEnhancePrompt()}
                  className="inline-flex items-center gap-1.5 rounded-lg bg-violet-600/20 border border-violet-500/40 px-3 py-1.5 text-xs font-medium text-violet-200 hover:bg-violet-600/30 disabled:opacity-50"
                >
                  {enhancing ? (
                    <Loader2 className="h-3.5 w-3.5 animate-spin" />
                  ) : (
                    <Wand2 className="h-3.5 w-3.5" />
                  )}
                  <span>{t.enhancePrompt}</span>
                </button>
              </div>
            </div>

            <div>
              <label className="block text-xs font-medium text-slate-300 mb-1.5">
                Main Prompt
              </label>
              <textarea
                rows={4}
                value={spec.mainPrompt}
                onChange={(e) => setSpec({ ...spec, mainPrompt: e.target.value })}
                placeholder="Describe the subject, action, environment, camera rig, and cinematic mood..."
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
              />
            </div>

            {showAdvanced && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-white/10">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Negative Prompt</label>
                  <input
                    type="text"
                    value={spec.negativePrompt}
                    onChange={(e) => setSpec({ ...spec, negativePrompt: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Camera Movement</label>
                  <input
                    type="text"
                    value={spec.cameraMovement}
                    onChange={(e) => setSpec({ ...spec, cameraMovement: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Camera Angle</label>
                  <input
                    type="text"
                    value={spec.cameraAngle}
                    onChange={(e) => setSpec({ ...spec, cameraAngle: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Motion Intensity</label>
                  <select
                    value={spec.motionIntensity}
                    onChange={(e) =>
                      setSpec({
                        ...spec,
                        motionIntensity: e.target.value as AdvancedPromptSpec['motionIntensity'],
                      })
                    }
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  >
                    <option value="subtle">Subtle</option>
                    <option value="moderate">Moderate</option>
                    <option value="dynamic">Dynamic</option>
                    <option value="intense">Intense</option>
                  </select>
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Lighting</label>
                  <input
                    type="text"
                    value={spec.lighting}
                    onChange={(e) => setSpec({ ...spec, lighting: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Visual Style</label>
                  <input
                    type="text"
                    value={spec.visualStyle}
                    onChange={(e) => setSpec({ ...spec, visualStyle: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div className="sm:col-span-2">
                  <label className="block text-xs text-slate-400 mb-1">Scene Description</label>
                  <input
                    type="text"
                    value={spec.sceneDescription}
                    onChange={(e) => setSpec({ ...spec, sceneDescription: e.target.value })}
                    placeholder="Beat-by-beat physical motion and choreography"
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Character Consistency</label>
                  <input
                    type="text"
                    value={spec.characterConsistency}
                    onChange={(e) => setSpec({ ...spec, characterConsistency: e.target.value })}
                    placeholder="Wardrobe, hair, facial identity notes"
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Product Consistency</label>
                  <input
                    type="text"
                    value={spec.productConsistency}
                    onChange={(e) => setSpec({ ...spec, productConsistency: e.target.value })}
                    placeholder="Logo geometry, finish, packaging details"
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Background</label>
                  <input
                    type="text"
                    value={spec.background}
                    onChange={(e) => setSpec({ ...spec, background: e.target.value })}
                    placeholder="Set architecture, sky, depth layers"
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Sound Instructions</label>
                  <input
                    type="text"
                    value={spec.soundInstructions}
                    onChange={(e) => setSpec({ ...spec, soundInstructions: e.target.value })}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white focus:border-sky-400 focus:outline-none"
                  />
                </div>
              </div>
            )}
          </div>
        </div>

        {/* Right Configuration & Output Column */}
        <div className="xl:col-span-5 space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-5">
            {/* Model Selection */}
            <div>
              <div className="flex items-center justify-between mb-2">
                <label className="text-sm font-semibold text-white">AI Video Model</label>
                <button
                  type="button"
                  onClick={() => navigate('/models')}
                  className="text-xs text-sky-400 hover:text-sky-300"
                >
                  Model Hub
                </button>
              </div>
              <select
                value={activeModel?.id || ''}
                onChange={(e) => setSelectedModelId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
              >
                {compatibleModels.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.name} ({m.tier.toUpperCase()}) — {m.available ? 'Ready' : 'Needs Config'}
                  </option>
                ))}
              </select>
              {activeModel && (
                <div className="mt-2 rounded-lg border border-white/10 bg-[#06070B] p-3 text-xs space-y-1">
                  <p className={activeModel.available ? 'text-emerald-400' : 'text-amber-400'}>
                    {activeModel.availabilityReason}
                  </p>
                  <p className="text-slate-400">{activeModel.usageLimitNote}</p>
                </div>
              )}
            </div>

            {/* Duration & Long-Video Pipeline */}
            <div className="space-y-2.5">
              <div className="flex items-center justify-between">
                <label className="text-sm font-semibold text-white">Target Duration</label>
                <span className="font-mono text-xs text-sky-400 tabular-nums">
                  {formatDuration(durationSeconds)}
                </span>
              </div>

              <div className="grid grid-cols-4 sm:grid-cols-6 gap-1.5">
                {DURATION_PRESETS.map((preset) => (
                  <button
                    key={preset.seconds}
                    type="button"
                    onClick={() => {
                      setDurationSeconds(preset.seconds);
                      setCustomDurationInput('');
                    }}
                    className={`rounded-md py-1.5 text-xs font-mono tabular-nums transition-colors ${
                      durationSeconds === preset.seconds && !customDurationInput
                        ? 'bg-violet-600 text-white'
                        : 'bg-[#06070B] border border-white/10 text-slate-300 hover:border-white/25'
                    }`}
                  >
                    {preset.label}
                  </button>
                ))}
              </div>

              <div className="flex items-center gap-2 pt-1">
                <input
                  type="number"
                  min={5}
                  max={3600}
                  value={customDurationInput}
                  onChange={(e) => {
                    setCustomDurationInput(e.target.value);
                    const n = Number(e.target.value);
                    if (n >= 5 && n <= 3600) setDurationSeconds(Math.round(n));
                  }}
                  placeholder="Custom seconds (5–3600)"
                  className="flex-1 rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs font-mono text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
                />
              </div>

              {isMultiScene && (
                <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-slate-300 space-y-2">
                  <p>
                    Duration exceeds single-clip limit ({activeModel?.maxClipSeconds || 15}s). PIXORA AI decomposes this into sequential storyboard scenes and merges clips via FFmpeg.
                  </p>
                  <button
                    type="button"
                    disabled={planningStoryboard}
                    onClick={() => void handlePlanStoryboard()}
                    className="inline-flex items-center gap-1.5 rounded-md bg-sky-500/20 border border-sky-400/40 px-3 py-1.5 text-xs font-medium text-sky-200 hover:bg-sky-500/30"
                  >
                    {planningStoryboard ? (
                      <Loader2 className="h-3.5 w-3.5 animate-spin" />
                    ) : (
                      <Film className="h-3.5 w-3.5" />
                    )}
                    <span>{t.planStoryboard}</span>
                  </button>
                </div>
              )}

              {user?.plan === 'free' &&
                user.role !== 'admin' &&
                durationSeconds > (settings?.freeMaxDurationSeconds || 15) && (
                  <p className="text-xs text-amber-400">
                    Free Mode is capped at {settings?.freeMaxDurationSeconds || 15}s per job. Upgrade or switch to Creator/Studio for multi-minute renders.
                  </p>
                )}
            </div>

            {/* Resolution & Aspect Ratio (Only supported options shown!) */}
            <div className="grid grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Resolution
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(activeModel?.supportedResolutions || ['480p', '720p', '1080p']).map((res) => (
                    <button
                      key={res}
                      type="button"
                      onClick={() => setResolution(res)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-mono transition-colors ${
                        resolution === res
                          ? 'bg-sky-600 text-white'
                          : 'bg-[#06070B] border border-white/10 text-slate-300'
                      }`}
                    >
                      {res}
                    </button>
                  ))}
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-300 mb-1.5">
                  Aspect Ratio
                </label>
                <div className="flex flex-wrap gap-1.5">
                  {(activeModel?.supportedAspectRatios || ['16:9', '9:16']).map((ar) => (
                    <button
                      key={ar}
                      type="button"
                      onClick={() => setAspectRatio(ar)}
                      className={`rounded-md px-2.5 py-1.5 text-xs font-mono transition-colors ${
                        aspectRatio === ar
                          ? 'bg-sky-600 text-white'
                          : 'bg-[#06070B] border border-white/10 text-slate-300'
                      }`}
                    >
                      {ar}
                    </button>
                  ))}
                </div>
              </div>
            </div>

            {aspectRatio === 'custom' && (
              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Custom Width (px)</label>
                  <input
                    type="number"
                    min={256}
                    max={3840}
                    value={customWidth}
                    onChange={(e) => setCustomWidth(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-1.5 text-xs font-mono text-white"
                  />
                </div>
                <div>
                  <label className="block text-xs text-slate-400 mb-1">Custom Height (px)</label>
                  <input
                    type="number"
                    min={256}
                    max={2160}
                    value={customHeight}
                    onChange={(e) => setCustomHeight(Number(e.target.value))}
                    className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-1.5 text-xs font-mono text-white"
                  />
                </div>
              </div>
            )}

            {/* Primary Generate CTA */}
            <button
              type="button"
              disabled={generating}
              onClick={() => void handleGenerate()}
              className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-3 text-sm font-semibold text-white transition-transform duration-150 hover:brightness-110 active:scale-[0.99] disabled:opacity-60"
            >
              {generating ? (
                <>
                  <Loader2 className="h-4 w-4 animate-spin" />
                  <span>
                    {activeJob?.status === 'planning'
                      ? 'Planning storyboard scenes...'
                      : activeJob?.status === 'merging'
                      ? 'Merging scenes via FFmpeg...'
                      : `Rendering via ${activeModel?.name}...`}
                  </span>
                </>
              ) : (
                <>
                  <Clapperboard className="h-4 w-4" />
                  <span>{user ? t.generateVideo : 'Sign In to Generate Video'}</span>
                </>
              )}
            </button>

            {statusError && (
              <div className="flex items-start gap-2.5 rounded-lg border border-rose-500/40 bg-rose-500/10 p-3 text-xs text-rose-200">
                <AlertCircle className="h-4 w-4 text-rose-400 shrink-0 mt-0.5" />
                <div className="space-y-2 min-w-0">
                  <p className="font-medium text-rose-300">Provider / Pipeline Error</p>
                  <p className="leading-relaxed break-words">{statusError}</p>
                  {(statusError.includes('Free Tier') ||
                    statusError.includes('billing-enabled') ||
                    statusError.includes('429')) && (
                    <div className="flex flex-wrap gap-2 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setMode('image-to-video');
                          setSelectedModelId('ffmpeg-motion-renderer');
                          setStatusError(null);
                          setStatusNotice(
                            'Switched to Image-to-Video with PIXORA FFmpeg Motion Engine (Free). Upload 1+ image(s) on the left and click Generate.'
                          );
                        }}
                        className="rounded-md bg-sky-600 px-2.5 py-1 text-xs font-medium text-white hover:bg-sky-500"
                      >
                        Use Free FFmpeg Image-to-Video
                      </button>
                      <button
                        type="button"
                        onClick={() => navigate('/models')}
                        className="rounded-md border border-white/20 px-2.5 py-1 text-xs font-medium text-slate-200 hover:bg-white/10"
                      >
                        Open Model Hub
                      </button>
                    </div>
                  )}
                </div>
              </div>
            )}

            {statusNotice && (
              <div className="flex items-start gap-2.5 rounded-lg border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200">
                <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
                <p>{statusNotice}</p>
              </div>
            )}
          </div>

          {/* Storyboard Preview */}
          {(plannedScenes.length > 0 || (activeJob?.scenes && activeJob.scenes.length > 0)) && (
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3">
              <h3 className="text-sm font-semibold text-white">
                Multi-Scene Storyboard ({(activeJob?.scenes || plannedScenes).length} Scenes)
              </h3>
              <div className="space-y-2.5 max-h-80 overflow-y-auto pr-1">
                {(activeJob?.scenes || plannedScenes).map((sc) => (
                  <div
                    key={sc.id || sc.sceneIndex}
                    className="rounded-lg border border-white/10 bg-[#06070B] p-3 space-y-1 text-xs"
                  >
                    <div className="flex items-center justify-between text-slate-400">
                      <span className="font-semibold text-white">
                        Scene {sc.sceneIndex}: {sc.title}
                      </span>
                      <span className="font-mono tabular-nums">
                        {sc.durationSeconds}s · {sc.status}
                      </span>
                    </div>
                    <p className="text-slate-300 leading-relaxed">{sc.prompt}</p>
                    <p className="text-slate-500">
                      {sc.cameraDirection} · {sc.lightingNote}
                    </p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {/* Output Video Player (Only shown when real video URL exists) */}
          {activeJob?.outputVideoUrl && (
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-sm font-semibold text-white">Generated Output</h3>
                <a
                  href={activeJob.outputVideoUrl}
                  download
                  className="text-xs font-medium text-sky-400 hover:text-sky-300"
                >
                  Download MP4
                </a>
              </div>
              <video
                src={activeJob.outputVideoUrl}
                controls
                className="w-full rounded-lg border border-white/10 bg-black"
              />
              <button
                type="button"
                onClick={() => navigate('/editor')}
                className="w-full rounded-lg border border-white/15 py-2 text-xs font-medium text-slate-200 hover:bg-white/5"
              >
                Open in FFmpeg Video Editor
              </button>
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}
