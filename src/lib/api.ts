export interface ApiModel {
  id: string;
  provider: string;
  family: string;
  name: string;
  pricing: { inputPerM: number; outputPerM: number; cacheReadPerM?: number };
  contextWindow: number;
  modalities: string[];
  quality?: { aaIndex?: number; curated?: boolean };
  speed?: { tokensPerSecond?: number };
  costPerTaskUsd?: number;
  timePerTaskMin?: number;
  notes?: string;
  source: string;
  updatedAt: string;
}

export interface AiData {
  updatedAt: string;
  stale: boolean;
  sources: { openrouter: boolean; artificialAnalysis: boolean; curated: boolean };
  models: ApiModel[];
  special: any[];
  providers: Record<string, { label: string; env: string; keyUrl: string }>;
  history: { t: string; avgInput: number; avgOutput: number; minInput: number; maxInput: number; count: number }[];
}

export interface Rates {
  base: string;
  rates: Record<string, number>;
  updatedAt: string;
  source: string;
}

async function post<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  return res.json();
}

export async function fetchData(): Promise<AiData> {
  return (await fetch('/api/ai/data')).json();
}
export async function refreshData(): Promise<any> {
  return post('/api/ai/refresh');
}
export async function fetchRates(): Promise<Rates> {
  return (await fetch('/api/rates')).json();
}
export async function fetchSettings(): Promise<any> {
  return (await fetch('/api/settings')).json();
}
export async function saveSettings(patch: any): Promise<any> {
  const res = await fetch('/api/settings', {
    method: 'PUT',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(patch),
  });
  return res.json();
}

export interface TextResult { text: string; model: string; provider: string }
export interface TranscribeResult { text: string; model: string; provider: string }
export interface ImageResult { imageUrl: string; mimeType: string; model: string; provider: string }

export async function generateText(payload: { prompt: string; systemInstruction?: string; model?: string; provider?: string }): Promise<TextResult> {
  return postChecked('/api/ai/text', payload);
}
export async function transcribeAudio(payload: { data: string; mimeType: string; model?: string; language?: string; smart?: boolean; provider?: string }): Promise<TranscribeResult> {
  return postChecked('/api/ai/transcribe', payload);
}
export async function generateImage(payload: { prompt: string; image?: { data: string; mimeType: string }; model?: string; provider?: string }): Promise<ImageResult> {
  return postChecked('/api/ai/image', payload);
}

/**
 * Convert any recorded/uploaded audio (typically WebM/Opus or MP3) into 16-bit
 * PCM mono WAV at 16 kHz, which DeepSeek ASR requires (it rejects WebM).
 */
export async function toWavBase64(dataBase64: string, mimeType: string): Promise<{ data: string; mimeType: string }> {
  try {
    const bytes = Uint8Array.from(atob(dataBase64), c => c.charCodeAt(0));
    const ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
    const decoded = await ctx.decodeAudioData(bytes.buffer.slice(0));
    await ctx.close();
    const targetRate = 16000;
    const length = Math.ceil(decoded.duration * targetRate);
    const offline = new OfflineAudioContext(1, Math.max(1, length), targetRate);
    const src = offline.createBufferSource();
    src.buffer = decoded;
    src.connect(offline.destination);
    src.start();
    const rendered = await offline.startRendering();
    const samples = rendered.getChannelData(0);
    const wav = new ArrayBuffer(44 + samples.length * 2);
    const view = new DataView(wav);
    const writeStr = (o: number, s: string) => { for (let i = 0; i < s.length; i++) view.setUint8(o + i, s.charCodeAt(i)); };
    writeStr(0, 'RIFF'); view.setUint32(4, 36 + samples.length * 2, true); writeStr(8, 'WAVE');
    writeStr(12, 'fmt '); view.setUint32(16, 16, true); view.setUint16(20, 1, true); view.setUint16(22, 1, true);
    view.setUint32(24, targetRate, true); view.setUint32(28, targetRate * 2, true); view.setUint16(32, 2, true); view.setUint16(34, 16, true);
    writeStr(36, 'data'); view.setUint32(40, samples.length * 2, true);
    for (let i = 0; i < samples.length; i++) {
      const s = Math.max(-1, Math.min(1, samples[i]));
      view.setInt16(44 + i * 2, s < 0 ? s * 0x8000 : s * 0x7fff, true);
    }
    const out = new Uint8Array(wav);
    let binary = '';
    for (let i = 0; i < out.length; i++) binary += String.fromCharCode(out[i]);
    return { data: btoa(binary), mimeType: 'audio/wav' };
  } catch {
    return { data: dataBase64, mimeType };
  }
}

/** POST that throws on HTTP error so callers never consume a failed body. */
async function postChecked<T>(url: string, body?: unknown): Promise<T> {
  const res = await fetch(url, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: body === undefined ? undefined : JSON.stringify(body),
  });
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error((data as any)?.message || (data as any)?.error || `HTTP ${res.status}`);
  return data as T;
}
export async function testProvider(id: string, model?: string): Promise<any> {
  return post(`/api/providers/${id}/test`, { model });
}

/** Currency display: converts a USD amount into the selected currency. */
export function formatMoney(usd: number, rate: number, currency: string, locale: string): string {
  try {
    return new Intl.NumberFormat(locale, { style: 'currency', currency, maximumFractionDigits: usd * rate < 0.01 ? 4 : 2 }).format(usd * rate);
  } catch {
    return `${(usd * rate).toFixed(4)} ${currency}`;
  }
}
