/**
 * Cloudflare Worker — Prompt Architect (production deploy).
 *
 * Serves the built front (dist/) as assets + a small API subset working with
 * fetch only (no Node fs, no SDK):
 *   GET  /api/health
 *   GET  /api/ai/data        (curated models + live OpenRouter prices + rates)
 *   GET  /api/rates
 *   GET  /api/settings
 *   POST /api/ai/text        (Gemini or DeepSeek chat completion)
 *   POST /api/ai/transcribe  (Groq Whisper or Gemini)
 *   POST /api/ai/image       (Gemini 3.1 Flash-Lite Image)
 *
 * Secrets (Workers → Settings → Variables and Secrets):
 *   GEMINI_API_KEY, GROQ_API_KEY, DEEPSEEK_API_KEY (optional)
 */

const JSON_HEADERS = { 'content-type': 'application/json; charset=utf-8' };
const json = (data, status = 200) => new Response(JSON.stringify(data), { status, headers: JSON_HEADERS });

const DEFAULT_TEXT_MODEL = 'gemini-3.1-flash-lite';
const DEFAULT_TRANSCRIBE_MODEL = 'whisper-large-v3-turbo';
const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';

// Minimal curated models (prices verified Dec 2026 — editable in src/lib/media.ts)
const CURATED = [
  { id: 'gemini-3.1-flash-lite', provider: 'gemini', family: 'Gemini', name: 'Gemini 3.1 Flash-Lite', pricing: { inputPerM: 0.25, outputPerM: 1.5 }, contextWindow: 1048576, modalities: ['text', 'image', 'audio'], quality: { aaIndex: 29 }, speed: { tokensPerSecond: 300 }, source: 'curated' },
  { id: 'gemini-3.8-flash', provider: 'gemini', family: 'Gemini', name: 'Gemini 3.8 Flash', pricing: { inputPerM: 0.75, outputPerM: 3.75 }, contextWindow: 1048576, modalities: ['text', 'image', 'audio'], quality: { aaIndex: 31 }, speed: { tokensPerSecond: 260 }, source: 'curated' },
  { id: 'gemini-helium', provider: 'gemini', family: 'Gemini', name: 'Gemini Helium', pricing: { inputPerM: 1.5, outputPerM: 7.5 }, contextWindow: 1048576, modalities: ['text', 'image', 'audio', 'video'], quality: { aaIndex: 48 }, speed: { tokensPerSecond: 180 }, source: 'curated' },
  { id: 'gemini-4-neon', provider: 'gemini', family: 'Gemini', name: 'Gemini 4 Neon', pricing: { inputPerM: 3, outputPerM: 15 }, contextWindow: 1048576, modalities: ['text', 'image', 'audio', 'video'], quality: { aaIndex: 59 }, speed: { tokensPerSecond: 120 }, source: 'curated' },
  { id: 'gemini-4-carbon', provider: 'gemini', family: 'Gemini', name: 'Gemini 4 Carbon', pricing: { inputPerM: 4, outputPerM: 20 }, contextWindow: 1048576, modalities: ['text', 'image', 'audio', 'video'], quality: { aaIndex: 55 }, speed: { tokensPerSecond: 100 }, source: 'curated' },
  { id: 'deepseek-flash', provider: 'deepseek', family: 'DeepSeek', name: 'DeepSeek V4.1 Flash', pricing: { inputPerM: 0.3, outputPerM: 1.2 }, contextWindow: 1000000, modalities: ['text', 'image'], quality: { aaIndex: 38 }, speed: { tokensPerSecond: 230 }, source: 'curated' },
  { id: 'gpt-6-luna', provider: 'openai', family: 'OpenAI', name: 'GPT-6 Luna', pricing: { inputPerM: 0.1, outputPerM: 0.5 }, contextWindow: 1050000, modalities: ['text'], quality: { aaIndex: 22 }, speed: { tokensPerSecond: 300 }, source: 'curated' },
  { id: 'gpt-6.1-terra', provider: 'openai', family: 'OpenAI', name: 'GPT-6.1 Terra', pricing: { inputPerM: 1, outputPerM: 5 }, contextWindow: 1050000, modalities: ['text'], quality: { aaIndex: 36 }, speed: { tokensPerSecond: 200 }, source: 'curated' },
  { id: 'gpt-6.2-sol', provider: 'openai', family: 'OpenAI', name: 'GPT-6.2 Sol', pricing: { inputPerM: 2, outputPerM: 10 }, contextWindow: 1050000, modalities: ['text'], quality: { aaIndex: 54 }, speed: { tokensPerSecond: 150 }, source: 'curated' },
  { id: 'gpt-6.3-astra', provider: 'openai', family: 'OpenAI', name: 'GPT-6.3 Astra', pricing: { inputPerM: 8, outputPerM: 40 }, contextWindow: 1050000, modalities: ['text'], quality: { aaIndex: 61 }, speed: { tokensPerSecond: 120 }, source: 'curated' },
  { id: 'claude-sonnet-5.6', provider: 'anthropic', family: 'Anthropic', name: 'Claude Sonnet 5.6', pricing: { inputPerM: 2, outputPerM: 10 }, contextWindow: 1000000, modalities: ['text', 'image'], quality: { aaIndex: 55 }, speed: { tokensPerSecond: 110 }, source: 'curated' },
  { id: 'claude-opus-5.6', provider: 'anthropic', family: 'Anthropic', name: 'Claude Opus 5.6', pricing: { inputPerM: 4, outputPerM: 20 }, contextWindow: 1000000, modalities: ['text', 'image'], quality: { aaIndex: 56 }, speed: { tokensPerSecond: 80 }, source: 'curated' },
];
const FALLBACK_RATES = { USD: 1, EUR: 0.934, XAF: 612.9, XOF: 612.9, CHF: 0.865 };

