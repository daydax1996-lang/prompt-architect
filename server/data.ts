import fs from 'fs';
import path from 'path';

/**
 * Serves as the data layer for model pricing, benchmarks and exchange rates.
 *
 * Primary source: OpenRouter /api/v1/models (no key required) merged with a
 * curated base (official Gemini prices + quality scores) and, when AA_API_KEY
 * is set, Artificial Analysis free API (intelligence index).
 *
 * Refresh cadence: every 6h (background) + manual trigger. Rate refresh: daily.
 */

export const DATA_DIR = path.resolve(process.cwd(), 'data');
const CACHE_FILE = path.join(DATA_DIR, 'models-cache.json');
const HISTORY_FILE = path.join(DATA_DIR, 'price-history.json');
const RATES_FILE = path.join(DATA_DIR, 'rates-cache.json');
const CURATED_FILE = path.join(DATA_DIR, 'models.curated.json');

export const REFRESH_MS = 6 * 60 * 60 * 1000;
export const RATES_REFRESH_MS = 24 * 60 * 60 * 1000;

export type Modality = 'text' | 'image' | 'audio' | 'video';

export interface ModelPricing {
  inputPerM: number;
  outputPerM: number;
  cacheReadPerM?: number;
}

export interface ModelInfo {
  id: string;
  provider: string;
  family: string;
  name: string;
  pricing: ModelPricing;
  contextWindow: number;
  modalities: Modality[];
  quality?: { aaIndex?: number; curated?: boolean };
  speed?: { tokensPerSecond?: number };
  costPerTaskUsd?: number;
  timePerTaskMin?: number;
  notes?: string;
  source: 'curated' | 'openrouter' | 'aa' | 'merged';
  updatedAt: string;
}

export interface SpecialModel {
  id: string;
  provider: string;
  name: string;
  kind: 'image' | 'transcribe' | 'tts';
  pricingUnit: 'perM' | 'audioMinute';
  inputPerM?: number;
  pricePerMinuteUsd?: number;
  notes?: string;
}

export interface ProviderInfo {
  label: string;
  env: string;
  keyUrl: string;
}

export interface DataCache {
  updatedAt: string;
  sources: { openrouter: boolean; artificialAnalysis: boolean; curated: boolean };
  models: ModelInfo[];
  special: SpecialModel[];
  providers: Record<string, ProviderInfo>;
}

export interface PriceHistoryPoint {
  t: string;
  avgInput: number;
  avgOutput: number;
  minInput: number;
  maxInput: number;
  count: number;
}

export interface RatesCache {
  base: 'USD';
  rates: Record<string, number>;
  updatedAt: string;
  source: string;
}

function readJson<T>(file: string): T | null {
  try {
    if (!fs.existsSync(file)) return null;
    return JSON.parse(fs.readFileSync(file, 'utf8')) as T;
  } catch (e) {
    console.error(`[data] unable to read ${path.basename(file)}:`, (e as Error).message);
    return null;
  }
}

function writeJson(file: string, value: unknown) {
  try {
    if (!fs.existsSync(DATA_DIR)) fs.mkdirSync(DATA_DIR, { recursive: true });
    fs.writeFileSync(file, JSON.stringify(value, null, 2), 'utf8');
  } catch (e) {
    console.error(`[data] unable to write ${path.basename(file)}:`, (e as Error).message);
  }
}

export function loadCurated(): DataCache {
  const raw = readJson<any>(CURATED_FILE);
  if (!raw) {
    return { updatedAt: new Date().toISOString(), sources: { openrouter: false, artificialAnalysis: false, curated: false }, models: [], special: [], providers: {} };
  }
  const updatedAt = raw.meta?.updatedAt ?? new Date().toISOString();
  const models: ModelInfo[] = (raw.models ?? []).map((m: any) => ({
    id: m.id,
    provider: m.provider,
    family: m.family,
    name: m.name,
    pricing: m.pricing,
    contextWindow: m.contextWindow ?? 0,
    modalities: m.modalities ?? ['text'],
    quality: m.quality,
    speed: m.speed,
    costPerTaskUsd: m.costPerTaskUsd,
    timePerTaskMin: m.timePerTaskMin,
    notes: m.notes,
    source: 'curated' as const,
    updatedAt,
  }));
  return {
    updatedAt,
    sources: { openrouter: false, artificialAnalysis: false, curated: true },
    models,
    special: (raw.special ?? []) as SpecialModel[],
    providers: (raw.curatedProviders ?? {}) as Record<string, ProviderInfo>,
  };
}

