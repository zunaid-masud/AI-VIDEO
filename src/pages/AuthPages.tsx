import React, { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { useApp } from '../context/AppContext.tsx';
import { PixoraLogo } from '../components/PixoraLogo.tsx';
import type { User } from '../types/index.ts';

export function LoginPage() {
  const { navigate, apiFetch, setAuthSession, settings, studioDraft } = useApp();
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/login', {
        method: 'POST',
        body: JSON.stringify({ email, password }),
      });
      setAuthSession(res.user, res.token);
      if (studioDraft) {
        navigate(studioDraft.mode === 'image-to-video' ? '/image-to-video' : '/studio');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Login failed.');
    } finally {
      setLoading(false);
    }
  };

  const handleGoogleCheck = () => {
    if (!settings?.googleOAuthConfigured) {
      setError(
        'Google Sign-In requires GOOGLE_CLIENT_ID in server environment secrets. Use email/password login or configure GOOGLE_CLIENT_ID first.'
      );
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <PixoraLogo size="md" />
          <h1 className="font-display text-2xl font-bold text-white pt-2">Sign in to PIXORA AI</h1>
          <p className="text-xs text-slate-400">Create Beyond Imagination.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="director@studio.com"
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            />
          </div>
          <div>
            <div className="flex items-center justify-between mb-1">
              <label className="text-xs text-slate-400">Password</label>
              <button
                type="button"
                onClick={() => navigate('/forgot-password')}
                className="text-xs text-sky-400 hover:text-sky-300"
              >
                Forgot password?
              </button>
            </div>
            <input
              type="password"
              required
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white focus:border-sky-400 focus:outline-none"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-sm font-semibold text-white hover:brightness-110 disabled:opacity-50"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Sign In</span>
          </button>
        </form>

        <button
          type="button"
          onClick={handleGoogleCheck}
          className="w-full rounded-xl border border-white/15 bg-[#111626] py-2.5 text-sm font-medium text-white hover:border-white/30"
        >
          Continue with Google
        </button>

        {settings?.adminBootstrapRequired && (
          <div className="rounded-lg border border-sky-500/30 bg-sky-500/5 p-3 text-xs text-slate-300">
            First-time setup?{' '}
            <button
              type="button"
              onClick={() => navigate('/admin')}
              className="text-sky-400 font-medium underline"
            >
              Claim initial Admin account
            </button>
          </div>
        )}

        <p className="text-center text-xs text-slate-400">
          Need an account?{' '}
          <button
            type="button"
            onClick={() => navigate('/register')}
            className="text-sky-400 hover:text-sky-300 font-medium"
          >
            Create account
          </button>
        </p>
      </div>
    </div>
  );
}

export function RegisterPage() {
  const { navigate, apiFetch, setAuthSession, language, currency, studioDraft } = useApp();
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setLoading(true);
    setError(null);
    try {
      const res = await apiFetch<{ user: User; token: string }>('/api/auth/register', {
        method: 'POST',
        body: JSON.stringify({ name, email, password, language, currency }),
      });
      setAuthSession(res.user, res.token);
      if (studioDraft) {
        navigate(studioDraft.mode === 'image-to-video' ? '/image-to-video' : '/studio');
      } else {
        navigate('/dashboard');
      }
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Registration failed.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 space-y-6">
        <div className="space-y-2">
          <PixoraLogo size="md" />
          <h1 className="font-display text-2xl font-bold text-white pt-2">Create PIXORA Account</h1>
          <p className="text-xs text-slate-400">Start in Free Mode with open-source video adapters.</p>
        </div>

        <form onSubmit={handleSubmit} className="space-y-4">
          <div>
            <label className="block text-xs text-slate-400 mb-1">Full Name</label>
            <input
              type="text"
              required
              value={name}
              onChange={(e) => setName(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Email</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
            />
          </div>
          <div>
            <label className="block text-xs text-slate-400 mb-1">Password (min 8 chars)</label>
            <input
              type="password"
              required
              minLength={8}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
            />
          </div>

          {error && <p className="text-xs text-rose-400">{error}</p>}

          <button
            type="submit"
            disabled={loading}
            className="flex w-full items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-sm font-semibold text-white"
          >
            {loading && <Loader2 className="h-4 w-4 animate-spin" />}
            <span>Create Free Account</span>
          </button>
        </form>

        <p className="text-center text-xs text-slate-400">
          Already registered?{' '}
          <button
            type="button"
            onClick={() => navigate('/login')}
            className="text-sky-400 hover:text-sky-300 font-medium"
          >
            Sign in
          </button>
        </p>
      </div>
    </div>
  );
}

export function ForgotPasswordPage() {
  const { navigate, apiFetch } = useApp();
  const [email, setEmail] = useState('');
  const [token, setToken] = useState('');
  const [newPassword, setNewPassword] = useState('');
  const [step, setStep] = useState<'request' | 'reset'>('request');
  const [message, setMessage] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const handleRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    setMessage(null);
    try {
      const res = await apiFetch<{ message: string }>('/api/auth/forgot-password', {
        method: 'POST',
        body: JSON.stringify({ email }),
      });
      setMessage(res.message);
      setStep('reset');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to send reset email.');
    }
  };

  const handleReset = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);
    try {
      await apiFetch('/api/auth/reset-password', {
        method: 'POST',
        body: JSON.stringify({ token, newPassword }),
      });
      setMessage('Password reset complete. You may now sign in.');
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reset failed.');
    }
  };

  return (
    <div className="mx-auto max-w-md px-4 py-16">
      <div className="rounded-2xl border border-white/10 bg-[#0B0E17] p-6 sm:p-8 space-y-6">
        <div>
          <h1 className="font-display text-2xl font-bold text-white">Reset Password</h1>
          <p className="text-xs text-slate-400 mt-1">
            Request a verification token or apply an issued reset token.
          </p>
        </div>

        {step === 'request' ? (
          <form onSubmit={handleRequest} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Account Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-sm font-semibold text-white"
            >
              Send Reset Instructions
            </button>
          </form>
        ) : (
          <form onSubmit={handleReset} className="space-y-4">
            <div>
              <label className="block text-xs text-slate-400 mb-1">Reset Token</label>
              <input
                type="text"
                required
                value={token}
                onChange={(e) => setToken(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <div>
              <label className="block text-xs text-slate-400 mb-1">New Password</label>
              <input
                type="password"
                required
                minLength={8}
                value={newPassword}
                onChange={(e) => setNewPassword(e.target.value)}
                className="w-full rounded-lg border border-white/10 bg-[#06070B] px-3.5 py-2.5 text-sm text-white"
              />
            </div>
            <button
              type="submit"
              className="w-full rounded-xl bg-gradient-to-r from-violet-600 to-blue-600 py-2.5 text-sm font-semibold text-white"
            >
              Update Password
            </button>
          </form>
        )}

        {message && <p className="text-xs text-emerald-400">{message}</p>}
        {error && <p className="text-xs text-rose-400">{error}</p>}

        <div className="flex justify-between text-xs text-slate-400">
          <button type="button" onClick={() => setStep(step === 'request' ? 'reset' : 'request')} className="hover:text-white">
            {step === 'request' ? 'Have a token?' : 'Back to email request'}
          </button>
          <button type="button" onClick={() => navigate('/login')} className="text-sky-400">
            Back to Sign In
          </button>
        </div>
      </div>
    </div>
  );
}
