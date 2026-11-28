import React, { useEffect, useState } from 'react';
import { ArrowRight, Clapperboard, Film, Image as ImageIcon, Layers, Wand2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { formatBytes, formatDuration } from '../i18n.ts';
import type { GenerationJob, Project } from '../types/index.ts';

export function DashboardPage() {
  const { user, navigate, apiFetch, models } = useApp();
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [projects, setProjects] = useState<Project[]>([]);

  useEffect(() => {
    if (!user) return;
    Promise.all([
      apiFetch<{ jobs: GenerationJob[] }>('/api/jobs'),
      apiFetch<{ projects: Project[] }>('/api/projects'),
    ])
      .then(([jRes, pRes]) => {
        setJobs(jRes.jobs);
        setProjects(pRes.projects);
      })
      .catch(() => {});
  }, [user, apiFetch]);

  if (!user) {
    return (
      <WorkspaceLayout title="User Dashboard" breadcrumb="PIXORA Workspace / Overview">
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center space-y-4">
          <h2 className="font-display text-xl font-semibold text-white">
            Sign in to access your PIXORA AI Dashboard
          </h2>
          <p className="text-sm text-slate-400 max-w-md mx-auto">
            Track daily generation quotas, open recent multi-scene jobs, manage uploaded assets, and launch your studios.
          </p>
          <div className="flex justify-center gap-3">
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => navigate('/register')}
              className="rounded-xl border border-white/15 px-5 py-2.5 text-sm font-semibold text-white"
            >
              Create Account
            </button>
          </div>
        </div>
      </WorkspaceLayout>
    );
  }

  const readyModels = models.filter((m) => m.available).length;

  return (
    <WorkspaceLayout
      title={`Welcome, ${user.name}`}
      breadcrumb="PIXORA Workspace / User Dashboard"
      actions={
        <button
          type="button"
          onClick={() => navigate('/studio')}
          className="inline-flex items-center gap-2 rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-4 py-2 text-xs font-semibold text-white"
        >
          <Clapperboard className="h-3.5 w-3.5" />
          <span>New Video</span>
        </button>
      }
    >
      <div className="space-y-8">
        {/* Quota & Usage Strip */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
            <p className="text-xs text-slate-400">Daily Generation Quota</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {user.dailyJobsUsed} / {user.dailyJobLimit}
            </p>
            <p className="text-xs text-slate-500 mt-1 capitalize">Plan: {user.plan}</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
            <p className="text-xs text-slate-400">Storage Used</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {formatBytes(user.storageUsedBytes)}
            </p>
            <p className="text-xs text-slate-500 mt-1">
              Limit: {formatBytes(user.storageLimitBytes)}
            </p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
            <p className="text-xs text-slate-400">Active Projects</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {projects.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">{jobs.length} total jobs</p>
          </div>
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
            <p className="text-xs text-slate-400">Configured Models</p>
            <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
              {readyModels} / {models.length}
            </p>
            <p className="text-xs text-slate-500 mt-1">Live provider status</p>
          </div>
        </div>

        {/* Studio Launchers */}
        <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            { label: 'Text to Video Studio', to: '/text-to-video' as const, icon: Clapperboard },
            { label: 'Image to Video Studio', to: '/image-to-video' as const, icon: ImageIcon },
            { label: 'Multi-Image Studio', to: '/multi-image' as const, icon: Layers },
            { label: 'Long Video Creator', to: '/long-video' as const, icon: Film },
          ].map((item) => {
            const Icon = item.icon;
            return (
              <button
                key={item.to}
                type="button"
                onClick={() => navigate(item.to)}
                className="flex items-center justify-between rounded-xl border border-white/10 bg-[#0B0E17] p-4 text-left hover:border-sky-400/50 transition-colors"
              >
                <div className="flex items-center gap-3">
                  <Icon className="h-4 w-4 text-sky-400" />
                  <span className="text-sm font-medium text-white">{item.label}</span>
                </div>
                <ArrowRight className="h-4 w-4 text-slate-400" />
              </button>
            );
          })}
        </div>

        {/* Recent Jobs */}
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
          <div className="flex items-center justify-between">
            <h2 className="text-sm font-semibold text-white">Recent Generation Jobs</h2>
            <button
              type="button"
              onClick={() => navigate('/history')}
              className="text-xs text-sky-400 hover:text-sky-300"
            >
              View All
            </button>
          </div>

          {jobs.length === 0 ? (
            <div className="py-6 text-center space-y-2">
              <Wand2 className="h-5 w-5 text-sky-400 mx-auto" />
              <p className="text-xs text-slate-400">
                No generation jobs recorded yet. Launch any studio above to begin.
              </p>
            </div>
          ) : (
            <div className="divide-y divide-white/10">
              {jobs.slice(0, 6).map((j) => (
                <div key={j.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div className="min-w-0">
                    <p className="text-sm text-white truncate">{j.promptSpec.mainPrompt}</p>
                    <p className="text-slate-400 font-mono mt-0.5">
                      {j.modelId} · {formatDuration(j.durationSeconds)} · {j.resolution}
                    </p>
                  </div>
                  <span
                    className={`shrink-0 font-medium capitalize ${
                      j.status === 'completed'
                        ? 'text-emerald-400'
                        : j.status === 'failed'
                        ? 'text-rose-400'
                        : 'text-sky-400'
                    }`}
                  >
                    {j.status}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </WorkspaceLayout>
  );
}

export function ProfilePage() {
  const { user, navigate, apiFetch, setAuthSession, token } = useApp();
  const [name, setName] = useState(user?.name || '');
  const [language, setLanguage] = useState<'en' | 'bn'>(user?.language || 'en');
  const [currency, setCurrency] = useState<'USD' | 'BDT'>(user?.currency || 'USD');
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setName(user.name);
      setLanguage(user.language);
      setCurrency(user.currency);
    }
  }, [user]);

  if (!user) {
    return (
      <WorkspaceLayout title="User Profile" breadcrumb="PIXORA Account / Profile">
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Sign In to View Profile
          </button>
        </div>
      </WorkspaceLayout>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setMessage(null);
    setError(null);
    try {
      const res = await apiFetch<{ user: typeof user }>('/api/user/profile', {
        method: 'PATCH',
        body: JSON.stringify({ name, language, currency }),
      });
      setAuthSession(res.user, token);
      setMessage('Profile updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update profile.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <WorkspaceLayout title="User Profile" breadcrumb="PIXORA Account / Profile">
      <form
        onSubmit={handleSave}
        className="max-w-xl rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-5"
      >
        <div className="flex items-center justify-between border-b border-white/10 pb-4">
          <div>
            <p className="text-sm font-semibold text-white">{user.email}</p>
            <p className="text-xs text-slate-400 capitalize">
              Role: {user.role} · Plan: {user.plan}
            </p>
          </div>
          <span className="font-mono text-xs text-sky-400">
            Joined {new Date(user.createdAt).toLocaleDateString()}
          </span>
        </div>

        <div>
          <label className="block text-xs text-slate-400 mb-1">Display Name</label>
          <input
            type="text"
            value={name}
            onChange={(e) => setName(e.target.value)}
            className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2 text-sm text-white"
          />
        </div>

        <div className="grid grid-cols-2 gap-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Preferred Language</label>
            <select
              value={language}
              onChange={(e) => setLanguage(e.target.value as 'en' | 'bn')}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
            >
              <option value="en">English</option>
              <option value="bn">বাংলা (Bangla)</option>
            </select>
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Preferred Currency</label>
            <select
              value={currency}
              onChange={(e) => setCurrency(e.target.value as 'USD' | 'BDT')}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
            >
              <option value="USD">USD ($)</option>
              <option value="BDT">BDT (৳)</option>
            </select>
          </div>
        </div>

        {message && <p className="text-xs text-emerald-400">{message}</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}

        <button
          type="submit"
          disabled={saving}
          className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
        >
          {saving ? 'Saving...' : 'Save Profile'}
        </button>
      </form>
    </WorkspaceLayout>
  );
}

export function SettingsPage() {
  const { user, navigate, apiFetch, setAuthSession, token } = useApp();
  const [customEndpointUrl, setCustomEndpointUrl] = useState(user?.customEndpointUrl || '');
  const [defaultResolution, setDefaultResolution] = useState(user?.defaultResolution || '720p');
  const [defaultAspectRatio, setDefaultAspectRatio] = useState(user?.defaultAspectRatio || '16:9');
  const [currentPassword, setCurrentPassword] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    if (user) {
      setCustomEndpointUrl(user.customEndpointUrl || '');
      setDefaultResolution(user.defaultResolution || '720p');
      setDefaultAspectRatio(user.defaultAspectRatio || '16:9');
    }
  }, [user]);

  if (!user) {
    return (
      <WorkspaceLayout title="Settings" breadcrumb="PIXORA Account / Settings">
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center">
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Sign In to Configure Settings
          </button>
        </div>
      </WorkspaceLayout>
    );
  }

  const savePreferences = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      const res = await apiFetch<{ user: typeof user }>('/api/user/settings', {
        method: 'PATCH',
        body: JSON.stringify({
          customEndpointUrl: customEndpointUrl.trim() || null,
          defaultResolution,
          defaultAspectRatio,
        }),
      });
      setAuthSession(res.user, token);
      setNotice('Studio preferences saved.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update settings.');
    }
  };

  const updatePassword = async (e: React.FormEvent) => {
    e.preventDefault();
    setNotice(null);
    setError(null);
    try {
      await apiFetch('/api/user/password', {
        method: 'PATCH',
        body: JSON.stringify({ currentPassword, newPassword }),
      });
      setCurrentPassword('');
      setNewPassword('');
      setNotice('Password updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Password update failed.');
    }
  };

  return (
    <WorkspaceLayout title="Settings" breadcrumb="PIXORA Account / Preferences & Security">
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        <form
          onSubmit={savePreferences}
          className="rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-white">Studio & Custom Endpoint Preferences</h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1">
              User-Configured Custom Video Endpoint (HTTPS)
            </label>
            <input
              type="url"
              value={customEndpointUrl}
              onChange={(e) => setCustomEndpointUrl(e.target.value)}
              placeholder="https://your-gpu-inference.example.com/generate"
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
            />
          </div>
          <div className="grid grid-cols-2 gap-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default Resolution</label>
              <select
                value={defaultResolution}
                onChange={(e) => setDefaultResolution(e.target.value as typeof defaultResolution)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              >
                <option value="480p">480p</option>
                <option value="720p">720p</option>
                <option value="1080p">1080p</option>
                <option value="2K">2K</option>
                <option value="4K">4K</option>
              </select>
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Default Aspect Ratio</label>
              <select
                value={defaultAspectRatio}
                onChange={(e) => setDefaultAspectRatio(e.target.value as typeof defaultAspectRatio)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              >
                <option value="16:9">16:9</option>
                <option value="9:16">9:16</option>
                <option value="1:1">1:1</option>
                <option value="4:5">4:5</option>
                <option value="21:9">21:9</option>
              </select>
            </div>
          </div>
          <button
            type="submit"
            className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
          >
            Save Settings
          </button>
        </form>

        <form
          onSubmit={updatePassword}
          className="rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-4"
        >
          <h2 className="text-sm font-semibold text-white">Change Password</h2>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Current Password</label>
            <input
              type="password"
              value={currentPassword}
              onChange={(e) => setCurrentPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">New Password (min 8 chars)</label>
            <input
              type="password"
              minLength={8}
              value={newPassword}
              onChange={(e) => setNewPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
            />
          </div>
          <button
            type="submit"
            className="rounded-xl border border-white/15 bg-[#111626] px-5 py-2 text-sm font-semibold text-white hover:border-sky-400/50"
          >
            Update Password
          </button>
        </form>
      </div>

      {notice && <p className="mt-4 text-xs text-emerald-400">{notice}</p>}
      {error && <p className="mt-4 text-xs text-rose-400">{error}</p>}
    </WorkspaceLayout>
  );
}
