/**
 * Standalone GPU / FFmpeg Processing Worker for PIXORA AI.
 * Deploy this service on a dedicated GPU host (RunPod, Modal, AWS EC2, Railway, or Fly.io)
 * when deploying the web frontend & short API routes to Vercel Serverless Functions.
 */
import 'dotenv/config';
import express from 'express';
import crypto from 'node:crypto';
import { compileVideoTimeline } from '../server/ffmpeg.ts';

const WORKER_PORT = Number(process.env.WORKER_PORT || 4000);
const WORKER_SECRET = process.env.GPU_WORKER_SECRET || '';

const app = express();
app.use(express.json({ limit: '100mb' }));

app.use((req, res, next) => {
  if (req.path === '/health') {
    next();
    return;
  }
  if (WORKER_SECRET) {
    const auth = req.headers.authorization || '';
    if (auth !== `Bearer ${WORKER_SECRET}`) {
      res.status(401).json({ error: 'Unauthorized worker request.' });
      return;
    }
  }
  next();
});

app.get('/health', (_req, res) => {
  res.json({ status: 'ok', worker: 'pixora-gpu-ffmpeg-worker' });
});

app.post('/generate', async (req, res) => {
  const { modelId, prompt, durationSeconds, resolution, aspectRatio } = req.body as {
    modelId?: string;
    prompt?: string;
    durationSeconds?: number;
    resolution?: string;
    aspectRatio?: string;
  };
  if (!prompt) {
    res.status(400).json({ error: 'Missing prompt.' });
    return;
  }
  // Connect your local Diffusers / ComfyUI / vLLM-Video pipeline here.
  res.status(501).json({
    error: `GPU Worker received request (${modelId}, ${durationSeconds}s, ${resolution}, ${aspectRatio}), but no local CUDA diffusion runner is attached in this starter worker.`,
    requestId: crypto.randomUUID(),
  });
});

app.post('/merge', async (req, res) => {
  try {
    const result = await compileVideoTimeline(req.body);
    res.json({ success: true, ...result });
  } catch (err) {
    res.status(500).json({ error: err instanceof Error ? err.message : 'Worker FFmpeg error' });
  }
});

app.listen(WORKER_PORT, '0.0.0.0', () => {
  console.log(`PIXORA external GPU/FFmpeg worker listening on port ${WORKER_PORT}`);
});
