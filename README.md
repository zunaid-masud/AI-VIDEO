# PIXORA AI — Create Beyond Imagination

Production-grade full-stack AI video generation platform featuring 9 studio modes, a 12-field cinema prompt architecture, Gemini-powered Prompt Enhancer & Storyboard Planner, modular AI provider adapters (Google Veo / Omni Flash, Hugging Face open-source models, Self-Hosted GPU Workers, Custom REST endpoints), an FFmpeg multi-track Video Editor, bilingual English & বাংলা support, USD & BDT pricing, and a protected Admin Control Plane.

## Architecture Overview

- **Frontend**: React 19, TypeScript, Tailwind CSS v4, custom SVG branding, 21 routed pages.
- **Backend API (`server.ts`)**: Express server with `scrypt` password hashing, `HttpOnly` + `Bearer` session authentication, SSRF-protected external provider adapters, and local SQLite persistence (`node:sqlite` in `./data/pixora.db`) plus PostgreSQL/Supabase schema (`docs/schema.sql`).
- **AI Providers (`server/providers/`)**:
  - `geminiProvider.ts`: Server-side `@google/genai` integration for Prompt Enhancement (`gemini-4-hydrogen`), Multi-Scene Storyboard Decomposition, and Video Generation (`gemini-omni-1.2-flash` via Interactions API).
  - `externalProviders.ts`: Hugging Face Inference API (`HF_API_TOKEN`), Self-Hosted GPU Worker (`GPU_WORKER_URL`), and user/admin custom HTTPS endpoints.
- **Video Processing (`server/ffmpeg.ts` & `worker/ffmpeg-worker.ts`)**: Server-side FFmpeg timeline trimming, fade transitions, audio/voiceover mixing, SRT subtitle burn-in, text overlays, image-sequence compiling, and multi-scene concatenation.

## Local Development

1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy environment template and configure secrets:
   ```bash
   cp .env.example .env
   ```
3. Ensure `ffmpeg` is installed on your PATH (or configure `GPU_WORKER_URL`).
4. Start the full-stack server on port `3000`:
   ```bash
   npm run dev
   ```
5. Visit `http://localhost:3000/admin` on first run to claim your initial administrator account (or set `ADMIN_BOOTSTRAP_PASSCODE` in `.env`).

## Production Build

```bash
npm run lint
npm run build
npm start
```

See `DEPLOYMENT.md` for GitHub, Vercel, and external GPU/FFmpeg worker deployment instructions.
