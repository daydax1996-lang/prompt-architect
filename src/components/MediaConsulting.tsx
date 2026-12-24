import React, { useMemo, useState } from 'react';
import { ChevronDown, ChevronUp, Download, Info } from 'lucide-react';
import { useApp } from '../context';
import { formatMoney } from '../lib/api';
import { SectionTitle } from './ui';
import {
  computeMediaCost, heroPlusVariantsCost, pilotCost, splitCosts, findUsageProfile,
  resolveVariantPrice, isPriceStale, priceAgeDays, type UsageProfile,
} from '../lib/media';
import { mergedUsageProfiles } from '../lib/mediaSettings';
import { detectNeed, type NeedKind } from '../lib/brief';
import { buildDeliverables, buildProductionPack, DEFAULT_BUDGET_CAP_USD, DEFAULT_RETAKE_PCT, DEFAULT_RESERVE_PCT, type ProductionPackInput } from '../lib/pack';
import { formatDayMonthYear } from '../lib/dates';

/** Parse a budget answer like "25 $" / "25 USD" / "25 €" → number (USD cap). */
function parseBudget(raw?: string): number | undefined {
  if (!raw) return undefined;
  const n = parseFloat(raw.replace(/[^0-9.,]/g, '').replace(',', '.'));
  return isFinite(n) && n > 0 ? n : undefined;
}

interface Props {
  task: string;
  /** estimated LLM tokens cost for writing the prompt (USD) */
  redactionUsd: number;
  /** optional answers from the precision chips: {produit: '...'} */
  answers: Record<string, string>;
}

const FORMATS = ['9:16', '1:1', '16:9'];

