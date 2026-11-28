import fs from 'node:fs';
import { db } from '../db.ts';
import { validateExternalEndpointUrl } from '../security.ts';
import { buildUnifiedVideoPrompt } from './geminiProvider.ts';
import type { ClipGenerationInput, ClipGenerationResult } from './types.ts';

function getProviderRecord(providerId: string): {
  endpoint_url: string | null;
  api_key_encrypted: string | null;
  env_key_name: string;
} {
  const row = db
    .prepare('SELECT endpoint_url, api_key_encrypted, env_key_name FROM ai_providers WHERE id = ?')
    .get(providerId);
  if (!row) {
    throw new Error(`Provider "${providerId}" is not registered.`);
  }
  return {
    endpoint_url: row.endpoint_url ? String(row.endpoint_url) : null,
    api_key_encrypted: row.api_key_encrypted ? String(row.api_key_encrypted) : null,
    env_key_name: String(row.env_key_name),
  };
}

export async function generateClipWithHuggingFace(
  input: ClipGenerationInput
): Promise<ClipGenerationResult> {
  const provider = getProviderRecord(input.providerId);
  const token = process.env.HF_API_TOKEN || provider.api_key_encrypted;
  if (!token || !token.trim()) {
    throw new Error(
      'Hugging Face Free/Open-Source adapter requires HF_API_TOKEN in environment variables or Admin > Providers.'
    );
  }

  const hfModelRepo =
    input.modelId === 'ltx-video-open'
      ? 'Lightricks/LTX-Video'
      : 'Wan-AI/Wan2.1-T2V-14B';

  const endpoint = `https://router.huggingface.co/hf-inference/models/${hfModelRepo}`;
  const prompt = buildUnifiedVideoPrompt(input.promptSpec);

  const response = await fetch(endpoint, {
    method: 'POST',
    headers: {
      Authorization: `Bearer ${token.trim()}`,
      'Content-Type': 'application/json',
    },
    body: JSON.stringify({
      inputs: prompt,
      parameters: {
        num_frames: Math.min(81, Math.max(25, input.durationSeconds * 8)),
      },
    }),
  });

  if (!response.ok) {
    const text = await response.text().catch(() => '');
    throw new Error(
      `Hugging Face Inference API returned HTTP ${response.status}: ${text.slice(0, 240) || response.statusText}`
    );
  }

  const contentType = response.headers.get('content-type') || 'video/mp4';
  const buf = Buffer.from(await response.arrayBuffer());
  if (buf.length < 1024) {
    throw new Error('Hugging Face returned an empty or invalid video stream.');
  }

  return {
    buffer: buf,
    mimeType: contentType.includes('video') ? contentType : 'video/mp4',
    providerMeta: `huggingface:${hfModelRepo}`,
  };
}

export async function generateClipWithExternalEndpoint(
  input: ClipGenerationInput,
  mode: 'gpu-worker' | 'custom-rest'
): Promise<ClipGenerationResult> {
  const provider = getProviderRecord(input.providerId);
  const rawEndpoint =
    input.customEndpointUrl ||
    (mode === 'gpu-worker' ? process.env.GPU_WORKER_URL : null) ||
    provider.endpoint_url;

  if (!rawEndpoint || !rawEndpoint.trim()) {
    throw new Error(
      mode === 'gpu-worker'
        ? 'Self-Hosted GPU Worker is not configured. Set GPU_WORKER_URL in environment or configure the endpoint in Admin > Providers.'
        : 'Custom Video Provider Endpoint URL is not configured. Add a valid HTTPS endpoint in Settings or Admin > Providers.'
    );
  }

  const validatedUrl = validateExternalEndpointUrl(rawEndpoint);
  const secretToken =
    (mode === 'gpu-worker' ? process.env.GPU_WORKER_SECRET : process.env.CUSTOM_VIDEO_API_KEY) ||
    provider.api_key_encrypted ||
    '';

  const referenceImagesBase64 = input.referenceMedia
    .filter((m) => m.kind === 'image')
    .slice(0, 6)
    .map((m) => ({
      mimeType: m.mimeType,
      dataBase64: fs.readFileSync(m.filePath).toString('base64'),
    }));

  const headers: Record<string, string> = {
    'Content-Type': 'application/json',
  };
  if (secretToken.trim()) {
    headers['Authorization'] = `Bearer ${secretToken.trim()}`;
  }

  const response = await fetch(validatedUrl.toString(), {
    method: 'POST',
    headers,
    body: JSON.stringify({
      modelId: input.modelId,
      mode: input.mode,
      prompt: buildUnifiedVideoPrompt(input.promptSpec),
      promptSpec: input.promptSpec,
      durationSeconds: input.durationSeconds,
      resolution: input.resolution,
      aspectRatio: input.aspectRatio,
      customWidth: input.customWidth,
      customHeight: input.customHeight,
      referenceImages: referenceImagesBase64,
    }),
  });

  if (!response.ok) {
    const errText = await response.text().catch(() => '');
    throw new Error(
      `External GPU/REST provider returned HTTP ${response.status}: ${errText.slice(0, 240) || response.statusText}`
    );
  }

  const contentType = response.headers.get('content-type') || '';
  if (contentType.includes('application/json')) {
    const json = (await response.json()) as {
      videoBase64?: string;
      videoUrl?: string;
      mimeType?: string;
      error?: string;
    };
    if (json.error) {
      throw new Error(json.error);
    }
    if (json.videoBase64) {
      return {
        buffer: Buffer.from(json.videoBase64, 'base64'),
        mimeType: json.mimeType || 'video/mp4',
        providerMeta: `${mode}:${validatedUrl.host}`,
      };
    }
    if (json.videoUrl) {
      const dlUrl = validateExternalEndpointUrl(json.videoUrl);
      const videoResp = await fetch(dlUrl.toString());
      if (!videoResp.ok) {
        throw new Error(`Failed to fetch external video URL (${videoResp.status}).`);
      }
      return {
        buffer: Buffer.from(await videoResp.arrayBuffer()),
        mimeType: json.mimeType || 'video/mp4',
        providerMeta: `${mode}:${validatedUrl.host}`,
      };
    }
    throw new Error('External provider JSON response did not contain videoBase64 or videoUrl.');
  }

  const buf = Buffer.from(await response.arrayBuffer());
  return {
    buffer: buf,
    mimeType: contentType.includes('video') ? contentType : 'video/mp4',
    providerMeta: `${mode}:${validatedUrl.host}`,
  };
}
