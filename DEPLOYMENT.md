# PIXORA AI — Deployment Guide (GitHub, Vercel & External GPU Worker)

## 1. Security & Secrets Rules

Never commit `.env`, SQLite database files (`data/`), or user media (`storage/`) to GitHub. Ensure `.gitignore` excludes `.env`, `data/`, `storage/`, and `dist/`.

Required environment variables (configured in Vercel Project Settings -> Environment Variables):

- `GEMINI_API_KEY`: Server-side Gemini API key (paid billing tier required for `gemini-omni-1.2-flash` video synthesis).
- `SESSION_SECRET`: 32+ byte random string for HMAC token signing.
- `ADMIN_BOOTSTRAP_PASSCODE`: Optional passcode required to claim the initial Admin account.
- `HF_API_TOKEN`: Optional Hugging Face token for open-source Free Mode models (`Wan 2.1`, `LTX-Video`).
- `GPU_WORKER_URL`: HTTPS URL of your dedicated FFmpeg & GPU processing worker.
- `GPU_WORKER_SECRET`: Shared Bearer secret authenticating Vercel API requests to the GPU worker.
- `GOOGLE_CLIENT_ID`: Optional Google OAuth 2.0 Client ID for Google Sign-In.
- `DATABASE_URL` & `STORAGE_*`: Required when running on stateless serverless hosts (Supabase/PostgreSQL + S3/Cloudflare R2). Apply `docs/schema.sql` to your PostgreSQL database.

## 2. Why Long Video & FFmpeg Run on a Separate Worker

Vercel serverless functions enforce strict execution timeouts and lack persistent disk or native GPU access. Never execute long-running diffusion inference or multi-minute FFmpeg encoding inside a serverless function:

1. Deploy the web application & short API endpoints to Vercel (`vercel.json`).
2. Deploy `worker/ffmpeg-worker.ts` on a dedicated container or GPU host (RunPod, Modal, Railway, Fly.io, or AWS EC2 with `ffmpeg` and CUDA installed).
3. Point `GPU_WORKER_URL` in Vercel to the worker's HTTPS endpoint and set matching `GPU_WORKER_SECRET` values on both sides.

## 3. GitHub + Vercel Deployment Steps

1. Push this repository to GitHub (`git push origin main`).
2. Import the repository in Vercel and configure all server-only environment variables above.
3. Set Build Command to `npm run build` and Output Directory to `dist`.
4. After deployment, navigate to `/admin` to claim your administrator account, verify provider health under **Admin > Providers**, and configure Free Mode daily limits.
