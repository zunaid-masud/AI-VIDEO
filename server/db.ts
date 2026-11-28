import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { DatabaseSync } from 'node:sqlite';
import type {
  AIModelConfig,
  AIProviderConfig,
  AdvancedPromptSpec,
  ErrorLog,
  GeneratedVideo,
  GenerationJob,
  Project,
  SavedPrompt,
  StoryboardScene,
  SystemSettings,
  UploadedMedia,
  User,
} from '../src/types/index.ts';

const DATA_DIR = path.resolve(process.cwd(), 'data');
export const STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
export const MEDIA_DIR = path.resolve(STORAGE_ROOT, 'media');
export const VIDEOS_DIR = path.resolve(STORAGE_ROOT, 'videos');

fs.mkdirSync(DATA_DIR, { recursive: true });
fs.mkdirSync(MEDIA_DIR, { recursive: true });
fs.mkdirSync(VIDEOS_DIR, { recursive: true });

export const db = new DatabaseSync(path.join(DATA_DIR, 'pixora.db'));

db.exec(`
  PRAGMA journal_mode = WAL;
  PRAGMA foreign_keys = ON;

  CREATE TABLE IF NOT EXISTS users (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    email TEXT UNIQUE NOT NULL,
    password_hash TEXT,
    role TEXT NOT NULL DEFAULT 'user',
    plan TEXT NOT NULL DEFAULT 'free',
    language TEXT NOT NULL DEFAULT 'en',
    currency TEXT NOT NULL DEFAULT 'USD',
    daily_jobs_used INTEGER NOT NULL DEFAULT 0,
    daily_jobs_reset_date TEXT NOT NULL,
    daily_job_limit INTEGER NOT NULL DEFAULT 5,
    storage_used_bytes INTEGER NOT NULL DEFAULT 0,
    storage_limit_bytes INTEGER NOT NULL DEFAULT 524288000,
    custom_endpoint_url TEXT,
    default_resolution TEXT NOT NULL DEFAULT '720p',
    default_aspect_ratio TEXT NOT NULL DEFAULT '16:9',
    disabled INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS sessions (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS password_resets (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    token_hash TEXT UNIQUE NOT NULL,
    expires_at TEXT NOT NULL,
    used INTEGER NOT NULL DEFAULT 0,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS projects (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    description TEXT NOT NULL DEFAULT '',
    mode TEXT NOT NULL DEFAULT 'text-to-video',
    aspect_ratio TEXT NOT NULL DEFAULT '16:9',
    resolution TEXT NOT NULL DEFAULT '720p',
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS uploaded_media (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    filename TEXT NOT NULL,
    original_name TEXT NOT NULL,
    mime_type TEXT NOT NULL,
    kind TEXT NOT NULL,
    size_bytes INTEGER NOT NULL,
    url TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS generation_jobs (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT,
    mode TEXT NOT NULL,
    model_id TEXT NOT NULL,
    provider_id TEXT NOT NULL,
    status TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL,
    resolution TEXT NOT NULL,
    aspect_ratio TEXT NOT NULL,
    custom_width INTEGER,
    custom_height INTEGER,
    prompt_spec_json TEXT NOT NULL,
    reference_media_ids_json TEXT NOT NULL,
    is_long_video INTEGER NOT NULL DEFAULT 0,
    scene_count INTEGER NOT NULL DEFAULT 1,
    output_video_id TEXT,
    output_video_url TEXT,
    error_message TEXT,
    provider_response_meta TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS storyboard_scenes (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    scene_index INTEGER NOT NULL,
    title TEXT NOT NULL,
    duration_seconds INTEGER NOT NULL,
    prompt TEXT NOT NULL,
    camera_direction TEXT NOT NULL,
    lighting_note TEXT NOT NULL,
    sound_cue TEXT NOT NULL,
    status TEXT NOT NULL DEFAULT 'pending',
    clip_media_url TEXT,
    error_message TEXT,
    FOREIGN KEY (job_id) REFERENCES generation_jobs(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS generated_videos (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    project_id TEXT,
    job_id TEXT,
    title TEXT NOT NULL,
    filename TEXT NOT NULL,
    url TEXT NOT NULL,
    mime_type TEXT NOT NULL DEFAULT 'video/mp4',
    duration_seconds INTEGER NOT NULL DEFAULT 0,
    resolution TEXT NOT NULL DEFAULT '720p',
    aspect_ratio TEXT NOT NULL DEFAULT '16:9',
    size_bytes INTEGER NOT NULL DEFAULT 0,
    source_type TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS saved_prompts (
    id TEXT PRIMARY KEY,
    user_id TEXT NOT NULL,
    title TEXT NOT NULL,
    raw_input TEXT NOT NULL,
    spec_json TEXT NOT NULL,
    created_at TEXT NOT NULL,
    FOREIGN KEY (user_id) REFERENCES users(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS ai_providers (
    id TEXT PRIMARY KEY,
    name TEXT NOT NULL,
    adapter_type TEXT NOT NULL,
    endpoint_url TEXT,
    env_key_name TEXT NOT NULL,
    api_key_encrypted TEXT,
    enabled INTEGER NOT NULL DEFAULT 1,
    is_free_tier_supported INTEGER NOT NULL DEFAULT 0,
    updated_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS model_configs (
    id TEXT PRIMARY KEY,
    provider_id TEXT NOT NULL,
    name TEXT NOT NULL,
    description TEXT NOT NULL,
    tier TEXT NOT NULL,
    enabled INTEGER NOT NULL DEFAULT 1,
    supported_modes_json TEXT NOT NULL,
    supported_resolutions_json TEXT NOT NULL,
    supported_aspect_ratios_json TEXT NOT NULL,
    max_clip_seconds INTEGER NOT NULL,
    supports_multi_scene_extension INTEGER NOT NULL DEFAULT 1,
    usage_limit_note TEXT NOT NULL,
    FOREIGN KEY (provider_id) REFERENCES ai_providers(id) ON DELETE CASCADE
  );

  CREATE TABLE IF NOT EXISTS error_logs (
    id TEXT PRIMARY KEY,
    user_id TEXT,
    job_id TEXT,
    source TEXT NOT NULL,
    message TEXT NOT NULL,
    details TEXT,
    created_at TEXT NOT NULL
  );

  CREATE TABLE IF NOT EXISTS system_settings (
    key TEXT PRIMARY KEY,
    value TEXT NOT NULL
  );
`);

