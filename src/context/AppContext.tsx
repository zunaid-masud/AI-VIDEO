import React, { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { TRANSLATIONS } from '../i18n.ts';
import type {
  AIModelConfig,
  AIProviderConfig,
  AppRoute,
  Currency,
  GenerationMode,
  Language,
  SystemSettings,
  User,
} from '../types/index.ts';

export interface StudioDraftPayload {
  prompt?: string;
  mode?: GenerationMode;
  previewImageDataUrl?: string;
  previewImageName?: string;
  previewImageMime?: string;
}

interface AppContextValue {
  route: AppRoute;
  navigate: (to: AppRoute) => void;
  user: User | null;
  authLoading: boolean;
  token: string | null;
  setAuthSession: (user: User | null, token: string | null) => void;
  refreshMe: () => Promise<void>;
  logout: () => Promise<void>;
  language: Language;
  setLanguage: (lang: Language) => void;
  currency: Currency;
  setCurrency: (cur: Currency) => void;
  t: (typeof TRANSLATIONS)['en'];
  settings: SystemSettings | null;
  models: AIModelConfig[];
  providers: AIProviderConfig[];
  refreshModelsAndSettings: () => Promise<void>;
  apiFetch: <T = unknown>(url: string, init?: RequestInit) => Promise<T>;
  studioDraft: StudioDraftPayload | null;
  setStudioDraft: (draft: StudioDraftPayload | null) => void;
}

const VALID_ROUTES: ReadonlySet<string> = new Set([
  '/',
  '/studio',
  '/image-to-video',
  '/text-to-video',
  '/multi-image',
  '/long-video',
  '/prompt-enhancer',
  '/editor',
  '/models',
  '/projects',
  '/history',
  '/pricing',
  '/dashboard',
  '/profile',
  '/settings',
  '/login',
  '/register',
  '/forgot-password',
  '/privacy',
  '/terms',
  '/admin',
]);

function parsePath(pathname: string): AppRoute {
  if (VALID_ROUTES.has(pathname)) return pathname as AppRoute;
  return '/';
}

const AppContext = createContext<AppContextValue | null>(null);

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [route, setRoute] = useState<AppRoute>(() => parsePath(window.location.pathname));
  const [user, setUser] = useState<User | null>(null);
  const [token, setToken] = useState<string | null>(null);
  const [authLoading, setAuthLoading] = useState(true);
  const [language, setLanguageState] = useState<Language>('en');
  const [currency, setCurrencyState] = useState<Currency>('USD');
  const [settings, setSettings] = useState<SystemSettings | null>(null);
  const [models, setModels] = useState<AIModelConfig[]>([]);
  const [providers, setProviders] = useState<AIProviderConfig[]>([]);
  const [studioDraft, setStudioDraft] = useState<StudioDraftPayload | null>(null);

  useEffect(() => {
    const onPopState = () => {
      setRoute(parsePath(window.location.pathname));
    };
    window.addEventListener('popstate', onPopState);
    return () => window.removeEventListener('popstate', onPopState);
  }, []);

  const navigate = useCallback((to: AppRoute) => {
    if (window.location.pathname !== to) {
      window.history.pushState({}, '', to);
    }
    setRoute(to);
    window.scrollTo({ top: 0, behavior: 'instant' as ScrollBehavior });
  }, []);

  const apiFetch = useCallback(
    async <T = unknown>(url: string, init: RequestInit = {}): Promise<T> => {
      const headers = new Headers(init.headers || {});
      headers.set('X-Requested-With', 'XMLHttpRequest');
      if (token) {
        headers.set('Authorization', `Bearer ${token}`);
      }
      if (init.body && !headers.has('Content-Type') && typeof init.body === 'string') {
        headers.set('Content-Type', 'application/json');
      }

      const resp = await fetch(url, {
        ...init,
        headers,
        credentials: 'include',
      });

      const contentType = resp.headers.get('content-type') || '';
      const payload = contentType.includes('application/json')
        ? ((await resp.json()) as Record<string, unknown>)
        : { error: await resp.text() };

      if (!resp.ok) {
        throw new Error(
          typeof payload.error === 'string' && payload.error
            ? payload.error
            : `Request failed (${resp.status})`
        );
      }

      return payload as T;
    },
    [token]
  );

  const setAuthSession = useCallback((nextUser: User | null, nextToken: string | null) => {
    setUser(nextUser);
    setToken(nextToken);
    if (nextUser) {
      setLanguageState(nextUser.language);
      setCurrencyState(nextUser.currency);
    }
  }, []);

  const refreshMe = useCallback(async () => {
    try {
      const res = await apiFetch<{ user: User | null }>('/api/auth/me');
      setUser(res.user);
      if (res.user) {
        setLanguageState(res.user.language);
        setCurrencyState(res.user.currency);
      }
    } catch {
      setUser(null);
    } finally {
      setAuthLoading(false);
    }
  }, [apiFetch]);

  const refreshModelsAndSettings = useCallback(async () => {
    try {
      const [cfg, mdl] = await Promise.all([
        apiFetch<SystemSettings>('/api/config/public'),
        apiFetch<{ models: AIModelConfig[]; providers: AIProviderConfig[] }>('/api/models'),
      ]);
      setSettings(cfg);
      setModels(mdl.models);
      setProviders(mdl.providers);
    } catch {
      // ignore transient network errors on initial load
    }
  }, [apiFetch]);

  useEffect(() => {
    void refreshMe();
    void refreshModelsAndSettings();
  }, [refreshMe, refreshModelsAndSettings]);

  const logout = useCallback(async () => {
    try {
      await apiFetch('/api/auth/logout', { method: 'POST' });
    } catch {
      // ignore
    }
    setUser(null);
    setToken(null);
    navigate('/');
  }, [apiFetch, navigate]);

  const setLanguage = useCallback((lang: Language) => {
    setLanguageState(lang);
  }, []);

  const setCurrency = useCallback((cur: Currency) => {
    setCurrencyState(cur);
  }, []);

  const t = TRANSLATIONS[language];

  return (
    <AppContext.Provider
      value={{
        route,
        navigate,
        user,
        authLoading,
        token,
        setAuthSession,
        refreshMe,
        logout,
        language,
        setLanguage,
        currency,
        setCurrency,
        t,
        settings,
        models,
        providers,
        refreshModelsAndSettings,
        apiFetch,
        studioDraft,
        setStudioDraft,
      }}
    >
      {children}
    </AppContext.Provider>
  );
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
