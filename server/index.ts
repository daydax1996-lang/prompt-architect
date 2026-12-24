import express from 'express';
import path from 'path';
import fs from 'fs';
import dotenv from 'dotenv';
import {
  startSchedulers, getData, getDataMeta, getHistory, getRates, refreshData, refreshRates,
} from './data';
import {
  getProviders, getProviderStatus, resolveProvider, providerError,
  DEFAULT_TEXT_MODEL, DEFAULT_TRANSCRIBE_MODEL, DEFAULT_IMAGE_MODEL,
} from './providers';

dotenv.config();

const ROOT = process.cwd();

const app = express();
const PORT = Number(process.env.PORT) || 3100;

app.use(express.json({ limit: '50mb' }));
app.use(express.urlencoded({ extended: true, limit: '50mb' }));

// --- Settings (server-side defaults; UI persists its own copy) -------------
const SETTINGS_FILE = path.join(ROOT, 'data', 'settings.json');
// Groq is the default transcription provider when configured (cheapest).
const TRANSCRIBE_ORDER = ['groq', 'gemini'];

interface Settings {
  currency: string;
  language: string;
  theme: 'dark' | 'light' | 'system';
  providers: Record<string, { model?: string; enabled?: boolean }>;
}

const DEFAULT_SETTINGS: Settings = {
  currency: 'EUR',
  language: 'fr',
  theme: 'dark',
  providers: {
    gemini: { model: DEFAULT_TEXT_MODEL, enabled: true },
    groq: { model: 'whisper-large-v3-turbo', enabled: true },
  },
};

function readSettings(): Settings {
  try {
    if (fs.existsSync(SETTINGS_FILE)) {
      return { ...DEFAULT_SETTINGS, ...JSON.parse(fs.readFileSync(SETTINGS_FILE, 'utf8')) };
    }
  } catch { /* ignore corrupt file */ }
  return DEFAULT_SETTINGS;
}

function writeSettings(s: Settings) {
  try {
    fs.mkdirSync(path.dirname(SETTINGS_FILE), { recursive: true });
    fs.writeFileSync(SETTINGS_FILE, JSON.stringify(s, null, 2), 'utf8');
  } catch (e) { console.error('[settings] write failed:', (e as Error).message); }
}

// ---------------------------------------------------------------------------
// Health
// ---------------------------------------------------------------------------
app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', time: new Date().toISOString() });
});

// ---------------------------------------------------------------------------
// Data endpoints
// ---------------------------------------------------------------------------
app.get('/api/ai/data', (_req, res) => {
  const data = getData();
  res.json({ ...data, ...getDataMeta(), history: getHistory() });
});

app.post('/api/ai/refresh', async (_req, res) => {
  try {
    const cache = await refreshData(true);
    res.json({ updatedAt: cache.updatedAt, models: cache.models.length, sources: cache.sources });
  } catch (e: any) {
    res.status(500).json({ error: 'refresh_failed', message: e?.message || String(e) });
  }
});

app.get('/api/rates', (_req, res) => {
  res.json(getRates());
});

app.post('/api/rates/refresh', async (_req, res) => {
  try {
    res.json(await refreshRates(true));
  } catch (e: any) {
    res.status(500).json({ error: 'rates_refresh_failed', message: e?.message || String(e) });
  }
});

// ---------------------------------------------------------------------------
// Settings
// ---------------------------------------------------------------------------
app.get('/api/settings', (_req, res) => {
  res.json({
    settings: readSettings(),
    providers: getProviderStatus(),
    models: {
      text: DEFAULT_TEXT_MODEL,
      transcribe: DEFAULT_TRANSCRIBE_MODEL,
      image: DEFAULT_IMAGE_MODEL,
    },
  });
});

app.put('/api/settings', (req, res) => {
  const current = readSettings();
  const body = req.body || {};
  const next: Settings = {
    ...current,
    ...(typeof body.currency === 'string' ? { currency: body.currency } : {}),
    ...(typeof body.language === 'string' ? { language: body.language } : {}),
    ...(body.theme === 'dark' || body.theme === 'light' || body.theme === 'system' ? { theme: body.theme } : {}),
    ...(body.providers && typeof body.providers === 'object' ? { providers: { ...current.providers, ...body.providers } } : {}),
  };
  writeSettings(next);
  res.json({ settings: next });
});

