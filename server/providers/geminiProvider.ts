import fs from 'node:fs';
import { GoogleGenAI, ThinkingLevel, Type } from '@google/genai';
import type {
  AdvancedPromptSpec,
  GenerationMode,
  Language,
} from '../../src/types/index.ts';
import type { ClipGenerationInput, ClipGenerationResult } from './types.ts';

function getGeminiClient(): GoogleGenAI {
  const apiKey = process.env.GEMINI_API_KEY;
  if (!apiKey || !apiKey.trim()) {
    throw new Error(
      'GEMINI_API_KEY is not configured in server environment secrets.'
    );
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

export function formatGeminiErrorMessage(err: unknown, context: 'text' | 'video' = 'text'): string {
  const raw = err instanceof Error ? err.message : String(err || 'Gemini API error');
  let clean = raw;

  // Unwrap nested JSON error payloads often returned by Google GenAI REST errors
  const jsonStart = raw.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(raw.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error?.message) {
        const code = parsed.error.code ? `${parsed.error.code} ` : '';
        clean = `${code}${parsed.error.message}`;
      }
    } catch {
      // keep raw message
    }
  }

  const lower = clean.toLowerCase();
  if (
    context === 'video' &&
    (lower.includes('limit: 0') ||
      lower.includes('free tier') ||
      lower.includes('429') ||
      lower.includes('resource_exhausted') ||
      lower.includes('permission_denied') ||
      lower.includes('403'))
  ) {
    return (
      `${clean} — Google Omni Flash (Veo) requires a billing-enabled GEMINI_API_KEY (select a Paid API key in AI Studio Settings > Secrets). ` +
      `For free video generation right now without a paid key, upload 1+ reference image(s) and select "PIXORA FFmpeg Motion Engine (Free)", ` +
      `or configure HF_API_TOKEN / GPU_WORKER_URL in Admin > Providers.`
    );
  }

  return clean;
}

function isTransientOrUnavailable(err: unknown): boolean {
  const msg = (err instanceof Error ? err.message : String(err)).toLowerCase();
  return (
    msg.includes('503') ||
    msg.includes('unavailable') ||
    msg.includes('high demand') ||
    msg.includes('overloaded') ||
    msg.includes('429') ||
    msg.includes('timeout')
  );
}

async function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

export function buildUnifiedVideoPrompt(spec: AdvancedPromptSpec): string {
  const parts: string[] = [];
  if (spec.mainPrompt) parts.push(spec.mainPrompt.trim());
  if (spec.sceneDescription) parts.push(`Scene: ${spec.sceneDescription.trim()}`);
  if (spec.visualStyle) parts.push(`Visual Style: ${spec.visualStyle.trim()}`);
  if (spec.cameraMovement) parts.push(`Camera Movement: ${spec.cameraMovement.trim()}`);
  if (spec.cameraAngle) parts.push(`Camera Angle: ${spec.cameraAngle.trim()}`);
  if (spec.motionIntensity) parts.push(`Motion Intensity: ${spec.motionIntensity}`);
  if (spec.lighting) parts.push(`Lighting: ${spec.lighting.trim()}`);
  if (spec.characterConsistency) parts.push(`Character Continuity: ${spec.characterConsistency.trim()}`);
  if (spec.productConsistency) parts.push(`Product Fidelity: ${spec.productConsistency.trim()}`);
  if (spec.background) parts.push(`Background Environment: ${spec.background.trim()}`);
  if (spec.soundInstructions) parts.push(`Audio/Foley Cues: ${spec.soundInstructions.trim()}`);
  if (spec.negativePrompt) parts.push(`Avoid: ${spec.negativePrompt.trim()}`);
  return parts.join('. ');
}