/** Fetch OpenRouter model list (no auth) and extract text models with pricing. */
async function fetchOpenRouter(timeoutMs = 20000): Promise<ModelInfo[]> {
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models', { signal: ctrl.signal });
    if (!res.ok) throw new Error(`OpenRouter HTTP ${res.status}`);
    const json: any = await res.json();
    const list: any[] = Array.isArray(json?.data) ? json.data : [];
    const out: ModelInfo[] = [];
    for (const m of list) {
      const id: string = m.id;
      // keep base models (no batch/variant suffixes)
      if (id.includes(':')) continue;
      const prompt = Number(m.pricing?.prompt ?? NaN);
      const completion = Number(m.pricing?.completion ?? NaN);
      if (!isFinite(prompt) || !isFinite(completion)) continue;
      const inPerM = +(prompt * 1e6).toFixed(4);
      const outPerM = +(completion * 1e6).toFixed(4);
      // skip free/zero-priced placeholder variants
      if (inPerM <= 0 || outPerM <= 0) continue;
      const [providerPart, ...rest] = id.split('/');
      const namePart = rest.join('/');
      const mods: Modality[] = [];
      const inputMods: string[] = m.architecture?.input_modalities ?? [];
      if (inputMods.includes('text')) mods.push('text');
      if (inputMods.includes('image')) mods.push('image');
      if (inputMods.includes('audio')) mods.push('audio');
      if (inputMods.includes('video')) mods.push('video');
      if (!mods.length) mods.push('text');
      const cacheRead = Number(m.pricing?.input_cache_read ?? NaN);
      out.push({
        id,
        provider: providerPart,
        family: providerPart,
        name: m.name ?? namePart,
        pricing: {
          inputPerM: inPerM,
          outputPerM: outPerM,
          ...(isFinite(cacheRead) && cacheRead > 0 ? { cacheReadPerM: +(cacheRead * 1e6).toFixed(4) } : {}),
        },
        contextWindow: Number(m.context_length ?? 0),
        modalities: mods,
        source: 'openrouter',
        updatedAt: new Date().toISOString(),
      });
    }
    return out;
  } finally {
    clearTimeout(timer);
  }
}

/** Fetch Artificial Analysis free tier (needs AA_API_KEY). Returns slug -> intelligence index. */
async function fetchAA(timeoutMs = 15000): Promise<Map<string, { aaIndex?: number; coding?: number; agentic?: number }> | null> {
  const key = process.env.AA_API_KEY;
  if (!key) return null;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), timeoutMs);
  try {
    const res = await fetch('https://artificialanalysis.ai/api/v2/language/models/free', {
      signal: ctrl.signal,
      headers: { 'x-api-key': key },
    });
    if (!res.ok) throw new Error(`AA HTTP ${res.status}`);
    const json: any = await res.json();
    const list: any[] = Array.isArray(json?.data) ? json.data : [];
    const map = new Map<string, { aaIndex?: number; coding?: number; agentic?: number }>();
    for (const m of list) {
      const keyStr = String(m.slug ?? m.id ?? '');
      if (!keyStr) continue;
      map.set(keyStr.toLowerCase(), {
        aaIndex: m.evaluations?.artificial_analysis_intelligence_index ?? undefined,
        coding: m.evaluations?.artificial_analysis_coding_index ?? undefined,
        agentic: m.evaluations?.artificial_analysis_agentic_index ?? undefined,
      });
    }
    return map;
  } finally {
    clearTimeout(timer);
  }
}

/** Try to attach an AA score to a model id (rough matching by slug/name). */
function matchAAScore(id: string, name: string, aa: Map<string, { aaIndex?: number }>): number | undefined {
  const slug = id.split('/')[1]?.toLowerCase() ?? id.toLowerCase();
  const candidates = [slug, name.toLowerCase().replace(/[^a-z0-9]+/g, '-')];
  for (const c of candidates) {
    if (aa.has(c)) return aa.get(c)?.aaIndex;
    // fuzzy contains
    for (const [k, v] of aa) {
      if (c.includes(k) || k.includes(c)) return v.aaIndex;
    }
  }
  return undefined;
}

/** Append a price snapshot to the history (one point per refresh). */
function appendHistory(models: ModelInfo[]) {
  const paid = models.filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0);
  if (!paid.length) return;
  const inputs = paid.map(m => m.pricing.inputPerM).sort((a, b) => a - b);
  const outputs = paid.map(m => m.pricing.outputPerM).sort((a, b) => a - b);
  const avg = (arr: number[]) => +(arr.reduce((s, x) => s + x, 0) / arr.length).toFixed(4);
  const point: PriceHistoryPoint = {
    t: new Date().toISOString(),
    avgInput: avg(inputs),
    avgOutput: avg(outputs),
    minInput: inputs[0],
    maxInput: inputs[inputs.length - 1],
    count: paid.length,
  };
  const hist = readJson<PriceHistoryPoint[]>(HISTORY_FILE) ?? [];
  hist.push(point);
  // keep last 90 points
  writeJson(HISTORY_FILE, hist.slice(-90));
}

