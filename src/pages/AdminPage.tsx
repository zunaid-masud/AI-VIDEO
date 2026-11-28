import React, { useCallback, useEffect, useState } from 'react';
import { Trash2, ShieldCheck } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import { formatBytes } from '../i18n.ts';
import type {
  AIModelConfig,
  AIProviderConfig,
  ErrorLog,
  GeneratedVideo,
  GenerationJob,
  SystemSettings,
  UploadedMedia,
  User,
} from '../types/index.ts';

type AdminTab = 'overview' | 'users' | 'providers' | 'jobs' | 'errors' | 'storage';

export function AdminPage() {
  const { user, settings, apiFetch, setAuthSession, refreshModelsAndSettings, navigate } = useApp();
  const [tab, setTab] = useState<AdminTab>('overview');

  // Bootstrap claim state
  const [claimName, setClaimName] = useState('PIXORA Admin');
  const [claimEmail, setClaimEmail] = useState('');
  const [claimPassword, setClaimPassword] = useState('');
  const [claimPasscode, setClaimPasscode] = useState('');
  const [claiming, setClaiming] = useState(false);

  // Admin data
  const [stats, setStats] = useState<{
    userCount: number;
    jobCount: number;
    failedJobs: number;
    videoCount: number;
    totalStorageBytes: number;
  } | null>(null);
  const [adminSettings, setAdminSettings] = useState<SystemSettings | null>(null);
  const [users, setUsers] = useState<User[]>([]);
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [models, setModels] = useState<AIModelConfig[]>([]);
  const [jobs, setJobs] = useState<GenerationJob[]>([]);
  const [errors, setErrors] = useState<ErrorLog[]>([]);
  const [storage, setStorage] = useState<{ media: UploadedMedia[]; videos: GeneratedVideo[] }>({
    media: [],
    videos: [],
  });

  const [newModelId, setNewModelId] = useState('');
  const [newModelName, setNewModelName] = useState('');
  const [newModelProvider, setNewModelProvider] = useState('self-hosted-gpu');
  const [providerEdits, setProviderEdits] = useState<Record<string, { endpointUrl: string; apiKey: string }>>({});

  const [notice, setNotice] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const loadAdminData = useCallback(async () => {
    if (!user || user.role !== 'admin') return;
    try {
      const [ov, us, pr, jb, er, st] = await Promise.all([
        apiFetch<{ stats: typeof stats; settings: SystemSettings }>('/api/admin/overview'),
        apiFetch<{ users: User[] }>('/api/admin/users'),
        apiFetch<{ providers: AIProviderConfig[]; models: AIModelConfig[] }>('/api/admin/providers'),
        apiFetch<{ jobs: GenerationJob[] }>('/api/admin/jobs'),
        apiFetch<{ errors: ErrorLog[] }>('/api/admin/errors'),
        apiFetch<{ media: UploadedMedia[]; videos: GeneratedVideo[] }>('/api/admin/storage'),
      ]);
      setStats(ov.stats);
      setAdminSettings(ov.settings);
      setUsers(us.users);
      setProviders(pr.providers);
      setModels(pr.models);
      setJobs(jb.jobs);
      setErrors(er.errors);
      setStorage(st);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load admin console.');
    }
  }, [user, apiFetch]);

  useEffect(() => {
    void loadAdminData();
  }, [loadAdminData]);

  const handleBootstrapAdmin = async (e: React.FormEvent) => {
    e.preventDefault();
    setClaiming(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/admin-bootstrap', {
        method: 'POST',
        body: JSON.stringify({
          name: claimName,
          email: claimEmail,
          password: claimPassword,
          envPasscode: claimPasscode || undefined,
        }),
      });
      setAuthSession(res.user, res.token);
      await refreshModelsAndSettings();
      setNotice('Administrator account claimed and active.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Admin setup failed.');
    } finally {
      setClaiming(false);
    }
  };

  if (!user || user.role !== 'admin') {
    return (
      <WorkspaceLayout title="Admin Dashboard" breadcrumb="PIXORA Governance / Administration">
        {settings?.adminBootstrapRequired ? (
          <form
            onSubmit={handleBootstrapAdmin}
            className="max-w-lg rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-4"
          >
            <div className="flex items-center gap-2 text-sky-400">
              <ShieldCheck className="h-5 w-5" />
              <h2 className="font-display text-lg font-semibold text-white">
                First-Run Admin Setup
              </h2>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              No administrator account has been claimed yet. Claim the initial administrator credentials below. This one-time setup locks automatically once claimed.
            </p>

            <div>
              <label className="block text-xs text-slate-400 mb-1">Admin Name</label>
              <input
                type="text"
                required
                value={claimName}
                onChange={(e) => setClaimName(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Admin Email</label>
              <input
                type="email"
                required
                value={claimEmail}
                onChange={(e) => setClaimEmail(e.target.value)}
                placeholder="admin@yourdomain.com"
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">Password (min 8 chars)</label>
              <input
                type="password"
                required
                minLength={8}
                value={claimPassword}
                onChange={(e) => setClaimPassword(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">
                Bootstrap Passcode (only if ADMIN_BOOTSTRAP_PASSCODE is set)
              </label>
              <input
                type="password"
                value={claimPasscode}
                onChange={(e) => setClaimPasscode(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-sm text-white"
              />
            </div>

            {error && <p className="text-xs text-rose-400">{error}</p>}

            <button
              type="submit"
              disabled={claiming}
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white"
            >
              {claiming ? 'Provisioning Admin...' : 'Claim Administrator Access'}
            </button>
          </form>
        ) : (
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-8 text-center space-y-3">
            <h2 className="font-display text-lg font-semibold text-white">
              Administrator Access Required
            </h2>
            <p className="text-xs text-slate-400">
              This console is restricted to authorized administrators.
            </p>
            <button
              type="button"
              onClick={() => navigate('/login')}
              className="rounded-lg bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
            >
              Sign In as Admin
            </button>
          </div>
        )}
      </WorkspaceLayout>
    );
  }

  const updateUserRecord = async (id: string, patch: Record<string, unknown>) => {
    setError(null);
    try {
      await apiFetch(`/api/admin/users/${id}`, {
        method: 'PATCH',
        body: JSON.stringify(patch),
      });
      await loadAdminData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'User update failed.');
    }
  };

  const saveProvider = async (id: string, enabled?: boolean) => {
    setError(null);
    setNotice(null);
    const edit = providerEdits[id] || { endpointUrl: '', apiKey: '' };
    try {
      await apiFetch(`/api/admin/providers/${id}`, {
        method: 'PATCH',
        body: JSON.stringify({
          ...(edit.endpointUrl ? { endpointUrl: edit.endpointUrl } : {}),
          ...(edit.apiKey ? { apiKey: edit.apiKey } : {}),
          ...(typeof enabled === 'boolean' ? { enabled } : {}),
        }),
      });
      await loadAdminData();
      await refreshModelsAndSettings();
      setNotice(`Provider "${id}" updated.`);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Provider update failed.');
    }
  };

  const toggleModel = async (m: AIModelConfig) => {
    try {
      await apiFetch(`/api/admin/models/${m.id}`, {
        method: 'PATCH',
        body: JSON.stringify({ enabled: !m.enabled }),
      });
      await loadAdminData();
      await refreshModelsAndSettings();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Model update failed.');
    }
  };

  const handleAddModel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newModelId.trim() || !newModelName.trim()) return;
    try {
      await apiFetch('/api/admin/models', {
        method: 'POST',
        body: JSON.stringify({
          id: newModelId,
          name: newModelName,
          providerId: newModelProvider,
          tier: 'self-hosted',
        }),
      });
      setNewModelId('');
      setNewModelName('');
      await loadAdminData();
      await refreshModelsAndSettings();
      setNotice('Model registered.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to add model.');
    }
  };

  const saveGlobalSettings = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!adminSettings) return;
    try {
      const res = await apiFetch<{ settings: SystemSettings }>('/api/admin/settings', {
        method: 'PATCH',
        body: JSON.stringify(adminSettings),
      });
      setAdminSettings(res.settings);
      await refreshModelsAndSettings();
      setNotice('Platform limits updated.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save settings.');
    }
  };

  return (
    <WorkspaceLayout
      title="Admin Dashboard"
      breadcrumb="PIXORA Control Plane / System Administration"
      actions={
        <div className="flex flex-wrap gap-1 rounded-lg bg-[#111626] p-1 border border-white/10">
          {(['overview', 'users', 'providers', 'jobs', 'errors', 'storage'] as const).map((t) => (
            <button
              key={t}
              type="button"
              onClick={() => setTab(t)}
              className={`rounded-md px-3 py-1 text-xs font-medium capitalize ${
                tab === t ? 'bg-violet-600 text-white' : 'text-slate-400 hover:text-white'
              }`}
            >
              {t}
            </button>
          ))}
        </div>
      }
    >
      {notice && <p className="mb-4 text-xs text-emerald-400">{notice}</p>}
      {error && <p className="mb-4 text-xs text-rose-400">{error}</p>}

      {tab === 'overview' && stats && adminSettings && (
        <div className="space-y-6">
          <div className="grid grid-cols-2 lg:grid-cols-5 gap-4">
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
              <p className="text-xs text-slate-400">Users</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">{stats.userCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
              <p className="text-xs text-slate-400">Total Jobs</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">{stats.jobCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
              <p className="text-xs text-slate-400">Failed Jobs</p>
              <p className="font-mono text-2xl font-bold text-rose-400 tabular-nums mt-1">{stats.failedJobs}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
              <p className="text-xs text-slate-400">Stored Videos</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">{stats.videoCount}</p>
            </div>
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4">
              <p className="text-xs text-slate-400">Storage Footprint</p>
              <p className="font-mono text-2xl font-bold text-white tabular-nums mt-1">
                {formatBytes(stats.totalStorageBytes)}
              </p>
            </div>
          </div>

          <form
            onSubmit={saveGlobalSettings}
            className="rounded-xl border border-white/10 bg-[#0B0E17] p-6 space-y-4 max-w-2xl"
          >
            <h2 className="text-sm font-semibold text-white">Free Mode & Global System Limits</h2>
            <div className="grid grid-cols-2 gap-4 text-xs">
              <div>
                <label className="block text-slate-400 mb-1">Free Daily Job Limit</label>
                <input
                  type="number"
                  min={1}
                  value={adminSettings.freeDailyJobLimit}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, freeDailyJobLimit: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Free Max Duration (seconds)</label>
                <input
                  type="number"
                  min={5}
                  value={adminSettings.freeMaxDurationSeconds}
                  onChange={(e) =>
                    setAdminSettings({
                      ...adminSettings,
                      freeMaxDurationSeconds: Number(e.target.value),
                    })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">Max Upload Size (MB)</label>
                <input
                  type="number"
                  min={5}
                  value={adminSettings.maxUploadSizeMb}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, maxUploadSizeMb: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 font-mono text-white"
                />
              </div>
              <div>
                <label className="block text-slate-400 mb-1">BDT Exchange Rate (per 1 USD)</label>
                <input
                  type="number"
                  min={50}
                  value={adminSettings.bdtExchangeRate}
                  onChange={(e) =>
                    setAdminSettings({ ...adminSettings, bdtExchangeRate: Number(e.target.value) })
                  }
                  className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 font-mono text-white"
                />
              </div>
            </div>

            <label className="flex items-center gap-2 text-xs text-slate-300">
              <input
                type="checkbox"
                checked={adminSettings.maintenanceMode}
                onChange={(e) =>
                  setAdminSettings({ ...adminSettings, maintenanceMode: e.target.checked })
                }
              />
              <span>Enable Maintenance Mode (blocks non-admin generation requests)</span>
            </label>

            <button
              type="submit"
              className="rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2 text-sm font-semibold text-white"
            >
              Save System Settings
            </button>
          </form>
        </div>
      )}

      {tab === 'users' && (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="border-b border-white/10 text-slate-400">
              <tr>
                <th className="p-3">User</th>
                <th className="p-3">Role</th>
                <th className="p-3">Plan</th>
                <th className="p-3">Daily Limit</th>
                <th className="p-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-white/10">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="p-3">
                    <p className="font-medium text-white">{u.name}</p>
                    <p className="text-slate-400">{u.email}</p>
                  </td>
                  <td className="p-3">
                    <select
                      value={u.role}
                      onChange={(e) => void updateUserRecord(u.id, { role: e.target.value })}
                      className="rounded border border-white/10 bg-[#06070B] px-2 py-1 text-white"
                    >
                      <option value="user">user</option>
                      <option value="admin">admin</option>
                    </select>
                  </td>
                  <td className="p-3">
                    <select
                      value={u.plan}
                      onChange={(e) => void updateUserRecord(u.id, { plan: e.target.value })}
                      className="rounded border border-white/10 bg-[#06070B] px-2 py-1 text-white"
                    >
                      <option value="free">free</option>
                      <option value="creator">creator</option>
                      <option value="studio">studio</option>
                      <option value="enterprise">enterprise</option>
                    </select>
                  </td>
                  <td className="p-3 font-mono tabular-nums">
                    <input
                      type="number"
                      defaultValue={u.dailyJobLimit}
                      onBlur={(e) =>
                        void updateUserRecord(u.id, { dailyJobLimit: Number(e.target.value) })
                      }
                      className="w-20 rounded border border-white/10 bg-[#06070B] px-2 py-1 text-white"
                    />
                  </td>
                  <td className="p-3">
                    <button
                      type="button"
                      onClick={() => void updateUserRecord(u.id, { disabled: !u.disabled })}
                      className={`rounded px-2.5 py-1 font-medium ${
                        u.disabled ? 'bg-rose-500/20 text-rose-300' : 'bg-emerald-500/20 text-emerald-300'
                      }`}
                    >
                      {u.disabled ? 'Disabled' : 'Active'}
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {tab === 'providers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 gap-4 lg:grid-cols-2">
            {providers.map((p) => (
              <div key={p.id} className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-3">
                <div className="flex items-center justify-between">
                  <h3 className="text-sm font-semibold text-white">{p.name}</h3>
                  <button
                    type="button"
                    onClick={() => void saveProvider(p.id, !p.enabled)}
                    className={`rounded px-2.5 py-1 text-xs font-medium ${
                      p.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-slate-700 text-slate-300'
                    }`}
                  >
                    {p.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
                <p className="text-xs text-slate-400">{p.statusMessage}</p>
                <div className="grid grid-cols-1 gap-2 text-xs">
                  <input
                    type="url"
                    placeholder={p.endpointUrl || 'Endpoint URL (optional)'}
                    value={providerEdits[p.id]?.endpointUrl || ''}
                    onChange={(e) =>
                      setProviderEdits((prev) => ({
                        ...prev,
                        [p.id]: { endpointUrl: e.target.value, apiKey: prev[p.id]?.apiKey || '' },
                      }))
                    }
                    className="rounded border border-white/10 bg-[#06070B] px-3 py-1.5 text-white"
                  />
                  <input
                    type="password"
                    placeholder={`Set/Rotate credential (${p.envKeyName})`}
                    value={providerEdits[p.id]?.apiKey || ''}
                    onChange={(e) =>
                      setProviderEdits((prev) => ({
                        ...prev,
                        [p.id]: {
                          endpointUrl: prev[p.id]?.endpointUrl || '',
                          apiKey: e.target.value,
                        },
                      }))
                    }
                    className="rounded border border-white/10 bg-[#06070B] px-3 py-1.5 text-white"
                  />
                </div>
                <button
                  type="button"
                  onClick={() => void saveProvider(p.id)}
                  className="rounded-lg border border-white/15 bg-[#111626] px-3 py-1.5 text-xs font-medium text-white hover:border-sky-400/50"
                >
                  Save Provider Config
                </button>
              </div>
            ))}
          </div>

          {/* Models Toggle & Add */}
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
            <h3 className="text-sm font-semibold text-white">Registered AI Models</h3>
            <div className="divide-y divide-white/10">
              {models.map((m) => (
                <div key={m.id} className="py-3 flex items-center justify-between gap-4 text-xs">
                  <div>
                    <p className="font-medium text-white">
                      {m.name} <span className="font-mono text-slate-500">({m.id})</span>
                    </p>
                    <p className="text-slate-400">{m.availabilityReason}</p>
                  </div>
                  <button
                    type="button"
                    onClick={() => void toggleModel(m)}
                    className={`rounded px-3 py-1 font-medium ${
                      m.enabled ? 'bg-emerald-500/20 text-emerald-300' : 'bg-rose-500/20 text-rose-300'
                    }`}
                  >
                    {m.enabled ? 'Enabled' : 'Disabled'}
                  </button>
                </div>
              ))}
            </div>

            <form onSubmit={handleAddModel} className="grid grid-cols-1 sm:grid-cols-4 gap-3 pt-3 border-t border-white/10">
              <input
                type="text"
                placeholder="model-slug-id"
                value={newModelId}
                onChange={(e) => setNewModelId(e.target.value)}
                className="rounded border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
              />
              <input
                type="text"
                placeholder="Display Name"
                value={newModelName}
                onChange={(e) => setNewModelName(e.target.value)}
                className="rounded border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
              />
              <select
                value={newModelProvider}
                onChange={(e) => setNewModelProvider(e.target.value)}
                className="rounded border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
              >
                {providers.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}
                  </option>
                ))}
              </select>
              <button
                type="submit"
                className="rounded-lg bg-sky-600 px-3 py-2 text-xs font-semibold text-white"
              >
                Add Model
              </button>
            </form>
          </div>
        </div>
      )}

      {tab === 'jobs' && (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] divide-y divide-white/10">
          {jobs.length === 0 ? (
            <p className="p-6 text-xs text-slate-400">No generation jobs recorded yet.</p>
          ) : (
            jobs.map((j) => (
              <div key={j.id} className="p-4 text-xs flex flex-col sm:flex-row sm:items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="text-white font-medium truncate">{j.promptSpec.mainPrompt}</p>
                  <p className="text-slate-400 font-mono mt-0.5">
                    {j.modelId} · {j.durationSeconds}s · {j.resolution} · {j.status}
                  </p>
                  {j.errorMessage && <p className="text-rose-400 mt-1">{j.errorMessage}</p>}
                </div>
                <span className="font-mono text-slate-500 shrink-0 tabular-nums">
                  {new Date(j.createdAt).toLocaleString()}
                </span>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'errors' && (
        <div className="rounded-xl border border-white/10 bg-[#0B0E17] divide-y divide-white/10">
          {errors.length === 0 ? (
            <p className="p-6 text-xs text-slate-400">No system errors logged.</p>
          ) : (
            errors.map((err) => (
              <div key={err.id} className="p-4 text-xs space-y-1">
                <div className="flex justify-between text-slate-400 font-mono">
                  <span className="text-rose-400">{err.source}</span>
                  <span>{new Date(err.createdAt).toLocaleString()}</span>
                </div>
                <p className="text-white">{err.message}</p>
              </div>
            ))
          )}
        </div>
      )}

      {tab === 'storage' && (
        <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Uploaded Media ({storage.media.length})</h3>
            <div className="divide-y divide-white/10">
              {storage.media.map((m) => (
                <div key={m.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="text-white truncate">{m.originalName}</p>
                    <p className="text-slate-500 font-mono">
                      {m.mimeType} · {formatBytes(m.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void apiFetch(`/api/admin/storage/media/${m.id}`, { method: 'DELETE' }).then(
                        loadAdminData
                      )
                    }
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>

          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-4 space-y-3">
            <h3 className="text-sm font-semibold text-white">Generated Videos ({storage.videos.length})</h3>
            <div className="divide-y divide-white/10">
              {storage.videos.map((v) => (
                <div key={v.id} className="py-2.5 flex items-center justify-between text-xs">
                  <div className="min-w-0">
                    <p className="text-white truncate">{v.title}</p>
                    <p className="text-slate-500 font-mono">
                      {v.sourceType} · {formatBytes(v.sizeBytes)}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      void apiFetch(`/api/admin/storage/video/${v.id}`, { method: 'DELETE' }).then(
                        loadAdminData
                      )
                    }
                    className="text-slate-400 hover:text-rose-400"
                  >
                    <Trash2 className="h-4 w-4" />
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </WorkspaceLayout>
  );
}