function seedInitialData(): void {
  const now = new Date().toISOString();

  const defaultSettings: Record<string, string> = {
    freeDailyJobLimit: '5',
    freeMaxDurationSeconds: '15',
    maxUploadSizeMb: '50',
    bdtExchangeRate: '120',
    maintenanceMode: 'false',
  };

  const insertSetting = db.prepare(
    'INSERT OR IGNORE INTO system_settings (key, value) VALUES (?, ?)'
  );
  for (const [k, v] of Object.entries(defaultSettings)) {
    insertSetting.run(k, v);
  }

  const providers = [
    {
      id: 'local-ffmpeg',
      name: 'PIXORA FFmpeg Motion Engine (Local Server)',
      adapter_type: 'local-ffmpeg',
      endpoint_url: null,
      env_key_name: 'FFMPEG_LOCAL',
      enabled: 1,
      is_free_tier_supported: 1,
    },
    {
      id: 'google-veo',
      name: 'Google Gemini / Veo (Omni Flash)',
      adapter_type: 'gemini-omni',
      endpoint_url: null,
      env_key_name: 'GEMINI_API_KEY',
      enabled: 1,
      is_free_tier_supported: 0,
    },
    {
      id: 'huggingface-open',
      name: 'Hugging Face Open-Source Video Inference',
      adapter_type: 'huggingface',
      endpoint_url: 'https://api-inference.huggingface.co/models',
      env_key_name: 'HF_API_TOKEN',
      enabled: 1,
      is_free_tier_supported: 1,
    },
    {
      id: 'self-hosted-gpu',
      name: 'Self-Hosted GPU Worker (ComfyUI / vLLM / FFmpeg)',
      adapter_type: 'gpu-worker',
      endpoint_url: process.env.GPU_WORKER_URL || null,
      env_key_name: 'GPU_WORKER_URL',
      enabled: 1,
      is_free_tier_supported: 1,
    },
    {
      id: 'custom-rest',
      name: 'Custom Video Provider Endpoint',
      adapter_type: 'custom-rest',
      endpoint_url: null,
      env_key_name: 'CUSTOM_VIDEO_API_KEY',
      enabled: 1,
      is_free_tier_supported: 0,
    },
  ];

  const upsertProvider = db.prepare(`
    INSERT OR IGNORE INTO ai_providers
    (id, name, adapter_type, endpoint_url, env_key_name, enabled, is_free_tier_supported, updated_at)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?)
  `);
  for (const p of providers) {
    upsertProvider.run(
      p.id,
      p.name,
      p.adapter_type,
      p.endpoint_url,
      p.env_key_name,
      p.enabled,
      p.is_free_tier_supported,
      now
    );
  }

  const models = [
    {
      id: 'ffmpeg-motion-renderer',
      provider_id: 'local-ffmpeg',
      name: 'PIXORA FFmpeg Motion Engine (Free)',
      description:
        'Built-in server FFmpeg engine that animates uploaded JPG, PNG, and WEBP reference frames with smooth Ken Burns camera motion, fades, and custom aspect ratios into H.264 MP4.',
      tier: 'free',
      enabled: 1,
      supported_modes: [
        'image-to-video',
        'multi-image-to-video',
        'image-sequence',
        'first-last-frame',
        'product-ad',
        'fashion-commercial',
        'cinematic',
        'ai-story',
      ],
      supported_resolutions: ['480p', '720p', '1080p'],
      supported_aspect_ratios: ['16:9', '9:16', '1:1', '4:5', '3:4', '4:3', '21:9', 'custom'],
      max_clip_seconds: 15,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Free built-in rendering for uploaded images (no paid AI key required). Upload 1–6 images to generate.',
    },
    {
      id: 'gemini-omni-1.2-flash',
      provider_id: 'google-veo',
      name: 'Google Omni Flash (Veo Video)',
      description:
        'Official Google Interactions API video generation supporting Text-to-Video, Image-to-Video, up to 6 storyboard references, video editing, and tail extension.',
      tier: 'paid',
      enabled: 1,
      supported_modes: [
        'text-to-video',
        'image-to-video',
        'multi-image-to-video',
        'image-sequence',
        'first-last-frame',
        'product-ad',
        'fashion-commercial',
        'cinematic',
        'ai-story',
      ],
      supported_resolutions: ['480p', '720p', '1080p', '4K'],
      supported_aspect_ratios: ['16:9', '9:16'],
      max_clip_seconds: 15,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Requires billing-enabled GEMINI_API_KEY. Single clip 3s–15s; longer durations use multi-scene storyboard + FFmpeg merge.',
    },
    {
      id: 'wan-2.1-t2v-14b',
      provider_id: 'huggingface-open',
      name: 'Wan 2.1 (Open-Source 14B)',
      description:
        'Apache-2.0 open-source diffusion video model via Hugging Face Inference or self-hosted GPU cluster. Ideal for Free Mode when quota is available.',
      tier: 'free',
      enabled: 1,
      supported_modes: ['text-to-video', 'image-to-video', 'cinematic', 'product-ad'],
      supported_resolutions: ['480p', '720p'],
      supported_aspect_ratios: ['16:9', '9:16', '1:1'],
      max_clip_seconds: 5,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Subject to Hugging Face free tier rate limits & HF_API_TOKEN availability. 5s per clip.',
    },
    {
      id: 'ltx-video-open',
      provider_id: 'huggingface-open',
      name: 'LTX-Video (Open-Source Fast)',
      description:
        'Real-time open-weights DiT video generator optimized for rapid ideation and storyboard clip previews.',
      tier: 'free',
      enabled: 1,
      supported_modes: ['text-to-video', 'image-to-video', 'ai-story'],
      supported_resolutions: ['480p', '720p'],
      supported_aspect_ratios: ['16:9', '9:16', '1:1', '4:3'],
      max_clip_seconds: 5,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Free tier rate-limited by HF_API_TOKEN quota or self-hosted worker.',
    },
    {
      id: 'cogvideox-5b-open',
      provider_id: 'self-hosted-gpu',
      name: 'CogVideoX-5B (Self-Hosted GPU)',
      description:
        'Open-source video synthesis running on your external GPU worker (RunPod / Modal / ComfyUI) with custom LoRA and FFmpeg stitching.',
      tier: 'self-hosted',
      enabled: 1,
      supported_modes: [
        'text-to-video',
        'image-to-video',
        'multi-image-to-video',
        'first-last-frame',
        'fashion-commercial',
        'cinematic',
      ],
      supported_resolutions: ['480p', '720p', '1080p'],
      supported_aspect_ratios: ['16:9', '9:16', '1:1', '4:5', '3:4', '4:3', '21:9'],
      max_clip_seconds: 10,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Requires external GPU_WORKER_URL configured by Admin.',
    },
    {
      id: 'custom-provider-model',
      provider_id: 'custom-rest',
      name: 'User / Admin Custom Video Endpoint',
      description:
        'Connect any external REST video generation API or private inference cluster configured in Settings or Admin Panel.',
      tier: 'paid',
      enabled: 1,
      supported_modes: [
        'text-to-video',
        'image-to-video',
        'multi-image-to-video',
        'product-ad',
        'cinematic',
      ],
      supported_resolutions: ['480p', '720p', '1080p', '2K', '4K'],
      supported_aspect_ratios: ['16:9', '9:16', '1:1', '4:5', '3:4', '4:3', '21:9', 'custom'],
      max_clip_seconds: 15,
      supports_multi_scene_extension: 1,
      usage_limit_note: 'Depends on the external API endpoint configured by user or admin.',
    },
  ];

  const insertModel = db.prepare(`
    INSERT OR IGNORE INTO model_configs
    (id, provider_id, name, description, tier, enabled, supported_modes_json, supported_resolutions_json, supported_aspect_ratios_json, max_clip_seconds, supports_multi_scene_extension, usage_limit_note)
    VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  `);

  for (const m of models) {
    insertModel.run(
      m.id,
      m.provider_id,
      m.name,
      m.description,
      m.tier,
      m.enabled,
      JSON.stringify(m.supported_modes),
      JSON.stringify(m.supported_resolutions),
      JSON.stringify(m.supported_aspect_ratios),
      m.max_clip_seconds,
      m.supports_multi_scene_extension,
      m.usage_limit_note
    );
  }
}

