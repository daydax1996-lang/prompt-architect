import React, { useRef, useState } from 'react';
import { Copy, Check, Sparkles, Loader2, ArrowRight, TriangleAlert, BarChart3, Gauge, Layers, Image as ImageIcon, Mic, Square, Upload } from 'lucide-react';
import { useApp, type AdviceState, type Profile } from '../context';
import { generateText, generateImage, transcribeAudio, toWavBase64, formatMoney, type ApiModel, type AiData } from '../lib/api';
import { recommendModels, pickRedactionModel, systemInstructionForAdvisor } from '../lib/recommend';
import { buildFinalPrompt, DEFAULT_BUDGET_CAP_USD, type ProductionPackInput } from '../lib/pack';
import { estimateTokensFromText } from '../lib/costs';
import { recommendPlatformsForTask } from '../lib/roadmap';
import { buildPlan, platformMonthlyLabel } from '../lib/projectplan';
import { classifyDomain, pickDomains, DOMAIN_LABELS, type Domain } from '../lib/domain';
import { buildMockupPrompt } from '../lib/preview';
import { DomainSelect } from '../components/DomainSelect';
import { legalWarnings } from '../lib/compliance';
import { generateClarifyQuestions, enrichTaskWithAnswers, type ClarifyQuestion } from '../lib/clarify';
import { detectNeed, PRECISIONS, missingCritical, type NeedKind } from '../lib/brief';
import { MediaConsulting } from '../components/MediaConsulting';
import { Badge, SectionTitle } from '../components/ui';
import { PlatformCard } from '../components/PlatformCard';
import { ComplianceBadges } from '../components/ComplianceBadges';
import { PhasePlan } from '../components/PhasePlan';

interface Strategy {
  structure: string;
  rules: string[];
  pitfalls: string[];
}

interface Props {
  data: AiData | null;
  initialTask?: string;
  onTaskConsumed?: () => void;
  onAnalyze?: () => void;
}

const PROFILES: Profile[] = ['economique', 'efficace', 'qualite'];

/** Tokens for good instructions (role, format, constraints) added on top of the task. */
const OVERHEAD_PROMPT = 180;
/** A poorly-written prompt carries ~2.4x the task text in redundant instructions. */
const NAIVE_OVERHEAD_FACTOR = 2.4;
/** Output inflation when the model is left unconstrained (it rambles). */
const NAIVE_OUTPUT_FACTOR = 2.6;