export function getHistory(): PriceHistoryPoint[] {
  return readJson<PriceHistoryPoint[]>(HISTORY_FILE) ?? [];
}

/** List of OpenRouter leaders we always want in the comparator. */
const LEADER_IDS = [
  'google/gemini-4-carbon', 'google/gemini-4-neon', 'google/gemini-helium', 'google/gemini-4-hydrogen',
  'google/gemini-3.8-flash', 'google/gemini-3.6-flash', 'google/gemini-3.5-flash-lite', 'google/gemini-3.1-flash-lite',
  'google/gemini-3-flash-preview',
  'openai/gpt-6.3-astra', 'openai/gpt-6.2-astra', 'openai/gpt-6-astra', 'openai/gpt-6.2-sol', 'openai/gpt-6.1-sol',
  'openai/gpt-6.1-terra', 'openai/gpt-6-luna', 'openai/gpt-6-sol', 'openai/gpt-5.6-sol', 'openai/gpt-5.6-terra', 'openai/gpt-5.6-luna',
  'anthropic/claude-opus-5.6', 'anthropic/claude-sonnet-5.6', 'anthropic/claude-haiku-5.6', 'anthropic/claude-opus-5.5',
  'deepseek/deepseek-v4.1-flash', 'deepseek/deepseek-v4.1-flash-1214', 'deepseek/deepseek-v4.1-flash-1017', 'deepseek/deepseek-v4.1-flash-1214:batch',
  'qwen/qwen3.8-flash', 'qwen/qwen3.8-omni-flash', 'z-ai/glm-5.3-flash', 'z-ai/glm-4.6',
  'moonshotai/kimi-k3.1', 'mistralai/mistral-5-flash', 'x-ai/grok-4.7', 'x-ai/grok-4.6',
];

const FALLBACK_LEADERS: ModelInfo[] = [];

let lastRefreshAttempt = 0;
let refreshingPromise: Promise<DataCache> | null = null;

/**
 * Refresh the model cache. Resilient: on failure the previous cache is kept.
 */
export async function refreshData(force = false): Promise<DataCache> {
  if (refreshingPromise) return refreshingPromise;
  const run = (async () => {
    const curated = loadCurated();
    const previous = readJson<DataCache>(CACHE_FILE);
    let openrouterModels: ModelInfo[] = [];
    let openrouterOk = false;
    let aa: Map<string, { aaIndex?: number }> | null = null;

    try {
      openrouterModels = await fetchOpenRouter();
      openrouterOk = openrouterModels.length > 0;
    } catch (e) {
      console.warn('[data] OpenRouter refresh failed:', (e as Error).message);
    }
    try {
      aa = await fetchAA();
    } catch (e) {
      console.warn('[data] Artificial Analysis refresh failed:', (e as Error).message);
    }

    // Build the list: the curated base (authoritative for the core models) + selected OR leaders.
    const curatedIds = new Set(curated.models.map(m => m.id));
    const leaders: ModelInfo[] = [];
    if (openrouterOk) {
      const orMap = new Map(openrouterModels.map(m => [m.id, m]));
      for (const id of LEADER_IDS) {
        const m = orMap.get(id);
        if (!m) continue;
        const curatedMatch = curated.models.find(c => c.id === id || c.id === id.split('/')[1]);
        if (curatedMatch) continue; // curated wins
        const aaScore = aa ? matchAAScore(m.id, m.name, aa) : undefined;
        leaders.push({
          ...m,
          quality: aaScore !== undefined ? { aaIndex: aaScore } : undefined,
          source: aaScore !== undefined ? 'merged' : 'openrouter',
        });
      }
    }

    const mergedCurated = curated.models.map(m => {
      const aaScore = aa ? matchAAScore(m.id, m.name, aa) : undefined;
      if (aaScore !== undefined) {
        return { ...m, quality: { ...(m.quality ?? {}), aaIndex: aaScore }, source: m.source === 'curated' ? 'merged' as const : m.source };
      }
      return m;
    });

    // Deduplicate by id; curated first, then leaders.
    const seen = new Set<string>();
    const models: ModelInfo[] = [];
    for (const m of [...mergedCurated, ...leaders]) {
      if (seen.has(m.id)) continue;
      seen.add(m.id);
      models.push(m);
    }

    const ok = openrouterOk || aa !== null || curated.models.length > 0;
    if (!ok && previous) {
      // total failure: keep previous cache untouched
      return previous;
    }

    const cache: DataCache = {
      updatedAt: new Date().toISOString(),
      sources: { openrouter: openrouterOk, artificialAnalysis: aa !== null, curated: curated.models.length > 0 },
      models,
      special: curated.special,
      providers: curated.providers,
    };
    writeJson(CACHE_FILE, cache);
    if (openrouterOk || aa !== null) appendHistory(models);
    lastRefreshAttempt = Date.now();
    console.log(`[data] refreshed: ${models.length} models (OR=${openrouterOk}, AA=${aa !== null})`);
    return cache;
  })();
  refreshingPromise = run.finally(() => { refreshingPromise = null; });
  return refreshingPromise;
}

