import React, { useEffect, useMemo, useState } from 'react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer,
  ScatterChart, Scatter, ZAxis, LineChart, Line,
} from 'recharts';
import { useApp } from '../context';
import type { AiData, ApiModel } from '../lib/api';
import { estimateCost } from '../lib/costs';
import { formatDayMonth } from '../lib/dates';
import { SectionTitle } from '../components/ui';
import { dimensioning } from './Advise';
import { COMPLIANCE } from '../lib/compliance';
import { ComplianceBadges } from '../components/ComplianceBadges';
import { computeMediaCost, heroPlusVariantsCost, type MediaPlanCost } from '../lib/media';
import { mergedUsageProfiles } from '../lib/mediaSettings';
import { formatMoney } from '../lib/api';

function ComplianceSection() {
  const { t } = useApp();
  const tone = (v: string) => v === 'yes' ? 'var(--ok)' : v === 'partial' ? 'var(--warn)' : v === 'no' ? 'var(--ok)' : v === 'free-tier' ? 'var(--danger)' : v === 'paid-only' ? 'var(--warn)' : 'var(--text-muted)';
  return (
    <section className="panel p-5 space-y-4">
      <SectionTitle>{t('compliance.section.title')}</SectionTitle>
      <p className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('compliance.section.subtitle')}</p>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>{t('compliance.jurisdiction')}</th>
              <th>{t('compliance.gdpr')}</th>
              <th>{t('compliance.residency')}</th>
              <th>{t('compliance.training')}</th>
              <th>{t('compliance.retention')}</th>
              <th>{t('compliance.aiAct')}</th>
              <th>{t('compliance.certs')}</th>
            </tr>
          </thead>
          <tbody>
            {COMPLIANCE.map(c => (
              <tr key={c.id}>
                <td>
                  <div className="font-medium text-sm">{c.label}</div>
                  <div className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{c.jurisdiction}</div>
                </td>
                <td className="text-xs"><span style={{ color: tone(c.gdpr) }}>{c.gdpr}</span></td>
                <td className="text-xs" style={{ color: c.dataResidencyEU ? 'var(--ok)' : 'var(--warn)' }}>{c.dataResidencyEU ? '✓' : '—'}</td>
                <td className="text-xs" style={{ color: tone(c.trainingOnData) }}>{c.trainingOnData}</td>
                <td className="text-xs" style={{ color: 'var(--text-muted)' }}>{c.retention}</td>
                <td className="text-xs"><span style={{ color: tone(c.aiAct) }}>{c.aiAct}</span></td>
                <td className="text-xs" style={{ color: 'var(--text-muted)' }}>{c.certifications.join(', ') || '—'}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="space-y-2">
        {COMPLIANCE.map(c => (
          <p key={c.id} className="text-xs" style={{ color: 'var(--text-muted)' }}><b>{c.label}</b> — {c.notes}</p>
        ))}
      </div>
      <p className="text-[10px] italic" style={{ color: 'var(--text-faint)' }}>{t('compliance.disclaimer')}</p>
    </section>
  );
}

interface Props {
  data: AiData | null;
  onRefresh: () => Promise<void>;
  refreshing: boolean;
}

type Profile = 'economique' | 'efficace' | 'qualite';
const VOLUME_STORAGE_KEY = 'compare_volume';

function chartColors() {
  const cs = getComputedStyle(document.documentElement);
  return {
    grid: cs.getPropertyValue('--border').trim() || '#232a36',
    text: cs.getPropertyValue('--text-muted').trim() || '#94a0b4',
    accent: cs.getPropertyValue('--chart-1').trim() || '#60a5fa',
    c2: cs.getPropertyValue('--chart-2').trim() || '#38bdf8',
    c3: cs.getPropertyValue('--chart-3').trim() || '#94a3b8',
  };
}

export function CompareScreen({ data, onRefresh, refreshing }: Props) {
  const { t, lang, locale, currency, rates, resolvedTheme, advice } = useApp();
  const [tokensIn, setTokensIn] = useState(1000);
  const [tokensOut, setTokensOut] = useState(500);
  const [volume, setVolume] = useState(() => {
    const saved = Number(localStorage.getItem(VOLUME_STORAGE_KEY));
    return isFinite(saved) && saved > 0 ? saved : 1000;
  });
  const [batch, setBatch] = useState(false);
  const [profile, setProfile] = useState<Profile>('economique');
  /** true when the inputs come from the Conseil dimensioning */
  const [fromAdvice, setFromAdvice] = useState(false);

  useEffect(() => {
    localStorage.setItem(VOLUME_STORAGE_KEY, String(volume));
  }, [volume]);

  // When the Conseil produces a new analysis, feed the simulator with it.
  useEffect(() => {
    if (!advice) return;
    setTokensIn(advice.taskTokens + advice.overheadTokens);
    setTokensOut(advice.outputTokens);
    setProfile(advice.profile);
    setFromAdvice(true);
  }, [advice]);

  const dim = advice && data?.models
    ? (() => {
        const model = data.models.find(m => m.id === advice.recommendedModelId);
        return model ? dimensioning(advice, model) : null;
      })()
    : null;

  // Re-read CSS variables after theme switch
  const colors = useMemo(() => chartColors(), [resolvedTheme]);

  const rate = rates[currency] ?? 1;
  const fmt = (usd: number) => {
    const v = usd * rate;
    const digits = v < 0.01 ? 4 : v < 1 ? 3 : 2;
    try {
      return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: digits, minimumFractionDigits: digits }).format(v);
    } catch {
      return `${v.toFixed(digits)} ${currency}`;
    }
  };

  const models: ApiModel[] = useMemo(() => {
    const all = data?.models ?? [];
    const usable = all.filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0);
    // Filter by profile to keep the view readable, but always show the top ones
    let list = usable;
    if (profile === 'qualite') list = [...usable].sort((a, b) => (b.quality?.aaIndex ?? 0) - (a.quality?.aaIndex ?? 0)).slice(0, 12);
    if (profile === 'rapide') list = [...usable].sort((a, b) => (b.speed?.tokensPerSecond ?? 0) - (a.speed?.tokensPerSecond ?? 0)).slice(0, 12);
    if (profile === 'economique') list = [...usable].sort((a, b) => (a.pricing.inputPerM + a.pricing.outputPerM) - (b.pricing.inputPerM + b.pricing.outputPerM)).slice(0, 12);
    if (profile === 'efficace') list = [...usable].sort((a, b) => (a.costPerTaskUsd ?? 1e9) - (b.costPerTaskUsd ?? 1e9)).slice(0, 12);
    return list;
  }, [data, profile]);

  const costs = useMemo(() => {
    return models
      .map(m => ({ m, c: estimateCost(m, { tokensIn, tokensOut, volume, batch }) }))
      .sort((a, b) => a.c.totalUsd - b.c.totalUsd);
  }, [models, tokensIn, tokensOut, volume, batch]);

  const rankingData = costs.slice(0, 10).map(({ m, c }) => ({
    name: shortName(m.name),
    total: +c.totalUsd.toFixed(6),
    input: +c.inputUsd.toFixed(6),
    output: +c.outputUsd.toFixed(6),
  }));

  const scatterData = (data?.models ?? [])
    .filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0 && m.quality?.aaIndex !== undefined)
    .map(m => {
      const c = estimateCost(m, { tokensIn, tokensOut, volume: 1, batch });
      return { name: shortName(m.name), x: +(c.perTaskUsd).toFixed(6), y: m.quality?.aaIndex ?? 0, z: 100 };
    });

  const trendData = (data?.history ?? []).map(p => ({
    date: formatDayMonth(p.t, lang),
    avg: p.avgInput,
  }));

  const tooltipStyle: React.CSSProperties = {
    background: 'var(--bg-elev)', border: '1px solid var(--border)', borderRadius: 6,
    color: 'var(--text)', fontSize: 12,
  };

  return (
    <div className="space-y-5">
      {/* Advice-driven scenario banner */}
      {advice && fromAdvice && (
        <div className="panel p-4 flex flex-col md:flex-row md:items-center gap-3 justify-between" style={{ borderLeft: '3px solid var(--accent)' }}>
          <div className="min-w-0 space-y-1">
            <div className="text-xs font-semibold uppercase tracking-wider" style={{ color: 'var(--accent)' }}>
              {t('compare.fromAdvice')}
            </div>
            <div className="text-sm truncate" title={advice.task}>« {advice.task} »</div>
            <div className="text-xs flex flex-wrap gap-x-3 gap-y-1" style={{ color: 'var(--text-muted)' }}>
              <span>{advice.taskTokens + advice.overheadTokens} in · {advice.outputTokens} out</span>
              <span>{t(`compare.profile.${advice.profile}` as any)}</span>
              {advice.recommendedModelName && <span>{t('compare.recommended')} : {advice.recommendedModelName}</span>}
            </div>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            {dim && (
              <span className="text-xs px-2 py-1" style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)', borderRadius: 'var(--radius-sm)', color: 'var(--text-muted)' }}>
                {t('compare.optimal')} {fmt(dim.optimal.costUsd)} · {t('compare.naive')} {fmt(dim.naive.costUsd)} ({dim.ratio.toFixed(1)}×)
              </span>
            )}
            <button
              onClick={() => { setFromAdvice(false); setTokensIn(1000); setTokensOut(500); }}
              className="btn-ghost"
              style={{ borderColor: 'var(--border-strong)' }}
              title={t('compare.manual')}
            >
              {t('compare.manual')}
            </button>
          </div>
        </div>
      )}

      {/* Controls */}
      <div className="panel p-4 sm:p-5 space-y-4">
        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
          <label className="space-y-1.5 min-w-0">
            <span className="field-label">{t('compare.tokensIn')}</span>
            <input type="number" min={1} value={tokensIn} onChange={e => setTokensIn(Math.max(1, Number(e.target.value) || 1))} className="input-field" />
          </label>
          <label className="space-y-1.5 min-w-0">
            <span className="field-label">{t('compare.tokensOut')}</span>
            <input type="number" min={1} value={tokensOut} onChange={e => setTokensOut(Math.max(1, Number(e.target.value) || 1))} className="input-field" />
          </label>
          <label className="space-y-1.5 min-w-0">
            <span className="field-label">{t('compare.volume')}</span>
            <input type="number" min={1} value={volume} onChange={e => setVolume(Math.max(1, Number(e.target.value) || 1))} className="input-field" />
          </label>
          <div className="space-y-1.5 min-w-0 col-span-2 lg:col-span-1">
            <span className="field-label">{t('compare.profile')}</span>
            <div className="grid grid-cols-3 gap-1.5">
              {(['economique', 'efficace', 'qualite'] as Profile[]).map(p => (
                <button
                  key={p}
                  onClick={() => setProfile(p)}
                  aria-pressed={profile === p}
                  className="px-1.5 py-2 text-[11px] font-semibold leading-tight whitespace-nowrap overflow-hidden text-ellipsis min-w-0"
                  title={t(`compare.profile.${p}` as any)}
                  style={{
                    borderRadius: 'var(--radius-sm)',
                    border: `1px solid ${profile === p ? 'var(--accent)' : 'var(--border-strong)'}`,
                    background: profile === p ? 'var(--accent-soft)' : 'transparent',
                    color: profile === p ? 'var(--accent)' : 'var(--text-muted)',
                  }}
                >
                  {t(`compare.profile.${p}` as any)}
                </button>
              ))}
            </div>
          </div>
        </div>
        <div className="flex items-center justify-between gap-3 flex-wrap">
          <label className="inline-flex items-center gap-2 text-sm cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <input type="checkbox" checked={batch} onChange={e => setBatch(e.target.checked)} className="accent-[var(--accent)]" />
            {t('compare.batch')}
          </label>
          <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
            {t('compare.estimation', { in: tokensIn, out: tokensOut, n: volume })}
          </span>
        </div>
      </div>

      {(data?.models?.length ?? 0) === 0 && (
        <div className="panel p-6 text-sm flex items-center justify-between gap-3" style={{ color: 'var(--text-muted)' }}>
          {t('compare.noData')}
          <button onClick={onRefresh} disabled={refreshing} className="btn-ghost" style={{ borderColor: 'var(--border-strong)' }}>
            {t('header.refresh')}
          </button>
        </div>
      )}

      {data && data.models.length > 0 && (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-5">
          {/* Ranking: horizontal bars */}
          <section className="panel p-5">
            <SectionTitle>{t('compare.ranking')} — {t('compare.total')}</SectionTitle>
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={rankingData} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" horizontal={false} />
                  <XAxis type="number" tick={{ fill: colors.text, fontSize: 10 }} tickFormatter={(v) => fmt(v)} />
                  <YAxis type="category" dataKey="name" width={120} tick={{ fill: colors.text, fontSize: 11 }} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any, name: any) => [fmt(Number(v)), name === 'input' ? t('compare.input') : t('compare.output')]} />
                  <Bar dataKey="input" stackId="a" fill={colors.accent} radius={[0, 3, 3, 0]} />
                  <Bar dataKey="output" stackId="a" fill={colors.c2} radius={[0, 3, 3, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Scatter: quality vs cost */}
          <section className="panel p-5">
            <SectionTitle>{t('compare.scatter')}</SectionTitle>
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <ScatterChart margin={{ top: 8, right: 16, bottom: 8, left: 8 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                  <XAxis type="number" dataKey="x" name={t('compare.axis.cost')} tick={{ fill: colors.text, fontSize: 10 }} tickFormatter={(v) => fmt(Number(v))} />
                  <YAxis type="number" dataKey="y" name={t('compare.axis.quality')} tick={{ fill: colors.text, fontSize: 10 }} />
                  <ZAxis type="number" dataKey="z" range={[60, 120]} />
                  <Tooltip contentStyle={tooltipStyle} cursor={{ strokeDasharray: '3 3' }} formatter={(v: any, name: any) => name === 'x' || name === 'coût' ? fmt(Number(v)) : v} labelFormatter={() => ''} />
                  <Scatter data={scatterData} fill={colors.c4 ?? colors.accent} />
                </ScatterChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Breakdown: stacked bars (monthly input vs output) */}
          <section className="panel p-5">
            <SectionTitle>{t('compare.breakdown')}</SectionTitle>
            <div style={{ width: '100%', height: 300 }}>
              <ResponsiveContainer>
                <BarChart data={costs.slice(0, 8).map(({ m, c }) => ({ name: shortName(m.name), ...c }))} margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                  <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" vertical={false} />
                  <XAxis dataKey="name" tick={{ fill: colors.text, fontSize: 10 }} interval={0} angle={-12} height={50} textAnchor="end" />
                  <YAxis tick={{ fill: colors.text, fontSize: 10 }} tickFormatter={(v) => fmt(v)} />
                  <Tooltip contentStyle={tooltipStyle} formatter={(v: any, name: any) => [fmt(Number(v)), name]} />
                  <Bar dataKey="inputUsd" name={t('compare.input')} stackId="b" fill={colors.accent} />
                  <Bar dataKey="outputUsd" name={t('compare.output')} stackId="b" fill={colors.c2} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>

          {/* Cost-per-task (AA) vs price-per-token: the "cheaper despite pricier per token" chart */}
          {(() => {
            const cpt = (data?.models ?? [])
              .filter(m => m.costPerTaskUsd !== undefined && m.costPerTaskUsd! > 0)
              .sort((a, b) => (a.costPerTaskUsd ?? 1e9) - (b.costPerTaskUsd ?? 1e9))
              .slice(0, 10)
              .map(m => ({ name: shortName(m.name), cpt: m.costPerTaskUsd, aa: m.quality?.aaIndex ?? 0 }));
            if (!cpt.length) return null;
            return (
              <section className="panel p-5 lg:col-span-2">
                <SectionTitle>{t('compare.costPerTask')}</SectionTitle>
                <p className="text-xs mb-3" style={{ color: 'var(--text-faint)' }}>{t('compare.costPerTaskHint')}</p>
                <div style={{ width: '100%', height: 320 }}>
                  <ResponsiveContainer>
                    <BarChart data={cpt} layout="vertical" margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                      <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" horizontal={false} />
                      <XAxis type="number" tick={{ fill: colors.text, fontSize: 10 }} tickFormatter={(v) => fmt(Number(v))} />
                      <YAxis type="category" dataKey="name" width={130} tick={{ fill: colors.text, fontSize: 11 }} />
                      <Tooltip contentStyle={tooltipStyle} formatter={(v: any, name: any) => name === 'cpt' ? [fmt(Number(v)), t('compare.costPerTask')] : [`AA ${v}`, t('compare.axis.quality')]} />
                      <Bar dataKey="cpt" fill={colors.c4 ?? colors.accent} radius={[0, 3, 3, 0]} />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </section>
            );
          })()}

          {/* Trend: line */}
          <section className="panel p-5">
            <SectionTitle>{t('compare.trend')}</SectionTitle>
            <div style={{ width: '100%', height: 300 }}>
              {trendData.length > 0 ? (
                <ResponsiveContainer>
                  <LineChart data={trendData} margin={{ top: 4, right: 16, bottom: 4, left: 8 }}>
                    <CartesianGrid stroke={colors.grid} strokeDasharray="3 3" />
                    <XAxis dataKey="date" tick={{ fill: colors.text, fontSize: 10 }} />
                    <YAxis tick={{ fill: colors.text, fontSize: 10 }} />
                    <Tooltip contentStyle={tooltipStyle} formatter={(v: any) => [`${Number(v).toFixed(3)} $/M`, t('compare.axis.price')]} />
                    <Line type="monotone" dataKey="avg" stroke={colors.accent} strokeWidth={2} dot={{ r: 3 }} />
                  </LineChart>
                </ResponsiveContainer>
              ) : (
                <div className="h-full flex items-center justify-center text-sm" style={{ color: 'var(--text-faint)' }}>
                  {t('compare.noData')}
                </div>
              )}
            </div>
          </section>
        </div>
      )}

      {/* Table */}
      {costs.length > 0 && (
        <section className="panel overflow-hidden">
          <div className="px-5 pt-5"><SectionTitle>{t('compare.table')}</SectionTitle></div>
          <div className="overflow-x-auto">
            <table className="table-base">
              <thead>
                <tr>
                  <th>Modèle</th>
                  <th>$/1M</th>
                  <th>AA</th>
                  <th>{t('compare.costPerTask')}</th>
                  <th>tok/s</th>
                  <th>{t('compare.total')}</th>
                  <th>{t('compliance.title')}</th>
                </tr>
              </thead>
              <tbody>
                {costs.map(({ m, c }) => (
                  <tr key={m.id} style={advice?.recommendedModelId === m.id && fromAdvice ? { background: 'var(--accent-soft)' } : undefined}>
                    <td>
                      <div className="font-medium flex items-center gap-1.5">
                        {m.name}
                        {advice?.recommendedModelId === m.id && fromAdvice && <span className="chip chip-accent">{t('compare.recommended')}</span>}
                      </div>
                      <div className="text-[11px] font-mono" style={{ color: 'var(--text-faint)' }}>{m.id}</div>
                    </td>
                    <td className="font-mono text-xs">{m.pricing.inputPerM.toFixed(2)} / {m.pricing.outputPerM.toFixed(2)}</td>
                    <td className="font-mono text-xs">{m.quality?.aaIndex ?? '—'}</td>
                    <td className="font-mono text-xs">{m.costPerTaskUsd !== undefined ? fmt(m.costPerTaskUsd) : '—'}</td>
                    <td className="font-mono text-xs">{m.speed?.tokensPerSecond ?? '—'}</td>
                    <td className="font-mono text-xs font-semibold">{fmt(c.totalUsd)}</td>
                    <td><ComplianceBadges modelId={m.id} compact /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      {/* Production scenarios (not just models) */}
      <ScenariosSection />

      {/* Compliance by provider */}
      <ComplianceSection />
    </div>
  );
}

/**
 * Compare SCENARIOS (not just models) — driven by the Studio analysis
 * (advice: budget, number of videos, duration, retake) and the media price
 * variants (audio / resolution). No hard-coded prices anymore.
 */
function ScenariosSection() {
  const { t, currency, rates, locale, advice } = useApp();
  const rate = rates[currency] ?? 1;
  const fmt = (usd: number) => formatMoney(usd, rate, currency, locale);
  const profiles = useMemo(() => mergedUsageProfiles(), []);
  const videoModels = useMemo(() => profiles.filter(p => p.kind === 'video'), [profiles]);

  const videos = advice?.mediaVideos ?? 3;
  const segPerVideo = 2;
  const segDur = advice?.mediaDurationSec ? Math.max(2, Math.round(advice.mediaDurationSec / 3)) : 5;
  const retake = advice?.mediaRetakePct ?? 0.35;
  const reserve = 0.10;
  const cap = advice?.budgetCapUsd ?? 50;
  const durationSec = advice?.mediaDurationSec ?? 20;
  const voiceMinutes = (advice?.domains ?? []).includes('audio') ? durationSec / 60 : 0;

  const rows: { name: string; sub: string; p: MediaPlanCost }[] = [];
  for (const m of videoModels) {
    const variants = m.variants && m.variants.length ? m.variants : [{ id: 'default', label: 'défaut', priceUsd: m.unitPriceUsd }];
    for (const v of variants) {
      rows.push({
        name: `${m.label} — ${v.label}`,
        sub: `${v.priceUsd.toFixed(3)} $/s · min ${m.minDurationSec ?? 0} s`,
        p: computeMediaCost({
          videos, segmentsPerVideo: segPerVideo, segmentDurationSec: segDur,
          pricePerSecondUsd: v.priceUsd, retakePct: retake, reservePct: reserve, budgetCapUsd: cap,
          minDurationSec: m.minDurationSec ?? 0, imagesPerVideo: 1, imagePriceUsd: 0.004,
          speechPricePerMinuteUsd: voiceMinutes > 0 ? 0.20 : 0, speechMinutesPerVideo: voiceMinutes,
          subtitlePricePerMinuteUsd: voiceMinutes > 0 ? 0.000667 : 0,
        }),
      });
    }
  }
  // hero + variantes au tarif Veo 720p silencieux
  const veo = videoModels.find(m => m.id === 'veo-fast');
  if (veo) {
    rows.push({
      name: t('consulting.scenarios.hero'),
      sub: `${(veo.variants?.[0]?.priceUsd ?? veo.unitPriceUsd).toFixed(3)} $/s · 1 hero généré + recoupe`,
      p: heroPlusVariantsCost({
        videos, segmentsPerVideo: segPerVideo, segmentDurationSec: segDur,
        pricePerSecondUsd: veo.variants?.[0]?.priceUsd ?? veo.unitPriceUsd,
        retakePct: retake, reservePct: reserve, budgetCapUsd: cap,
        minDurationSec: veo.minDurationSec ?? 0, imagesPerVideo: 1, imagePriceUsd: 0.004,
      }, videos - 1),
    });
  }
  rows.sort((a, b) => a.p.mediaTotalUsd - b.p.mediaTotalUsd);

  return (
    <section className="panel p-5 space-y-3">
      <SectionTitle aside={
        <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
          {t('consulting.scenarios.basedOn', { n: videos, d: durationSec, cap: fmt(cap) })}
        </span>
      }>
        {t('consulting.scenarios.title')}
      </SectionTitle>
      <div className="overflow-x-auto">
        <table className="table-base">
          <thead>
            <tr>
              <th>{t('consulting.scenarios.title')}</th>
              <th className="text-right">{t('consulting.cost.production')}</th>
              <th className="text-right">{t('consulting.media.videos')} ≤ {fmt(cap)}</th>
              <th className="text-right">Δ</th>
            </tr>
          </thead>
          <tbody>
            {rows.map(r => (
              <tr key={r.name}>
                <td>
                  <div className="text-sm">{r.name}</div>
                  <div className="text-[11px] font-mono" style={{ color: 'var(--text-faint)' }}>{r.sub}</div>
                </td>
                <td className="text-right font-mono text-xs font-semibold">{fmt(r.p.mediaTotalUsd)}</td>
                <td className="text-right font-mono text-xs">{r.p.feasibleCount}</td>
                <td className="text-right font-mono text-xs" style={{ color: r.p.budgetDeltaUsd >= 0 ? 'var(--ok)' : 'var(--danger)' }}>
                  {r.p.budgetDeltaUsd >= 0 ? `+${fmt(r.p.budgetDeltaUsd)}` : `-${fmt(r.p.shortfallUsd)}`}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{t('consulting.scenarios.hint')}</p>
    </section>
  );
}

function shortName(name: string): string {
  return name.length > 22 ? name.slice(0, 21) + '…' : name;
}