export function AdviseScreen({ data, initialTask, onTaskConsumed, onAnalyze }: Props) {
  const { t, lang, locale, currency, rates, advice, setAdvice } = useApp();
  const [task, setTask] = useState(initialTask || advice?.task || '');
  const [profile, setProfile] = useState<Profile>(advice?.profile || 'economique');
  const [running, setRunning] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [result, setResult] = useState<{ model: ApiModel; costUsd: number; reason: string; alternatives: ApiModel[]; strategy: Strategy; prompt: string } | null>(null);
  const [copied, setCopied] = useState(false);

  // Visual preview (mockups) — gallery of iterations
  const [previewIterations, setPreviewIterations] = useState<{ url: string; refinement?: string; costUsd: number }[]>([]);
  const [previewBusy, setPreviewBusy] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [refinement, setRefinement] = useState('');

  // Clarification step (5 questions before recommending)
  const [clarifyQuestions, setClarifyQuestions] = useState<ClarifyQuestion[] | null>(null);
  const [clarifyAnswers, setClarifyAnswers] = useState<Record<string, string>>({});
  const [clarifyBusy, setClarifyBusy] = useState(false);

  // Mandatory precisions (chips by need type) — feed the media plan + final prompt
  const [precisionAnswers, setPrecisionAnswers] = useState<Record<string, string>>({});
  const needKind: NeedKind = task.trim() ? detectNeed(task).kind : 'text';

  // Type de besoin (multi-select) + pré-sélection auto depuis la tâche saisie
  const [domains, setDomains] = useState<Domain[]>([]);
  /** true as soon as the user edits the select — stops the auto-preselection */
  const [domainsTouched, setDomainsTouched] = useState(false);
  const autoDomains = task.trim() ? pickDomains(task) : [];
  /** Domains actually used for the analysis: user's choice, else auto-detected. */
  const effectiveDomains: Domain[] = domains.length ? domains : (advice?.domains ?? autoDomains);

  // Pre-select the detected type as the user types, unless they already chose.
  React.useEffect(() => {
    if (domainsTouched) return;
    if (task.trim()) setDomains(autoDomains);
    else setDomains([]);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [task, domainsTouched]);

  const onDomainsChange = (next: Domain[]) => {
    setDomainsTouched(true);
    setDomains(next);
  };

  /** US dollars per generated image for the preview model (economical). */
  const PREVIEW_IMAGE_COST_USD = 0.004;

  const generatePreview = async (refineText?: string) => {
    if (!data) return;
    setPreviewBusy(true);
    setPreviewError(null);
    try {
      const prompt = buildMockupPrompt(task, refineText, effectiveDomains);
      const res = await generateImage({ prompt, model: 'gemini-3.1-flash-lite-image' });
      if (!res.imageUrl) throw new Error('no image');
      setPreviewIterations(prev => [...prev, { url: res.imageUrl, refinement: refineText?.trim() || undefined, costUsd: PREVIEW_IMAGE_COST_USD }].slice(-6));
      setRefinement('');
    } catch {
      setPreviewError(t('advise.preview.error'));
    } finally {
      setPreviewBusy(false);
    }
  };

  React.useEffect(() => {
    if (initialTask) {
      setTask(initialTask);
      onTaskConsumed?.();
    }
  }, [initialTask, onTaskConsumed]);

  /** Step 1: ask the 5 clarification questions (LLM, with fallback). */
  const startClarify = async () => {
    if (!task.trim() || !data) return;
    setClarifyBusy(true);
    setError(null);
    try {
      const qs = await generateClarifyQuestions(task, locale.slice(0, 2), effectiveDomains.map(d => DOMAIN_LABELS[d]).join(', '));
      setClarifyQuestions(qs);
      setClarifyAnswers({});
    } catch {
      setError(t('advise.error.generic'));
    } finally {
      setClarifyBusy(false);
    }
  };

  /** Step 2: run the recommendation using the task enriched with the answers. */
  const run = async (clarifiedTask?: string) => {
    const taskText = (clarifiedTask ?? task).trim();
    if (!taskText || !data) return;
    setClarifyQuestions(null);
    setRunning(true);
    setError(null);
    setResult(null);
    try {
      const { tokens: taskTokens } = estimateTokensFromText(taskText);
      const overheadTokens = OVERHEAD_PROMPT;
      const outputTokens = Math.max(150, Math.round(taskTokens * 1.4));
      const tokensIn = Math.max(200, taskTokens + overheadTokens);
      // Rédaction = economical by default (DeepSeek / Gemini Flash-Lite); premium only with "qualite" + budget.
      const budgetCap = Number(precisionAnswers['budget']?.replace(/[^0-9.]/g, '')) || DEFAULT_BUDGET_CAP_USD;
      const redaction = pickRedactionModel(data.models, profile, budgetCap);
      const recs = recommendModels(data.models, profile, tokensIn, outputTokens);
      if (!recs.length) throw new Error(t('compare.noData'));
      const rec = recs[0];
      const chosen = redaction ? { model: redaction.model, costPerTaskUsd: tokensIn / 1e6 * redaction.model.pricing.inputPerM + outputTokens / 1e6 * redaction.model.pricing.outputPerM, reason: redaction.reason, alternatives: recs[0].alternatives } : rec;

      // Effective domains: user's explicit choice, else auto-detected from the task.
      const domainsToUse: Domain[] = domains.length ? domains : pickDomains(taskText);

      // Persist the dimensioning so Comparer is fed by this analysis.
      const nextAdvice: AdviceState = {
        task: taskText,
        profile,
        domains: domainsToUse,
        budgetCapUsd: budgetCap,
        mediaVideos: Number(precisionAnswers['nb_videos']) || undefined,
        mediaRetakePct: 0.35,
        mediaDurationSec: Number(precisionAnswers['duree']) || undefined,
        taskTokens,
        overheadTokens,
        outputTokens,
        naiveTokensIn: Math.round(taskTokens * NAIVE_OVERHEAD_FACTOR + overheadTokens),
        naiveTokensOut: Math.round(outputTokens * NAIVE_OUTPUT_FACTOR),
        recommendedModelId: chosen.model.id,
        recommendedModelName: chosen.model.name,
        createdAt: Date.now(),
      };
      setAdvice(nextAdvice);

      let strategy: Strategy = {
        structure: profile === 'qualite' ? 'Raisonnement structuré (étapes)' : 'Instruction directe + format de sortie',
        rules: ['Répondre dans la langue de la tâche', 'Pas de préambule ni de méta-commentaire'],
        pitfalls: ['Demande trop vague : préciser le public et le format attendu'],
      };
      let prompt = `Tâche : ${taskText}\n\nRéponds de façon structurée et concise (Markdown).`;

      // Media request: structured final prompt (context, storyboard, rendering constraints, guardrails, missing vars).
      const mediaKind = detectNeed(taskText).kind;
      if (mediaKind === 'video' || mediaKind === 'image' || mediaKind === 'audio' || mediaKind === 'mixte') {
        const packInput: ProductionPackInput = {
          brand: precisionAnswers['marque'] || 'Bio',
          product: precisionAnswers['produit'] || '{produit}',
          setting: precisionAnswers['decors'] || '{decors}',
          human: precisionAnswers['humain'] !== 'non',
          dialogue: precisionAnswers['dialogue'] || 'aucun dialogue',
          format: precisionAnswers['format'] || '9:16',
          language: precisionAnswers['langue'] || 'français',
          count: Number(precisionAnswers['nb_videos']) || 3,
          durationSec: Number(precisionAnswers['duree']) || 20,
        };
        prompt = buildFinalPrompt(packInput, missingCritical(mediaKind, precisionAnswers));
      }

      try {
        const llm = await generateText({
          prompt: `Tâche : ${taskText}\nProfil : ${profile}\nType de besoin : ${domainsToUse.map(d => DOMAIN_LABELS[d]).join(', ')}\nLangue : ${locale}\nModèle cible : ${rec.model.name} (${rec.model.id})`,
          systemInstruction: systemInstructionForAdvisor(profile),
          model: chosen.model.id,
        });
        const parsed = parseJsonObject(llm.text);
        if (parsed?.prompt) {
          prompt = String(parsed.prompt);
          strategy = {
            structure: String(parsed.strategy?.structure || strategy.structure),
            rules: Array.isArray(parsed.strategy?.rules) ? parsed.strategy.rules.map(String) : strategy.rules,
            pitfalls: Array.isArray(parsed.strategy?.pitfalls) ? parsed.strategy.pitfalls.map(String) : strategy.pitfalls,
          };
        }
      } catch (e: any) {
        const msg = (e as any)?.message || '';
        if (msg.includes('missing_key') || msg.includes('503') || msg.includes('not configured')) {
          setError(t('advise.error.missingKey'));
        }
      }

      setResult({ model: chosen.model, costUsd: chosen.costPerTaskUsd, reason: chosen.reason, alternatives: chosen.alternatives, strategy, prompt });
    } catch (e: any) {
      setError(e?.message || t('advise.error.generic'));
    } finally {
      setRunning(false);
    }
  };

  const copyPrompt = async () => {
    if (!result) return;
    try {
      await navigator.clipboard.writeText(result.prompt);
      setCopied(true);
      setTimeout(() => setCopied(false), 1800);
    } catch { /* ignore */ }
  };

  // Cost both scenarios for the recommended model: optimised vs naive.
  const fmt = (usd: number) => formatMoney(usd, rates[currency] ?? 1, currency, locale);
  const dim = advice && result ? dimensioning(advice, result.model) : null;

  // --- Dictation / transcription (task field AND each clarification question) ---
  const [recording, setRecording] = useState(false);
  /** which target is currently recording: 'task' or a clarify question id */
  const [recordingTarget, setRecordingTarget] = useState<string | null>(null);
  const [voiceBusy, setVoiceBusy] = useState(false);
  /** which target is being transcribed: 'task' or a clarify question id */
  const [voiceBusyTarget, setVoiceBusyTarget] = useState<string | null>(null);
  const [voiceError, setVoiceError] = useState<string | null>(null);
  const recorderRef = useRef<MediaRecorder | null>(null);
  const chunksRef = useRef<Blob[]>([]);

  const appendTask = (text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setTask(prev => (prev.trim() ? `${prev.trim()} ${clean}` : clean));
  };

  /** Append transcribed text to a clarify-answer field. */
  const appendClarify = (qid: string, text: string) => {
    const clean = text.trim();
    if (!clean) return;
    setClarifyAnswers(prev => ({ ...prev, [qid]: prev[qid] ? `${prev[qid].trim()} ${clean}` : clean }));
  };

  /** target: 'task' (main field) or a clarify question id. */
  const transcribeBlob = async (blob: Blob, target: string) => {
    setVoiceBusy(true);
    setVoiceBusyTarget(target);
    setVoiceError(null);
    try {
      const base64 = await new Promise<string>((resolve, reject) => {
        const reader = new FileReader();
        reader.onloadend = () => resolve((reader.result as string).split(',')[1]);
        reader.onerror = () => reject(new Error('read failed'));
        reader.readAsDataURL(blob);
      });
      // DeepSeek ASR only accepts WAV/OGG, so normalise to WAV when recorder gives WebM.
      const normalised = blob.type.includes('webm')
        ? await toWavBase64(base64, blob.type || 'audio/webm')
        : { data: base64, mimeType: blob.type || 'audio/wav' };
      const res = await transcribeAudio({ data: normalised.data, mimeType: normalised.mimeType });
      if (target === 'task') appendTask(res.text || '');
      else appendClarify(target, res.text || '');
    } catch (e: any) {
      setVoiceError(e?.message || t('create.error'));
    } finally {
      setVoiceBusy(false);
      setVoiceBusyTarget(null);
    }
  };

  const startDictation = async (target: string = 'task') => {
    setVoiceError(null);
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      const rec = new MediaRecorder(stream);
      chunksRef.current = [];
      rec.ondataavailable = e => { if (e.data.size) chunksRef.current.push(e.data); };
      rec.onstop = () => {
        const blob = new Blob(chunksRef.current, { type: rec.mimeType || 'audio/webm' });
        stream.getTracks().forEach(tr => tr.stop());
        void transcribeBlob(blob, target);
      };
      rec.start();
      recorderRef.current = rec;
      setRecording(true);
      setRecordingTarget(target);
    } catch {
      setVoiceError(t('create.micDenied'));
    }
  };

  const stopDictation = () => {
    try { recorderRef.current?.stop(); } catch { /* ignore */ }
    setRecording(false);
    setRecordingTarget(null);
  };

  const onAudioFile = (file: File, target: string = 'task') => {
    setVoiceError(null);
    void transcribeBlob(file, target);
  };

  return (
    <div className="space-y-6">
      <div className="panel p-5 sm:p-6 space-y-4">
        <div>
          <div className="flex items-center justify-between gap-2 mb-2">
            <label htmlFor="advise-task" className="field-label">{t('advise.task')}</label>
            <div className="flex items-center gap-1">
              <button
                onClick={() => (recording && recordingTarget === 'task' ? stopDictation() : startDictation('task'))}
                disabled={voiceBusy || (recording && recordingTarget !== 'task')}
                className="btn-ghost"
                style={{ color: recording && recordingTarget === 'task' ? 'var(--danger)' : 'var(--accent)', borderColor: recording && recordingTarget === 'task' ? 'var(--danger)' : 'var(--border-strong)' }}
                title={t('studio.dictateHint')}
              >
                {voiceBusyTarget === 'task' ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : recording && recordingTarget === 'task' ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                {voiceBusyTarget === 'task' ? t('create.transcribing') : recording && recordingTarget === 'task' ? t('studio.dictating') : t('studio.dictate')}
              </button>
              <label className="btn-ghost cursor-pointer" title={t('studio.transcribeHint')}>
                <Upload className="w-3.5 h-3.5" />
                {t('studio.attach')}
                <input type="file" accept="audio/*" className="hidden" onChange={e => e.target.files?.[0] && onAudioFile(e.target.files[0], 'task')} />
              </label>
            </div>
          </div>
          <textarea
            id="advise-task"
            value={task}
            onChange={e => setTask(e.target.value)}
            placeholder={t('advise.taskPh')}
            className="input-field min-h-[120px] resize-y"
          />
          {voiceError && (
            <p role="alert" className="mt-2 text-xs" style={{ color: 'var(--warn)' }}>{voiceError}</p>
          )}
        </div>

        <DomainSelect
          selected={domains}
          onChange={onDomainsChange}
          autoDetected={autoDomains}
          t={t}
        />

        <div>
          <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
            {PROFILES.map(p => {
              const active = profile === p;
              return (
                <button
                  key={p}
                  onClick={() => setProfile(p)}
                  aria-pressed={active}
                  className="px-3 py-2.5 text-left transition-colors"
                  style={{
                    borderRadius: 'var(--radius-md)',
                    border: `1px solid ${active ? 'var(--accent)' : 'var(--border-strong)'}`,
                    background: active ? 'var(--accent-soft)' : 'transparent',
                  }}
                >
                  <div className="text-sm font-semibold" style={{ color: active ? 'var(--accent)' : 'var(--text)' }}>
                    {t(`advise.need.${p}.label`)}
                  </div>
                  <div className="text-[11px] mt-0.5 leading-snug" style={{ color: 'var(--text-muted)' }}>
                    {t(`advise.need.${p}.desc`)}
                  </div>
                </button>
              );
            })}
          </div>
          <p className="text-[11px] mt-2" style={{ color: 'var(--text-faint)' }}>{t('advise.profileHint')}</p>
        </div>

        <div className="flex items-center justify-between gap-3 flex-wrap">
          <span className="text-xs" style={{ color: 'var(--text-faint)' }}>
            {task.trim() ? t('advise.tokenEstim', { tokens: estimateTokensFromText(task).tokens, words: estimateTokensFromText(task).words }) : ''}
          </span>
          <button onClick={startClarify} disabled={clarifyBusy || running || !task.trim()} className="btn-primary">
            {(clarifyBusy || running) ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
            {running ? t('advise.running') : clarifyBusy ? t('advise.clarify.working') : t('advise.run')}
          </button>
        </div>

        {error && (
          <div role="alert" className="flex items-start gap-2 px-3 py-2.5 text-sm" style={{ border: '1px solid var(--warn)', borderRadius: 'var(--radius-md)', color: 'var(--warn)' }}>
            <TriangleAlert className="w-4 h-4 mt-0.5 shrink-0" />
            <span>{error}</span>
          </div>
        )}
      </div>

      {/* Clarification step: 5 questions to refine the need */}
      {clarifyQuestions && (
        <section className="panel p-4 sm:p-5 space-y-3">
          <div className="flex items-start justify-between gap-2 flex-wrap">
            <div>
              <h3 className="field-label">{t('advise.clarify.title')}</h3>
              <p className="text-xs mt-1" style={{ color: 'var(--text-muted)' }}>{t('advise.clarify.hint')}</p>
            </div>
            <span className="chip">{clarifyQuestions.length} {t('advise.clarify.questions')}</span>
          </div>
          <div className="space-y-3">
            {clarifyQuestions.map((q, i) => {
              const isRec = recording && recordingTarget === q.id;
              const isBusy = voiceBusyTarget === q.id;
              return (
                <div key={q.id} className="space-y-1">
                  <div className="flex items-start justify-between gap-2">
                    <span id={`clarify-q-${q.id}`} className="text-sm" style={{ color: 'var(--text)' }}>{i + 1}. {q.question}</span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => (isRec ? stopDictation() : startDictation(q.id))}
                        disabled={voiceBusy || (recording && !isRec)}
                        className="btn-ghost px-2"
                        aria-label={t('advise.clarify.dictate')}
                        title={t('advise.clarify.dictate')}
                        style={{ color: isRec ? 'var(--danger)' : 'var(--accent)', borderColor: isRec ? 'var(--danger)' : 'var(--border-strong)' }}
                      >
                        {isBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : isRec ? <Square className="w-3.5 h-3.5" /> : <Mic className="w-3.5 h-3.5" />}
                        <span className="text-[11px]">{isBusy ? t('create.transcribing') : isRec ? t('studio.dictating') : t('advise.clarify.dictate')}</span>
                      </button>
                      <label className="btn-ghost px-1.5 cursor-pointer" title={t('studio.transcribeHint')}>
                        <Upload className="w-3.5 h-3.5" />
                        <input type="file" accept="audio/*" className="hidden" onChange={e => e.target.files?.[0] && onAudioFile(e.target.files[0], q.id)} />
                      </label>
                    </div>
                  </div>
                  <input
                    value={clarifyAnswers[q.id] || ''}
                    onChange={e => setClarifyAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder={t('advise.clarify.answerPh')}
                    aria-labelledby={`clarify-q-${q.id}`}
                    className="input-field py-2 text-sm"
                  />
                </div>
              );
            })}
            {voiceError && (
              <p role="alert" className="text-xs" style={{ color: 'var(--warn)' }}>{voiceError}</p>
            )}
          </div>
          <div className="flex items-center justify-end gap-2 flex-wrap pt-1">
            <button onClick={() => setClarifyQuestions(null)} className="btn-ghost" style={{ borderColor: 'var(--border-strong)' }}>
              {t('advise.clarify.skip')}
            </button>
            <button
              onClick={() => run(enrichTaskWithAnswers(task, clarifyQuestions.map(q => ({ id: q.id, question: q.question, answer: clarifyAnswers[q.id] || '' }))))}
              disabled={running}
              className="btn-primary"
            >
              {running ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4" />}
              {running ? t('advise.running') : t('advise.clarify.continue')}
            </button>
          </div>
        </section>
      )}

      {result && dim && (
        <>
          {/* Dimensioning: two scenarios */}
          <section className="panel p-5">
            <SectionTitle aside={
              onAnalyze && (
                <button onClick={onAnalyze} className="btn-ghost" style={{ color: 'var(--accent)' }}>
                  <BarChart3 className="w-3.5 h-3.5" /> {t('advise.toCompare')}
                </button>
              )
            }>
              <span className="inline-flex items-center gap-1.5"><Gauge className="w-4 h-4" /> {t('advise.dimension.title')}</span>
            </SectionTitle>
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
              <ScenarioCard
                tone="ok"
                title={t('advise.dimension.optimal')}
                tokensIn={dim.optimal.tokensIn}
                tokensOut={dim.optimal.tokensOut}
                cost={fmt(dim.optimal.costUsd)}
                hint={t('advise.dimension.optimalHint')}
              />
              <ScenarioCard
                tone="warn"
                title={t('advise.dimension.naive')}
                tokensIn={dim.naive.tokensIn}
                tokensOut={dim.naive.tokensOut}
                cost={fmt(dim.naive.costUsd)}
                hint={t('advise.dimension.naiveHint')}
              />
            </div>
            <p className="mt-3 text-xs" style={{ color: 'var(--text-faint)' }}>
              {t('advise.dimension.delta', { k: dim.ratio.toFixed(1), model: result.model.name })}
            </p>
          </section>

          {/* Mandatory precisions (chips) — shown only if critical answers are missing */}
          {(() => {
            const missing = missingCritical(needKind, precisionAnswers);
            if (!missing.length) return null;
            const qs = PRECISIONS[needKind] ?? [];
            return (
              <section className="panel p-4 sm:p-5 space-y-3" style={{ borderLeft: '3px solid var(--warn)' }}>
                <SectionTitle>{t('consulting.precision.title')}</SectionTitle>
                <div className="text-sm" style={{ color: 'var(--warn)' }}>
                  {t('consulting.precision.missing')} : {missing.map(k => k.replace(/_/g, ' ')).join(', ')}
                </div>
                <p className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('consulting.precision.missingHint')} {t('consulting.precision.optional')}</p>
                <div className="space-y-2">
                  {qs.filter(q => missing.includes(q.id)).map(q => (
                    <div key={q.id} className="flex flex-col sm:flex-row sm:items-center gap-2">
                      <span className="text-xs flex-1" style={{ color: 'var(--text-muted)' }}>{lang === 'en' ? q.labelEn : q.labelFr}</span>
                      <input
                        value={precisionAnswers[q.id] || ''}
                        onChange={e => setPrecisionAnswers(prev => ({ ...prev, [q.id]: e.target.value }))}
                        placeholder={q.id === 'budget' ? '50 $' : '…'}
                        className="input-field py-1.5 text-sm sm:w-56"
                        aria-label={lang === 'en' ? q.labelEn : q.labelFr}
                      />
                    </div>
                  ))}
                </div>
              </section>
            );
          })()}

          {/* Media production planner: budget bar + separated costs (rédaction vs production) */}
          <MediaConsulting task={advice?.task || task} redactionUsd={dim.optimal.costUsd} answers={precisionAnswers} />

          <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
            {/* Left: recommendation */}
            <div className="space-y-6 lg:col-span-1">
              <section className="panel p-5">
                <SectionTitle>{t('advise.reco.title')}</SectionTitle>
                <div className="space-y-3">
                  <div className="text-lg font-semibold font-display">{result.model.name}</div>
                  <div className="flex flex-wrap gap-1.5">
                    <Badge tone="accent">{result.model.provider}</Badge>
                    {result.model.quality?.aaIndex !== undefined && <Badge>AA {result.model.quality.aaIndex}</Badge>}
                    <Badge>{result.model.contextWindow >= 1000000 ? '1M ctx' : `${Math.round(result.model.contextWindow / 1000)}k ctx`}</Badge>
                  </div>
                  <div>
                    <div className="field-label mb-1.5">{t('compliance.title')}</div>
                    <ComplianceBadges modelId={result.model.id} />
                  </div>
                  {(() => {
                    const warns = legalWarnings(task, result.model.id);
                    if (!warns.length) return null;
                    return (
                      <div className="space-y-1.5">
                        <div className="field-label">{t('compliance.legalTitle')}</div>
                        <ul className="space-y-1 text-xs" style={{ color: 'var(--text-muted)' }}>
                          {warns.map((w, i) => (
                            <li key={i} className="flex gap-1.5">
                              <span style={{ color: 'var(--warn)' }}>•</span>
                              <span>{w}</span>
                            </li>
                          ))}
                        </ul>
                        <p className="text-[10px] italic" style={{ color: 'var(--text-faint)' }}>{t('compliance.disclaimer')}</p>
                      </div>
                    );
                  })()}
                  <div className="text-sm" style={{ color: 'var(--text-muted)' }}>
                    {t('advise.reco.cost')} : <b style={{ color: 'var(--text)' }}>{fmt(result.costUsd)}</b>
                  </div>
                  <p className="text-sm leading-relaxed" style={{ color: 'var(--text-muted)' }}>{result.reason}</p>
                  {result.alternatives.length > 0 && (
                    <div>
                      <div className="field-label mb-2">{t('advise.reco.alternatives')}</div>
                      <ul className="space-y-1.5 text-sm">
                        {result.alternatives.map(a => (
                          <li key={a.id} className="flex items-center justify-between gap-2">
                            <span className="truncate">{a.name}</span>
                            <span className="text-xs font-mono shrink-0" style={{ color: 'var(--text-faint)' }}>AA {a.quality?.aaIndex ?? '—'}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  )}
                </div>
              </section>

              <section className="panel p-5">
                <SectionTitle>{t('advise.strategy.title')}</SectionTitle>
                <div className="space-y-3 text-sm">
                  <div>
                    <span className="field-label">{t('advise.strategy.structure')}</span>
                    <p className="mt-1">{result.strategy.structure}</p>
                  </div>
                  {result.strategy.rules.length > 0 && (
                    <div>
                      <span className="field-label">{t('advise.strategy.rules')}</span>
                      <ul className="mt-1 list-disc pl-5 space-y-0.5" style={{ color: 'var(--text-muted)' }}>
                        {result.strategy.rules.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                  {result.strategy.pitfalls.length > 0 && (
                    <div>
                      <span className="field-label">{t('advise.strategy.pitfalls')}</span>
                      <ul className="mt-1 list-disc pl-5 space-y-0.5" style={{ color: 'var(--text-muted)' }}>
                        {result.strategy.pitfalls.map((r, i) => <li key={i}>{r}</li>)}
                      </ul>
                    </div>
                  )}
                </div>
              </section>
            </div>

            {/* Right: final prompt */}
            <section className="panel p-5 lg:col-span-2 flex flex-col">
              <SectionTitle
                aside={
                  <button onClick={copyPrompt} className="btn-ghost">
                    {copied ? <Check className="w-3.5 h-3.5" /> : <Copy className="w-3.5 h-3.5" />}
                    {copied ? t('advise.prompt.copied') : t('advise.prompt.copy')}
                  </button>
                }
              >
                {t('advise.prompt.title')}
              </SectionTitle>
              <pre
                className="flex-1 overflow-auto scroll-thin p-4 font-mono text-[13px] leading-relaxed whitespace-pre-wrap"
                style={{ background: 'var(--bg-sunken)', border: '1px solid var(--border)', borderRadius: 'var(--radius-md)', color: 'var(--text)' }}
              >
                {result.prompt}
              </pre>
              {onAnalyze && (
                <button onClick={onAnalyze} className="btn-primary mt-4 self-start">
                  <ArrowRight className="w-4 h-4" /> {t('advise.toCompare')}
                </button>
              )}
            </section>
          </div>

          {/* Visual preview: mockups gallery */}
          <section className="panel p-5 space-y-4">
            <SectionTitle
              aside={
                <button onClick={() => generatePreview()} disabled={previewBusy} className="btn-ghost" style={{ color: 'var(--accent)' }}>
                  {previewBusy ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <ImageIcon className="w-3.5 h-3.5" />}
                  {previewBusy ? t('advise.preview.generating') : t('advise.preview.generate')}
                </button>
              }
            >
              <span className="inline-flex items-center gap-1.5"><ImageIcon className="w-4 h-4" /> {t('advise.preview.title')}</span>
            </SectionTitle>
            <p className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('advise.preview.hint')}</p>

            {previewError && (
              <div role="alert" className="text-sm px-3 py-2" style={{ border: '1px solid var(--warn)', borderRadius: 'var(--radius-md)', color: 'var(--warn)' }}>
                {previewError}
              </div>
            )}

            {previewIterations.length === 0 ? (
              <div className="text-sm" style={{ color: 'var(--text-faint)' }}>{t('advise.preview.empty')}</div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                {previewIterations.map((it, i) => (
                  <figure key={i} className="card overflow-hidden">
                    <img src={it.url} alt={t('advise.preview.iteration', { n: i + 1 })} className="w-full aspect-video object-cover" />
                    <figcaption className="p-2 text-[11px] space-y-1">
                      <div className="flex items-center justify-between">
                        <span className="font-semibold">{t('advise.preview.iteration', { n: i + 1 })}</span>
                        <span style={{ color: 'var(--text-faint)' }}>{fmt(it.costUsd)}</span>
                      </div>
                      {it.refinement && <div style={{ color: 'var(--text-muted)' }}>↳ {it.refinement}</div>}
                    </figcaption>
                  </figure>
                ))}
              </div>
            )}

            {previewIterations.length > 0 && (
              <div className="flex flex-col sm:flex-row gap-2">
                <input
                  value={refinement}
                  onChange={e => setRefinement(e.target.value)}
                  placeholder={t('advise.preview.refinePh')}
                  className="input-field flex-1 py-2 text-sm"
                  aria-label={t('advise.preview.refinePh')}
                  onKeyDown={e => { if (e.key === 'Enter' && refinement.trim()) void generatePreview(refinement); }}
                />
                <button onClick={() => generatePreview(refinement)} disabled={previewBusy || !refinement.trim()} className="btn-primary px-4 py-2 text-sm">
                  {previewBusy ? <Loader2 className="w-4 h-4 animate-spin" /> : <ImageIcon className="w-4 h-4" />}
                  {t('advise.preview.refine')}
                </button>
              </div>
            )}
          </section>

          {/* Plan by phases: one model per phase according to complexity */}
          {data && <PhasePlan models={data.models} task={advice!.task} profile={profile} domains={effectiveDomains} currency={currency} rate={rates[currency] ?? 1} locale={locale} t={t} />}

          {/* Roadmap from intents */}
          {(() => {
            const plan = buildPlan(advice!.task, profile, effectiveDomains);
            if (!plan.length) return null;
            return (
              <section className="panel p-5">
                <SectionTitle>{t('advise.roadmap.title')}</SectionTitle>
                <ol className="space-y-2">
                  {plan.map((step, i) => (
                    <li key={step.intent} className="flex flex-col sm:flex-row sm:items-center gap-1.5 sm:gap-3 py-1.5" style={{ borderBottom: i < plan.length - 1 ? '1px solid var(--border)' : undefined }}>
                      <span className="chip chip-accent shrink-0">{t('advise.roadmap.step', { n: i + 1 })}</span>
                      <span className="text-sm font-medium flex-1">{step.step}</span>
                      <span className="text-xs" style={{ color: 'var(--text-muted)' }}>{step.platforms.map(p => p.name).join(' · ') || '—'}</span>
                    </li>
                  ))}
                </ol>
              </section>
            );
          })()}

          {/* Total project cost */}
          {(() => {
            const recos = recommendPlatformsForTask(advice!.task, profile, effectiveDomains);
            const platformCosts = recos.map(r => ({ platform: r.platform, monthly: platformMonthlyLabel(r.platform) }));
            return (
              <section className="panel p-5">
                <SectionTitle>{t('advise.total.title')}</SectionTitle>
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4 text-sm">
                  <div className="card p-4 space-y-1">
                    <div className="field-label">{t('advise.total.tokens')}</div>
                    <div className="text-lg font-display font-bold">{fmt(dim.optimal.costUsd)}</div>
                    <div className="text-xs" style={{ color: 'var(--text-faint)' }}>
                      {t('advise.total.setup')} · {t('advise.dimension.naive')} {fmt(dim.naive.costUsd)}
                    </div>
                  </div>
                  <div className="card p-4 space-y-1">
                    <div className="field-label">{t('advise.total.platforms')}</div>
                    <ul className="space-y-1">
                      {platformCosts.map(({ platform, monthly }) => (
                        <li key={platform.id} className="flex items-center justify-between gap-2 text-xs">
                          <span className="font-medium">{platform.name}</span>
                          <span className="font-mono" style={{ color: 'var(--text-muted)' }}>{monthly}</span>
                        </li>
                      ))}
                    </ul>
                    <div className="text-[11px] pt-1" style={{ color: 'var(--text-faint)' }}>{t('advise.total.note')}</div>
                  </div>
                </div>
              </section>
            );
          })()}

          {/* Platforms suggested from the inferred intents */}
          {(() => {
            const recos = recommendPlatformsForTask(advice!.task, profile, effectiveDomains);
            if (!recos.length) return null;
            return (
              <section className="panel p-5">
                <SectionTitle aside={<span className="text-xs" style={{ color: 'var(--text-faint)' }}>{t('domain.detected')} : {effectiveDomains.map(d => t(`domain.name.${d}`)).join(' + ')}</span>}>
                  <span className="inline-flex items-center gap-1.5"><Layers className="w-4 h-4" /> {t('platforms.title')}</span>
                </SectionTitle>
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                  {recos.map(r => <PlatformCard key={r.platform.id} platform={r.platform} compact />)}
                </div>
              </section>
            );
          })()}
        </>
      )}
    </div>
  );
}

function ScenarioCard({ tone, title, tokensIn, tokensOut, cost, hint }: { tone: 'ok' | 'warn'; title: string; tokensIn: number; tokensOut: number; cost: string; hint: string }) {
  const { t } = useApp();
  const color = tone === 'ok' ? 'var(--ok)' : 'var(--warn)';
  return (
    <div className="card p-4 space-y-2" style={{ borderLeft: `3px solid ${color}` }}>
      <div className="text-sm font-semibold" style={{ color }}>{title}</div>
      <div className="flex items-baseline gap-2">
        <span className="text-xl font-display font-bold">{cost}</span>
        <span className="text-[11px]" style={{ color: 'var(--text-faint)' }}>{t('advise.dimension.perTask')}</span>
      </div>
      <div className="text-xs font-mono" style={{ color: 'var(--text-muted)' }}>
        {tokensIn} in + {tokensOut} out
      </div>
      <p className="text-xs leading-snug" style={{ color: 'var(--text-faint)' }}>{hint}</p>
    </div>
  );
}

/** Compute the two cost scenarios for a model from an AdviceState. */
export function dimensioning(a: AdviceState, model: ApiModel) {
  const cost = (tin: number, tout: number) =>
    (tin / 1e6) * model.pricing.inputPerM + (tout / 1e6) * model.pricing.outputPerM;
  const optimalCost = cost(a.taskTokens + a.overheadTokens, a.outputTokens);
  const naiveCost = cost(a.naiveTokensIn, a.naiveTokensOut);
  const ratio = optimalCost > 0 ? naiveCost / optimalCost : 1;
  return {
    optimal: { tokensIn: a.taskTokens + a.overheadTokens, tokensOut: a.outputTokens, costUsd: optimalCost },
    naive: { tokensIn: a.naiveTokensIn, tokensOut: a.naiveTokensOut, costUsd: naiveCost },
    ratio,
  };
}

function parseJsonObject(text: string): any | null {
  if (!text) return null;
  try {
    return JSON.parse(text);
  } catch {
    const start = text.indexOf('{');
    const end = text.lastIndexOf('}');
    if (start >= 0 && end > start) {
      try { return JSON.parse(text.slice(start, end + 1)); } catch { /* ignore */ }
    }
    return null;
  }
}