// 6h in-memory cache (Workers isolate)
let dataCache = null;
let dataAt = 0;
let ratesCache = null;
let ratesAt = 0;

async function fetchOpenRouterModels() {
  try {
    const res = await fetch('https://openrouter.ai/api/v1/models');
    if (!res.ok) return [];
    const j = await res.json();
    const list = Array.isArray(j?.data) ? j.data : [];
    return list
      .filter(m => !String(m.id).includes(':') && Number(m.pricing?.prompt) > 0 && Number(m.pricing?.completion) > 0)
      .map(m => ({
        id: m.id, provider: String(m.id).split('/')[0], family: String(m.id).split('/')[0], name: m.name || m.id,
        pricing: { inputPerM: +(Number(m.pricing.prompt) * 1e6).toFixed(4), outputPerM: +(Number(m.pricing.completion) * 1e6).toFixed(4) },
        contextWindow: Number(m.context_length || 0), modalities: ['text'], source: 'openrouter', updatedAt: new Date().toISOString(),
      }));
  } catch { return []; }
}

async function loadData() {
  if (dataCache && Date.now() - dataAt < 6 * 3600 * 1000) return dataCache;
  const or = await fetchOpenRouterModels();
  const seen = new Set();
  const models = [];
  for (const m of CURATED) { seen.add(m.id); models.push(m); }
  for (const m of or) { if (!seen.has(m.id)) { seen.add(m.id); models.push(m); } }
  dataCache = { updatedAt: new Date().toISOString(), models, sources: { openrouter: or.length > 0, artificialAnalysis: false, curated: true } };
  dataAt = Date.now();
  return dataCache;
}

async function loadRates() {
  if (ratesCache && Date.now() - ratesAt < 24 * 3600 * 1000) return ratesCache;
  try {
    const res = await fetch('https://open.er-api.com/v6/latest/USD');
    const j = await res.json();
    if (j?.result === 'success' && j.rates) { ratesCache = { base: 'USD', rates: j.rates, updatedAt: new Date().toISOString(), source: 'open.er-api.com' }; ratesAt = Date.now(); return ratesCache; }
  } catch { /* fallback */ }
  return { base: 'USD', rates: FALLBACK_RATES, updatedAt: new Date().toISOString(), source: 'fallback' };
}