// ---------------------------------------------------------------------------
// Provider test
// ---------------------------------------------------------------------------
app.post('/api/providers/:id/test', async (req, res) => {
  const provider = getProviders().find(p => p.id === req.params.id);
  if (!provider) return res.status(404).json({ error: 'unknown_provider' });
  if (!provider.isConfigured()) {
    return res.json({ ok: false, configured: false, message: 'missing_key' });
  }
  try {
    // Transcription-only providers (Groq) are tested with a tiny silent WAV.
    if (provider.capabilities.transcribe && !provider.capabilities.text && provider.transcribe) {
      const rate = 16000, n = 8000; // 0.5 s of silence
      const wav = Buffer.alloc(44 + n * 2);
      wav.write('RIFF', 0); wav.writeUInt32LE(36 + n * 2, 4); wav.write('WAVE', 8); wav.write('fmt ', 12);
      wav.writeUInt32LE(16, 16); wav.writeUInt16LE(1, 20); wav.writeUInt16LE(1, 22); wav.writeUInt32LE(rate, 24);
      wav.writeUInt32LE(rate * 2, 28); wav.writeUInt16LE(2, 32); wav.writeUInt16LE(16, 34); wav.write('data', 36); wav.writeUInt32LE(n * 2, 40);
      const result = await provider.transcribe({ data: wav.toString('base64'), mimeType: 'audio/wav', model: req.body?.model });
      return res.json({ ok: true, configured: true, text: (result.text || '(silence)').slice(0, 40) });
    }
    const result = await provider.generateText({ prompt: 'Réponds simplement : OK', model: req.body?.model });
    res.json({ ok: true, configured: true, text: result.text.slice(0, 40) });
  } catch (e: any) {
    res.json({ ok: false, configured: true, message: e?.message || 'error' });
  }
});

// ---------------------------------------------------------------------------
// AI endpoints (text, transcribe, image)
// ---------------------------------------------------------------------------
function mapProviderError(e: any): { status: number; body: { error: string; message: string } } {
  const code = e?.code as string | undefined;
  const message = e?.message || String(e);
  if (code === 'missing_key') return { status: 503, body: { error: 'missing_key', message } };
  if (code === 'unsupported') return { status: 400, body: { error: 'unsupported', message } };
  return { status: 500, body: { error: code || 'provider_error', message } };
}

app.post('/api/ai/text', async (req, res) => {
  try {
    const { prompt, systemInstruction, model, provider: preferred } = req.body || {};
    if (!prompt || typeof prompt !== 'string') return res.status(400).json({ error: 'invalid_prompt' });
    const provider = resolveProvider('text', preferred);
    const result = await provider.generateText({ prompt, systemInstruction, model });
    res.json(result);
  } catch (e: any) {
    const mapped = mapProviderError(e);
    res.status(mapped.status).json(mapped.body);
  }
});

app.post('/api/ai/transcribe', async (req, res) => {
  try {
    const { data, mimeType, model, language, smart, provider: preferred } = req.body || {};
    if (!data || typeof data !== 'string') return res.status(400).json({ error: 'invalid_audio' });
    const provider = resolveProvider('transcribe', preferred);
    if (!provider.transcribe) throw providerError('unsupported', 'Provider does not support transcription');
    // convert wav/mp3 to plain base64 if a data URL was sent
    const base64 = data.includes(',') ? data.split(',')[1] : data;
    const result = await provider.transcribe({ data: base64, mimeType: mimeType || 'audio/webm', model, language, smart });
    res.json(result);
  } catch (e: any) {
    const mapped = mapProviderError(e);
    res.status(mapped.status).json(mapped.body);
  }
});

app.post('/api/ai/image', async (req, res) => {
  try {
    const { prompt, image, model, provider: preferred } = req.body || {};
    const provider = resolveProvider('image', preferred);
    if (!provider.generateImage) throw providerError('unsupported', 'Provider does not support image generation');
    const result = await provider.generateImage({ prompt: prompt || '', image, model });
    res.json(result);
  } catch (e: any) {
    const mapped = mapProviderError(e);
    res.status(mapped.status).json(mapped.body);
  }
});

// ---------------------------------------------------------------------------
// SPA / Vite
// ---------------------------------------------------------------------------
const isProd = process.env.NODE_ENV === 'production';

async function startServer() {
  startSchedulers();
  if (!isProd) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({ root: ROOT, server: { middlewareMode: true }, appType: 'spa' });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(path.join(ROOT, 'dist')));
    app.get('*', (_req, res) => res.sendFile(path.join(ROOT, 'dist', 'index.html')));
  }
  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running at http://0.0.0.0:${PORT}`);
    for (const p of getProviderStatus()) {
      console.log(`  provider ${p.id}: ${p.configured ? 'configured' : 'missing key'}`);
    }
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