seedInitialData();

export function mapUserRow(row: Record<string, unknown>): User {
  const today = new Date().toISOString().slice(0, 10);
  const resetDate = String(row.daily_jobs_reset_date || today);
  let dailyJobsUsed = Number(row.daily_jobs_used || 0);
  if (resetDate !== today) {
    dailyJobsUsed = 0;
    db.prepare('UPDATE users SET daily_jobs_used = 0, daily_jobs_reset_date = ? WHERE id = ?').run(
      today,
      String(row.id)
    );
  }
  return {
    id: String(row.id),
    name: String(row.name),
    email: String(row.email),
    role: row.role === 'admin' ? 'admin' : 'user',
    plan: (row.plan as User['plan']) || 'free',
    language: row.language === 'bn' ? 'bn' : 'en',
    currency: row.currency === 'BDT' ? 'BDT' : 'USD',
    dailyJobsUsed,
    dailyJobLimit: Number(row.daily_job_limit || 5),
    storageUsedBytes: Number(row.storage_used_bytes || 0),
    storageLimitBytes: Number(row.storage_limit_bytes || 524288000),
    customEndpointUrl: row.custom_endpoint_url ? String(row.custom_endpoint_url) : null,
    defaultResolution: (row.default_resolution as User['defaultResolution']) || '720p',
    defaultAspectRatio: (row.default_aspect_ratio as User['defaultAspectRatio']) || '16:9',
    disabled: Boolean(row.disabled),
    createdAt: String(row.created_at),
  };
}