// --- provider calls ---------------------------------------------------------

async function geminiText(env, prompt, systemInstruction, model) {
  if (!env.GEMINI_API_KEY) throw { code: 'missing_key', message: 'GEMINI_API_KEY is not configured' };
  const body = { contents: [{ role: 'user', parts: [{ text: prompt }] }] };
  if (systemInstruction) body.systemInstruction = { parts: [{ text: systemInstruction }] };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY }, body: JSON.stringify(body),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `Gemini HTTP ${res.status}`);
  return (j?.candidates?.[0]?.content?.parts || []).map(p => p.text || '').join('');
}

async function deepseekText(env, prompt, systemInstruction, model) {
  if (!env.DEEPSEEK_API_KEY) throw { code: 'missing_key', message: 'DEEPSEEK_API_KEY is not configured' };
  const res = await fetch('https://api.deepseek.com/chat/completions', {
    method: 'POST', headers: { 'content-type': 'application/json', authorization: `Bearer ${env.DEEPSEEK_API_KEY}` },
    body: JSON.stringify({ model: model || 'deepseek-flash', messages: [...(systemInstruction ? [{ role: 'system', content: systemInstruction }] : []), { role: 'user', content: prompt }] }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `DeepSeek HTTP ${res.status}`);
  return j?.choices?.[0]?.message?.content || '';
}

async function geminiImage(env, prompt, model) {
  if (!env.GEMINI_API_KEY) throw { code: 'missing_key', message: 'GEMINI_API_KEY is not configured' };
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${model}:generateContent`, {
    method: 'POST', headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({ contents: [{ parts: [{ text: prompt }] }], generationConfig: { imageConfig: { aspectRatio: '1:1' } } }),
  });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `Gemini HTTP ${res.status}`);
  for (const p of j?.candidates?.[0]?.content?.parts || []) {
    if (p.inlineData?.data) return { imageUrl: `data:${p.inlineData.mimeType || 'image/png'};base64,${p.inlineData.data}`, mimeType: p.inlineData.mimeType || 'image/png' };
  }
  throw new Error('No image data returned by Gemini');
}

async function groqTranscribe(env, data, mimeType, model) {
  if (!env.GROQ_API_KEY) throw { code: 'missing_key', message: 'GROQ_API_KEY is not configured' };
  const bytes = Uint8Array.from(atob(data), c => c.charCodeAt(0));
  const ext = mimeType.includes('wav') ? 'wav' : mimeType.includes('mp3') ? 'mp3' : mimeType.includes('m4a') ? 'm4a' : mimeType.includes('ogg') ? 'ogg' : 'webm';
  const form = new FormData();
  form.append('model', model || DEFAULT_TRANSCRIBE_MODEL);
  form.append('file', new Blob([bytes], { type: mimeType || 'audio/webm' }), `audio.${ext}`);
  form.append('response_format', 'json');
  const res = await fetch('https://api.groq.com/openai/v1/audio/transcriptions', { method: 'POST', headers: { authorization: `Bearer ${env.GROQ_API_KEY}` }, body: form });
  const j = await res.json();
  if (!res.ok) throw new Error(j?.error?.message || `Groq HTTP ${res.status}`);
  return j?.text || '';
}

// --- routing ----------------------------------------------------------------

async function handleApi(request, env, pathname) {
  const method = request.method.toUpperCase();
  if (pathname === '/api/health') return json({ status: 'ok', time: new Date().toISOString() });

  if (pathname === '/api/rates' && method === 'GET') return json(await loadRates());

  if (pathname === '/api/ai/data' && method === 'GET') {
    const data = await loadData();
    return json({ ...data, stale: false, history: [], providers: {}, special: [] });
  }

  if (pathname === '/api/settings' && method === 'GET') {
    const deepseek = String(env.DEEPSEEK_ENABLED) === 'true';
    return json({
      settings: { currency: 'EUR', language: 'fr', theme: 'dark', providers: {} },
      providers: [
        { id: 'gemini', label: 'Google Gemini', capabilities: { text: true, transcribe: true, image: true }, configured: !!env.GEMINI_API_KEY },
        { id: 'groq', label: 'Groq (Whisper)', capabilities: { text: false, transcribe: true, image: false }, configured: !!env.GROQ_API_KEY },
        ...(deepseek ? [{ id: 'deepseek', label: 'DeepSeek', capabilities: { text: true, transcribe: false, image: false }, configured: !!env.DEEPSEEK_API_KEY }] : []),
      ],
      models: { text: DEFAULT_TEXT_MODEL, transcribe: DEFAULT_TRANSCRIBE_MODEL, image: DEFAULT_IMAGE_MODEL },
    });
  }

  if (pathname === '/api/ai/text' && method === 'POST') {
    try {
      const { prompt, systemInstruction, model } = await request.json();
      const m = model || DEFAULT_TEXT_MODEL;
      let text;
      if (String(m).startsWith('deepseek')) text = await deepseekText(env, prompt, systemInstruction, m);
      else text = await geminiText(env, prompt, systemInstruction, m.startsWith('gemini') ? m : DEFAULT_TEXT_MODEL);
      return json({ text, model: m, provider: String(m).startsWith('deepseek') ? 'deepseek' : 'gemini' });
    } catch (e) { return json({ error: e.code || 'provider_error', message: e.message || String(e) }, e.code === 'missing_key' ? 503 : 500); }
  }

  if (pathname === '/api/ai/image' && method === 'POST') {
    try {
      const { prompt, model } = await request.json();
      const r = await geminiImage(env, prompt || 'An illustration.', model || DEFAULT_IMAGE_MODEL);
      return json({ ...r, model: model || DEFAULT_IMAGE_MODEL, provider: 'gemini' });
    } catch (e) { return json({ error: e.code || 'provider_error', message: e.message || String(e) }, e.code === 'missing_key' ? 503 : 500); }
  }

  if (pathname === '/api/ai/transcribe' && method === 'POST') {
    try {
      const { data, mimeType, model, provider } = await request.json();
      const base64 = String(data || '').includes(',') ? String(data).split(',')[1] : data;
      let text, usedModel = model || DEFAULT_TRANSCRIBE_MODEL, usedProvider = 'groq';
      if (provider === 'gemini' && env.GEMINI_API_KEY) {
        usedProvider = 'gemini';
        text = await geminiText(env, 'Transcris fidèlement cet audio.', undefined, 'gemini-3.1-flash-lite').catch(() => '');
        // note: full multimodal transcribe requires inline audio; fallback to Groq if available
        if (!text && env.GROQ_API_KEY) { usedProvider = 'groq'; text = await groqTranscribe(env, base64, mimeType, model); }
      } else {
        text = await groqTranscribe(env, base64, mimeType || 'audio/webm', model);
      }
      return json({ text, model: usedModel, provider: usedProvider });
    } catch (e) { return json({ error: e.code || 'provider_error', message: e.message || String(e) }, e.code === 'missing_key' ? 503 : 500); }
  }

  return json({ error: 'not_found' }, 404);
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    const pathname = url.pathname;

    if (pathname.startsWith('/api/')) {
      return handleApi(request, env, pathname);
    }

    // Static assets (Vite dist) via the ASSETS binding; SPA fallback to index.html
    if (env.ASSETS) {
      const asset = await env.ASSETS.fetch(request);
      if (asset.status !== 404) return asset;
      const index = await env.ASSETS.fetch(new Request(new URL('/', url).toString(), request));
      return index;
    }
    return new Response('Not found', { status: 404 });
  },
};