export async function enhancePromptWithGemini(
  rawInput: string,
  mode: GenerationMode,
  language: Language = 'en'
): Promise<AdvancedPromptSpec> {
  const ai = getGeminiClient();

  const systemInstruction =
    `You are an elite cinema director and AI video prompt architect for PIXORA AI. ` +
    `Transform the user's brief idea into a richly detailed, production-ready 12-field video prompt specification tailored for generation mode "${mode}". ` +
    `Write concrete visual descriptions, optical lens choices, lighting setups, motion pacing, and negative prompt guards. ` +
    (language === 'bn'
      ? `Keep technical cinema keywords crisp in English for optimal AI video model comprehension while ensuring scene descriptions are clear.`
      : `Use precise international cinematography terminology.`);

  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents: `Transform this video concept into a complete 12-part production prompt specification:\n\n"${rawInput.trim()}"`,
        config: {
          httpOptions: { timeout: 15000 },
          systemInstruction,
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.OBJECT,
            properties: {
              mainPrompt: { type: Type.STRING, description: 'Cohesive master cinematic video prompt.' },
              negativePrompt: { type: Type.STRING, description: 'Artifacts, distortions, and unwanted elements to exclude.' },
              cameraMovement: { type: Type.STRING, description: 'Specific camera rig motion (e.g., slow dolly-in, orbital Steadicam).' },
              cameraAngle: { type: Type.STRING, description: 'Framing and focal angle (e.g., low-angle 35mm anamorphic).' },
              motionIntensity: {
                type: Type.STRING,
                enum: ['subtle', 'moderate', 'dynamic', 'intense'],
              },
              lighting: { type: Type.STRING, description: 'Key, fill, rim lighting and atmospheric mood.' },
              visualStyle: { type: Type.STRING, description: 'Color grade, film stock, texture, and visual aesthetic.' },
              sceneDescription: { type: Type.STRING, description: 'Detailed beat-by-beat physical action inside the shot.' },
              characterConsistency: { type: Type.STRING, description: 'Wardrobe, facial features, and identity anchor details.' },
              productConsistency: { type: Type.STRING, description: 'Material finish, silhouette, and brand detail preservation.' },
              background: { type: Type.STRING, description: 'Set architecture, depth layers, and environmental atmosphere.' },
              soundInstructions: { type: Type.STRING, description: 'Ambient score, foley sound design, and dialogue cues.' },
            },
            required: [
              'mainPrompt',
              'negativePrompt',
              'cameraMovement',
              'cameraAngle',
              'motionIntensity',
              'lighting',
              'visualStyle',
              'sceneDescription',
              'characterConsistency',
              'productConsistency',
              'background',
              'soundInstructions',
            ],
          },
        },
      });

      const rawText = (response.text ?? '').trim();
      if (!rawText) {
        throw new Error('Gemini returned an empty prompt enhancement response.');
      }
      return JSON.parse(rawText) as AdvancedPromptSpec;
    } catch (err) {
      lastErr = err;
      if (i < attempts.length - 1 && isTransientOrUnavailable(err)) {
        await sleep(400 * (i + 1));
        continue;
      }
      throw new Error(formatGeminiErrorMessage(err, 'text'));
    }
  }

  throw new Error(formatGeminiErrorMessage(lastErr, 'text'));
}

export interface PlannedScene {
  sceneIndex: number;
  title: string;
  durationSeconds: number;
  prompt: string;
  cameraDirection: string;
  lightingNote: string;
  soundCue: string;
}

export async function planStoryboardScenesWithGemini(
  spec: AdvancedPromptSpec,
  totalDurationSeconds: number,
  maxClipSeconds: number
): Promise<PlannedScene[]> {
  const ai = getGeminiClient();
  const safeClipMax = Math.max(5, Math.min(15, maxClipSeconds || 10));
  // Cap storyboard breakdown at 24 structural scenes for multi-minute timelines while preserving exact total seconds
  const rawCount = Math.ceil(totalDurationSeconds / safeClipMax);
  const sceneCount = Math.max(2, Math.min(24, rawCount));
  const avgDuration = Math.floor(totalDurationSeconds / sceneCount);
  const remainder = totalDurationSeconds - avgDuration * sceneCount;

  const attempts: Array<{ model: string; thinkingLevel: ThinkingLevel }> = [
    { model: 'gemini-4-hydrogen', thinkingLevel: ThinkingLevel.LOW },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
    { model: 'gemini-3.1-flash-lite', thinkingLevel: ThinkingLevel.MINIMAL },
  ];

  let lastErr: unknown;
  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    try {
      const response = await ai.models.generateContent({
        model: attempt.model,
        contents:
          `Break the following video brief into exactly ${sceneCount} sequential storyboard scenes for a ${totalDurationSeconds}-second production. ` +
          `Each scene must preserve visual, character, and lighting continuity from the previous scene so individual AI video clips can be stitched seamlessly with FFmpeg.\n\n` +
          `Brief: ${buildUnifiedVideoPrompt(spec)}`,
        config: {
          httpOptions: { timeout: 15000 },
          systemInstruction:
            'You are a lead storyboard supervisor. Output structured JSON containing an array of sequential scenes with clear continuity.',
          thinkingConfig: { thinkingLevel: attempt.thinkingLevel },
          responseMimeType: 'application/json',
          responseSchema: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                sceneIndex: { type: Type.INTEGER },
                title: { type: Type.STRING },
                prompt: { type: Type.STRING },
                cameraDirection: { type: Type.STRING },
                lightingNote: { type: Type.STRING },
                soundCue: { type: Type.STRING },
              },
              required: ['sceneIndex', 'title', 'prompt', 'cameraDirection', 'lightingNote', 'soundCue'],
            },
          },
        },
      });

      const rawText = (response.text ?? '[]').trim();
      const parsed = JSON.parse(rawText) as Array<Omit<PlannedScene, 'durationSeconds'>>;
      if (!Array.isArray(parsed) || parsed.length === 0) {
        throw new Error('Failed to generate storyboard scenes from Gemini.');
      }

      return parsed.slice(0, sceneCount).map((item, idx) => ({
        sceneIndex: idx + 1,
        title: item.title || `Scene ${idx + 1}`,
        durationSeconds: idx === 0 ? avgDuration + remainder : avgDuration,
        prompt: item.prompt,
        cameraDirection: item.cameraDirection,
        lightingNote: item.lightingNote,
        soundCue: item.soundCue,
      }));
    } catch (err) {
      lastErr = err;
      if (i < attempts.length - 1 && isTransientOrUnavailable(err)) {
        await sleep(600 * (i + 1));
        continue;
      }
      throw new Error(formatGeminiErrorMessage(err, 'text'));
    }
  }

  throw new Error(formatGeminiErrorMessage(lastErr, 'text'));
}