export function getSetting(key: string, fallback = ''): string {
  const row = db.prepare('SELECT value FROM system_settings WHERE key = ?').get(key);
  return row ? String(row.value) : fallback;
}

export function setSetting(key: string, value: string): void {
  db.prepare(
    'INSERT INTO system_settings (key, value) VALUES (?, ?) ON CONFLICT(key) DO UPDATE SET value = excluded.value'
  ).run(key, value);
}

export function getSystemSettings(ffmpegAvailable: boolean): SystemSettings {
  const adminCountRow = db
    .prepare("SELECT COUNT(*) as cnt FROM users WHERE role = 'admin'")
    .get();
  const hasAdmin = Number(adminCountRow?.cnt || 0) > 0;
  const hasEnvAdminPasscode = Boolean(
    process.env.ADMIN_BOOTSTRAP_PASSCODE && process.env.ADMIN_BOOTSTRAP_PASSCODE.trim().length > 0
  );

  return {
    freeDailyJobLimit: Number(getSetting('freeDailyJobLimit', '5')),
    freeMaxDurationSeconds: Number(getSetting('freeMaxDurationSeconds', '15')),
    maxUploadSizeMb: Number(getSetting('maxUploadSizeMb', '50')),
    bdtExchangeRate: Number(getSetting('bdtExchangeRate', '120')),
    maintenanceMode: getSetting('maintenanceMode', 'false') === 'true',
    googleOAuthConfigured: Boolean(process.env.GOOGLE_CLIENT_ID),
    ffmpegAvailable,
    adminBootstrapRequired: !hasAdmin && !hasEnvAdminPasscode,
  };
}

