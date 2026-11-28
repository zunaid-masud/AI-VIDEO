import React, { useEffect, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Film,
  Loader2,
  Music,
  Plus,
  Scissors,
  Trash2,
  Upload,
} from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import type { GeneratedVideo, UploadedMedia } from '../types/index.ts';

interface TimelineClip {
  uid: string;
  sourceType: 'video' | 'media';
  id: string;
  title: string;
  url: string;
  trimStartSeconds: number;
  trimEndSeconds: number;
}

interface CueItem {
  id: string;
  text: string;
  startSeconds: number;
  endSeconds: number;
}

export function EditorPage() {
  const { user, navigate, apiFetch, settings, t } = useApp();
  const [videos, setVideos] = useState<GeneratedVideo[]>([]);
  const [uploadedVideos, setUploadedVideos] = useState<UploadedMedia[]>([]);
  const [uploadedAudio, setUploadedAudio] = useState<UploadedMedia[]>([]);
  const [timeline, setTimeline] = useState<TimelineClip[]>([]);
  const [audioMediaId, setAudioMediaId] = useState<string>('');
  const [audioVolume, setAudioVolume] = useState<number>(1);
  const [transitionType, setTransitionType] = useState<'none' | 'fade'>('fade');
  const [resolution, setResolution] = useState<'480p' | '720p' | '1080p'>('720p');
  const [exportTitle, setExportTitle] = useState('PIXORA Master Cut');
  const [overlays, setOverlays] = useState<CueItem[]>([]);
  const [subtitles, setSubtitles] = useState<CueItem[]>([]);
  const [exportedVideo, setExportedVideo] = useState<GeneratedVideo | null>(null);
  const [exporting, setExporting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<{ videos: GeneratedVideo[] }>('/api/videos'),
      apiFetch<{ media: UploadedMedia[] }>('/api/media'),
    ])
      .then(([vRes, mRes]) => {
        setVideos(vRes.videos);
        setUploadedVideos(mRes.media.filter((m) => m.kind === 'video'));
        setUploadedAudio(mRes.media.filter((m) => m.kind === 'audio'));
      })
      .catch(() => {});
  }, [user, apiFetch]);

  const handleUploadAsset = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !user) return;
    setUploading(true);
    setError(null);
    try {
      const dataBase64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () => resolve(String(reader.result || ''));
        reader.onerror = () => reject(new Error('Failed to read file.'));
        reader.readAsDataURL(file);
      });
      const res = await apiFetch<{ media: UploadedMedia }>('/api/media/upload', {
        method: 'POST',
        body: JSON.stringify({
          filename: file.name,
          mimeType: file.type,
          dataBase64,
        }),
      });
      if (res.media.kind === 'video') {
        setUploadedVideos((prev) => [res.media, ...prev]);
      } else if (res.media.kind === 'audio') {
        setUploadedAudio((prev) => [res.media, ...prev]);
        setAudioMediaId(res.media.id);
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Asset upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const addClipToTimeline = (
    sourceType: 'video' | 'media',
    id: string,
    title: string,
    url: string,
    defaultEnd = 5
  ) => {
    setTimeline((prev) => [
      ...prev,
      {
        uid: `${id}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
        sourceType,
        id,
        title,
        url,
        trimStartSeconds: 0,
        trimEndSeconds: defaultEnd,
      },
    ]);
  };

  const moveClip = (index: number, dir: -1 | 1) => {
    setTimeline((prev) => {
      const next = [...prev];
      const target = index + dir;
      if (target < 0 || target >= next.length) return prev;
      [next[index], next[target]] = [next[target], next[index]];
      return next;
    });
  };

  const handleExport = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (timeline.length === 0) {
      setError('Add at least one video clip to the timeline before exporting.');
      return;
    }
    setExporting(true);
    setError(null);
    try {
      const res = await apiFetch<{ video: GeneratedVideo }>('/api/editor/export', {
        method: 'POST',
        body: JSON.stringify({
          title: exportTitle,
          clips: timeline.map((c) => ({
            sourceType: c.sourceType,
            id: c.id,
            trimStartSeconds: c.trimStartSeconds,
            trimEndSeconds: c.trimEndSeconds,
          })),
          audioMediaId: audioMediaId || null,
          audioVolume,
          transitionType,
          overlays: overlays.map(({ text, startSeconds, endSeconds }) => ({
            text,
            startSeconds,
            endSeconds,
          })),
          subtitles: subtitles.map(({ text, startSeconds, endSeconds }) => ({
            text,
            startSeconds,
            endSeconds,
          })),
          resolution,
        }),
      });
      setExportedVideo(res.video);
      setVideos((prev) => [res.video, ...prev]);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'FFmpeg export failed.');
    } finally {
      setExporting(false);
    }
  };

  return (
    <WorkspaceLayout
      title="FFmpeg Video Editor"
      breadcrumb="PIXORA Post-Production / Multi-Track Timeline"
      actions={
        <div className="flex items-center gap-2">
          <input
            ref={fileInputRef}
            type="file"
            accept="video/mp4,audio/mpeg,audio/mp3,audio/wav"
            className="hidden"
            onChange={(e) => void handleUploadAsset(e)}
          />
          <button
            type="button"
            disabled={uploading || !user}
            onClick={() => fileInputRef.current?.click()}
            className="inline-flex items-center gap-2 rounded-lg border border-white/15 bg-[#111626] px-3.5 py-2 text-xs font-medium text-white hover:border-sky-400/50 disabled:opacity-50"
          >
            {uploading ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Upload className="h-3.5 w-3.5" />}
            <span>Upload MP4 / MP3 / WAV</span>
          </button>
        </div>
      }
    >
      {!user ? (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center space-y-3">
          <p className="text-sm text-slate-300">
            Sign in to access your generated clips, upload MP4/MP3/WAV media, and export edits with FFmpeg.
          </p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Sign In
          </button>
        </div>
      ) : (
        <div className="grid grid-cols-1 gap-6 xl:grid-cols-12">
          {/* Media Bin */}
          <div className="xl:col-span-4 space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 space-y-3">
              <div className="flex items-center justify-between">
                <h2 className="text-sm font-semibold text-white">Media Bin</h2>
                <span className="text-xs font-mono text-slate-400">
                  FFmpeg: {settings?.ffmpegAvailable ? 'Ready' : 'Worker Required'}
                </span>
              </div>

              <div className="space-y-2 max-h-64 overflow-y-auto">
                {videos.length === 0 && uploadedVideos.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4">
                    No MP4 clips in your library yet. Generate clips in Studio or upload an MP4 file above.
                  </p>
                ) : (
                  <>
                    {videos.map((v) => (
                      <div
                        key={v.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#06070B] p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">{v.title}</p>
                          <p className="text-slate-500 font-mono">
                            {v.durationSeconds}s · {v.resolution}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() =>
                            addClipToTimeline('video', v.id, v.title, v.url, v.durationSeconds || 5)
                          }
                          className="shrink-0 rounded-md bg-sky-600/20 border border-sky-500/40 px-2 py-1 text-sky-300 hover:bg-sky-600/30"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                    {uploadedVideos.map((m) => (
                      <div
                        key={m.id}
                        className="flex items-center justify-between gap-2 rounded-lg border border-white/10 bg-[#06070B] p-2.5 text-xs"
                      >
                        <div className="min-w-0">
                          <p className="font-medium text-white truncate">{m.originalName}</p>
                          <p className="text-slate-500 font-mono">Uploaded MP4</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => addClipToTimeline('media', m.id, m.originalName, m.url, 10)}
                          className="shrink-0 rounded-md bg-sky-600/20 border border-sky-500/40 px-2 py-1 text-sky-300 hover:bg-sky-600/30"
                        >
                          <Plus className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    ))}
                  </>
                )}
              </div>
            </div>

            {/* Audio / Music / Voiceover Track */}
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 space-y-3">
              <div className="flex items-center gap-2 text-sm font-semibold text-white">
                <Music className="h-4 w-4 text-sky-400" />
                <span>Music & Voiceover Sync</span>
              </div>
              <select
                value={audioMediaId}
                onChange={(e) => setAudioMediaId(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
              >
                <option value="">No external audio track</option>
                {uploadedAudio.map((a) => (
                  <option key={a.id} value={a.id}>
                    {a.originalName}
                  </option>
                ))}
              </select>
              <div>
                <div className="flex justify-between text-xs text-slate-400 mb-1">
                  <span>Audio Gain</span>
                  <span className="font-mono tabular-nums">{Math.round(audioVolume * 100)}%</span>
                </div>
                <input
                  type="range"
                  min={0}
                  max={2}
                  step={0.1}
                  value={audioVolume}
                  onChange={(e) => setAudioVolume(Number(e.target.value))}
                  className="w-full accent-sky-400"
                />
              </div>
            </div>

            {/* Text Overlays & Subtitles */}
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-xs font-semibold text-white">Text Overlays</h3>
                <button
                  type="button"
                  onClick={() =>
                    setOverlays((prev) => [
                      ...prev,
                      { id: String(Date.now()), text: 'PIXORA AI', startSeconds: 0, endSeconds: 3 },
                    ])
                  }
                  className="text-xs text-sky-400 hover:text-sky-300"
                >
                  + Add Overlay
                </button>
              </div>
              {overlays.map((ov, idx) => (
                <div key={ov.id} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                  <input
                    type="text"
                    value={ov.text}
                    onChange={(e) =>
                      setOverlays((p) =>
                        p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                      )
                    }
                    className="col-span-6 rounded border border-white/10 bg-[#06070B] px-2 py-1 text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={ov.startSeconds}
                    onChange={(e) =>
                      setOverlays((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, startSeconds: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="col-span-2 rounded border border-white/10 bg-[#06070B] px-1.5 py-1 font-mono text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={ov.endSeconds}
                    onChange={(e) =>
                      setOverlays((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, endSeconds: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="col-span-2 rounded border border-white/10 bg-[#06070B] px-1.5 py-1 font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setOverlays((p) => p.filter((_, i) => i !== idx))}
                    className="col-span-2 flex justify-center text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}

              <div className="flex items-center justify-between border-t border-white/10 pt-3">
                <h3 className="text-xs font-semibold text-white">Subtitles (SRT Burn-In)</h3>
                <button
                  type="button"
                  onClick={() =>
                    setSubtitles((prev) => [
                      ...prev,
                      {
                        id: String(Date.now()),
                        text: 'Subtitle cue line',
                        startSeconds: 0,
                        endSeconds: 4,
                      },
                    ])
                  }
                  className="text-xs text-sky-400 hover:text-sky-300"
                >
                  + Add Subtitle
                </button>
              </div>
              {subtitles.map((sub, idx) => (
                <div key={sub.id} className="grid grid-cols-12 gap-1.5 items-center text-xs">
                  <input
                    type="text"
                    value={sub.text}
                    onChange={(e) =>
                      setSubtitles((p) =>
                        p.map((x, i) => (i === idx ? { ...x, text: e.target.value } : x))
                      )
                    }
                    className="col-span-6 rounded border border-white/10 bg-[#06070B] px-2 py-1 text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={sub.startSeconds}
                    onChange={(e) =>
                      setSubtitles((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, startSeconds: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="col-span-2 rounded border border-white/10 bg-[#06070B] px-1.5 py-1 font-mono text-white"
                  />
                  <input
                    type="number"
                    min={0}
                    value={sub.endSeconds}
                    onChange={(e) =>
                      setSubtitles((p) =>
                        p.map((x, i) =>
                          i === idx ? { ...x, endSeconds: Number(e.target.value) } : x
                        )
                      )
                    }
                    className="col-span-2 rounded border border-white/10 bg-[#06070B] px-1.5 py-1 font-mono text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setSubtitles((p) => p.filter((_, i) => i !== idx))}
                    className="col-span-2 flex justify-center text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-3.5 w-3.5" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Timeline & Preview */}
          <div className="xl:col-span-8 space-y-6">
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2">
                  <Scissors className="h-4 w-4 text-sky-400" />
                  <h2 className="text-sm font-semibold text-white">
                    Scene Arrangement & Clip Trimming
                  </h2>
                </div>
                <div className="flex items-center gap-2">
                  <select
                    value={transitionType}
                    onChange={(e) => setTransitionType(e.target.value as 'none' | 'fade')}
                    className="rounded-lg border border-white/10 bg-[#06070B] px-2.5 py-1.5 text-xs text-white"
                  >
                    <option value="fade">Fade Transitions</option>
                    <option value="none">Hard Cut</option>
                  </select>
                  <select
                    value={resolution}
                    onChange={(e) => setResolution(e.target.value as '480p' | '720p' | '1080p')}
                    className="rounded-lg border border-white/10 bg-[#06070B] px-2.5 py-1.5 text-xs font-mono text-white"
                  >
                    <option value="480p">480p</option>
                    <option value="720p">720p</option>
                    <option value="1080p">1080p</option>
                  </select>
                </div>
              </div>

              {timeline.length === 0 ? (
                <div className="rounded-lg border border-dashed border-white/15 bg-[#06070B] p-10 text-center text-xs text-slate-400">
                  Timeline is empty. Click the + button next to clips in the Media Bin to sequence and trim scenes.
                </div>
              ) : (
                <div className="space-y-2.5">
                  {timeline.map((clip, idx) => (
                    <div
                      key={clip.uid}
                      className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 rounded-lg border border-white/10 bg-[#06070B] p-3"
                    >
                      <div className="flex items-center gap-3 min-w-0">
                        <span className="font-mono text-xs text-sky-400 shrink-0">#{idx + 1}</span>
                        <span className="text-sm font-medium text-white truncate">{clip.title}</span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2 text-xs">
                        <label className="text-slate-400">In(s)</label>
                        <input
                          type="number"
                          min={0}
                          step={0.5}
                          value={clip.trimStartSeconds}
                          onChange={(e) =>
                            setTimeline((p) =>
                              p.map((x) =>
                                x.uid === clip.uid
                                  ? { ...x, trimStartSeconds: Number(e.target.value) }
                                  : x
                              )
                            )
                          }
                          className="w-16 rounded border border-white/10 bg-[#0B0E17] px-2 py-1 font-mono text-white"
                        />
                        <label className="text-slate-400">Out(s)</label>
                        <input
                          type="number"
                          min={0.5}
                          step={0.5}
                          value={clip.trimEndSeconds}
                          onChange={(e) =>
                            setTimeline((p) =>
                              p.map((x) =>
                                x.uid === clip.uid
                                  ? { ...x, trimEndSeconds: Number(e.target.value) }
                                  : x
                              )
                            )
                          }
                          className="w-16 rounded border border-white/10 bg-[#0B0E17] px-2 py-1 font-mono text-white"
                        />
                        <button
                          type="button"
                          onClick={() => moveClip(idx, -1)}
                          className="rounded border border-white/10 p-1 text-slate-300 hover:text-white"
                          aria-label="Move clip up"
                        >
                          <ArrowUp className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() => moveClip(idx, 1)}
                          className="rounded border border-white/10 p-1 text-slate-300 hover:text-white"
                          aria-label="Move clip down"
                        >
                          <ArrowDown className="h-3.5 w-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setTimeline((p) => p.filter((x) => x.uid !== clip.uid))
                          }
                          className="rounded border border-white/10 p-1 text-slate-400 hover:text-rose-400"
                          aria-label="Remove clip"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}

              <div className="flex flex-col sm:flex-row gap-3 pt-2 border-t border-white/10">
                <input
                  type="text"
                  value={exportTitle}
                  onChange={(e) => setExportTitle(e.target.value)}
                  placeholder="Export title"
                  className="flex-1 rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
                />
                <button
                  type="button"
                  disabled={exporting || timeline.length === 0}
                  onClick={() => void handleExport()}
                  className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50 whitespace-nowrap"
                >
                  {exporting ? (
                    <Loader2 className="h-4 w-4 animate-spin" />
                  ) : (
                    <Film className="h-4 w-4" />
                  )}
                  <span>{t.exportMp4}</span>
                </button>
              </div>

              {error && <p className="text-xs text-rose-400">{error}</p>}
            </div>

            {exportedVideo && (
              <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{exportedVideo.title}</h3>
                  <a
                    href={exportedVideo.url}
                    download
                    className="text-xs font-medium text-sky-400 hover:text-sky-300"
                  >
                    Download MP4
                  </a>
                </div>
                <video
                  src={exportedVideo.url}
                  controls
                  className="w-full rounded-lg border border-white/10 bg-black"
                />
              </div>
            )}
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
