import { GoogleGenAI, Modality } from '@google/genai';

/**
 * Provider abstraction. Each provider implements the same contract so the
 * router can pick the right one per task and fall back when a key is missing.
 */

export interface TextRequest {
  prompt: string;
  systemInstruction?: string;
  model?: string;
}

export interface TextResult {
  text: string;
  model: string;
  provider: string;
}

export interface TranscribeRequest {
  /** base64 audio data (no data: prefix) */
  data: string;
  mimeType: string;
  model?: string;
  language?: string;
  smart?: boolean;
}

export interface TranscribeResult {
  text: string;
  model: string;
  provider: string;
}

export interface ImageRequest {
  prompt: string;
  /** optional image to edit (base64) */
  image?: { data: string; mimeType: string };
  model?: string;
}

export interface ImageResult {
  imageUrl: string;
  mimeType: string;
  model: string;
  provider: string;
}

export interface AIProvider {
  id: string;
  label: string;
  capabilities: { text: boolean; transcribe: boolean; image: boolean };
  isConfigured(): boolean;
  generateText(req: TextRequest): Promise<TextResult>;
  transcribe?(req: TranscribeRequest): Promise<TranscribeResult>;
  generateImage?(req: ImageRequest): Promise<ImageResult>;
}

export const DEFAULT_TEXT_MODEL = 'gemini-3.1-flash-lite';
export const DEFAULT_TRANSCRIBE_MODEL = 'gemini-transcribe-1';
export const DEFAULT_IMAGE_MODEL = 'gemini-3.1-flash-lite-image';

function withRetry<T>(fn: () => Promise<T>, retries = 3, delayMs = 1200): Promise<T> {
  return (async () => {
    let lastError: unknown;
    for (let attempt = 0; attempt < retries; attempt++) {
      try {
        return await fn();
      } catch (err: any) {
        lastError = err;
        const msg = err?.message || String(err);
        const transient = msg.includes('503') || msg.includes('UNAVAILABLE') || msg.includes('429') || err?.status === 503;
        if (attempt < retries - 1 && transient) {
          await new Promise(r => setTimeout(r, delayMs * Math.pow(1.8, attempt)));
          continue;
        }
        throw err;
      }
    }
    throw lastError;
  })();
}

export function providerError(code: string, message: string): Error & { code?: string } {
  const err = new Error(message) as Error & { code?: string };
  err.code = code;
  return err;
}

// ---------------------------------------------------------------------------
// Gemini (Google)
// ---------------------------------------------------------------------------

function makeGemini(): AIProvider {
  const apiKey = process.env.GEMINI_API_KEY;
  const ai = apiKey
    ? new GoogleGenAI({ apiKey, httpOptions: { headers: { 'User-Agent': 'prompt-architect' } } })
    : null;

  const requireClient = () => {
    if (!ai) throw providerError('missing_key', 'GEMINI_API_KEY is not configured');
    return ai;
  };

  return {
    id: 'gemini',
    label: 'Google Gemini',
    capabilities: { text: true, transcribe: true, image: true },
    isConfigured: () => !!apiKey,
    async generateText(req) {
      const client = requireClient();
      const model = req.model || DEFAULT_TEXT_MODEL;
      const response = await withRetry(() => client.models.generateContent({
        model,
        contents: req.prompt,
        config: req.systemInstruction ? { systemInstruction: req.systemInstruction } : undefined,
      }));
      return { text: response.text || '', model, provider: 'gemini' };
    },
    async transcribe(req) {
      const client = requireClient();
      const model = req.model || DEFAULT_TRANSCRIBE_MODEL;
      const mime = req.mimeType || 'audio/webm';

      // Specialized transcribe model goes through the Interactions API.
      if (model.startsWith('gemini-transcribe')) {
        const response: any = await withRetry(() => (client as any).interactions.create({
          model,
          input: [{ type: 'audio', mime_type: mime, data: req.data }],
          generation_config: {
            transcription_config: { mode: req.smart === false ? 'verbatim' : 'smart' },
          },
        }));
        const text = response?.output_text ?? response?.text ?? extractInteractionText(response);
        return { text: text || '', model, provider: 'gemini' };
      }

      // Generic multimodal model: audio understanding via generateContent.
      const response = await withRetry(() => client.models.generateContent({
        model,
        contents: [{
          role: 'user',
          parts: [
            { inlineData: { data: req.data, mimeType: mime } },
            { text: 'Transcris fidèlement cet audio en texte. Réponds uniquement par la transcription.' },
          ],
        }],
      }));
      return { text: response.text || '', model, provider: 'gemini' };
    },
    async generateImage(req) {
      const client = requireClient();
      const model = req.model || DEFAULT_IMAGE_MODEL;
      const parts: any[] = [];
      if (req.image?.data) parts.push({ inlineData: { data: req.image.data, mimeType: req.image.mimeType || 'image/png' } });
      parts.push({ text: req.prompt || 'An illustration.' });
      const response = await withRetry(() => client.models.generateContent({
        model,
        contents: { parts },
        config: { imageConfig: { aspectRatio: '1:1' } } as any,
      }));
      for (const part of response.candidates?.[0]?.content?.parts || []) {
        if ((part as any).inlineData?.data) {
          const mime = (part as any).inlineData.mimeType || 'image/png';
          return { imageUrl: `data:${mime};base64,${(part as any).inlineData.data}`, mimeType: mime, model, provider: 'gemini' };
        }
      }
      throw providerError('no_image', 'No image data returned by Gemini');
    },
  };
}