export function logSystemError(
  source: string,
  message: string,
  details?: string | null,
  userId?: string | null,
  jobId?: string | null
): void {
  const id = crypto.randomUUID();
  db.prepare(
    'INSERT INTO error_logs (id, user_id, job_id, source, message, details, created_at) VALUES (?, ?, ?, ?, ?, ?, ?)'
  ).run(id, userId ?? null, jobId ?? null, source, message, details ?? null, new Date().toISOString());
}

let localFfmpegInstalled: boolean | null = null;
function hasLocalFfmpeg(): boolean {
  if (localFfmpegInstalled !== null) return localFfmpegInstalled;
  try {
    const res = spawnSync('ffmpeg', ['-version'], { timeout: 3000 });
    localFfmpegInstalled = res.status === 0;
  } catch {
    localFfmpegInstalled = false;
  }
  return localFfmpegInstalled;
}

export function getProvidersWithHealth(): AIProviderConfig[] {
  const rows = db.prepare('SELECT * FROM ai_providers ORDER BY id ASC').all();
  return rows.map((row) => {
    const adapterType = String(row.adapter_type) as AIProviderConfig['adapterType'];
    const envKeyName = String(row.env_key_name);
    const endpointUrl = row.endpoint_url ? String(row.endpoint_url) : null;
    const hasDbKey = Boolean(row.api_key_encrypted && String(row.api_key_encrypted).trim().length > 0);
    const hasEnvKey = Boolean(process.env[envKeyName] && process.env[envKeyName]!.trim().length > 0);

    let hasCredentialConfigured = false;
    let statusMessage = '';

    if (adapterType === 'local-ffmpeg') {
      hasCredentialConfigured = hasLocalFfmpeg();
      statusMessage = hasCredentialConfigured
        ? 'FFmpeg binary active on server — ready for free image-to-video & sequence MP4 rendering.'
        : 'FFmpeg binary not detected on host.';
    } else if (adapterType === 'gemini-omni') {
      hasCredentialConfigured = hasEnvKey || hasDbKey;
      statusMessage = hasCredentialConfigured
        ? 'GEMINI_API_KEY detected (requires a billing-enabled Paid key for Veo/Omni video; Free tier has 0 Veo quota).'
        : 'Missing GEMINI_API_KEY in server environment.';
    } else if (adapterType === 'huggingface') {
      hasCredentialConfigured = hasEnvKey || hasDbKey;
      statusMessage = hasCredentialConfigured
        ? 'HF_API_TOKEN configured for open-source inference.'
        : 'Requires HF_API_TOKEN in environment or Admin > Providers.';
    } else if (adapterType === 'gpu-worker') {
      const workerUrl = endpointUrl || process.env.GPU_WORKER_URL || '';
      hasCredentialConfigured = Boolean(workerUrl.trim().length > 0);
      statusMessage = hasCredentialConfigured
        ? `External GPU Worker endpoint set (${workerUrl}).`
        : 'No GPU_WORKER_URL configured. Set in environment or Admin > Providers.';
    } else {
      hasCredentialConfigured = Boolean(endpointUrl && endpointUrl.trim().length > 0);
      statusMessage = hasCredentialConfigured
        ? `Custom endpoint configured (${endpointUrl}).`
        : 'Configure an endpoint URL in Settings or Admin > Providers.';
    }

    return {
      id: String(row.id),
      name: String(row.name),
      adapterType,
      endpointUrl,
      envKeyName,
      hasCredentialConfigured,
      enabled: Boolean(row.enabled),
      isFreeTierSupported: Boolean(row.is_free_tier_supported),
      statusMessage,
      updatedAt: String(row.updated_at),
    };
  });
}

