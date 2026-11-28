import type {
  AdvancedPromptSpec,
  AspectRatio,
  GenerationMode,
  VideoResolution,
} from '../../src/types/index.ts';

export interface ReferenceInputMedia {
  filePath: string;
  mimeType: string;
  kind: 'image' | 'video' | 'audio';
}

export interface ClipGenerationInput {
  modelId: string;
  providerId: string;
  mode: GenerationMode;
  promptSpec: AdvancedPromptSpec;
  durationSeconds: number;
  resolution: VideoResolution;
  aspectRatio: AspectRatio;
  customWidth?: number | null;
  customHeight?: number | null;
  referenceMedia: ReferenceInputMedia[];
  previousInteractionId?: string | null;
  customEndpointUrl?: string | null;
}

export interface ClipGenerationResult {
  buffer: Buffer;
  mimeType: string;
  interactionId?: string | null;
  providerMeta: string;
}

export interface VideoProviderAdapter {
  readonly adapterType: string;
  generateClip(input: ClipGenerationInput): Promise<ClipGenerationResult>;
}
