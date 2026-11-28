import { execFile } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { promisify } from 'node:util';
import { STORAGE_ROOT, VIDEOS_DIR } from './db.ts';
import { resolveSafePath } from './security.ts';

const execFileAsync = promisify(execFile);

let cachedFfmpegAvailable: boolean | null = null;

export async function checkFfmpegAvailable(): Promise<boolean> {
  if (cachedFfmpegAvailable !== null) return cachedFfmpegAvailable;
  try {
    await execFileAsync('ffmpeg', ['-version'], { timeout: 4000 });
    cachedFfmpegAvailable = true;
  } catch {
    cachedFfmpegAvailable = false;
  }
  return cachedFfmpegAvailable;
}

export interface TimelineClipInput {
  filePath: string;
  trimStartSeconds?: number;
  trimEndSeconds?: number;
}

export interface TextOverlayInput {
  text: string;
  startSeconds: number;
  endSeconds: number;
}

export interface SubtitleCueInput {
  text: string;
  startSeconds: number;
  endSeconds: number;
}

export interface CompileTimelineOptions {
  clips: TimelineClipInput[];
  audioPath?: string | null;
  audioVolume?: number;
  transitionType?: 'none' | 'fade';
  overlays?: TextOverlayInput[];
  subtitles?: SubtitleCueInput[];
  resolution?: '480p' | '720p' | '1080p';
}

function getTargetDimensions(
  resolution: string,
  aspectRatio?: string,
  customWidth?: number | null,
  customHeight?: number | null
): { width: number; height: number } {
  if (aspectRatio === 'custom' && customWidth && customHeight) {
    const w = Math.max(256, Math.min(3840, Math.round(customWidth / 2) * 2));
    const h = Math.max(256, Math.min(2160, Math.round(customHeight / 2) * 2));
    return { width: w, height: h };
  }

  const baseHeight = resolution === '1080p' ? 1080 : resolution === '480p' ? 480 : 720;
  let ratio = 16 / 9;
  if (aspectRatio === '9:16') ratio = 9 / 16;
  else if (aspectRatio === '1:1') ratio = 1;
  else if (aspectRatio === '4:5') ratio = 4 / 5;
  else if (aspectRatio === '3:4') ratio = 3 / 4;
  else if (aspectRatio === '4:3') ratio = 4 / 3;
  else if (aspectRatio === '21:9') ratio = 21 / 9;

  // Keep output dimensions reasonable and even-numbered for H.264 yuv420p
  const width = Math.max(256, Math.round((baseHeight * ratio) / 2) * 2);
  const height = Math.max(256, Math.round(baseHeight / 2) * 2);
  return { width, height };
}

function formatSrtTimestamp(seconds: number): string {
  const safe = Math.max(0, seconds);
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = Math.floor(safe % 60);
  const ms = Math.floor((safe % 1) * 1000);
  return `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')},${String(ms).padStart(3, '0')}`;
}