export function getModelsWithAvailability(): AIModelConfig[] {
  const providers = getProvidersWithHealth();
  const providerMap = new Map(providers.map((p) => [p.id, p]));
  const rows = db.prepare('SELECT * FROM model_configs').all();

  return rows.map((row) => {
    const provider = providerMap.get(String(row.provider_id));
    const enabled = Boolean(row.enabled) && Boolean(provider?.enabled);
    const available = enabled && Boolean(provider?.hasCredentialConfigured);
    const availabilityReason = !row.enabled
      ? 'Disabled by administrator.'
      : !provider?.enabled
      ? 'Parent AI provider is disabled.'
      : !provider?.hasCredentialConfigured
      ? provider?.statusMessage || 'Provider credentials missing.'
      : 'Ready for inference requests.';

    return {
      id: String(row.id),
      providerId: String(row.provider_id),
      name: String(row.name),
      description: String(row.description),
      tier: row.tier as AIModelConfig['tier'],
      enabled: Boolean(row.enabled),
      available,
      availabilityReason,
      supportedModes: JSON.parse(String(row.supported_modes_json)),
      supportedResolutions: JSON.parse(String(row.supported_resolutions_json)),
      supportedAspectRatios: JSON.parse(String(row.supported_aspect_ratios_json)),
      maxClipSeconds: Number(row.max_clip_seconds),
      supportsMultiSceneExtension: Boolean(row.supports_multi_scene_extension),
      usageLimitNote: String(row.usage_limit_note),
    };
  });
}