/** Return the cache, refreshing in background when stale (or missing). */
export function getData(): DataCache {
  const cached = readJson<DataCache>(CACHE_FILE);
  const now = Date.now();
  if (!cached) {
    // try to refresh synchronously-ish is impossible; return curated fallback now and kick refresh
    void refreshData();
    if (now - lastRefreshAttempt < 30000) {
      // avoid hammering during a stuck fetch; still return curated
    }
    return loadCurated();
  }
  const age = now - new Date(cached.updatedAt).getTime();
  if (age > REFRESH_MS && now - lastRefreshAttempt > 2 * 60 * 1000) {
    void refreshData();
  }
  return cached;
}

/** Called once at server start: refresh if stale or missing. */
export function ensureDataFresh() {
  const cached = readJson<DataCache>(CACHE_FILE);
  const stale = !cached || (Date.now() - new Date(cached.updatedAt).getTime()) > REFRESH_MS;
  if (stale) {
    void refreshData().catch(e => console.warn('[data] initial refresh failed:', (e as Error).message));
  }
}

export function getDataMeta() {
  const cached = readJson<DataCache>(CACHE_FILE);
  return {
    updatedAt: cached?.updatedAt ?? null,
    stale: !cached || (Date.now() - new Date(cached.updatedAt).getTime()) > REFRESH_MS,
    sources: cached?.sources ?? { openrouter: false, artificialAnalysis: false, curated: false },
  };
}

// ---------------------------------------------------------------------------
// Exchange rates (open.er-api.com, free, no key)
// ---------------------------------------------------------------------------

const FALLBACK_RATES: Record<string, number> = {
  USD: 1, EUR: 0.934, XAF: 612.9, XOF: 612.9, CHF: 0.865, GBP: 0.79, CAD: 1.37, JPY: 149,
};

export async function refreshRates(force = false): Promise<RatesCache> {
  const cached = readJson<RatesCache>(RATES_FILE);
  const fresh = cached && (Date.now() - new Date(cached.updatedAt).getTime()) < RATES_REFRESH_MS;
  if (cached && fresh && !force) return cached;
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 15000);
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD', { signal: ctrl.signal });
    if (!res.ok) throw new Error(`ER-API HTTP ${res.status}`);
    const json: any = await res.json();
    if (json?.result !== 'success' || !json?.rates) throw new Error('ER-API invalid payload');
    const rates: Record<string, number> = {};
    for (const [k, v] of Object.entries(json.rates as Record<string, number>)) rates[k] = v;
    const next: RatesCache = { base: 'USD', rates, updatedAt: new Date().toISOString(), source: 'open.er-api.com' };
    writeJson(RATES_FILE, next);
    console.log('[rates] refreshed');
    return next;
  } catch (e) {
    console.warn('[rates] refresh failed:', (e as Error).message);
    if (cached) return cached;
    const next: RatesCache = { base: 'USD', rates: FALLBACK_RATES, updatedAt: new Date().toISOString(), source: 'fallback' };
    writeJson(RATES_FILE, next);
    return next;
  } finally {
    clearTimeout(timer);
  }
}

export function getRates(): RatesCache {
  const cached = readJson<RatesCache>(RATES_FILE);
  if (!cached) {
    void refreshRates();
    return { base: 'USD', rates: FALLBACK_RATES, updatedAt: new Date().toISOString(), source: 'fallback' };
  }
  if (Date.now() - new Date(cached.updatedAt).getTime() > RATES_REFRESH_MS) {
    void refreshRates();
  }
  return cached;
}

export function ensureRatesFresh() {
  const cached = readJson<RatesCache>(RATES_FILE);
  const stale = !cached || (Date.now() - new Date(cached.updatedAt).getTime()) > RATES_REFRESH_MS;
  if (stale) void refreshRates();
}

/** Background schedulers. */
export function startSchedulers() {
  ensureDataFresh();
  ensureRatesFresh();
  setInterval(() => { void refreshData(); }, REFRESH_MS);
  setInterval(() => { void refreshRates(); }, RATES_REFRESH_MS);
}
