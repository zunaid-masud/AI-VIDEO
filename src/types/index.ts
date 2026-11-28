export type Language = 'en' | 'bn';
export type Currency = 'USD' | 'BDT';
export type UserRole = 'user' | 'admin';

export type GenerationMode =
  | 'text-to-video'
  | 'image-to-video'
  | 'multi-image-to-video'
  | 'image-sequence'
  | 'first-last-frame'
  | 'product-ad'
  | 'fashion-commercial'
  | 'cinematic'
  | 'ai-story';

export type VideoResolution = '480p' | '720p' | '1080p' | '2K' | '4K';
export type AspectRatio = '16:9' | '9:16' | '1:1' | '4:5' | '3:4' | '4:3' | '21:9' | 'custom';

export interface AdvancedPromptSpec {
  mainPrompt: string;
  negativePrompt: string;
  cameraMovement: string;
  cameraAngle: string;
  motionIntensity: 'subtle' | 'moderate' | 'dynamic' | 'intense';
  lighting: string;
  visualStyle: string;
  sceneDescription: string;
  characterConsistency: string;
  productConsistency: string;
  background: string;
  soundInstructions: string;
}

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  plan: 'free' | 'creator' | 'studio' | 'enterprise';
  language: Language;
  currency: Currency;
  dailyJobsUsed: number;
  dailyJobLimit: number;
  storageUsedBytes: number;
  storageLimitBytes: number;
  customEndpointUrl?: string | null;
  defaultResolution?: VideoResolution;
  defaultAspectRatio?: AspectRatio;
  disabled?: boolean;
  createdAt: string;
}

export interface Project {
  id: string;
  userId: string;
  title: string;
  description: string;
  mode: GenerationMode;
  aspectRatio: AspectRatio;
  resolution: VideoResolution;
  clipCount?: number;
  createdAt: string;
  updatedAt: string;
}

export interface UploadedMedia {
  id: string;
  userId: string;
  filename: string;
  originalName: string;
  mimeType: string;
  kind: 'image' | 'video' | 'audio';
  sizeBytes: number;
  url: string;
  createdAt: string;
}

export interface StoryboardScene {
  id: string;
  jobId: string;
  sceneIndex: number;
  title: string;
  durationSeconds: number;
  prompt: string;
  cameraDirection: string;
  lightingNote: string;
  soundCue: string;
  status: 'pending' | 'processing' | 'completed' | 'failed';
  clipMediaUrl?: string | null;
  errorMessage?: string | null;
}

export interface GenerationJob {
  id: string;
  userId: string;
  projectId: string | null;
  mode: GenerationMode;
  modelId: string;
  providerId: string;
  status: 'queued' | 'planning' | 'processing' | 'merging' | 'completed' | 'failed';
  durationSeconds: number;
  resolution: VideoResolution;
  aspectRatio: AspectRatio;
  customWidth?: number | null;
  customHeight?: number | null;
  promptSpec: AdvancedPromptSpec;
  referenceMediaIds: string[];
  isLongVideo: boolean;
  sceneCount: number;
  scenes?: StoryboardScene[];
  outputVideoId?: string | null;
  outputVideoUrl?: string | null;
  errorMessage?: string | null;
  providerResponseMeta?: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface GeneratedVideo {
  id: string;
  userId: string;
  projectId: string | null;
  jobId: string | null;
  title: string;
  url: string;
  mimeType: string;
  durationSeconds: number;
  resolution: string;
  aspectRatio: string;
  sizeBytes: number;
  sourceType: 'ai-provider' | 'ffmpeg-merge' | 'ffmpeg-sequence' | 'ffmpeg-editor';
  createdAt: string;
}

export interface SavedPrompt {
  id: string;
  userId: string;
  title: string;
  rawInput: string;
  spec: AdvancedPromptSpec;
  createdAt: string;
}

export interface AIProviderConfig {
  id: string;
  name: string;
  adapterType: 'gemini-omni' | 'huggingface' | 'gpu-worker' | 'custom-rest' | 'local-ffmpeg';
  endpointUrl: string | null;
  envKeyName: string;
  hasCredentialConfigured: boolean;
  enabled: boolean;
  isFreeTierSupported: boolean;
  statusMessage: string;
  updatedAt: string;
}

export interface AIModelConfig {
  id: string;
  providerId: string;
  name: string;
  description: string;
  tier: 'free' | 'paid' | 'self-hosted';
  enabled: boolean;
  available: boolean;
  availabilityReason: string;
  supportedModes: GenerationMode[];
  supportedResolutions: VideoResolution[];
  supportedAspectRatios: AspectRatio[];
  maxClipSeconds: number;
  supportsMultiSceneExtension: boolean;
  usageLimitNote: string;
}

export interface ErrorLog {
  id: string;
  userId: string | null;
  jobId: string | null;
  source: string;
  message: string;
  details: string | null;
  createdAt: string;
}

export interface SystemSettings {
  freeDailyJobLimit: number;
  freeMaxDurationSeconds: number;
  maxUploadSizeMb: number;
  bdtExchangeRate: number;
  maintenanceMode: boolean;
  googleOAuthConfigured: boolean;
  ffmpegAvailable: boolean;
  adminBootstrapRequired: boolean;
}

export type AppRoute =
  | '/'
  | '/studio'
  | '/image-to-video'
  | '/text-to-video'
  | '/multi-image'
  | '/long-video'
  | '/prompt-enhancer'
  | '/editor'
  | '/models'
  | '/projects'
  | '/history'
  | '/pricing'
  | '/dashboard'
  | '/profile'
  | '/settings'
  | '/login'
  | '/register'
  | '/forgot-password'
  | '/privacy'
  | '/terms'
  | '/admin';