export function mapJobRow(row: Record<string, unknown>, includeScenes = false): GenerationJob {
  const id = String(row.id);
  let scenes: StoryboardScene[] | undefined;
  if (includeScenes) {
    const sceneRows = db
      .prepare('SELECT * FROM storyboard_scenes WHERE job_id = ? ORDER BY scene_index ASC')
      .all(id);
    scenes = sceneRows.map((s) => ({
      id: String(s.id),
      jobId: String(s.job_id),
      sceneIndex: Number(s.scene_index),
      title: String(s.title),
      durationSeconds: Number(s.duration_seconds),
      prompt: String(s.prompt),
      cameraDirection: String(s.camera_direction),
      lightingNote: String(s.lighting_note),
      soundCue: String(s.sound_cue),
      status: s.status as StoryboardScene['status'],
      clipMediaUrl: s.clip_media_url ? String(s.clip_media_url) : null,
      errorMessage: s.error_message ? String(s.error_message) : null,
    }));
  }

  return {
    id,
    userId: String(row.user_id),
    projectId: row.project_id ? String(row.project_id) : null,
    mode: row.mode as GenerationJob['mode'],
    modelId: String(row.model_id),
    providerId: String(row.provider_id),
    status: row.status as GenerationJob['status'],
    durationSeconds: Number(row.duration_seconds),
    resolution: row.resolution as GenerationJob['resolution'],
    aspectRatio: row.aspect_ratio as GenerationJob['aspectRatio'],
    customWidth: row.custom_width ? Number(row.custom_width) : null,
    customHeight: row.custom_height ? Number(row.custom_height) : null,
    promptSpec: JSON.parse(String(row.prompt_spec_json)) as AdvancedPromptSpec,
    referenceMediaIds: JSON.parse(String(row.reference_media_ids_json)) as string[],
    isLongVideo: Boolean(row.is_long_video),
    sceneCount: Number(row.scene_count),
    scenes,
    outputVideoId: row.output_video_id ? String(row.output_video_id) : null,
    outputVideoUrl: row.output_video_url ? String(row.output_video_url) : null,
    errorMessage: row.error_message ? String(row.error_message) : null,
    providerResponseMeta: row.provider_response_meta ? String(row.provider_response_meta) : null,
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapProjectRow(row: Record<string, unknown>): Project {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    description: String(row.description || ''),
    mode: row.mode as Project['mode'],
    aspectRatio: row.aspect_ratio as Project['aspectRatio'],
    resolution: row.resolution as Project['resolution'],
    createdAt: String(row.created_at),
    updatedAt: String(row.updated_at),
  };
}

export function mapMediaRow(row: Record<string, unknown>): UploadedMedia {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    filename: String(row.filename),
    originalName: String(row.original_name),
    mimeType: String(row.mime_type),
    kind: row.kind as UploadedMedia['kind'],
    sizeBytes: Number(row.size_bytes),
    url: String(row.url),
    createdAt: String(row.created_at),
  };
}

export function mapVideoRow(row: Record<string, unknown>): GeneratedVideo {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    projectId: row.project_id ? String(row.project_id) : null,
    jobId: row.job_id ? String(row.job_id) : null,
    title: String(row.title),
    url: String(row.url),
    mimeType: String(row.mime_type),
    durationSeconds: Number(row.duration_seconds),
    resolution: String(row.resolution),
    aspectRatio: String(row.aspect_ratio),
    sizeBytes: Number(row.size_bytes),
    sourceType: row.source_type as GeneratedVideo['sourceType'],
    createdAt: String(row.created_at),
  };
}

export function mapPromptRow(row: Record<string, unknown>): SavedPrompt {
  return {
    id: String(row.id),
    userId: String(row.user_id),
    title: String(row.title),
    rawInput: String(row.raw_input),
    spec: JSON.parse(String(row.spec_json)) as AdvancedPromptSpec,
    createdAt: String(row.created_at),
  };
}

export function mapErrorLogRow(row: Record<string, unknown>): ErrorLog {
  return {
    id: String(row.id),
    userId: row.user_id ? String(row.user_id) : null,
    jobId: row.job_id ? String(row.job_id) : null,
    source: String(row.source),
    message: String(row.message),
    details: row.details ? String(row.details) : null,
    createdAt: String(row.created_at),
  };
}
