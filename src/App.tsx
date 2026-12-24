/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useCallback, useEffect, useState } from 'react';
import {
  Sparkles, BarChart3, Compass, Settings2, Globe, Sun, Moon, Monitor, RefreshCw, Shield,
} from 'lucide-react';
import { AppProvider, useApp, CURRENCIES } from './context';
import { LANGS, type Lang } from './i18n';
import { fetchData, refreshData, type AiData } from './lib/api';
import { formatDayMonthYear } from './lib/dates';
import { AdviseScreen } from './screens/Advise';
import { CompareScreen } from './screens/Compare';
import { ToolsScreen } from './screens/Tools';
import { SettingsScreen } from './screens/Settings';

type Tab = 'advise' | 'compare' | 'tools' | 'settings';

const TABS: { id: Tab; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'advise', icon: Sparkles },
  { id: 'compare', icon: BarChart3 },
  { id: 'tools', icon: Compass },
  { id: 'settings', icon: Settings2 },
];

function Shell() {
  const { t, lang, setLang, theme, setTheme, currency, setCurrency, resolvedTheme, locale } = useApp();
  const [tab, setTab] = useState<Tab>('advise');
  const [data, setData] = useState<AiData | null>(null);
  const [refreshing, setRefreshing] = useState(false);
  const [pendingAdviseText, setPendingAdviseText] = useState<string | undefined>(undefined);

  const load = useCallback(async () => {
    try {
      setData(await fetchData());
    } catch { /* server unavailable — UI still shows empty states */ }
  }, []);

  useEffect(() => { void load(); }, [load]);

  const doRefresh = useCallback(async () => {
    setRefreshing(true);
    try {
      await refreshData();
      await load();
    } finally {
      setRefreshing(false);
    }
  }, [load]);

  const dataAge = data?.updatedAt ? formatDayMonthYear(data.updatedAt, lang, true) : '—';

  const themeIcon = theme === 'system' ? <Monitor className="w-4 h-4" /> : resolvedTheme === 'dark' ? <Moon className="w-4 h-4" /> : <Sun className="w-4 h-4" />;

  return (
    <div className="min-h-screen">
      {/* Header */}
      <header className="sticky top-0 z-40" style={{ background: 'var(--bg-elev)', borderBottom: '1px solid var(--border)' }}>
        <div className="max-w-7xl mx-auto px-4 sm:px-6 h-14 flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <div className="logo-mark w-7 h-7 flex items-center justify-center text-white shrink-0" style={{ borderRadius: 'var(--radius-sm)' }}>
              <Sparkles className="w-4 h-4" />
            </div>
            <div className="min-w-0">
              <div className="brand-name text-sm font-display font-bold leading-tight whitespace-nowrap" aria-label={t('app.name' as any)}>
                {t('app.name' as any).split('').map((ch, i) => (
                  <span
                    key={i}
                    aria-hidden="true"
                    style={{ animationDelay: `${i * 0.07}s`, whiteSpace: 'pre' }}
                    className={ch === ' ' ? 'brand-space' : 'brand-wave'}
                  >
                    {ch}
                  </span>
                ))}
              </div>
              <div className="text-[11px] leading-none mt-1 truncate" style={{ color: 'var(--text-faint)' }}>{t('app.tagline' as any)}</div>
            </div>
          </div>

          <div className="flex items-center gap-1.5">
            {/* Data freshness / refresh */}
            <button
              onClick={doRefresh}
              disabled={refreshing}
              className="hidden md:flex items-center gap-1.5 h-8 px-2 text-[11px] transition-colors"
              style={{ color: data?.stale ? 'var(--warn)' : 'var(--text-faint)', borderRadius: 'var(--radius-sm)' }}
              title={t('header.refresh' as any)}
            >
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {data ? t('header.dataAge' as any, { date: dataAge }) : t('header.offline' as any)}
            </button>

            {/* Language */}
            <label className="flex items-center gap-1 h-8 px-2 border text-xs" style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}>
              <Globe className="w-3.5 h-3.5" />
              <select
                value={lang}
                onChange={e => setLang(e.target.value as Lang)}
                aria-label={t('header.language' as any)}
                className="bg-transparent outline-none text-xs font-semibold"
                style={{ color: 'var(--text)' }}
              >
                {LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
              </select>
            </label>

            {/* Currency */}
            <label className="hidden sm:flex items-center h-8 px-2 border text-xs" style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-sm)' }}>
              <select
                value={currency}
                onChange={e => setCurrency(e.target.value)}
                aria-label={t('header.currency' as any)}
                className="bg-transparent outline-none text-xs font-semibold"
                style={{ color: 'var(--text-muted)' }}
              >
                {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code}</option>)}
              </select>
            </label>

            {/* Theme */}
            <button
              onClick={() => setTheme(theme === 'system' ? 'dark' : theme === 'dark' ? 'light' : 'system')}
              className="h-8 w-8 flex items-center justify-center border transition-colors"
              style={{ borderColor: 'var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}
              title={`${t('header.theme' as any)} : ${t(('header.theme.' + theme) as any)}`}
              aria-label={t('header.theme' as any)}
            >
              {themeIcon}
            </button>
          </div>
        </div>
      </header>

      {/* Privacy banner */}
      <div className="flex items-center justify-center gap-2 px-4 py-1.5 text-[11px]" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>
        <Shield className="w-3 h-3 shrink-0" />
        {t('privacy.banner' as any)}
      </div>

      <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
        {/* Tabs */}
        <nav aria-label="Navigation" className="mb-6 grid grid-cols-4 gap-1 sm:flex sm:gap-1 max-w-full" style={{ borderBottom: '1px solid var(--border)' }}>
          {TABS.map(({ id, icon: Icon }) => {
            const active = tab === id;
            return (
              <button
                key={id}
                onClick={() => setTab(id)}
                aria-current={active ? 'page' : undefined}
                className="flex items-center justify-center gap-1.5 sm:gap-2 px-1 sm:px-3.5 py-2.5 text-[12px] sm:text-sm font-medium whitespace-nowrap transition-colors -mb-px min-w-0"
                style={{
                  color: active ? 'var(--accent)' : 'var(--text-muted)',
                  borderBottom: `2px solid ${active ? 'var(--accent)' : 'transparent'}`,
                }}
              >
                <Icon className="w-4 h-4 shrink-0" />
                <span className="truncate sm:hidden">{t(`nav.${id}.short` as any) !== `nav.${id}.short` ? t(`nav.${id}.short` as any) : t(`nav.${id}` as any)}</span>
                <span className="hidden sm:inline">{t(`nav.${id}` as any)}</span>
              </button>
            );
          })}
        </nav>

        {tab !== 'settings' && (
          <div className="mb-5">
            <h1 className="text-xl sm:text-2xl font-display font-bold tracking-tight">{t(`${tab}.title` as any)}</h1>
            <p className="text-sm mt-1 max-w-3xl" style={{ color: 'var(--text-muted)' }}>{t(`${tab}.subtitle` as any)}</p>
          </div>
        )}

        {tab === 'advise' && (
          <AdviseScreen
            data={data}
            initialTask={pendingAdviseText}
            onTaskConsumed={() => setPendingAdviseText(undefined)}
            onAnalyze={() => setTab('compare')}
          />
        )}
        {tab === 'compare' && <CompareScreen data={data} onRefresh={doRefresh} refreshing={refreshing} />}
        {tab === 'tools' && <ToolsScreen />}
        {tab === 'settings' && <SettingsScreen data={data} onRefresh={doRefresh} refreshing={refreshing} />}
      </div>
    </div>
  );
}

export default function App() {
  return (
    <AppProvider>
      <Shell />
    </AppProvider>
  );
}