export async function compileVideoTimeline(
  options: CompileTimelineOptions
): Promise<{ filename: string; filePath: string; sizeBytes: number }> {
  const available = await checkFfmpegAvailable();
  if (!available) {
    throw new Error(
      'FFmpeg binary is not available on this host. Configure an external GPU_WORKER_URL for video merging and export.'
    );
  }
  if (!options.clips.length) {
    throw new Error('At least one video clip is required to export.');
  }

  const tmpDir = path.join(STORAGE_ROOT, 'tmp', crypto.randomUUID());
  fs.mkdirSync(tmpDir, { recursive: true });

  const { width, height } = getTargetDimensions(options.resolution || '720p');
  const outFilename = `pixora_export_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.mp4`;
  const outFilePath = resolveSafePath(VIDEOS_DIR, outFilename);

  try {
    const normalizedParts: string[] = [];

    for (let i = 0; i < options.clips.length; i++) {
      const clip = options.clips[i];
      const safeClipPath = resolveSafePath(STORAGE_ROOT, path.relative(STORAGE_ROOT, clip.filePath));
      if (!fs.existsSync(safeClipPath)) {
        throw new Error(`Clip file #${i + 1} could not be found on disk.`);
      }

      const partPath = path.join(tmpDir, `part_${i}.mp4`);
      const args: string[] = ['-y'];
      if (typeof clip.trimStartSeconds === 'number' && clip.trimStartSeconds > 0) {
        args.push('-ss', String(clip.trimStartSeconds));
      }
      if (
        typeof clip.trimEndSeconds === 'number' &&
        clip.trimEndSeconds > (clip.trimStartSeconds || 0)
      ) {
        args.push('-to', String(clip.trimEndSeconds));
      }

      const vfFilters = [
        `scale=${width}:${height}:force_original_aspect_ratio=decrease`,
        `pad=${width}:${height}:(ow-iw)/2:(oh-ih)/2:color=#06070B`,
        'setsar=1',
      ];
      if (options.transitionType === 'fade') {
        vfFilters.push('fade=t=in:st=0:d=0.35');
      }

      args.push(
        '-i',
        safeClipPath,
        '-vf',
        vfFilters.join(','),
        '-c:v',
        'libx264',
        '-preset',
        'veryfast',
        '-pix_fmt',
        'yuv420p',
        '-r',
        '24',
        '-an',
        partPath
      );

      await execFileAsync('ffmpeg', args, { timeout: 120000 });
      normalizedParts.push(partPath);
    }

    const concatListPath = path.join(tmpDir, 'concat.txt');
    const concatContent = normalizedParts
      .map((p) => `file '${p.replace(/'/g, "'\\''")}'`)
      .join('\n');
    fs.writeFileSync(concatListPath, concatContent, 'utf8');

    const mergedSilentPath = path.join(tmpDir, 'merged_silent.mp4');
    await execFileAsync(
      'ffmpeg',
      [
        '-y',
        '-f',
        'concat',
        '-safe',
        '0',
        '-i',
        concatListPath,
        '-c',
        'copy',
        mergedSilentPath,
      ],
      { timeout: 120000 }
    );

    // Optional subtitle burn-in or audio muxing
    const finalArgs: string[] = ['-y', '-i', mergedSilentPath];
    let hasAudio = false;

    if (options.audioPath) {
      const safeAudioPath = resolveSafePath(
        STORAGE_ROOT,
        path.relative(STORAGE_ROOT, options.audioPath)
      );
      if (fs.existsSync(safeAudioPath)) {
        finalArgs.push('-i', safeAudioPath);
        hasAudio = true;
      }
    }

    const postFilters: string[] = [];

    if (options.subtitles && options.subtitles.length > 0) {
      const srtPath = path.join(tmpDir, 'subs.srt');
      const srtBody = options.subtitles
        .map(
          (sub, idx) =>
            `${idx + 1}\n${formatSrtTimestamp(sub.startSeconds)} --> ${formatSrtTimestamp(sub.endSeconds)}\n${sub.text.replace(/\r?\n/g, ' ')}\n`
        )
        .join('\n');
      fs.writeFileSync(srtPath, srtBody, 'utf8');
      const escapedSrt = srtPath.replace(/\\/g, '/').replace(/:/g, '\\:');
      postFilters.push(`subtitles='${escapedSrt}'`);
    }

    if (options.overlays && options.overlays.length > 0) {
      for (const ov of options.overlays) {
        if (!ov.text.trim()) continue;
        const safeText = ov.text
          .replace(/\\/g, '\\\\')
          .replace(/'/g, "\\'")
          .replace(/:/g, '\\:');
        postFilters.push(
          `drawtext=text='${safeText}':fontcolor=white:fontsize=36:box=1:boxcolor=black@0.55:boxborderw=10:x=(w-text_w)/2:y=h*0.14:enable='between(t,${Math.max(0, ov.startSeconds)},${Math.max(ov.startSeconds + 0.5, ov.endSeconds)})'`
        );
      }
    }

    if (postFilters.length > 0) {
      finalArgs.push('-vf', postFilters.join(','), '-c:v', 'libx264', '-preset', 'veryfast', '-pix_fmt', 'yuv420p');
    } else {
      finalArgs.push('-c:v', 'copy');
    }

    if (hasAudio) {
      const vol = typeof options.audioVolume === 'number' ? Math.max(0, Math.min(2, options.audioVolume)) : 1;
      finalArgs.push('-filter:a', `volume=${vol}`, '-c:a', 'aac', '-shortest');
    }

    finalArgs.push('-movflags', '+faststart', outFilePath);
    await execFileAsync('ffmpeg', finalArgs, { timeout: 120000 });

    const stats = fs.statSync(outFilePath);
    return {
      filename: outFilename,
      filePath: outFilePath,
      sizeBytes: stats.size,
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}

export async function renderImageSequenceWithFfmpeg(options: {
  imagePaths: string[];
  secondsPerImage?: number;
  totalDurationSeconds?: number;
  resolution?: '480p' | '720p' | '1080p' | string;
  aspectRatio?: string;
  customWidth?: number | null;
  customHeight?: number | null;
  motionIntensity?: 'subtle' | 'moderate' | 'dynamic' | 'intense';
  audioPath?: string | null;
}): Promise<{ filename: string; filePath: string; sizeBytes: number; durationSeconds: number }> {
  const available = await checkFfmpegAvailable();
  if (!available) {
    throw new Error('FFmpeg binary is not installed on this server.');
  }
  if (!options.imagePaths.length) {
    throw new Error('At least one image is required for sequence rendering.');
  }

  const tmpDir = path.join(STORAGE_ROOT, 'tmp', crypto.randomUUID());
  fs.mkdirSync(tmpDir, { recursive: true });
  const { width, height } = getTargetDimensions(
    options.resolution || '720p',
    options.aspectRatio,
    options.customWidth,
    options.customHeight
  );

  const count = options.imagePaths.length;
  const perImage = options.totalDurationSeconds
    ? Math.max(2, Math.min(15, Number((options.totalDurationSeconds / count).toFixed(2))))
    : Math.max(2, Math.min(15, options.secondsPerImage || 3));

  const zoomRate =
    options.motionIntensity === 'intense'
      ? 0.0022
      : options.motionIntensity === 'dynamic'
      ? 0.0017
      : options.motionIntensity === 'subtle'
      ? 0.0007
      : 0.0012;
  const maxZoom =
    options.motionIntensity === 'intense'
      ? 1.24
      : options.motionIntensity === 'dynamic'
      ? 1.18
      : 1.12;

  const outFilename = `pixora_seq_${Date.now()}_${crypto.randomUUID().slice(0, 8)}.mp4`;
  const outFilePath = resolveSafePath(VIDEOS_DIR, outFilename);

  try {
    const clipParts: string[] = [];
    for (let i = 0; i < options.imagePaths.length; i++) {
      const imgPath = resolveSafePath(STORAGE_ROOT, path.relative(STORAGE_ROOT, options.imagePaths[i]));
      const partPath = path.join(tmpDir, `seq_${i}.mp4`);
      const frames = Math.max(24, Math.round(perImage * 24));
      const panSign = i % 2 === 0 ? '+' : '-';
      await execFileAsync(
        'ffmpeg',
        [
          '-y',
          '-loop',
          '1',
          '-i',
          imgPath,
          '-vf',
          `scale=${width * 2}:${height * 2}:force_original_aspect_ratio=increase,crop=${width * 2}:${height * 2},zoompan=z='min(zoom+${zoomRate},${maxZoom})':d=${frames}:x='iw/2-(iw/zoom/2)${panSign}(on*0.4)':y='ih/2-(ih/zoom/2)':s=${width}x${height}:fps=24,fade=t=in:st=0:d=0.35,fade=t=out:st=${Math.max(0.5, perImage - 0.35)}:d=0.35`,
          '-t',
          String(perImage),
          '-c:v',
          'libx264',
          '-preset',
          'veryfast',
          '-pix_fmt',
          'yuv420p',
          partPath,
        ],
        { timeout: 120000 }
      );
      clipParts.push(partPath);
    }

    const concatListPath = path.join(tmpDir, 'concat.txt');
    fs.writeFileSync(
      concatListPath,
      clipParts.map((p) => `file '${p.replace(/'/g, "'\\''")}'`).join('\n'),
      'utf8'
    );

    const args = ['-y', '-f', 'concat', '-safe', '0', '-i', concatListPath];
    let hasAudio = false;
    if (options.audioPath) {
      const safeAudio = resolveSafePath(STORAGE_ROOT, path.relative(STORAGE_ROOT, options.audioPath));
      if (fs.existsSync(safeAudio)) {
        args.push('-i', safeAudio);
        hasAudio = true;
      }
    }
    args.push('-c:v', 'copy');
    if (hasAudio) {
      args.push('-c:a', 'aac', '-shortest');
    }
    args.push('-movflags', '+faststart', outFilePath);

    await execFileAsync('ffmpeg', args, { timeout: 120000 });
    const stats = fs.statSync(outFilePath);
    return {
      filename: outFilename,
      filePath: outFilePath,
      sizeBytes: stats.size,
      durationSeconds: Math.round(perImage * options.imagePaths.length),
    };
  } finally {
    fs.rmSync(tmpDir, { recursive: true, force: true });
  }
}