/** "Budget bar" + media production planner. Pure local computations (dry-run, $0). */
export function MediaConsulting({ task, redactionUsd, answers }: Props) {
  const { t, currency, rates, locale, lang } = useApp();
  const rate = rates[currency] ?? 1;
  const fmt = (usd: number) => formatMoney(usd, rate, currency, locale);

  const need = useMemo(() => detectNeed(task), [task]);
  const isMedia = need.kind === 'video' || need.kind === 'image' || need.kind === 'audio' || need.kind === 'mixte';

  // --- Inputs (controlled) ---
  const [budgetCap, setBudgetCap] = useState<number>(parseBudget(answers['budget']) ?? DEFAULT_BUDGET_CAP_USD);
  const [videos, setVideos] = useState<number>(Math.max(1, Number(answers['nb_videos']) || 3));
  const [segmentsPerVideo, setSegmentsPerVideo] = useState<number>(2);
  const [segmentDurationSec, setSegmentDurationSec] = useState<number>(5);
  const [targetDuration, setTargetDuration] = useState<number>(Math.max(1, Number(answers['duree']) || 20));
  const [format, setFormat] = useState<string>(answers['format'] && FORMATS.includes(answers['format']) ? answers['format'] : '9:16');

  // When precision answers arrive (or change), align the media plan with them.
  React.useEffect(() => {
    const b = parseBudget(answers['budget']); if (b) setBudgetCap(b);
    const nv = Number(answers['nb_videos']); if (nv >= 1) setVideos(nv);
    const d = Number(answers['duree']); if (d >= 1) setTargetDuration(d);
    if (answers['format'] && FORMATS.includes(answers['format'])) setFormat(answers['format']);
  }, [answers['budget'], answers['nb_videos'], answers['duree'], answers['format']]);
  const [videoModelId, setVideoModelId] = useState<string>('veo-fast');
  const [variantId, setVariantId] = useState<string>('');
  const [retakePct, setRetakePct] = useState<number>(DEFAULT_RETAKE_PCT);
  const [reservePct, setReservePct] = useState<number>(DEFAULT_RESERVE_PCT);
  const [heroVariants, setHeroVariants] = useState<boolean>(false);
  // Auto-enable voice-over when the task mentions a voice-over / narration.
  const taskMentionsVoice = /\b(voix\s*off|voix-off|voice\s*over|narration|narrateur|doublage)\b/i.test(task);
  const [withVoice, setWithVoice] = useState<boolean>(false);
  const [voiceTouched, setVoiceTouched] = useState<boolean>(false);
  React.useEffect(() => {
    if (!voiceTouched && taskMentionsVoice) setWithVoice(true);
  }, [taskMentionsVoice, voiceTouched]);
  const [open, setOpen] = useState<boolean>(true);

  const profiles = useMemo(() => mergedUsageProfiles(), []);
  const videoModels = useMemo(() => profiles.filter(p => p.kind === 'video'), [profiles]);
  const videoModel = findUsageProfile(videoModelId) ?? videoModels[0] ?? profiles[0];
  const imagePrice = profiles.find(p => p.kind === 'image')?.unitPriceUsd ?? 0.004;
  const voicePrice = profiles.find(p => p.id === 'elevenlabs-starter')?.unitPriceUsd ?? 0.20;
  const subtitlePrice = profiles.find(p => p.id === 'groq-whisper')?.unitPriceUsd ?? 0.000667;
  const { priceUsd: perSecondUsd } = resolveVariantPrice(videoModel, variantId);

  // When the video model changes, reset the variant + adapt retake to the model default.
  React.useEffect(() => {
    const m = profiles.find(p => p.id === videoModelId);
    setVariantId(m?.variants?.[0]?.id ?? '');
    if (m?.defaultRetakePct !== undefined) setRetakePct(m.defaultRetakePct);
  }, [videoModelId, profiles]);

  // Voice minutes per video = duration of the video (voice-over covers the whole spot)
  const speechMinutesPerVideo = withVoice ? targetDuration / 60 : 0;

  const computeFor = (v: number, segs: number, opts?: { variant?: string }) => {
    const p = resolveVariantPrice(videoModel, opts?.variant ?? variantId).priceUsd;
    return computeMediaCost({
      videos: v, segmentsPerVideo: segs, segmentDurationSec,
      pricePerSecondUsd: p, retakePct, reservePct, budgetCapUsd: budgetCap,
      minDurationSec: videoModel.minDurationSec ?? 0,
      imagePriceUsd: imagePrice, imagesPerVideo: 1,
      speechPricePerMinuteUsd: withVoice ? voicePrice : 0,
      subtitlePricePerMinuteUsd: withVoice ? subtitlePrice : 0,
      speechMinutesPerVideo,
    });
  };

  const cost = useMemo(() => {
    const c = computeFor(videos, segmentsPerVideo);
    return heroVariants ? heroPlusVariantsCost({ ...{
      videos, segmentsPerVideo, segmentDurationSec, pricePerSecondUsd: perSecondUsd, retakePct, reservePct,
      budgetCapUsd: budgetCap, minDurationSec: videoModel.minDurationSec ?? 0,
      imagePriceUsd: imagePrice, imagesPerVideo: 1,
      speechPricePerMinuteUsd: withVoice ? voicePrice : 0, subtitlePricePerMinuteUsd: withVoice ? subtitlePrice : 0,
      speechMinutesPerVideo,
    } }, videos - 1) : c;
  }, [videos, segmentsPerVideo, segmentDurationSec, videoModel, perSecondUsd, retakePct, reservePct, budgetCap, imagePrice, heroVariants, withVoice, voicePrice, subtitlePrice, speechMinutesPerVideo]);

  const pilot = useMemo(() => computeFor(1, 1), [computeFor]);
  const split = useMemo(() => splitCosts(redactionUsd, cost.mediaTotalUsd), [redactionUsd, cost.mediaTotalUsd]);
  const usedPct = Math.min(100, Math.round((split.totalUsd / Math.max(budgetCap, 0.0001)) * 100));
  const redactionPct = Math.round(split.redactionShare * 100);
  const stale = isPriceStale(videoModel.verifiedAt);
  const ageDays = priceAgeDays(videoModel.verifiedAt);

  const packInput: ProductionPackInput = {
    brand: answers['marque'] || 'Bio',
    product: answers['produit'] || '{produit}',
    setting: answers['decors'] || '{decors}',
    human: answers['humain'] !== 'non',
    dialogue: answers['dialogue'] || 'aucun dialogue',
    format, language: answers['langue'] || 'français', count: videos, durationSec: targetDuration,
  };
  const deliverables = buildDeliverables(packInput);

  const copyPack = async () => {
    const text = buildProductionPack({ input: packInput, deliverables, missing: [] });
    try { await navigator.clipboard.writeText(text); } catch { /* ignore */ }
  };

  const verifiedDate = formatDayMonthYear(new Date(videoModel.verifiedAt), lang);

  if (!isMedia) return null;

  return (
    <section className="panel p-4 sm:p-5 space-y-4">
      {/* Budget bar */}
      <SectionTitle
        aside={<span className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('consulting.dryrun')}</span>}
      >
        <span className="inline-flex items-center gap-1.5">{t('consulting.budget.title')}</span>
      </SectionTitle>

      <div className="space-y-2">
        <div className="flex items-center justify-between gap-2 flex-wrap text-xs" style={{ color: 'var(--text-muted)' }}>
          <span>{t('consulting.budget.title')} : <b style={{ color: 'var(--text)' }}>{fmt(budgetCap)}</b></span>
          <span>{t('consulting.budget.usedPct', { pct: usedPct })}</span>
        </div>
        <div className="h-2 w-full rounded-full overflow-hidden" style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)' }}>
          <div className="h-full flex" style={{ width: `${usedPct}%` }}>
            <div style={{ width: `${redactionPct}%`, background: 'var(--accent)' }} title={t('consulting.cost.redaction')} />
            <div style={{ width: `${100 - redactionPct}%`, background: 'var(--ok)' }} title={t('consulting.cost.production')} />
          </div>
        </div>
        <div className="flex items-center gap-3 text-[11px] flex-wrap" style={{ color: 'var(--text-faint)' }}>
          <span><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: 'var(--accent)' }} />{t('consulting.budget.redactionShare', { pct: redactionPct })}</span>
          <span><i className="inline-block w-2 h-2 rounded-sm mr-1" style={{ background: 'var(--ok)' }} />{t('consulting.budget.productionShare', { pct: 100 - redactionPct })}</span>
        </div>
        <div className="text-[11px] px-2 py-1.5 inline-block" style={{ background: 'var(--accent-soft)', border: '1px solid var(--accent-border)', borderRadius: 'var(--radius-sm)', color: 'var(--accent)' }}>
          {t('consulting.budget.redactionBadge', { pct: redactionPct })}
        </div>
      </div>

      {/* Two separate cost lines — never merged silently */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
        <div className="card p-3">
          <div className="field-label">{t('consulting.cost.redaction')}</div>
          <div className="text-lg font-semibold font-display mt-1">{fmt(split.redactionUsd)}</div>
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>{t('consulting.cost.redactionHint')}</p>
        </div>
        <div className="card p-3" style={{ borderColor: 'var(--accent-border)' }}>
          <div className="field-label">{t('consulting.cost.production')}</div>
          <div className="text-lg font-semibold font-display mt-1">{fmt(split.mediaUsd)}</div>
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>{t('consulting.cost.productionHint')}</p>
        </div>
        <div className="card p-3">
          <div className="field-label">{t('consulting.cost.total')}</div>
          <div className="text-lg font-semibold font-display mt-1">{fmt(split.totalUsd)}</div>
          <p className="text-[11px] mt-1" style={{ color: 'var(--text-faint)' }}>
            {cost.budgetDeltaUsd >= 0
              ? t('consulting.budget.surplus', { amount: fmt(cost.budgetDeltaUsd) })
              : t('consulting.budget.shortfall', { amount: fmt(cost.shortfallUsd) })}
          </p>
        </div>
      </div>

      {/* Media production parameters */}
      <button onClick={() => setOpen(v => !v)} className="btn-ghost" style={{ paddingLeft: 0 }}>
        {open ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
        {t('consulting.media.title', { kind: need.kind })}
      </button>

      {open && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.budget.cap')}</span>
              <input type="number" min={0} step={1} value={budgetCap} onChange={e => setBudgetCap(Math.max(0, Number(e.target.value) || 0))} className="input-field py-2" />
            </label>
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.media.videos')}</span>
              <input type="number" min={1} value={videos} onChange={e => setVideos(Math.max(1, Number(e.target.value) || 1))} className="input-field py-2" />
            </label>
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.media.segments')}</span>
              <input type="number" min={1} value={segmentsPerVideo} onChange={e => setSegmentsPerVideo(Math.max(1, Number(e.target.value) || 1))} className="input-field py-2" />
            </label>
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.media.segDuration')}</span>
              <input type="number" min={1} value={segmentDurationSec} onChange={e => setSegmentDurationSec(Math.max(1, Number(e.target.value) || 1))} className="input-field py-2" />
            </label>
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.media.targetDuration')}</span>
              <input type="number" min={1} value={targetDuration} onChange={e => setTargetDuration(Math.max(1, Number(e.target.value) || 1))} className="input-field py-2" />
            </label>
            <label className="space-y-1 min-w-0">
              <span className="field-label">{t('consulting.media.format')}</span>
              <select value={format} onChange={e => setFormat(e.target.value)} className="input-field py-2 text-sm">
                {FORMATS.map(f => <option key={f} value={f}>{f}</option>)}
              </select>
            </label>
            <label className="space-y-1 min-w-0 col-span-2">
              <span className="field-label">{t('consulting.media.model')}</span>
              <select value={videoModelId} onChange={e => setVideoModelId(e.target.value)} className="input-field py-2 text-sm">
                {videoModels.map(p => <option key={p.id} value={p.id}>{p.label} — {p.unitPriceUsd.toFixed(2)} $/{p.unit}</option>)}
              </select>
            </label>
            {videoModel.variants && videoModel.variants.length > 0 && (
              <label className="space-y-1 min-w-0 col-span-2">
                <span className="field-label">{t('consulting.media.variant')}</span>
                <select value={variantId} onChange={e => setVariantId(e.target.value)} className="input-field py-2 text-sm">
                  {videoModel.variants.map(v => <option key={v.id} value={v.id}>{v.label} — {v.priceUsd.toFixed(3)} $/s</option>)}
                </select>
              </label>
            )}
          </div>

          {/* Options : voix off, sous-titres */}
          <div className="flex flex-wrap items-center gap-x-4 gap-y-2 text-xs" style={{ color: 'var(--text-muted)' }}>
            <label className="inline-flex items-center gap-2 cursor-pointer">
              <input type="checkbox" checked={withVoice} onChange={e => { setVoiceTouched(true); setWithVoice(e.target.checked); }} className="accent-[var(--accent)]" />
              {t('consulting.media.voice', { price: voicePrice.toFixed(2) })}
            </label>
            {videoModel.minDurationSec ? (
              <span className="chip">{t('consulting.media.minDuration', { n: videoModel.minDurationSec })}</span>
            ) : null}
          </div>

          {/* Sliders retake + reserve */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <label className="space-y-1">
              <span className="field-label">{t('consulting.budget.retake')} — {Math.round(retakePct * 100)} %</span>
              <input type="range" min={0} max={80} value={Math.round(retakePct * 100)} onChange={e => setRetakePct(Number(e.target.value) / 100)} className="w-full accent-[var(--accent)]" />
            </label>
            <label className="space-y-1">
              <span className="field-label">{t('consulting.budget.reserve')} — {Math.round(reservePct * 100)} %</span>
              <input type="range" min={0} max={50} value={Math.round(reservePct * 100)} onChange={e => setReservePct(Number(e.target.value) / 100)} className="w-full accent-[var(--accent)]" />
            </label>
          </div>

          <label className="inline-flex items-center gap-2 text-xs cursor-pointer" style={{ color: 'var(--text-muted)' }}>
            <input type="checkbox" checked={heroVariants} onChange={e => setHeroVariants(e.target.checked)} className="accent-[var(--accent)]" />
            {t('consulting.budget.hero')}
          </label>

          {/* Feasibility + hero recommendation */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="chip" style={{ color: cost.feasibleCount >= videos ? 'var(--ok)' : 'var(--warn)', borderColor: cost.feasibleCount >= videos ? 'var(--ok)' : 'var(--warn)' }}>
              {t('consulting.budget.feasible', { count: cost.feasibleCount })}
            </span>
            {cost.shortfallUsd > 0 && (
              <span className="chip" style={{ color: 'var(--error, var(--danger))', borderColor: 'var(--danger)' }}>
                {t('consulting.budget.shortfall', { amount: fmt(cost.shortfallUsd) })}
              </span>
            )}
            <span className="chip">{Math.round(cost.segmentCount)} clips · {Math.round(cost.totalSeconds)} s facturées</span>
          </div>

          {/* Cost per delivered video + pilot */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
            <div className="card p-3">
              <div className="field-label">{t('consulting.media.perVideo')}</div>
              <div className="text-lg font-semibold font-display">{fmt(cost.perVideoUsd)}</div>
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
                {t('consulting.media.perVideoHint', { usd: (cost.perVideoUsd).toFixed(2), n: cost.feasibleCount })}
              </p>
            </div>
            <div className="card p-3">
              <div className="field-label">{t('consulting.media.pilot')}</div>
              <div className="text-lg font-semibold font-display">{fmt(pilot.mediaTotalUsd)}</div>
              <p className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{t('consulting.media.pilotHint')}</p>
            </div>
          </div>

          {cost.tightBudget && !heroVariants && (
            <p className="text-xs" style={{ color: 'var(--warn)' }}>
              <Info className="w-3.5 h-3.5 inline mr-1" />{t('consulting.budget.tight', { pct: 70 })}
            </p>
          )}
          {cost.feasibleCount < videos && !heroVariants && (
            <p className="text-xs" style={{ color: 'var(--warn)' }}>
              <Info className="w-3.5 h-3.5 inline mr-1" />{t('consulting.budget.hero')}
            </p>
          )}

          <p className="text-[11px] flex items-center gap-1 flex-wrap" style={{ color: 'var(--text-faint)' }}>
            <Info className="w-3 h-3" /> {t('consulting.verified', { date: verifiedDate })}
            {stale && <span className="chip" style={{ color: 'var(--warn)', borderColor: 'var(--warn)' }}>{t('consulting.stale', { d: ageDays })}</span>}
            <span>{t('consulting.billedUsd')}</span>
            <span>— {videoModel.sourceUrl}</span>
          </p>

          {/* Export pack */}
          <div className="flex flex-wrap items-center gap-2">
            <button onClick={copyPack} className="btn-ghost" style={{ borderColor: 'var(--border-strong)', color: 'var(--accent)' }}>
              <Download className="w-3.5 h-3.5" /> {t('consulting.export.pack')}
            </button>
            <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>
              {t('consulting.media.imageFirst')}
            </span>
          </div>
        </>
      )}
    </section>
  );
}