function extractInteractionText(response: any): string {
  try {
    const steps = response?.steps ?? [];
    const chunks: string[] = [];
    for (const step of steps) {
      for (const content of step?.content ?? []) {
        if (typeof content?.text === 'string') chunks.push(content.text);
      }
    }
    return chunks.join('');
  } catch {
    return '';
  }
}

// ---------------------------------------------------------------------------
// Groq (LPU — Whisper transcription, très rapide et très bon marché)
// ---------------------------------------------------------------------------

function makeGroq(): AIProvider {
  const apiKey = process.env.GROQ_API_KEY;
  return {
    id: 'groq',
    label: 'Groq (Whisper)',
    capabilities: { text: false, transcribe: true, image: false },
    isConfigured: () => !!apiKey,
    async generateText() { throw providerError('unsupported', 'Groq text generation is not wired'); },
    async transcribe(req) {
      if (!apiKey) throw providerError('missing_key', 'GROQ_API_KEY is not configured');
      const model = req.model || 'whisper-large-v3-turbo';
      const bytes = Buffer.from(req.data, 'base64');
      const mime = req.mimeType || 'audio/webm';
      const ext = mime.includes('wav') ? 'wav' : mime.includes('mp3') ? 'mp3' : mime.includes('m4a') ? 'm4a'
        : mime.includes('ogg') ? 'ogg' : mime.includes('flac') ? 'flac' : mime.includes('mp4') ? 'mp4' : 'webm';
      const form = new FormData();
      form.append('model', model);
      form.append('file', new Blob([bytes], { type: mime }), `audio.${ext}`);
      if (req.language) form.append('language', req.language);
      form.append('response_format', 'json');
      const res = await withRetry(() => fetch('https://api.groq.com/openai/v1/audio/transcriptions', {
        method: 'POST',
        headers: { Authorization: `Bearer ${apiKey}` },
        body: form,
      }));
      if (!res.ok) throw providerError('upstream', `Groq HTTP ${res.status}`);
      const json: any = await res.json();
      return { text: json?.text || '', model, provider: 'groq' };
    },
  };
}

// ---------------------------------------------------------------------------
// DeepSeek (OpenAI-compatible) — texte uniquement
// ---------------------------------------------------------------------------

function makeDeepSeek(): AIProvider {
  const apiKey = process.env.DEEPSEEK_API_KEY;
  return {
    id: 'deepseek',
    label: 'DeepSeek',
    capabilities: { text: true, transcribe: false, image: false },
    isConfigured: () => !!apiKey,
    async generateText(req) {
      if (!apiKey) throw providerError('missing_key', 'DEEPSEEK_API_KEY is not configured');
      const model = req.model || 'deepseek-flash';
      const res = await withRetry(() => fetch('https://api.deepseek.com/chat/completions', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${apiKey}` },
        body: JSON.stringify({
          model,
          messages: [
            ...(req.systemInstruction ? [{ role: 'system', content: req.systemInstruction }] : []),
            { role: 'user', content: req.prompt },
          ],
        }),
      }));
      if (!res.ok) throw providerError('upstream', `DeepSeek HTTP ${res.status}`);
      const json: any = await res.json();
      return { text: json?.choices?.[0]?.message?.content || '', model, provider: 'deepseek' };
    },
  };
}

// ---------------------------------------------------------------------------
// Registry
// ---------------------------------------------------------------------------

/** DeepSeek is OPTIONAL: Gemini + Groq cover the whole app. Kept behind a flag. */
export function isDeepSeekEnabled(): boolean {
  return process.env.DEEPSEEK_ENABLED === 'true';
}

export function getProviders(): AIProvider[] {
  return isDeepSeekEnabled() ? [makeGemini(), makeGroq(), makeDeepSeek()] : [makeGemini(), makeGroq()];
}

export function getProvider(id: string): AIProvider | undefined {
  return getProviders().find(p => p.id === id);
}

export function getProviderStatus() {
  return getProviders().map(p => ({
    id: p.id,
    label: p.label,
    capabilities: p.capabilities,
    configured: p.isConfigured(),
  }));
}

export function resolveProvider(task: 'text' | 'transcribe' | 'image', preferred?: string): AIProvider {
  const providers = getProviders().filter(p => {
    if (task === 'text') return p.capabilities.text;
    if (task === 'transcribe') return p.capabilities.transcribe;
    return p.capabilities.image;
  });
  if (preferred) {
    const match = providers.find(p => p.id === preferred);
    if (match?.isConfigured()) return match;
  }
  // Transcription: prefer the cheapest configured provider (Groq 0.04 $/h, then Gemini).
  if (task === 'transcribe') {
    const order = ['groq', 'gemini'];
    for (const id of order) {
      const p = providers.find(x => x.id === id);
      if (p?.isConfigured()) return p;
    }
  }
  const configured = providers.find(p => p.isConfigured());
  if (configured) return configured;
  // fall back to the first provider so the caller gets a clear "missing_key"
  const first = providers[0];
  if (!first) throw providerError('no_provider', `No provider available for ${task}`);
  return first;
}
