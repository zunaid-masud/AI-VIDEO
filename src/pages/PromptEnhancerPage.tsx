import { useEffect, useState } from 'react';
import { ArrowRight, BookmarkPlus, Loader2, Trash2, Wand2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { WorkspaceLayout } from '../components/WorkspaceLayout.tsx';
import type { AdvancedPromptSpec, GenerationMode, SavedPrompt } from '../types/index.ts';

export function PromptEnhancerPage() {
  const { user, navigate, apiFetch, language, setStudioDraft } = useApp();
  const [rawInput, setRawInput] = useState('');
  const [mode, setMode] = useState<GenerationMode>('cinematic');
  const [spec, setSpec] = useState<AdvancedPromptSpec | null>(null);
  const [saveTitle, setSaveTitle] = useState('');
  const [savedPrompts, setSavedPrompts] = useState<SavedPrompt[]>([]);
  const [loading, setLoading] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (!user) return;
    apiFetch<{ prompts: SavedPrompt[] }>('/api/prompts')
      .then((res) => setSavedPrompts(res.prompts))
      .catch(() => {});
  }, [user, apiFetch]);

  const handleEnhance = async () => {
    if (!rawInput.trim()) {
      setError('Enter a short concept or scene idea first.');
      return;
    }
    setLoading(true);
    setError(null);
    setNotice(null);
    try {
      const res = await apiFetch<{ spec: AdvancedPromptSpec }>('/api/ai/enhance-prompt', {
        method: 'POST',
        body: JSON.stringify({ rawPrompt: rawInput, mode, language }),
      });
      setSpec(res.spec);
      setSaveTitle(rawInput.trim().slice(0, 48));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Prompt enhancement failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleSave = async () => {
    if (!user) {
      navigate('/login');
      return;
    }
    if (!spec) return;
    setSaving(true);
    setError(null);
    try {
      const res = await apiFetch<{ prompt: SavedPrompt }>('/api/prompts', {
        method: 'POST',
        body: JSON.stringify({
          title: saveTitle.trim() || 'Enhanced Cinema Prompt',
          rawInput,
          spec,
        }),
      });
      setSavedPrompts((prev) => [res.prompt, ...prev]);
      setNotice('Saved to your prompt library.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to save prompt.');
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async (id: string) => {
    try {
      await apiFetch(`/api/prompts/${id}`, { method: 'DELETE' });
      setSavedPrompts((prev) => prev.filter((p) => p.id !== id));
    } catch {
      // ignore
    }
  };

  const handleUseInStudio = (targetSpec: AdvancedPromptSpec) => {
    setStudioDraft({ prompt: targetSpec.mainPrompt, mode });
    navigate('/studio');
  };

  return (
    <WorkspaceLayout
      title="AI Prompt Enhancer"
      breadcrumb="PIXORA Studio / Prompt Architecture"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
        <div className="lg:col-span-7 space-y-6">
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <h2 className="text-sm font-semibold text-white">Simple Idea to Cinema Spec</h2>
              <select
                value={mode}
                onChange={(e) => setMode(e.target.value as GenerationMode)}
                className="rounded-lg border border-white/10 bg-[#06070B] px-3 py-1.5 text-xs text-slate-200"
              >
                <option value="cinematic">Cinematic Video</option>
                <option value="product-ad">Product Advertisement</option>
                <option value="fashion-commercial">Fashion Commercial</option>
                <option value="ai-story">AI Story Video</option>
                <option value="text-to-video">Text to Video</option>
                <option value="image-to-video">Image to Video</option>
              </select>
            </div>

            <textarea
              rows={4}
              value={rawInput}
              onChange={(e) => setRawInput(e.target.value)}
              placeholder="Example: A luxury perfume bottle resting on black volcanic stone in warm rain, slow camera orbit..."
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-4 py-3 text-sm text-white placeholder:text-slate-500 focus:border-sky-400 focus:outline-none"
            />

            <button
              type="button"
              disabled={loading}
              onClick={() => void handleEnhance()}
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 px-5 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
            >
              {loading ? <Loader2 className="h-4 w-4 animate-spin" /> : <Wand2 className="h-4 w-4" />}
              <span>Enhance into 12-Part Production Prompt</span>
            </button>

            {error && <p className="text-xs text-rose-400">{error}</p>}
            {notice && <p className="text-xs text-emerald-400">{notice}</p>}
          </div>

          {spec && (
            <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-sm font-semibold text-white">Enhanced Specification</h3>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleSave()}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-white/15 bg-[#111626] px-3 py-1.5 text-xs font-medium text-white hover:border-sky-400/50"
                  >
                    <BookmarkPlus className="h-3.5 w-3.5 text-sky-400" />
                    <span>Save Prompt</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUseInStudio(spec)}
                    className="inline-flex items-center gap-1.5 rounded-lg bg-sky-600 px-3 py-1.5 text-xs font-semibold text-white hover:bg-sky-500"
                  >
                    <span>Send to Studio</span>
                    <ArrowRight className="h-3.5 w-3.5" />
                  </button>
                </div>
              </div>

              <div>
                <label className="block text-xs text-slate-400 mb-1">Save Title</label>
                <input
                  type="text"
                  value={saveTitle}
                  onChange={(e) => setSaveTitle(e.target.value)}
                  className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                {(Object.entries(spec) as Array<[keyof AdvancedPromptSpec, string]>).map(
                  ([key, val]) => (
                    <div
                      key={key}
                      className={key === 'mainPrompt' || key === 'sceneDescription' ? 'sm:col-span-2' : ''}
                    >
                      <label className="block text-slate-400 capitalize mb-1">
                        {key.replace(/([A-Z])/g, ' $1')}
                      </label>
                      <textarea
                        rows={key === 'mainPrompt' ? 3 : 2}
                        value={val}
                        onChange={(e) =>
                          setSpec((prev) => (prev ? { ...prev, [key]: e.target.value } : prev))
                        }
                        className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3 py-2 text-xs text-white"
                      />
                    </div>
                  )
                )}
              </div>
            </div>
          )}
        </div>

        <div className="lg:col-span-5">
          <div className="rounded-xl border border-white/10 bg-[#0B0E17] p-5 space-y-4">
            <h2 className="text-sm font-semibold text-white">Saved Prompts Library</h2>
            {!user ? (
              <p className="text-xs text-slate-400">
                Sign in to save and organize your enhanced prompt specifications.
              </p>
            ) : savedPrompts.length === 0 ? (
              <p className="text-xs text-slate-400">
                No saved prompts yet. Enhance a concept and click Save Prompt.
              </p>
            ) : (
              <div className="space-y-3">
                {savedPrompts.map((item) => (
                  <div
                    key={item.id}
                    className="rounded-lg border border-white/10 bg-[#06070B] p-3.5 space-y-2"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="text-sm font-medium text-white truncate">{item.title}</p>
                      <button
                        type="button"
                        onClick={() => void handleDelete(item.id)}
                        className="text-slate-500 hover:text-rose-400"
                        aria-label="Delete saved prompt"
                      >
                        <Trash2 className="h-3.5 w-3.5" />
                      </button>
                    </div>
                    <p className="text-xs text-slate-400 line-clamp-2">{item.spec.mainPrompt}</p>
                    <div className="flex items-center gap-3 pt-1">
                      <button
                        type="button"
                        onClick={() => {
                          setSpec(item.spec);
                          setRawInput(item.rawInput);
                          setSaveTitle(item.title);
                        }}
                        className="text-xs text-sky-400 hover:text-sky-300"
                      >
                        Load in Enhancer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleUseInStudio(item.spec)}
                        className="text-xs text-violet-400 hover:text-violet-300"
                      >
                        Open in Studio
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      </div>
    </WorkspaceLayout>
  );
}
