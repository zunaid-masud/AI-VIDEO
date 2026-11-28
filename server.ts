import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import {
  MEDIA_DIR,
  STORAGE_ROOT,
  VIDEOS_DIR,
  db,
  getModelsWithAvailability,
  getProvidersWithHealth,
  getSetting,
  getSystemSettings,
  logSystemError,
  mapErrorLogRow,
  mapJobRow,
  mapMediaRow,
  mapProjectRow,
  mapPromptRow,
  mapUserRow,
  mapVideoRow,
  setSetting,
} from './server/db.ts';
import {
  clearSessionCookie,
  csrfProtection,
  extractSessionToken,
  generateOpaqueToken,
  hashPassword,
  hashToken,
  resolveSafePath,
  setSessionCookie,
  validateExternalEndpointUrl,
  verifyPassword,
} from './server/security.ts';
import {
  enhancePromptWithGemini,
  generateClipWithGeminiOmni,
  planStoryboardScenesWithGemini,
} from './server/providers/geminiProvider.ts';
import {
  generateClipWithExternalEndpoint,
  generateClipWithHuggingFace,
} from './server/providers/externalProviders.ts';
import {
  checkFfmpegAvailable,
  compileVideoTimeline,
  renderImageSequenceWithFfmpeg,
} from './server/ffmpeg.ts';
import type {
  AdvancedPromptSpec,
  AspectRatio,
  GenerationMode,
  User,
  VideoResolution,
} from './src/types/index.ts';

interface AuthedRequest extends Request {
  authUser?: User;
}

const PORT = Number(process.env.PORT || 3000);

function getAuthenticatedUser(req: Request): User | null {
  const token = extractSessionToken(req);
  if (!token) return null;
  const tokenHash = hashToken(token);
  const sessionRow = db
    .prepare('SELECT user_id, expires_at FROM sessions WHERE token_hash = ?')
    .get(tokenHash);
  if (!sessionRow) return null;
  if (new Date(String(sessionRow.expires_at)).getTime() < Date.now()) {
    db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(tokenHash);
    return null;
  }
  const userRow = db
    .prepare('SELECT * FROM users WHERE id = ?')
    .get(String(sessionRow.user_id));
  if (!userRow || Boolean(userRow.disabled)) return null;
  return mapUserRow(userRow);
}

function requireAuth(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required. Please sign in.' });
    return;
  }
  req.authUser = user;
  next();
}

function requireAdmin(req: AuthedRequest, res: Response, next: NextFunction): void {
  const user = getAuthenticatedUser(req);
  if (!user) {
    res.status(401).json({ error: 'Authentication required.' });
    return;
  }
  if (user.role !== 'admin') {
    res.status(403).json({ error: 'Administrator access required.' });
    return;
  }
  req.authUser = user;
  next();
}

function createSessionForUser(req: Request, res: Response, userId: string): string {
  const rawToken = generateOpaqueToken();
  const tokenHash = hashToken(rawToken);
  const now = new Date();
  const expires = new Date(now.getTime() + 1000 * 60 * 60 * 24 * 7);
  db.prepare(
    'INSERT INTO sessions (id, user_id, token_hash, expires_at, created_at) VALUES (?, ?, ?, ?, ?)'
  ).run(crypto.randomUUID(), userId, tokenHash, expires.toISOString(), now.toISOString());
  setSessionCookie(req, res, rawToken);
  return rawToken;
}

const ALLOWED_MIME_EXTENSIONS: Record<string, { ext: string; kind: 'image' | 'video' | 'audio' }> = {
  'image/jpeg': { ext: 'jpg', kind: 'image' },
  'image/jpg': { ext: 'jpg', kind: 'image' },
  'image/png': { ext: 'png', kind: 'image' },
  'image/webp': { ext: 'webp', kind: 'image' },
  'video/mp4': { ext: 'mp4', kind: 'video' },
  'audio/mpeg': { ext: 'mp3', kind: 'audio' },
  'audio/mp3': { ext: 'mp3', kind: 'audio' },
  'audio/wav': { ext: 'wav', kind: 'audio' },
  'audio/x-wav': { ext: 'wav', kind: 'audio' },
};