function mapOmniDuration(seconds: number): string {
  const clamped = Math.max(3, Math.min(15, Math.round(seconds)));
  return `${clamped}s`;
}

function mapOmniResolution(res: string): string {
  if (res === '480p') return '360p';
  if (res === '1080p') return '1080p';
  if (res === '4K' || res === '2K') return '4k';
  return '720p';
}

export async function generateClipWithGeminiOmni(
  input: ClipGenerationInput
): Promise<ClipGenerationResult> {
  const ai = getGeminiClient();
  const promptText = buildUnifiedVideoPrompt(input.promptSpec);

  const imageInputs = input.referenceMedia
    .filter((m) => m.kind === 'image')
    .slice(0, 6)
    .map((m) => {
      const bytes = fs.readFileSync(m.filePath);
      return {
        type: 'image' as const,
        mime_type: m.mimeType,
        data: bytes.toString('base64'),
      };
    });

  const interactionInput =
    imageInputs.length > 0
      ? [
          ...imageInputs,
          {
            type: 'text' as const,
            text: promptText,
          },
        ]
      : promptText;

  const aspectRatio = input.aspectRatio === '9:16' ? '9:16' : '16:9';

  try {
    const interaction = await ai.interactions.create(
      {
        model: 'gemini-omni-1.2-flash',
        input: interactionInput,
        ...(input.previousInteractionId
          ? { previous_interaction_id: input.previousInteractionId }
          : {}),
        background: false,
        store: true,
        stream: false,
        response_format: {
          type: 'video',
          aspect_ratio: aspectRatio,
          duration: mapOmniDuration(input.durationSeconds),
          resolution: mapOmniResolution(input.resolution),
        },
      },
      { timeout: 300000 }
    );

    const videoPart = interaction.output_video;
    if (videoPart?.data) {
      return {
        buffer: Buffer.from(videoPart.data, 'base64'),
        mimeType: videoPart.mime_type || 'video/mp4',
        interactionId: interaction.id ?? null,
        providerMeta: `gemini-omni-1.2-flash (${aspectRatio}, ${mapOmniResolution(input.resolution)})`,
      };
    }

    if (videoPart?.uri) {
      const resp = await fetch(videoPart.uri);
      if (!resp.ok) {
        throw new Error(`Failed to download generated video from Gemini URI (${resp.status}).`);
      }
      const arrayBuf = await resp.arrayBuffer();
      return {
        buffer: Buffer.from(arrayBuf),
        mimeType: videoPart.mime_type || 'video/mp4',
        interactionId: interaction.id ?? null,
        providerMeta: `gemini-omni-1.2-flash URI download`,
      };
    }

    throw new Error(
      'Google Omni Flash completed without returning video bytes. Verify your GEMINI_API_KEY has paid tier access for gemini-omni-1.2-flash.'
    );
  } catch (err) {
    throw new Error(formatGeminiErrorMessage(err, 'video'));
  }
}
