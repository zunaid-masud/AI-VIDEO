import React, { useEffect, useState } from 'react';
import { FolderPlus, Film, Trash2, AlertCircle, CheckCircle2, Clock } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { formatDuration } from '../i18n.ts';
import type { GenerationJob, Project } from '../types/index.ts';

export function ProjectsPage() {
  const { user, navigate, apiFetch, setStudioDraft } = useApp();
  const [projects, setProjects] = useState<Project[]>([]);
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ projects: Project[] }>('/api/projects')
      .then((res) => setProjects(res.projects))
      .catch((err) => setError(err instanceof Error ? err.message : 'Failed to load projects.'))
      .finally(() => setLoading(false));
  }, [user, apiFetch]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      navigate('/login');
      return;
    }
    if (!title.trim()) return;
    setError(null);
    try {
      const res = await apiFetch<{ project: Project }>('/api/projects', {
        method: 'POST',
        body: JSON.stringify({ title, description }),
      });
      setProjects((prev) => [res.project, ...prev]);
      setTitle('');
      setDescription('');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to create project.');
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/projects/${id}`, { method: 'DELETE' });
      setProjects((prev) => prev.filter((p) => p.id !== id));
    } catch {
      // ignore
    }
  };

  return (
    <WorkspaceLayout title="My Projects" breadcrumb="PIXORA Workspace / Projects">
      {!user ? (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center space-y-3">
          <p className="text-sm text-slate-300">Sign in to organize your video campaigns and storyboards into projects.</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Sign In
          </button>
        </div>
      ) : (
        <div className="space-y-6">
          <form
            onSubmit={handleCreate}
            className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 grid grid-cols-1 sm:grid-cols-12 gap-3 items-end"
          >
            <div className="sm:col-span-4">
              <label className="block text-xs text-slate-400 mb-1">Project Title</label>
              <input
                type="text"
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder="Autumn Brand Launch"
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-6">
              <label className="block text-xs text-slate-400 mb-1">Brief / Notes</label>
              <input
                type="text"
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                placeholder="16:9 product film + 9:16 social cutdowns"
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>
            <div className="sm:col-span-2">
              <button
                type="submit"
                className="flex w-full items-center justify-center gap-1.5 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-sm font-semibold text-white"
              >
                <FolderPlus className="h-4 w-4" />
                <span>Create</span>
              </button>
            </div>
          </form>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          {loading ? (
            <p className="text-sm text-slate-400">Loading projects...</p>
          ) : projects.length === 0 ? (
            <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0E17] p-10 text-center space-y-2">
              <Film className="h-6 w-6 text-sky-400 mx-auto" />
              <p className="text-sm font-medium text-white">No projects yet</p>
              <p className="text-xs text-slate-400">Create your first project above to group clips and timelines.</p>
            </div>
          ) : (
            <div className="grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3">
              {projects.map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 flex flex-col justify-between gap-4"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-display text-base font-semibold text-white">{p.title}</h3>
                      <button
                        type="button"
                        onClick={() => void handleDelete(p.id)}
                        className="text-slate-500 hover:text-rose-400"
                        aria-label={`Delete ${p.title}`}
                      >
                        <Trash2 className="h-4 w-4" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-400">{p.description || 'No description'}</p>
                    <p className="text-xs font-mono text-slate-500">
                      {p.mode} · {p.resolution} · {p.aspectRatio}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => {
                      setStudioDraft({ mode: p.mode });
                      navigate('/studio');
                    }}
                    className="text-xs font-medium text-sky-400 hover:text-sky-300 text-left"
                  >
                    Open in Video Studio
                  </button>
                </div>
              ))}
            </div>
          )}
        </div>
      )}
    </WorkspaceLayout>
  );
}

export function HistoryPage() {
  const { user, navigate, apiFetch } = useApp();
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [filter, setFilter] = useState<'all' | 'completed' | 'failed'>('all');
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }
    apiFetch<{ jobs: GenerationJob[] }>('/api/jobs')
      .then((res) => setJobs(res.jobs))
      .catch(() => {})
      .finally(() => setLoading(false));
  }, [user, apiFetch]);

  const filtered = jobs.filter((j) => (filter === 'all' ? true : j.status === filter));

  return (
    <WorkspaceLayout
      title="Video History"
      breadcrumb="PIXORA Workspace / Generation Jobs"
      actions={
        <div className="flex items-center gap-1 rounded-lg bg-[#111626] p-1 border border-white/10">
          {(['all', 'completed', 'failed'] as const).map((f) => (
            <button
              key={f}
              type="button"
              onClick={() => setFilter(f)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
                filter === f ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {f}
            </button>
          ))}
        </div>
      }
    >
      {!user ? (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center space-y-3">
          <p className="text-sm text-slate-300">Sign in to inspect your generation jobs and download completed videos.</p>
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Sign In
          </button>
        </div>
      ) : loading ? (
        <p className="text-sm text-slate-400">Loading generation history...</p>
      ) : filtered.length === 0 ? (
        <div className="rounded-xl border border-dashed border-white/15 bg-[#0B0E17] p-10 text-center space-y-3">
          <p className="text-sm text-slate-300">No generation jobs found for this filter.</p>
          <button
            type="button"
            onClick={() => navigate('/studio')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white"
          >
            Start Generating in Studio
          </button>
        </div>
      ) : (
        <div className="space-y-4">
          {filtered.map((job) => (
            <div
              key={job.id}
              className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3"
            >
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs">
                  {job.status === 'completed' ? (
                    <CheckCircle2 className="h-4 w-4 text-emerald-400" />
                  ) : job.status === 'failed' ? (
                    <AlertCircle className="h-4 w-4 text-rose-400" />
                  ) : (
                    <Clock className="h-4 w-4 text-sky-400" />
                  )}
                  <span className="font-semibold text-white capitalize">{job.status}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400">{job.modelId}</span>
                  <span aria-hidden="true">·</span>
                  <span className="font-mono text-slate-400 tabular-nums">
                    {formatDuration(job.durationSeconds)} · {job.resolution} · {job.aspectRatio}
                  </span>
                </div>
                <span className="font-mono text-xs text-slate-500 tabular-nums">
                  {new Date(job.createdAt).toLocaleString()}
                </span>
              </div>

              <p className="text-sm text-slate-200">{job.promptSpec.mainPrompt}</p>

              {job.errorMessage && (
                <p className="rounded-lg border border-rose-500/30 bg-rose-500/10 px-3 py-2 text-xs text-rose-300">
                  {job.errorMessage}
                </p>
              )}

              {job.outputVideoUrl && (
                <div className="pt-2 space-y-2">
                  <video
                    src={job.outputVideoUrl}
                    controls
                    className="w-full max-w-xl rounded-lg border border-white/10 bg-black"
                  />
                  <a
                    href={job.outputVideoUrl}
                    download
                    className="inline-block text-xs font-medium text-sky-400 hover:text-sky-300"
                  >
                    Download MP4
                  </a>
                </div>
              )}
            </div>
          ))}
        </div>
      )}
    </WorkspaceLayout>
  );
}