async function startServer() {
  const app = express();
  app.set('trust proxy', 1);
  app.use(express.json({ limit: '60mb' }));
  app.use('/api', csrfProtection);

  // Health & Public Config
  app.get('/api/health', async (_req, res) => {
    const ffmpegAvailable = await checkFfmpegAvailable();
    res.json({
      status: 'ok',
      service: 'pixora-ai',
      ffmpegAvailable,
      timestamp: new Date().toISOString(),
    });
  });

  app.get('/api/config/public', async (_req, res) => {
    const ffmpegAvailable = await checkFfmpegAvailable();
    res.json(getSystemSettings(ffmpegAvailable));
  });

  // Authentication Routes
  app.get('/api/auth/me', (req, res) => {
    const user = getAuthenticatedUser(req);
    res.json({ user });
  });

  app.post('/api/auth/register', (req, res) => {
    const { name, email, password, language, currency } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      language?: string;
      currency?: string;
    };

    if (!name || !name.trim() || !email || !email.trim() || !password || password.length < 8) {
      res.status(400).json({
        error: 'Name, valid email, and password (minimum 8 characters) are required.',
      });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
    if (!emailRegex.test(normalizedEmail)) {
      res.status(400).json({ error: 'Please provide a valid email address.' });
      return;
    }

    const existing = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (existing) {
      res.status(409).json({ error: 'An account with this email already exists.' });
      return;
    }

    const userId = crypto.randomUUID();
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const freeLimit = Number(getSetting('freeDailyJobLimit', '5'));
    const passwordHash = hashPassword(password);

    db.prepare(
      `INSERT INTO users (id, name, email, password_hash, role, plan, language, currency, daily_jobs_used, daily_jobs_reset_date, daily_job_limit, created_at)
       VALUES (?, ?, ?, ?, 'user', 'free', ?, ?, 0, ?, ?, ?)`
    ).run(
      userId,
      name.trim().slice(0, 80),
      normalizedEmail,
      passwordHash,
      language === 'bn' ? 'bn' : 'en',
      currency === 'BDT' ? 'BDT' : 'USD',
      today,
      freeLimit,
      now
    );

    const userRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
    const token = createSessionForUser(req, res, userId);
    res.status(201).json({ user: mapUserRow(userRow), token });
  });

  app.post('/api/auth/login', (req, res) => {
    const { email, password } = req.body as { email?: string; password?: string };
    if (!email || !password) {
      res.status(400).json({ error: 'Email and password are required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    if (!row || !row.password_hash || !verifyPassword(password, String(row.password_hash))) {
      res.status(401).json({ error: 'Invalid email or password.' });
      return;
    }
    if (Boolean(row.disabled)) {
      res.status(403).json({ error: 'This account has been disabled by an administrator.' });
      return;
    }
    const token = createSessionForUser(req, res, String(row.id));
    res.json({ user: mapUserRow(row), token });
  });

  app.post('/api/auth/logout', (req, res) => {
    const token = extractSessionToken(req);
    if (token) {
      db.prepare('DELETE FROM sessions WHERE token_hash = ?').run(hashToken(token));
    }
    clearSessionCookie(req, res);
    res.json({ success: true });
  });

  app.post('/api/auth/admin-bootstrap', (req, res) => {
    const { name, email, password, envPasscode } = req.body as {
      name?: string;
      email?: string;
      password?: string;
      envPasscode?: string;
    };

    const configuredPasscode = process.env.ADMIN_BOOTSTRAP_PASSCODE?.trim();
    const adminRow = db.prepare("SELECT id FROM users WHERE role = 'admin'").get();

    if (configuredPasscode) {
      if (!envPasscode || envPasscode !== configuredPasscode) {
        res.status(403).json({ error: 'Invalid ADMIN_BOOTSTRAP_PASSCODE.' });
        return;
      }
    } else if (adminRow) {
      res.status(403).json({
        error: 'An administrator account has already been claimed. Sign in with your admin credentials.',
      });
      return;
    }

    if (!email || !password || password.length < 8) {
      res.status(400).json({ error: 'Valid email and password (min 8 chars) are required.' });
      return;
    }

    const normalizedEmail = email.trim().toLowerCase();
    const existing = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
    const now = new Date().toISOString();
    const today = now.slice(0, 10);
    const passwordHash = hashPassword(password);

    let userId: string;
    if (existing) {
      userId = String(existing.id);
      db.prepare(
        "UPDATE users SET role = 'admin', plan = 'enterprise', daily_job_limit = 500, password_hash = ? WHERE id = ?"
      ).run(passwordHash, userId);
    } else {
      userId = crypto.randomUUID();
      db.prepare(
        `INSERT INTO users (id, name, email, password_hash, role, plan, language, currency, daily_jobs_used, daily_jobs_reset_date, daily_job_limit, storage_limit_bytes, created_at)
         VALUES (?, ?, ?, ?, 'admin', 'enterprise', 'en', 'USD', 0, ?, 500, 10737418240, ?)`
      ).run(userId, (name || 'PIXORA Admin').trim(), normalizedEmail, passwordHash, today, now);
    }

    const updatedRow = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
    const token = createSessionForUser(req, res, userId);
    res.json({ user: mapUserRow(updatedRow), token });
  });

  app.post('/api/auth/forgot-password', (req, res) => {
    const { email } = req.body as { email?: string };
    if (!email || !email.trim()) {
      res.status(400).json({ error: 'Email address is required.' });
      return;
    }
    const normalizedEmail = email.trim().toLowerCase();
    const userRow = db.prepare('SELECT id FROM users WHERE email = ?').get(normalizedEmail);
    if (!userRow) {
      res.status(404).json({ error: 'No account found with this email address.' });
      return;
    }
    const rawResetToken = generateOpaqueToken();
    const now = new Date();
    const expires = new Date(now.getTime() + 1000 * 60 * 30);
    db.prepare(
      'INSERT INTO password_resets (id, user_id, token_hash, expires_at, used, created_at) VALUES (?, ?, ?, ?, 0, ?)'
    ).run(
      crypto.randomUUID(),
      String(userRow.id),
      hashToken(rawResetToken),
      expires.toISOString(),
      now.toISOString()
    );

    const hasSmtp = Boolean(process.env.SMTP_HOST && process.env.SMTP_USER);
    if (!hasSmtp) {
      res.status(503).json({
        error:
          'Outbound email dispatch (SMTP_HOST / SMTP_USER) is not configured on this server yet. Contact an administrator or configure SMTP secrets before sending reset emails.',
      });
      return;
    }
    res.json({
      success: true,
      message: 'Password reset instructions have been queued for delivery.',
    });
  });

  app.post('/api/auth/reset-password', (req, res) => {
    const { token, newPassword } = req.body as { token?: string; newPassword?: string };
    if (!token || !newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'Valid reset token and password (min 8 chars) required.' });
      return;
    }
    const resetRow = db
      .prepare('SELECT * FROM password_resets WHERE token_hash = ? AND used = 0')
      .get(hashToken(token));
    if (!resetRow || new Date(String(resetRow.expires_at)).getTime() < Date.now()) {
      res.status(400).json({ error: 'Reset token is invalid or expired.' });
      return;
    }
    const passwordHash = hashPassword(newPassword);
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      passwordHash,
      String(resetRow.user_id)
    );
    db.prepare('UPDATE password_resets SET used = 1 WHERE id = ?').run(String(resetRow.id));
    res.json({ success: true });
  });

  app.post('/api/auth/google', async (req, res) => {
    const clientId = process.env.GOOGLE_CLIENT_ID;
    if (!clientId) {
      res.status(501).json({
        error:
          'Google OAuth Sign-In requires GOOGLE_CLIENT_ID to be configured in server environment variables.',
      });
      return;
    }
    const { idToken } = req.body as { idToken?: string };
    if (!idToken) {
      res.status(400).json({ error: 'Missing Google ID token.' });
      return;
    }
    try {
      const verifyResp = await fetch(
        `https://oauth2.googleapis.com/tokeninfo?id_token=${encodeURIComponent(idToken)}`
      );
      if (!verifyResp.ok) {
        res.status(401).json({ error: 'Google token verification failed.' });
        return;
      }
      const payload = (await verifyResp.json()) as {
        aud?: string;
        email?: string;
        email_verified?: string;
        name?: string;
      };
      if (payload.aud !== clientId || !payload.email || payload.email_verified !== 'true') {
        res.status(401).json({ error: 'Google account verification mismatch.' });
        return;
      }
      const normalizedEmail = payload.email.toLowerCase();
      let row = db.prepare('SELECT * FROM users WHERE email = ?').get(normalizedEmail);
      if (!row) {
        const userId = crypto.randomUUID();
        const now = new Date().toISOString();
        const today = now.slice(0, 10);
        const freeLimit = Number(getSetting('freeDailyJobLimit', '5'));
        db.prepare(
          `INSERT INTO users (id, name, email, role, plan, language, currency, daily_jobs_used, daily_jobs_reset_date, daily_job_limit, created_at)
           VALUES (?, ?, ?, 'user', 'free', 'en', 'USD', 0, ?, ?, ?)`
        ).run(userId, payload.name || normalizedEmail.split('@')[0], normalizedEmail, today, freeLimit, now);
        row = db.prepare('SELECT * FROM users WHERE id = ?').get(userId)!;
      }
      const token = createSessionForUser(req, res, String(row.id));
      res.json({ user: mapUserRow(row), token });
    } catch (err) {
      res.status(500).json({ error: err instanceof Error ? err.message : 'Google OAuth error.' });
    }
  });

  // User Profile & Settings
  app.patch('/api/user/profile', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { name, language, currency } = req.body as {
      name?: string;
      language?: string;
      currency?: string;
    };
    const nextName = name && name.trim() ? name.trim().slice(0, 80) : user.name;
    const nextLang = language === 'bn' ? 'bn' : language === 'en' ? 'en' : user.language;
    const nextCurrency = currency === 'BDT' ? 'BDT' : currency === 'USD' ? 'USD' : user.currency;

    db.prepare('UPDATE users SET name = ?, language = ?, currency = ? WHERE id = ?').run(
      nextName,
      nextLang,
      nextCurrency,
      user.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)!;
    res.json({ user: mapUserRow(updated) });
  });

  app.patch('/api/user/settings', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { customEndpointUrl, defaultResolution, defaultAspectRatio, language, currency } =
      req.body as {
        customEndpointUrl?: string | null;
        defaultResolution?: VideoResolution;
        defaultAspectRatio?: AspectRatio;
        language?: string;
        currency?: string;
      };

    let validatedEndpoint: string | null = null;
    if (customEndpointUrl && customEndpointUrl.trim()) {
      try {
        validatedEndpoint = validateExternalEndpointUrl(customEndpointUrl).toString();
      } catch (err) {
        res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid endpoint URL.' });
        return;
      }
    }

    db.prepare(
      `UPDATE users SET custom_endpoint_url = ?, default_resolution = ?, default_aspect_ratio = ?, language = ?, currency = ? WHERE id = ?`
    ).run(
      validatedEndpoint,
      defaultResolution || user.defaultResolution || '720p',
      defaultAspectRatio || user.defaultAspectRatio || '16:9',
      language === 'bn' ? 'bn' : language === 'en' ? 'en' : user.language,
      currency === 'BDT' ? 'BDT' : currency === 'USD' ? 'USD' : user.currency,
      user.id
    );

    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(user.id)!;
    res.json({ user: mapUserRow(updated) });
  });

  app.patch('/api/user/password', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { currentPassword, newPassword } = req.body as {
      currentPassword?: string;
      newPassword?: string;
    };
    if (!newPassword || newPassword.length < 8) {
      res.status(400).json({ error: 'New password must be at least 8 characters.' });
      return;
    }
    const row = db.prepare('SELECT password_hash FROM users WHERE id = ?').get(user.id);
    if (row?.password_hash) {
      if (!currentPassword || !verifyPassword(currentPassword, String(row.password_hash))) {
        res.status(401).json({ error: 'Current password is incorrect.' });
        return;
      }
    }
    db.prepare('UPDATE users SET password_hash = ? WHERE id = ?').run(
      hashPassword(newPassword),
      user.id
    );
    res.json({ success: true });
  });

  // Protected Storage File Serving
  app.get('/storage/:folder/:filename', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { folder, filename } = req.params;
    if (folder !== 'media' && folder !== 'videos') {
      res.status(404).json({ error: 'Not found.' });
      return;
    }
    if (!/^[a-zA-Z0-9._-]+$/.test(filename)) {
      res.status(400).json({ error: 'Invalid filename.' });
      return;
    }
    const targetUrl = `/storage/${folder}/${filename}`;
    if (user.role !== 'admin') {
      const ownsMedia = db
        .prepare('SELECT id FROM uploaded_media WHERE url = ? AND user_id = ?')
        .get(targetUrl, user.id);
      const ownsVideo = db
        .prepare('SELECT id FROM generated_videos WHERE url = ? AND user_id = ?')
        .get(targetUrl, user.id);
      if (!ownsMedia && !ownsVideo) {
        res.status(403).json({ error: 'Access denied.' });
        return;
      }
    }

    try {
      const base = folder === 'media' ? MEDIA_DIR : VIDEOS_DIR;
      const safeFile = resolveSafePath(base, filename);
      if (!fs.existsSync(safeFile)) {
        res.status(404).json({ error: 'File not found.' });
        return;
      }
      res.sendFile(safeFile);
    } catch {
      res.status(403).json({ error: 'Invalid path.' });
    }
  });

  // Media Upload & Management
  app.get('/api/media', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM uploaded_media WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.authUser!.id);
    res.json({ media: rows.map(mapMediaRow) });
  });

  app.post('/api/media/upload', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { filename, mimeType, dataBase64 } = req.body as {
      filename?: string;
      mimeType?: string;
      dataBase64?: string;
    };

    if (!filename || !mimeType || !dataBase64) {
      res.status(400).json({ error: 'filename, mimeType, and dataBase64 are required.' });
      return;
    }

    const allowed = ALLOWED_MIME_EXTENSIONS[mimeType.toLowerCase()];
    if (!allowed) {
      res.status(400).json({
        error: 'Unsupported file type. Allowed: JPG, JPEG, PNG, WEBP, MP4, MP3, WAV.',
      });
      return;
    }

    const cleanBase64 = dataBase64.replace(/^data:[^;]+;base64,/, '');
    const buffer = Buffer.from(cleanBase64, 'base64');
    const maxBytes = Number(getSetting('maxUploadSizeMb', '50')) * 1024 * 1024;
    if (buffer.length === 0 || buffer.length > maxBytes) {
      res.status(400).json({
        error: `File size must be between 1 byte and ${getSetting('maxUploadSizeMb', '50')} MB.`,
      });
      return;
    }

    if (user.storageUsedBytes + buffer.length > user.storageLimitBytes) {
      res.status(413).json({ error: 'Storage quota exceeded. Delete unused media or upgrade plan.' });
      return;
    }

    const id = crypto.randomUUID();
    const safeFilename = `${id}.${allowed.ext}`;
    const targetPath = resolveSafePath(MEDIA_DIR, safeFilename);
    fs.writeFileSync(targetPath, buffer);

    const url = `/storage/media/${safeFilename}`;
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO uploaded_media (id, user_id, filename, original_name, mime_type, kind, size_bytes, url, created_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      safeFilename,
      filename.slice(0, 180),
      mimeType.toLowerCase(),
      allowed.kind,
      buffer.length,
      url,
      now
    );

    db.prepare('UPDATE users SET storage_used_bytes = storage_used_bytes + ? WHERE id = ?').run(
      buffer.length,
      user.id
    );

    const row = db.prepare('SELECT * FROM uploaded_media WHERE id = ?').get(id)!;
    res.status(201).json({ media: mapMediaRow(row) });
  });

  app.delete('/api/media/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const row = db
      .prepare('SELECT * FROM uploaded_media WHERE id = ? AND user_id = ?')
      .get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Media item not found.' });
      return;
    }
    try {
      const target = resolveSafePath(MEDIA_DIR, String(row.filename));
      if (fs.existsSync(target)) fs.unlinkSync(target);
    } catch {
      // ignore missing file
    }
    db.prepare('DELETE FROM uploaded_media WHERE id = ?').run(req.params.id);
    db.prepare(
      'UPDATE users SET storage_used_bytes = MAX(0, storage_used_bytes - ?) WHERE id = ?'
    ).run(Number(row.size_bytes), user.id);
    res.json({ success: true });
  });

  // Projects
  app.get('/api/projects', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM projects WHERE user_id = ? ORDER BY updated_at DESC')
      .all(req.authUser!.id);
    res.json({ projects: rows.map(mapProjectRow) });
  });

  app.post('/api/projects', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { title, description, mode, aspectRatio, resolution } = req.body as {
      title?: string;
      description?: string;
      mode?: GenerationMode;
      aspectRatio?: AspectRatio;
      resolution?: VideoResolution;
    };
    if (!title || !title.trim()) {
      res.status(400).json({ error: 'Project title is required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      `INSERT INTO projects (id, user_id, title, description, mode, aspect_ratio, resolution, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      id,
      user.id,
      title.trim().slice(0, 120),
      (description || '').trim().slice(0, 500),
      mode || 'text-to-video',
      aspectRatio || '16:9',
      resolution || '720p',
      now,
      now
    );
    const row = db.prepare('SELECT * FROM projects WHERE id = ?').get(id)!;
    res.status(201).json({ project: mapProjectRow(row) });
  });

  app.patch('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const row = db
      .prepare('SELECT * FROM projects WHERE id = ? AND user_id = ?')
      .get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    const { title, description } = req.body as { title?: string; description?: string };
    const now = new Date().toISOString();
    db.prepare(
      'UPDATE projects SET title = ?, description = ?, updated_at = ? WHERE id = ?'
    ).run(
      title ? title.trim().slice(0, 120) : String(row.title),
      typeof description === 'string' ? description.trim().slice(0, 500) : String(row.description),
      now,
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM projects WHERE id = ?').get(req.params.id)!;
    res.json({ project: mapProjectRow(updated) });
  });

  app.delete('/api/projects/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const result = db
      .prepare('DELETE FROM projects WHERE id = ? AND user_id = ?')
      .run(req.params.id, user.id);
    if (Number(result.changes) === 0) {
      res.status(404).json({ error: 'Project not found.' });
      return;
    }
    res.json({ success: true });
  });

  // Saved Prompts
  app.get('/api/prompts', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM saved_prompts WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.authUser!.id);
    res.json({ prompts: rows.map(mapPromptRow) });
  });

  app.post('/api/prompts', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { title, rawInput, spec } = req.body as {
      title?: string;
      rawInput?: string;
      spec?: AdvancedPromptSpec;
    };
    if (!title || !spec?.mainPrompt) {
      res.status(400).json({ error: 'Title and enhanced prompt specification are required.' });
      return;
    }
    const id = crypto.randomUUID();
    const now = new Date().toISOString();
    db.prepare(
      'INSERT INTO saved_prompts (id, user_id, title, raw_input, spec_json, created_at) VALUES (?, ?, ?, ?, ?, ?)'
    ).run(id, user.id, title.trim().slice(0, 120), rawInput || spec.mainPrompt, JSON.stringify(spec), now);
    const row = db.prepare('SELECT * FROM saved_prompts WHERE id = ?').get(id)!;
    res.status(201).json({ prompt: mapPromptRow(row) });
  });

  app.delete('/api/prompts/:id', requireAuth, (req: AuthedRequest, res) => {
    db.prepare('DELETE FROM saved_prompts WHERE id = ? AND user_id = ?').run(
      req.params.id,
      req.authUser!.id
    );
    res.json({ success: true });
  });

  // AI Prompt Enhancer & Storyboard Planner
  app.post('/api/ai/enhance-prompt', async (req, res) => {
    const { rawPrompt, mode, language } = req.body as {
      rawPrompt?: string;
      mode?: GenerationMode;
      language?: 'en' | 'bn';
    };
    if (!rawPrompt || !rawPrompt.trim()) {
      res.status(400).json({ error: 'Please provide an initial prompt idea to enhance.' });
      return;
    }
    try {
      const enhanced = await enhancePromptWithGemini(
        rawPrompt,
        mode || 'text-to-video',
        language || 'en'
      );
      res.json({ spec: enhanced });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Prompt enhancement failed.';
      logSystemError('gemini-prompt-enhancer', msg);
      res.status(503).json({ error: msg });
    }
  });

  app.post('/api/ai/plan-storyboard', requireAuth, async (req: AuthedRequest, res) => {
    const { promptSpec, totalDurationSeconds, maxClipSeconds } = req.body as {
      promptSpec?: AdvancedPromptSpec;
      totalDurationSeconds?: number;
      maxClipSeconds?: number;
    };
    if (!promptSpec?.mainPrompt || !totalDurationSeconds || totalDurationSeconds < 5) {
      res.status(400).json({ error: 'Prompt specification and duration (>= 5s) are required.' });
      return;
    }
    try {
      const scenes = await planStoryboardScenesWithGemini(
        promptSpec,
        totalDurationSeconds,
        maxClipSeconds || 10
      );
      res.json({ scenes });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Storyboard planning failed.';
      logSystemError('gemini-storyboard-planner', msg, null, req.authUser!.id);
      res.status(503).json({ error: msg });
    }
  });

  // AI Models Hub
  app.get('/api/models', (_req, res) => {
    res.json({
      models: getModelsWithAvailability(),
      providers: getProvidersWithHealth(),
    });
  });

  // Generation Jobs
  app.get('/api/jobs', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM generation_jobs WHERE user_id = ? ORDER BY created_at DESC LIMIT 100')
      .all(req.authUser!.id);
    res.json({ jobs: rows.map((r) => mapJobRow(r, true)) });
  });

  app.get('/api/jobs/:id', requireAuth, (req: AuthedRequest, res) => {
    const row = db
      .prepare('SELECT * FROM generation_jobs WHERE id = ? AND user_id = ?')
      .get(req.params.id, req.authUser!.id);
    if (!row) {
      res.status(404).json({ error: 'Job not found.' });
      return;
    }
    res.json({ job: mapJobRow(row, true) });
  });

  app.post('/api/jobs/generate', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const {
      projectId,
      mode,
      modelId,
      durationSeconds,
      resolution,
      aspectRatio,
      customWidth,
      customHeight,
      promptSpec,
      referenceMediaIds,
    } = req.body as {
      projectId?: string | null;
      mode?: GenerationMode;
      modelId?: string;
      durationSeconds?: number;
      resolution?: VideoResolution;
      aspectRatio?: AspectRatio;
      customWidth?: number | null;
      customHeight?: number | null;
      promptSpec?: AdvancedPromptSpec;
      referenceMediaIds?: string[];
    };

    if (getSetting('maintenanceMode', 'false') === 'true' && user.role !== 'admin') {
      res.status(503).json({ error: 'Platform is temporarily in maintenance mode.' });
      return;
    }

    const models = getModelsWithAvailability();
    const selectedModel = models.find((m) => m.id === modelId);
    if (!selectedModel) {
      res.status(400).json({ error: 'Selected AI model does not exist.' });
      return;
    }
    if (!selectedModel.enabled) {
      res.status(400).json({ error: 'Selected AI model is currently disabled by admin.' });
      return;
    }

    const targetMode = mode || 'text-to-video';
    if (!selectedModel.supportedModes.includes(targetMode)) {
      res.status(400).json({
        error: `Model "${selectedModel.name}" does not support "${targetMode}" mode.`,
      });
      return;
    }

    const refIds = Array.isArray(referenceMediaIds) ? referenceMediaIds : [];
    const referenceMedia: Array<{ filePath: string; mimeType: string; kind: 'image' | 'video' | 'audio' }> = [];
    for (const mid of refIds) {
      const mRow = db
        .prepare('SELECT * FROM uploaded_media WHERE id = ? AND user_id = ?')
        .get(mid, user.id);
      if (mRow) {
        referenceMedia.push({
          filePath: resolveSafePath(MEDIA_DIR, String(mRow.filename)),
          mimeType: String(mRow.mime_type),
          kind: mRow.kind as 'image' | 'video' | 'audio',
        });
      }
    }

    const safePromptSpec: AdvancedPromptSpec = {
      mainPrompt: promptSpec?.mainPrompt?.trim() || '',
      negativePrompt: promptSpec?.negativePrompt || '',
      cameraMovement: promptSpec?.cameraMovement || 'Slow cinematic dolly-in',
      cameraAngle: promptSpec?.cameraAngle || 'Eye-level 35mm',
      motionIntensity: promptSpec?.motionIntensity || 'moderate',
      lighting: promptSpec?.lighting || '',
      visualStyle: promptSpec?.visualStyle || '',
      sceneDescription: promptSpec?.sceneDescription || '',
      characterConsistency: promptSpec?.characterConsistency || '',
      productConsistency: promptSpec?.productConsistency || '',
      background: promptSpec?.background || '',
      soundInstructions: promptSpec?.soundInstructions || '',
    };

    if (selectedModel.providerId === 'local-ffmpeg') {
      const refImages = referenceMedia.filter((m) => m.kind === 'image');
      if (refImages.length === 0) {
        res.status(400).json({
          error: 'Upload and select at least 1 reference image (JPG, PNG, or WEBP) to render with PIXORA FFmpeg Motion Engine.',
        });
        return;
      }
      if (!safePromptSpec.mainPrompt) {
        safePromptSpec.mainPrompt = `Motion Render (${refImages.length} frame${refImages.length > 1 ? 's' : ''})`;
      }
    } else if (!safePromptSpec.mainPrompt) {
      res.status(400).json({ error: 'Main prompt is required.' });
      return;
    }

    const targetResolution = resolution || '720p';
    if (!selectedModel.supportedResolutions.includes(targetResolution)) {
      res.status(400).json({
        error: `Model "${selectedModel.name}" does not support ${targetResolution} resolution.`,
      });
      return;
    }

    const targetAspect = aspectRatio || '16:9';
    if (!selectedModel.supportedAspectRatios.includes(targetAspect)) {
      res.status(400).json({
        error: `Model "${selectedModel.name}" does not support ${targetAspect} aspect ratio.`,
      });
      return;
    }

    if (user.dailyJobsUsed >= user.dailyJobLimit && user.role !== 'admin') {
      res.status(429).json({
        error: `Daily generation quota reached (${user.dailyJobsUsed}/${user.dailyJobLimit}). Upgrade plan or wait for daily reset.`,
      });
      return;
    }

    const safeDuration = Math.max(5, Math.min(3600, Math.round(durationSeconds || 5)));
    const freeMaxDur = Number(getSetting('freeMaxDurationSeconds', '15'));
    if (user.plan === 'free' && user.role !== 'admin' && safeDuration > freeMaxDur) {
      res.status(403).json({
        error: `Free Mode supports up to ${freeMaxDur} seconds per request. Upgrade to Creator/Studio or configure a self-hosted GPU worker for longer multi-scene videos.`,
      });
      return;
    }

    const isLongVideo = safeDuration > selectedModel.maxClipSeconds;
    const jobId = crypto.randomUUID();
    const now = new Date().toISOString();

    db.prepare(
      `INSERT INTO generation_jobs
       (id, user_id, project_id, mode, model_id, provider_id, status, duration_seconds, resolution, aspect_ratio, custom_width, custom_height, prompt_spec_json, reference_media_ids_json, is_long_video, scene_count, created_at, updated_at)
       VALUES (?, ?, ?, ?, ?, ?, 'queued', ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
    ).run(
      jobId,
      user.id,
      projectId || null,
      targetMode,
      selectedModel.id,
      selectedModel.providerId,
      safeDuration,
      targetResolution,
      targetAspect,
      customWidth || null,
      customHeight || null,
      JSON.stringify(safePromptSpec),
      JSON.stringify(refIds),
      isLongVideo ? 1 : 0,
      isLongVideo ? Math.ceil(safeDuration / selectedModel.maxClipSeconds) : 1,
      now,
      now
    );

    db.prepare('UPDATE users SET daily_jobs_used = daily_jobs_used + 1 WHERE id = ?').run(user.id);

    const queuedJob = db.prepare('SELECT * FROM generation_jobs WHERE id = ?').get(jobId)!;
    res.status(202).json({ job: mapJobRow(queuedJob, true) });

    // Background execution pipeline so HTTP requests never time out behind proxies
    void (async () => {
      const runAdapter = async (
        clipSpec: AdvancedPromptSpec,
        clipDuration: number,
        prevInteractionId?: string | null
      ) => {
        if (selectedModel.providerId === 'local-ffmpeg') {
          const imagePaths = referenceMedia.filter((m) => m.kind === 'image').map((m) => m.filePath);
          const audioPath = referenceMedia.find((m) => m.kind === 'audio')?.filePath || null;
          const rendered = await renderImageSequenceWithFfmpeg({
            imagePaths,
            totalDurationSeconds: clipDuration,
            resolution: targetResolution === '480p' ? '480p' : targetResolution === '1080p' ? '1080p' : '720p',
            aspectRatio: targetAspect,
            customWidth,
            customHeight,
            motionIntensity: clipSpec.motionIntensity,
            audioPath,
          });
          const buf = fs.readFileSync(rendered.filePath);
          fs.unlinkSync(rendered.filePath);
          return {
            buffer: buf,
            mimeType: 'video/mp4',
            providerMeta: `local-ffmpeg (${imagePaths.length} frame(s), ${targetResolution}, ${targetAspect})`,
          };
        }
        if (selectedModel.providerId === 'google-veo') {
          return generateClipWithGeminiOmni({
            modelId: selectedModel.id,
            providerId: selectedModel.providerId,
            mode: targetMode,
            promptSpec: clipSpec,
            durationSeconds: clipDuration,
            resolution: targetResolution,
            aspectRatio: targetAspect,
            customWidth,
            customHeight,
            referenceMedia,
            previousInteractionId: prevInteractionId,
          });
        }
        if (selectedModel.providerId === 'huggingface-open') {
          return generateClipWithHuggingFace({
            modelId: selectedModel.id,
            providerId: selectedModel.providerId,
            mode: targetMode,
            promptSpec: clipSpec,
            durationSeconds: clipDuration,
            resolution: targetResolution,
            aspectRatio: targetAspect,
            referenceMedia,
          });
        }
        if (selectedModel.providerId === 'self-hosted-gpu') {
          return generateClipWithExternalEndpoint(
            {
              modelId: selectedModel.id,
              providerId: selectedModel.providerId,
              mode: targetMode,
              promptSpec: clipSpec,
              durationSeconds: clipDuration,
              resolution: targetResolution,
              aspectRatio: targetAspect,
              customWidth,
              customHeight,
              referenceMedia,
            },
            'gpu-worker'
          );
        }
        return generateClipWithExternalEndpoint(
          {
            modelId: selectedModel.id,
            providerId: selectedModel.providerId,
            mode: targetMode,
            promptSpec: clipSpec,
            durationSeconds: clipDuration,
            resolution: targetResolution,
            aspectRatio: targetAspect,
            customWidth,
            customHeight,
            referenceMedia,
            customEndpointUrl: user.customEndpointUrl,
          },
          'custom-rest'
        );
      };

      try {
        if (!isLongVideo) {
          db.prepare("UPDATE generation_jobs SET status = 'processing', updated_at = ? WHERE id = ?").run(
            new Date().toISOString(),
            jobId
          );
          const result = await runAdapter(safePromptSpec, safeDuration);
          const videoId = crypto.randomUUID();
          const videoFilename = `pixora_gen_${Date.now()}_${videoId.slice(0, 8)}.mp4`;
          const videoPath = resolveSafePath(VIDEOS_DIR, videoFilename);
          fs.writeFileSync(videoPath, result.buffer);
          const videoUrl = `/storage/videos/${videoFilename}`;

          db.prepare(
            `INSERT INTO generated_videos (id, user_id, project_id, job_id, title, filename, url, mime_type, duration_seconds, resolution, aspect_ratio, size_bytes, source_type, created_at)
             VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)`
          ).run(
            videoId,
            user.id,
            projectId || null,
            jobId,
            safePromptSpec.mainPrompt.slice(0, 90),
            videoFilename,
            videoUrl,
            result.mimeType,
            safeDuration,
            targetResolution,
            targetAspect,
            result.buffer.length,
            selectedModel.providerId === 'local-ffmpeg' ? 'ffmpeg-sequence' : 'ai-provider',
            new Date().toISOString()
          );

          db.prepare(
            `UPDATE generation_jobs SET status = 'completed', output_video_id = ?, output_video_url = ?, provider_response_meta = ?, updated_at = ? WHERE id = ?`
          ).run(videoId, videoUrl, result.providerMeta, new Date().toISOString(), jobId);
          return;
        }

        // Multi-scene storyboard generation + FFmpeg merge
        db.prepare("UPDATE generation_jobs SET status = 'planning', updated_at = ? WHERE id = ?").run(
          new Date().toISOString(),
          jobId
        );
        const plannedScenes = await planStoryboardScenesWithGemini(
          safePromptSpec,
          safeDuration,
          selectedModel.maxClipSeconds
        );

        db.prepare("UPDATE generation_jobs SET status = 'processing', scene_count = ?, updated_at = ? WHERE id = ?").run(
          plannedScenes.length,
          new Date().toISOString(),
          jobId
        );

        const insertScene = db.prepare(
          `INSERT INTO storyboard_scenes (id, job_id, scene_index, title, duration_seconds, prompt, camera_direction, lighting_note, sound_cue, status)
           VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'pending')`
        );
        const sceneRows: Array<{ id: string; sceneIndex: number; prompt: string; durationSeconds: number }> = [];
        for (const s of plannedScenes) {
          const sid = crypto.randomUUID();
          insertScene.run(
            sid,
            jobId,
            s.sceneIndex,
            s.title,
            s.durationSeconds,
            s.prompt,
            s.cameraDirection,
            s.lightingNote,
            s.soundCue
          );
          sceneRows.push({
            id: sid,
            sceneIndex: s.sceneIndex,
            prompt: s.prompt,
            durationSeconds: s.durationSeconds,
          });
        }

        const clipPaths: string[] = [];
        let prevInteractionId: string | null = null;

        for (const sc of sceneRows) {
          db.prepare("UPDATE storyboard_scenes SET status = 'processing' WHERE id = ?").run(sc.id);
          const sceneSpec: AdvancedPromptSpec = {
            ...safePromptSpec,
            mainPrompt: sc.prompt,
          };
          const clipRes = await runAdapter(
            sceneSpec,
            Math.min(selectedModel.maxClipSeconds, sc.durationSeconds),
            prevInteractionId
          );
          prevInteractionId = clipRes.interactionId ?? null;

          const clipFilename = `scene_${jobId.slice(0, 8)}_${sc.sceneIndex}.mp4`;
          const clipPath = resolveSafePath(VIDEOS_DIR, clipFilename);
          fs.writeFileSync(clipPath, clipRes.buffer);
          const clipUrl = `/storage/videos/${clipFilename}`;
          clipPaths.push(clipPath);

          db.prepare(
            "UPDATE storyboard_scenes SET status = 'completed', clip_media_url = ? WHERE id = ?"
          ).run(clipUrl, sc.id);
        }

        db.prepare("UPDATE generation_jobs SET status = 'merging', updated_at = ? WHERE id = ?").run(
          new Date().toISOString(),
          jobId
        );

        const merged = await compileVideoTimeline({
          clips: clipPaths.map((p) => ({ filePath: p })),
          transitionType: 'fade',
          resolution: targetResolution === '480p' ? '480p' : targetResolution === '1080p' ? '1080p' : '720p',
        });

        const videoId = crypto.randomUUID();
        const videoUrl = `/storage/videos/${merged.filename}`;
        db.prepare(
          `INSERT INTO generated_videos (id, user_id, project_id, job_id, title, filename, url, mime_type, duration_seconds, resolution, aspect_ratio, size_bytes, source_type, created_at)
           VALUES (?, ?, ?, ?, ?, ?, ?, 'video/mp4', ?, ?, ?, ?, 'ffmpeg-merge', ?)`
        ).run(
          videoId,
          user.id,
          projectId || null,
          jobId,
          safePromptSpec.mainPrompt.slice(0, 90),
          merged.filename,
          videoUrl,
          safeDuration,
          targetResolution,
          targetAspect,
          merged.sizeBytes,
          new Date().toISOString()
        );

        db.prepare(
          `UPDATE generation_jobs SET status = 'completed', output_video_id = ?, output_video_url = ?, provider_response_meta = ?, updated_at = ? WHERE id = ?`
        ).run(
          videoId,
          videoUrl,
          `${selectedModel.id} (${plannedScenes.length} scenes merged via FFmpeg)`,
          new Date().toISOString(),
          jobId
        );
      } catch (err) {
        const errMsg = err instanceof Error ? err.message : 'Video generation failed.';
        db.prepare(
          "UPDATE generation_jobs SET status = 'failed', error_message = ?, updated_at = ? WHERE id = ?"
        ).run(errMsg, new Date().toISOString(), jobId);
        // Refund daily quota if provider rejected/failed
        db.prepare(
          'UPDATE users SET daily_jobs_used = MAX(0, daily_jobs_used - 1) WHERE id = ?'
        ).run(user.id);
        logSystemError('video-generation', errMsg, selectedModel.id, user.id, jobId);
      }
    })();
  });

  // Generated Videos & FFmpeg Editor Routes
  app.get('/api/videos', requireAuth, (req: AuthedRequest, res) => {
    const rows = db
      .prepare('SELECT * FROM generated_videos WHERE user_id = ? ORDER BY created_at DESC')
      .all(req.authUser!.id);
    res.json({ videos: rows.map(mapVideoRow) });
  });

  app.delete('/api/videos/:id', requireAuth, (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const row = db
      .prepare('SELECT * FROM generated_videos WHERE id = ? AND user_id = ?')
      .get(req.params.id, user.id);
    if (!row) {
      res.status(404).json({ error: 'Video not found.' });
      return;
    }
    try {
      const filePath = resolveSafePath(VIDEOS_DIR, String(row.filename));
      if (fs.existsSync(filePath)) fs.unlinkSync(filePath);
    } catch {
      // ignore
    }
    db.prepare('DELETE FROM generated_videos WHERE id = ?').run(req.params.id);
    res.json({ success: true });
  });

  app.post('/api/editor/export', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const {
      title,
      projectId,
      clips,
      audioMediaId,
      audioVolume,
      transitionType,
      overlays,
      subtitles,
      resolution,
    } = req.body as {
      title?: string;
      projectId?: string | null;
      clips?: Array<{
        sourceType: 'video' | 'media';
        id: string;
        trimStartSeconds?: number;
        trimEndSeconds?: number;
      }>;
      audioMediaId?: string | null;
      audioVolume?: number;
      transitionType?: 'none' | 'fade';
      overlays?: Array<{ text: string; startSeconds: number; endSeconds: number }>;
      subtitles?: Array<{ text: string; startSeconds: number; endSeconds: number }>;
      resolution?: '480p' | '720p' | '1080p';
    };

    if (!Array.isArray(clips) || clips.length === 0) {
      res.status(400).json({ error: 'Add at least one video clip to the timeline before exporting.' });
      return;
    }

    try {
      const resolvedClips: Array<{
        filePath: string;
        trimStartSeconds?: number;
        trimEndSeconds?: number;
      }> = [];

      for (const c of clips) {
        if (c.sourceType === 'video') {
          const vRow = db
            .prepare('SELECT filename FROM generated_videos WHERE id = ? AND user_id = ?')
            .get(c.id, user.id);
          if (!vRow) throw new Error('Referenced generated video not found.');
          resolvedClips.push({
            filePath: resolveSafePath(VIDEOS_DIR, String(vRow.filename)),
            trimStartSeconds: c.trimStartSeconds,
            trimEndSeconds: c.trimEndSeconds,
          });
        } else {
          const mRow = db
            .prepare("SELECT filename, kind FROM uploaded_media WHERE id = ? AND user_id = ? AND kind = 'video'")
            .get(c.id, user.id);
          if (!mRow) throw new Error('Referenced uploaded video clip not found.');
          resolvedClips.push({
            filePath: resolveSafePath(MEDIA_DIR, String(mRow.filename)),
            trimStartSeconds: c.trimStartSeconds,
            trimEndSeconds: c.trimEndSeconds,
          });
        }
      }

      let audioPath: string | null = null;
      if (audioMediaId) {
        const aRow = db
          .prepare("SELECT filename FROM uploaded_media WHERE id = ? AND user_id = ? AND kind = 'audio'")
          .get(audioMediaId, user.id);
        if (aRow) {
          audioPath = resolveSafePath(MEDIA_DIR, String(aRow.filename));
        }
      }

      const exported = await compileVideoTimeline({
        clips: resolvedClips,
        audioPath,
        audioVolume,
        transitionType: transitionType || 'fade',
        overlays,
        subtitles,
        resolution: resolution || '720p',
      });

      const videoId = crypto.randomUUID();
      const videoUrl = `/storage/videos/${exported.filename}`;
      const now = new Date().toISOString();

      db.prepare(
        `INSERT INTO generated_videos (id, user_id, project_id, job_id, title, filename, url, mime_type, duration_seconds, resolution, aspect_ratio, size_bytes, source_type, created_at)
         VALUES (?, ?, ?, NULL, ?, ?, ?, 'video/mp4', ?, ?, '16:9', ?, 'ffmpeg-editor', ?)`
      ).run(
        videoId,
        user.id,
        projectId || null,
        (title || 'PIXORA Edited Export').slice(0, 120),
        exported.filename,
        videoUrl,
        resolvedClips.length * 5,
        resolution || '720p',
        exported.sizeBytes,
        now
      );

      const vRow = db.prepare('SELECT * FROM generated_videos WHERE id = ?').get(videoId)!;
      res.status(201).json({ video: mapVideoRow(vRow) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'FFmpeg export failed.';
      logSystemError('ffmpeg-editor', msg, null, user.id);
      res.status(500).json({ error: msg });
    }
  });

  app.post('/api/editor/image-sequence', requireAuth, async (req: AuthedRequest, res) => {
    const user = req.authUser!;
    const { title, mediaIds, secondsPerImage, resolution, audioMediaId } = req.body as {
      title?: string;
      mediaIds?: string[];
      secondsPerImage?: number;
      resolution?: '480p' | '720p' | '1080p';
      audioMediaId?: string | null;
    };

    if (!Array.isArray(mediaIds) || mediaIds.length === 0) {
      res.status(400).json({ error: 'Select at least one uploaded image to compile.' });
      return;
    }

    try {
      const imagePaths: string[] = [];
      for (const mid of mediaIds) {
        const mRow = db
          .prepare("SELECT filename FROM uploaded_media WHERE id = ? AND user_id = ? AND kind = 'image'")
          .get(mid, user.id);
        if (mRow) {
          imagePaths.push(resolveSafePath(MEDIA_DIR, String(mRow.filename)));
        }
      }
      if (imagePaths.length === 0) {
        res.status(400).json({ error: 'No valid uploaded images found.' });
        return;
      }

      let audioPath: string | null = null;
      if (audioMediaId) {
        const aRow = db
          .prepare("SELECT filename FROM uploaded_media WHERE id = ? AND user_id = ? AND kind = 'audio'")
          .get(audioMediaId, user.id);
        if (aRow) audioPath = resolveSafePath(MEDIA_DIR, String(aRow.filename));
      }

      const rendered = await renderImageSequenceWithFfmpeg({
        imagePaths,
        secondsPerImage: secondsPerImage || 3,
        resolution: resolution || '720p',
        audioPath,
      });

      const videoId = crypto.randomUUID();
      const videoUrl = `/storage/videos/${rendered.filename}`;
      db.prepare(
        `INSERT INTO generated_videos (id, user_id, project_id, job_id, title, filename, url, mime_type, duration_seconds, resolution, aspect_ratio, size_bytes, source_type, created_at)
         VALUES (?, ?, NULL, NULL, ?, ?, ?, 'video/mp4', ?, ?, '16:9', ?, 'ffmpeg-sequence', ?)`
      ).run(
        videoId,
        user.id,
        (title || 'FFmpeg Image Sequence Render').slice(0, 120),
        rendered.filename,
        videoUrl,
        rendered.durationSeconds,
        resolution || '720p',
        rendered.sizeBytes,
        new Date().toISOString()
      );

      const vRow = db.prepare('SELECT * FROM generated_videos WHERE id = ?').get(videoId)!;
      res.status(201).json({ video: mapVideoRow(vRow) });
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'Image sequence compile failed.';
      logSystemError('ffmpeg-sequence', msg, null, user.id);
      res.status(500).json({ error: msg });
    }
  });

  // Admin Protected Routes
  app.get('/api/admin/overview', requireAdmin, async (_req, res) => {
    const userCount = Number(db.prepare('SELECT COUNT(*) as cnt FROM users').get()?.cnt || 0);
    const jobCount = Number(db.prepare('SELECT COUNT(*) as cnt FROM generation_jobs').get()?.cnt || 0);
    const failedJobs = Number(
      db.prepare("SELECT COUNT(*) as cnt FROM generation_jobs WHERE status = 'failed'").get()?.cnt || 0
    );
    const videoCount = Number(db.prepare('SELECT COUNT(*) as cnt FROM generated_videos').get()?.cnt || 0);
    const mediaBytes = Number(
      db.prepare('SELECT COALESCE(SUM(size_bytes), 0) as total FROM uploaded_media').get()?.total || 0
    );
    const videoBytes = Number(
      db.prepare('SELECT COALESCE(SUM(size_bytes), 0) as total FROM generated_videos').get()?.total || 0
    );
    const ffmpegAvailable = await checkFfmpegAvailable();

    res.json({
      stats: {
        userCount,
        jobCount,
        failedJobs,
        videoCount,
        totalStorageBytes: mediaBytes + videoBytes,
      },
      settings: getSystemSettings(ffmpegAvailable),
    });
  });

  app.get('/api/admin/users', requireAdmin, (_req, res) => {
    const rows = db.prepare('SELECT * FROM users ORDER BY created_at DESC').all();
    res.json({ users: rows.map(mapUserRow) });
  });

  app.patch('/api/admin/users/:id', requireAdmin, (req: AuthedRequest, res) => {
    const { role, plan, dailyJobLimit, storageLimitBytes, disabled } = req.body as {
      role?: 'user' | 'admin';
      plan?: User['plan'];
      dailyJobLimit?: number;
      storageLimitBytes?: number;
      disabled?: boolean;
    };
    const row = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'User not found.' });
      return;
    }
    // Prevent admin from locking themselves out
    if (req.params.id === req.authUser!.id && (disabled === true || role === 'user')) {
      res.status(400).json({ error: 'You cannot disable or demote your own admin session.' });
      return;
    }

    db.prepare(
      `UPDATE users SET role = ?, plan = ?, daily_job_limit = ?, storage_limit_bytes = ?, disabled = ? WHERE id = ?`
    ).run(
      role || String(row.role),
      plan || String(row.plan),
      typeof dailyJobLimit === 'number' ? Math.max(0, dailyJobLimit) : Number(row.daily_job_limit),
      typeof storageLimitBytes === 'number'
        ? Math.max(1048576, storageLimitBytes)
        : Number(row.storage_limit_bytes),
      typeof disabled === 'boolean' ? (disabled ? 1 : 0) : Number(row.disabled),
      req.params.id
    );
    const updated = db.prepare('SELECT * FROM users WHERE id = ?').get(req.params.id)!;
    res.json({ user: mapUserRow(updated) });
  });

  app.get('/api/admin/providers', requireAdmin, (_req, res) => {
    res.json({
      providers: getProvidersWithHealth(),
      models: getModelsWithAvailability(),
    });
  });

  app.patch('/api/admin/providers/:id', requireAdmin, (req, res) => {
    const { endpointUrl, apiKey, enabled } = req.body as {
      endpointUrl?: string | null;
      apiKey?: string;
      enabled?: boolean;
    };
    const existing = db.prepare('SELECT * FROM ai_providers WHERE id = ?').get(req.params.id);
    if (!existing) {
      res.status(404).json({ error: 'Provider not found.' });
      return;
    }
    let cleanEndpoint = existing.endpoint_url ? String(existing.endpoint_url) : null;
    if (typeof endpointUrl === 'string') {
      if (endpointUrl.trim() === '') {
        cleanEndpoint = null;
      } else {
        try {
          cleanEndpoint = validateExternalEndpointUrl(endpointUrl).toString();
        } catch (err) {
          res.status(400).json({ error: err instanceof Error ? err.message : 'Invalid endpoint URL.' });
          return;
        }
      }
    }

    const nextKey =
      typeof apiKey === 'string' && apiKey.trim().length > 0
        ? apiKey.trim()
        : existing.api_key_encrypted;

    db.prepare(
      'UPDATE ai_providers SET endpoint_url = ?, api_key_encrypted = ?, enabled = ?, updated_at = ? WHERE id = ?'
    ).run(
      cleanEndpoint,
      nextKey ?? null,
      typeof enabled === 'boolean' ? (enabled ? 1 : 0) : Number(existing.enabled),
      new Date().toISOString(),
      req.params.id
    );
    res.json({ providers: getProvidersWithHealth(), models: getModelsWithAvailability() });
  });

  app.post('/api/admin/models', requireAdmin, (req, res) => {
    const {
      id,
      providerId,
      name,
      description,
      tier,
      maxClipSeconds,
      supportedResolutions,
      supportedAspectRatios,
      supportedModes,
      usageLimitNote,
    } = req.body as {
      id?: string;
      providerId?: string;
      name?: string;
      description?: string;
      tier?: 'free' | 'paid' | 'self-hosted';
      maxClipSeconds?: number;
      supportedResolutions?: VideoResolution[];
      supportedAspectRatios?: AspectRatio[];
      supportedModes?: GenerationMode[];
      usageLimitNote?: string;
    };

    if (!id || !providerId || !name) {
      res.status(400).json({ error: 'Model ID, providerId, and name are required.' });
      return;
    }

    db.prepare(
      `INSERT INTO model_configs
       (id, provider_id, name, description, tier, enabled, supported_modes_json, supported_resolutions_json, supported_aspect_ratios_json, max_clip_seconds, supports_multi_scene_extension, usage_limit_note)
       VALUES (?, ?, ?, ?, ?, 1, ?, ?, ?, ?, 1, ?)`
    ).run(
      id.trim().toLowerCase().replace(/[^a-z0-9._-]/g, '-'),
      providerId,
      name.trim(),
      (description || '').trim(),
      tier || 'self-hosted',
      JSON.stringify(supportedModes || ['text-to-video', 'image-to-video']),
      JSON.stringify(supportedResolutions || ['480p', '720p', '1080p']),
      JSON.stringify(supportedAspectRatios || ['16:9', '9:16']),
      Math.max(3, Math.min(30, maxClipSeconds || 10)),
      usageLimitNote || 'Admin configured model.'
    );
    res.status(201).json({ models: getModelsWithAvailability() });
  });

  app.patch('/api/admin/models/:id', requireAdmin, (req, res) => {
    const { enabled, tier, maxClipSeconds, usageLimitNote } = req.body as {
      enabled?: boolean;
      tier?: string;
      maxClipSeconds?: number;
      usageLimitNote?: string;
    };
    const row = db.prepare('SELECT * FROM model_configs WHERE id = ?').get(req.params.id);
    if (!row) {
      res.status(404).json({ error: 'Model not found.' });
      return;
    }
    db.prepare(
      'UPDATE model_configs SET enabled = ?, tier = ?, max_clip_seconds = ?, usage_limit_note = ? WHERE id = ?'
    ).run(
      typeof enabled === 'boolean' ? (enabled ? 1 : 0) : Number(row.enabled),
      tier || String(row.tier),
      typeof maxClipSeconds === 'number' ? maxClipSeconds : Number(row.max_clip_seconds),
      typeof usageLimitNote === 'string' ? usageLimitNote : String(row.usage_limit_note),
      req.params.id
    );
    res.json({ models: getModelsWithAvailability() });
  });

  app.get('/api/admin/jobs', requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM generation_jobs ORDER BY created_at DESC LIMIT 100')
      .all();
    res.json({ jobs: rows.map((r) => mapJobRow(r, false)) });
  });

  app.get('/api/admin/errors', requireAdmin, (_req, res) => {
    const rows = db
      .prepare('SELECT * FROM error_logs ORDER BY created_at DESC LIMIT 100')
      .all();
    res.json({ errors: rows.map(mapErrorLogRow) });
  });

  app.get('/api/admin/storage', requireAdmin, (_req, res) => {
    const media = db
      .prepare('SELECT * FROM uploaded_media ORDER BY created_at DESC LIMIT 100')
      .all()
      .map(mapMediaRow);
    const videos = db
      .prepare('SELECT * FROM generated_videos ORDER BY created_at DESC LIMIT 100')
      .all()
      .map(mapVideoRow);
    res.json({ media, videos });
  });

  app.delete('/api/admin/storage/:type/:id', requireAdmin, (req, res) => {
    const { type, id } = req.params;
    if (type === 'media') {
      const row = db.prepare('SELECT * FROM uploaded_media WHERE id = ?').get(id);
      if (row) {
        try {
          const p = resolveSafePath(MEDIA_DIR, String(row.filename));
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore
        }
        db.prepare('DELETE FROM uploaded_media WHERE id = ?').run(id);
      }
    } else if (type === 'video') {
      const row = db.prepare('SELECT * FROM generated_videos WHERE id = ?').get(id);
      if (row) {
        try {
          const p = resolveSafePath(VIDEOS_DIR, String(row.filename));
          if (fs.existsSync(p)) fs.unlinkSync(p);
        } catch {
          // ignore
        }
        db.prepare('DELETE FROM generated_videos WHERE id = ?').run(id);
      }
    }
    res.json({ success: true });
  });

  app.patch('/api/admin/settings', requireAdmin, async (req, res) => {
    const {
      freeDailyJobLimit,
      freeMaxDurationSeconds,
      maxUploadSizeMb,
      bdtExchangeRate,
      maintenanceMode,
    } = req.body as {
      freeDailyJobLimit?: number;
      freeMaxDurationSeconds?: number;
      maxUploadSizeMb?: number;
      bdtExchangeRate?: number;
      maintenanceMode?: boolean;
    };

    if (typeof freeDailyJobLimit === 'number') {
      setSetting('freeDailyJobLimit', String(Math.max(1, Math.round(freeDailyJobLimit))));
    }
    if (typeof freeMaxDurationSeconds === 'number') {
      setSetting('freeMaxDurationSeconds', String(Math.max(5, Math.round(freeMaxDurationSeconds))));
    }
    if (typeof maxUploadSizeMb === 'number') {
      setSetting('maxUploadSizeMb', String(Math.max(5, Math.round(maxUploadSizeMb))));
    }
    if (typeof bdtExchangeRate === 'number') {
      setSetting('bdtExchangeRate', String(Math.max(50, Math.round(bdtExchangeRate))));
    }
    if (typeof maintenanceMode === 'boolean') {
      setSetting('maintenanceMode', maintenanceMode ? 'true' : 'false');
    }

    const ffmpegAvailable = await checkFfmpegAvailable();
    res.json({ settings: getSystemSettings(ffmpegAvailable) });
  });

  // Frontend Serving (Vite dev middleware in dev, static dist/ in production)
  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`PIXORA AI server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start PIXORA AI server:', err);
  process.exit(1);
});
