import React, { useEffect, useState } from 'react';
import { RefreshCw, Check, X, ExternalLink, Loader2, Shield } from 'lucide-react';
import { useApp, CURRENCIES } from '../context';
import { LANGS, type Lang } from '../i18n';
import { testProvider, type AiData } from '../lib/api';
import { formatDayMonthYear } from '../lib/dates';
import { LEGAL_PROFILES } from '../lib/compliance';
import { mergedUsageProfiles, markVerifiedToday, setPriceOverride, clearPriceOverride } from '../lib/mediaSettings';
import { isPriceStale } from '../lib/media';
import { SectionTitle } from '../components/ui';

interface Props {
  data: AiData | null;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
}

interface ProviderStatus {
  id: string;
  label: string;
  capabilities: { text: boolean; transcribe: boolean; image: boolean };
  configured: boolean;
  env?: string;
  keyUrl?: string;
}

export function SettingsScreen({ data, onRefresh, refreshing }: Props) {
  const { t, lang, setLang, theme, setTheme, currency, setCurrency, legalProfile, setLegalProfile, ratesUpdatedAt, locale } = useApp();
  const [providers, setProviders] = useState<ProviderStatus[]>([]);
  const [testing, setTesting] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<Record<string, { ok: boolean; message?: string }>>({});
  const [refreshed, setRefreshed] = useState(false);
  const [priceTick, setPriceTick] = useState(0);
  const usageProfiles = React.useMemo(() => mergedUsageProfiles(), [priceTick]);

  useEffect(() => {
    fetch('/api/settings')
      .then(r => r.json())
      .then(res => setProviders(res.providers ?? []))
      .catch(() => {});
  }, []);

  const runTest = async (id: string) => {
    setTesting(id);
    try {
      const res = await testProvider(id);
      setTestResult(prev => ({ ...prev, [id]: { ok: !!res.ok, message: res.message || res.text } }));
    } catch (e: any) {
      setTestResult(prev => ({ ...prev, [id]: { ok: false, message: e?.message } }));
    } finally {
      setTesting(null);
    }
  };

  const doRefresh = async () => {
    await onRefresh();
    setRefreshed(true);
    setTimeout(() => setRefreshed(false), 2500);
  };

  const updatedLabel = data?.updatedAt ? formatDayMonthYear(data.updatedAt, lang, true) : '—';
  const ratesLabel = ratesUpdatedAt ? formatDayMonthYear(ratesUpdatedAt, lang, true) : '—';

  return (
    <div className="space-y-5 max-w-3xl">
      {/* Appearance */}
      <section className="panel p-5 sm:p-6 space-y-4">
        <SectionTitle>{t('settings.appearance')}</SectionTitle>
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          <div className="space-y-1.5">
            <span className="field-label">{t('settings.theme')}</span>
            <select
              value={theme}
              onChange={e => setTheme(e.target.value as any)}
              className="input-field py-2 text-sm"
              aria-label={t('settings.theme')}
            >
              <option value="system">{t('header.theme.system')}</option>
              <option value="light">{t('header.theme.light')}</option>
              <option value="dark">{t('header.theme.dark')}</option>
            </select>
          </div>
          <div className="space-y-1.5">
            <span className="field-label">{t('settings.language')}</span>
            <select
              value={lang}
              onChange={e => setLang(e.target.value as Lang)}
              className="input-field py-2 text-sm"
              aria-label={t('settings.language')}
            >
              {LANGS.map(l => <option key={l.code} value={l.code}>{l.label}</option>)}
            </select>
          </div>
          <div className="space-y-1.5">
            <span className="field-label">{t('settings.currency')}</span>
            <select
              value={currency}
              onChange={e => setCurrency(e.target.value)}
              className="input-field py-2 text-sm"
              aria-label={t('settings.currency')}
            >
              {CURRENCIES.map(c => <option key={c.code} value={c.code}>{c.code} — {c.label}</option>)}
            </select>
          </div>
        </div>
        <div className="space-y-1.5 max-w-sm">
          <span className="field-label">{t('settings.legalProfile')}</span>
          <select
            value={legalProfile}
            onChange={e => setLegalProfile(e.target.value as 'eu' | 'qc' | 'us')}
            className="input-field py-2 text-sm"
            aria-label={t('settings.legalProfile')}
          >
            {LEGAL_PROFILES.map(p => <option key={p.id} value={p.id}>{p.label}</option>)}
          </select>
        </div>
        <p className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('settings.rates', { date: ratesLabel })}</p>
      </section>

      {/* Providers */}
      <section className="panel p-5 sm:p-6 space-y-4">
        <SectionTitle>{t('settings.providers')}</SectionTitle>
        <div className="space-y-2">
          {providers.map(p => {
            const tr = testResult[p.id];
            return (
              <div key={p.id} className="card p-3 flex flex-col sm:flex-row sm:items-center gap-3">
                <div className="flex-1 min-w-0">
                  <div className="flex items-center gap-2">
                    <span className="font-medium text-sm">{p.label}</span>
                    {p.configured
                      ? <span className="chip" style={{ color: 'var(--ok)', borderColor: 'var(--ok)' }}><Check className="w-3 h-3" /> {t('settings.provider.configured')}</span>
                      : <span className="chip" style={{ color: 'var(--warn)', borderColor: 'var(--warn)' }}><X className="w-3 h-3" /> {t('settings.provider.missing')}</span>}
                  </div>
                  <div className="text-[11px] mt-1 font-mono" style={{ color: 'var(--text-faint)' }}>
                    {p.capabilities.text && 'texte '}{p.capabilities.transcribe && 'audio '}{p.capabilities.image && 'image'}
                    {!p.configured && p.env ? ` · ${p.env}` : ''}
                  </div>
                  {tr && (
                    <div className="text-xs mt-1" style={{ color: tr.ok ? 'var(--ok)' : 'var(--danger)' }}>
                      {tr.ok ? t('settings.provider.ok') : t('settings.provider.fail', { msg: tr.message || 'error' })}
                    </div>
                  )}
                </div>
                <div className="flex items-center gap-1.5 shrink-0">
                  {p.keyUrl && !p.configured && (
                    <a href={p.keyUrl} target="_blank" rel="noopener noreferrer" className="btn-ghost">
                      {t('settings.provider.getKey')} <ExternalLink className="w-3 h-3" />
                    </a>
                  )}
                  <button onClick={() => runTest(p.id)} disabled={testing === p.id || !p.configured} className="btn-ghost" style={{ borderColor: 'var(--border-strong)' }}>
                    {testing === p.id ? <Loader2 className="w-3 h-3 animate-spin" /> : null}
                    {testing === p.id ? t('settings.provider.testing') : t('settings.provider.test')}
                  </button>
                </div>
              </div>
            );
          })}
        </div>
        {providers.some(p => !p.configured && p.env) && (
          <p className="text-xs" style={{ color: 'var(--text-faint)' }}>
            {t('settings.provider.help', { env: providers.filter(p => !p.configured && p.env).map(p => p.env).join(', ') || 'GEMINI_API_KEY' })}
          </p>
        )}
      </section>

      {/* Media prices (editable) */}
      <section className="panel p-5 sm:p-6 space-y-3">
        <SectionTitle>{t('settings.mediaPrices')}</SectionTitle>
        <p className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('settings.mediaPricesHint')}</p>
        <div className="overflow-x-auto">
          <table className="table-base">
            <thead>
              <tr>
                <th>{t('consulting.media.model')}</th>
                <th className="text-right">$/unité</th>
                <th>{t('settings.mediaPricesVerified')}</th>
                <th></th>
              </tr>
            </thead>
            <tbody>
              {usageProfiles.map(p => {
                const stale = isPriceStale(p.verifiedAt);
                return (
                  <tr key={p.id}>
                    <td>
                      <div className="text-sm font-medium">{p.label}</div>
                      <div className="text-[11px] font-mono" style={{ color: 'var(--text-faint)' }}>{p.kind} · {p.unit}</div>
                    </td>
                    <td className="text-right">
                      <input
                        type="number" step="0.001" min={0}
                        defaultValue={p.unitPriceUsd}
                        onBlur={e => { const v = Number(e.target.value); if (isFinite(v) && v >= 0) { setPriceOverride(p.id, { unitPriceUsd: v }); setPriceTick(x => x + 1); } }}
                        className="input-field py-1 text-xs text-right w-24"
                        aria-label={`${p.label} price`}
                      />
                    </td>
                    <td className="text-xs" style={{ color: stale ? 'var(--warn)' : 'var(--text-muted)' }}>
                      {p.verifiedAt}{stale ? ' ⚠' : ''}
                    </td>
                    <td className="text-right whitespace-nowrap">
                      <button onClick={() => { markVerifiedToday(p.id); setPriceTick(x => x + 1); }} className="btn-ghost" style={{ borderColor: 'var(--border-strong)' }}>
                        {t('settings.mediaPricesReverified')}
                      </button>
                      <button onClick={() => { clearPriceOverride(p.id); setPriceTick(x => x + 1); }} className="btn-ghost" title={t('settings.mediaPricesReset')}>
                        {t('settings.mediaPricesReset')}
                      </button>
                    </td>
                  </tr>
                );
              })}
            </tbody>
          </table>
        </div>
      </section>

      {/* Data */}
      <section className="panel p-5 sm:p-6 space-y-3">
        <SectionTitle
          aside={
            <button onClick={doRefresh} disabled={refreshing} className="btn-ghost" style={{ borderColor: 'var(--border-strong)' }}>
              <RefreshCw className={`w-3.5 h-3.5 ${refreshing ? 'animate-spin' : ''}`} />
              {t('settings.data.refreshNow')}
            </button>
          }
        >
          {t('settings.data')}
        </SectionTitle>
        <p className="text-sm" style={{ color: 'var(--text-muted)' }}>{t('settings.data.updated', { date: updatedLabel })}</p>
        <div className="flex flex-wrap gap-1.5">
          <span className="chip">OpenRouter {data?.sources.openrouter ? '✓' : '—'}</span>
          <span className="chip">Artificial Analysis {data?.sources.artificialAnalysis ? '✓' : '—'}</span>
          <span className="chip">Curaté {data?.sources.curated ? '✓' : '—'}</span>
        </div>
        {refreshed && <p className="text-xs" style={{ color: 'var(--ok)' }}>{t('settings.data.refreshDone')}</p>}
      </section>

      {/* Privacy */}
      <section className="panel p-5 sm:p-6 space-y-2">
        <SectionTitle>{t('settings.privacy')}</SectionTitle>
        <p className="text-sm leading-relaxed flex gap-2" style={{ color: 'var(--text-muted)' }}>
          <Shield className="w-4 h-4 mt-0.5 shrink-0" style={{ color: 'var(--accent)' }} />
          {t('settings.privacy.text')}
        </p>
      </section>
    </div>
  );
}
