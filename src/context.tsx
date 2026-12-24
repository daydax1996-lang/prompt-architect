import React, { createContext, useContext, useEffect, useMemo, useState, useCallback } from 'react';
import { getTranslation, type Lang, type TranslationKey } from './i18n';

export type ThemeMode = 'light' | 'dark' | 'system';

export type Profile = 'economique' | 'rapide' | 'qualite' | 'efficace';

/**
 * The "dimensioning" produced by the Conseil (Advise) screen.
 * It flows into Comparer so every tab is fed by the same analysis.
 */
export interface AdviceState {
  task: string;
  profile: Profile;
  /** tokens for the task itself (the prompt input) */
  taskTokens: number;
  /** tokens for the model instructions + context overhead */
  overheadTokens: number;
  /** expected output tokens */
  outputTokens: number;
  /** tokens of a naive, badly-written prompt (for the real-world scenario) */
  naiveTokensIn: number;
  naiveTokensOut: number;
  recommendedModelId?: string;
  recommendedModelName?: string;
  /** domains used for the analysis (app, music, image…) */
  domains?: string[];
  /** media budget / plan carried to Compare */
  budgetCapUsd?: number;
  mediaVideos?: number;
  mediaRetakePct?: number;
  mediaDurationSec?: number;
  createdAt: number;
}

export interface AppContextValue {
  lang: Lang;
  setLang: (l: Lang) => void;
  t: (key: string, vars?: Record<string, string | number>) => string;
  theme: ThemeMode;
  setTheme: (t: ThemeMode) => void;
  resolvedTheme: 'light' | 'dark';
  currency: string;
  setCurrency: (c: string) => void;
  /** legal profile: eu (RGPD), qc (Loi 25 / Canada) or us */
  legalProfile: 'eu' | 'qc' | 'us';
  setLegalProfile: (p: 'eu' | 'qc' | 'us') => void;
  rates: Record<string, number>;
  ratesUpdatedAt: string;
  locale: string;
  /** latest dimensioning from Conseil, shared with the other tabs */
  advice: AdviceState | null;
  setAdvice: (a: AdviceState | null) => void;
}

const AppContext = createContext<AppContextValue | null>(null);

export const CURRENCIES = [
  { code: 'EUR', symbol: '€', label: 'Euro' },
  { code: 'USD', symbol: '$', label: 'US Dollar' },
  { code: 'XAF', symbol: 'FCFA', label: 'Franc CFA (CEMAC)' },
  { code: 'XOF', symbol: 'FCFA', label: 'Franc CFA (UEMOA)' },
  { code: 'CHF', symbol: 'CHF', label: 'Franc suisse' },
];

const LOCALE_BY_LANG: Record<Lang, string> = { fr: 'fr-FR', en: 'en-US', es: 'es-ES' };

const FALLBACK_RATES: Record<string, number> = { USD: 1, EUR: 0.934, XAF: 612.9, XOF: 612.9, CHF: 0.865 };

export function AppProvider({ children }: { children: React.ReactNode }) {
  const [lang, setLangState] = useState<Lang>(() => {
    const saved = localStorage.getItem('app_lang') as Lang | null;
    if (saved === 'fr' || saved === 'en' || saved === 'es') return saved;
    const nav = (navigator.language || 'fr').slice(0, 2).toLowerCase();
    return nav === 'en' || nav === 'es' ? nav : 'fr';
  });
  const [theme, setThemeState] = useState<ThemeMode>(() => {
    const saved = localStorage.getItem('app_theme');
    return saved === 'light' || saved === 'dark' || saved === 'system' ? saved : 'system';
  });
  const [currency, setCurrencyState] = useState<string>(() => {
    const saved = localStorage.getItem('app_currency');
    return saved && ['EUR', 'USD', 'XAF', 'XOF', 'CHF'].includes(saved) ? saved : 'EUR';
  });
  const [legalProfile, setLegalProfileState] = useState<'eu' | 'qc' | 'us'>(() => {
    const saved = localStorage.getItem('app_legal_profile');
    return saved === 'qc' || saved === 'us' ? saved : 'eu';
  });
  const [rates, setRates] = useState<Record<string, number>>(FALLBACK_RATES);
  const [ratesUpdatedAt, setRatesUpdatedAt] = useState('');
  const [advice, setAdvice] = useState<AdviceState | null>(null);

  const [systemDark, setSystemDark] = useState<boolean>(() => window.matchMedia?.('(prefers-color-scheme: dark)').matches ?? true);
  useEffect(() => {
    const mq = window.matchMedia?.('(prefers-color-scheme: dark)');
    if (!mq) return;
    const handler = (e: MediaQueryListEvent) => setSystemDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const resolvedTheme: 'light' | 'dark' = theme === 'system' ? (systemDark ? 'dark' : 'light') : theme;

  useEffect(() => {
    document.documentElement.classList.toggle('dark', resolvedTheme === 'dark');
    localStorage.setItem('app_theme', theme);
  }, [theme, resolvedTheme]);

  useEffect(() => {
    localStorage.setItem('app_lang', lang);
    document.documentElement.lang = lang;
  }, [lang]);

  useEffect(() => {
    localStorage.setItem('app_currency', currency);
  }, [currency]);

  useEffect(() => {
    localStorage.setItem('app_legal_profile', legalProfile);
  }, [legalProfile]);

  // Fetch exchange rates (server caches daily)
  useEffect(() => {
    let cancelled = false;
    fetch('/api/rates')
      .then(r => r.json())
      .then((data: any) => {
        if (cancelled || !data?.rates) return;
        setRates(data.rates);
        setRatesUpdatedAt(data.updatedAt || '');
      })
      .catch(() => {});
    return () => { cancelled = true; };
  }, []);

  const setLang = useCallback((l: Lang) => setLangState(l), []);
  const setTheme = useCallback((mode: ThemeMode) => setThemeState(mode), []);
  const setCurrency = useCallback((c: string) => setCurrencyState(c), []);
  const setLegalProfile = useCallback((p: 'eu' | 'qc' | 'us') => setLegalProfileState(p), []);
  const t = useCallback(
    (key: string, vars?: Record<string, string | number>) => getTranslation(lang, key, vars),
    [lang],
  );

  // Keep <html lang> and theme in sync with the browser tab
  const value = useMemo<AppContextValue>(() => ({
    lang, setLang, t,
    theme, setTheme, resolvedTheme,
    currency, setCurrency, legalProfile, setLegalProfile, rates, ratesUpdatedAt,
    locale: LOCALE_BY_LANG[lang],
    advice, setAdvice,
  }), [lang, setLang, t, theme, setTheme, resolvedTheme, currency, setCurrency, legalProfile, setLegalProfile, rates, ratesUpdatedAt, advice]);

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp(): AppContextValue {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside <AppProvider>');
  return ctx;
}
