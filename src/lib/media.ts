/**
 * Media production pricing & planning models.
 *
 * Two separate cost lines are always kept apart:
 *  - "rédaction"  = LLM tokens to write the prompts / storyboard
 *  - "production" = media units (video seconds, images, speech) actually generated
 * They are never summed without a clear label (see `splitCosts`).
 */

export type UsageKind = 'text' | 'image' | 'video' | 'speech' | 'editing';

export interface UsageProfile {
  id: string;
  label: string;
  kind: UsageKind;
  /** unit billed by the provider: 'second' | 'image' | '1M tokens' | 'minute' */
  unit: string;
  /** price in USD per `unit` */
  unitPriceUsd: number;
  notes: string;
  sourceUrl: string;
  /** ISO date of last verification of the price */
  verifiedAt: string;
}

/**
 * Curated "real unit" prices. ALL numbers are indicative and must be checked
 * on the source console (see `verifiedAt` + `sourceUrl`). No vendor value is
 * presented as an official benchmark.
 */
export const USAGE_PROFILES: UsageProfile[] = [
  // --- Vidéo (prix par seconde générée) ---
  {
    id: 'veo-fast', label: 'Veo Fast (Gemini)', kind: 'video', unit: 'second',
    unitPriceUsd: 0.08, notes: 'Veo 3.1 Fast 720p sans audio : ~0,08 $/s (0,10–0,12 $/s avec audio, 0,12 $/s en 1080p). Vérifié déc. 2026.',
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'kling-eco', label: 'Kling AI (éco)', kind: 'video', unit: 'second',
    unitPriceUsd: 0.084, notes: 'Kling API : 0,6 unité/s ≈ 0,084 $/s (1 unité = 0,14 $ ; ~1,2 unité/s en 1080p avec son). Vérifié déc. 2026.',
    sourceUrl: 'https://app.klingai.com/global/dev/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'runway-std', label: 'Runway (standard)', kind: 'video', unit: 'second',
    unitPriceUsd: 0.12, notes: 'Runway Gen-4.5 : 12 crédits/s, 1 crédit = 0,01 $ (Gen-4 Turbo : 0,05 $/s). Vérifié déc. 2026.',
    sourceUrl: 'https://docs.dev.runwayml.com/guides/pricing', verifiedAt: '2026-12-24',
  },
  // --- Image (prix par image générée) ---
  {
    id: 'gemini-image-lite', label: 'Gemini 3.1 Flash-Lite Image', kind: 'image', unit: 'image',
    unitPriceUsd: 0.004, notes: '~0,004 $/image (centimes), idéal pour images de référence.',
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing', verifiedAt: '2026-12-22',
  },
  {
    id: 'midjourney-basic', label: 'Midjourney (Basic)', kind: 'image', unit: 'image',
    unitPriceUsd: 0.0125, notes: 'Basic 10 $/mois ≈ 800 images (20 % de moins en annuel). Vérifié déc. 2026.',
    sourceUrl: 'https://www.midjourney.com/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'ideogram-basic', label: 'Ideogram (Basic)', kind: 'image', unit: 'image',
    unitPriceUsd: 0.01, notes: 'Crédits hebdomadaires convertis (indicatif).',
    sourceUrl: 'https://ideogram.ai', verifiedAt: '2026-12-22',
  },
  // --- Voix (prix par minute) ---
  {
    id: 'elevenlabs-starter', label: 'ElevenLabs (Starter)', kind: 'speech', unit: 'minute',
    unitPriceUsd: 0.20, notes: 'Starter 6 $/mois ≈ 30 min de crédits → ~0,20 $/min. Vérifié déc. 2026.',
    sourceUrl: 'https://elevenlabs.io/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'groq-whisper', label: 'Groq Whisper Turbo (transcription)', kind: 'speech', unit: 'minute',
    unitPriceUsd: 0.000667, notes: '0,04 $/h d\u2019audio (transcription).',
    sourceUrl: 'https://console.groq.com/docs/speech-to-text', verifiedAt: '2026-12-22',
  },
  // --- Montage (outil local, gratuit) ---
  {
    id: 'ffmpeg', label: 'ffmpeg (montage local)', kind: 'editing', unit: 'minute',
    unitPriceUsd: 0, notes: 'Gratuit — l\u2019assemblage se fait en local.',
    sourceUrl: 'https://ffmpeg.org', verifiedAt: '2026-12-22',
  },
];

/** Extra LLM (text) usage profiles: priced per 1M tokens (see ApiModel for full list). */
export const LLM_REDACTION_PROFILES = [
  { id: 'gemini-3.1-flash', label: 'Gemini 3.1 Flash-Lite (rédaction)', inputPerM: 0.25, outputPerM: 1.5, sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing', verifiedAt: '2026-12-22' },
  { id: 'deepseek-v4.1-flash', label: 'DeepSeek V4.1 Flash (rédaction)', inputPerM: 0.30, outputPerM: 1.20, sourceUrl: 'https://api-docs.deepseek.com/quick_start/pricing', verifiedAt: '2026-12-22' },
];

// ---------------------------------------------------------------------------
// Segment calculator
// ---------------------------------------------------------------------------

export interface MediaPlanInput {
  /** number of deliverables (videos) */
  videos: number;
  /** number of video segments per video */
  segmentsPerVideo: number;
  /** duration of ONE segment in seconds */
  segmentDurationSec: number;
  /** video model price per second (USD) */
  pricePerSecondUsd: number;
  /** retake rate 0..1 (default 0.30) */
  retakePct: number;
  /** safety reserve 0..1 (default 0.10) */
  reservePct: number;
  /** optional reference image price per image */
  imagePriceUsd?: number;
  /** optional images per video (hero image etc.) */
  imagesPerVideo?: number;
  /** budget cap in USD */
  budgetCapUsd: number;
}

export interface MediaPlanCost {
  /** number of generated segments incl. retakes */
  segmentCount: number;
  /** total seconds generated incl. retakes */
  totalSeconds: number;
  /** cost of video generation (USD) */
  videoCostUsd: number;
  /** cost of reference images (USD) */
  imageCostUsd: number;
  /** total media cost incl. reserve (USD) */
  mediaTotalUsd: number;
  /** reserve amount (USD) */
  reserveUsd: number;
  /** how many videos fit under the budget */
  feasibleCount: number;
  /** budget remaining after doing everything (positive) or shortfall (negative) */
  budgetDeltaUsd: number;
  /** shortfall when negative, else 0 */
  shortfallUsd: number;
  /** cost of one video (retakes + reserve included) */
  perVideoUsd: number;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Segments calculator:
 *   segments = nbVideos × segmentsParVidéo × (1 + retakePct)
 *   cost     = segments × prixParSeconde × duréeSegment
 *   + reservePct on the total, + optional reference images.
 */
export function computeMediaCost(i: MediaPlanInput): MediaPlanCost {
  const videos = Math.max(0, i.videos);
  const segsPerVideo = Math.max(0, i.segmentsPerVideo);
  const segDur = Math.max(0, i.segmentDurationSec);
  const retake = clamp(i.retakePct, 0, 0.8);
  const reserve = clamp(i.reservePct, 0, 0.5);

  const segmentCount = videos * segsPerVideo * (1 + retake);
  const totalSeconds = segmentCount * segDur;
  const videoCostUsd = totalSeconds * i.pricePerSecondUsd;
  const imageCostUsd = (i.imagesPerVideo ?? 0) * videos * (i.imagePriceUsd ?? 0);
  const subtotal = videoCostUsd + imageCostUsd;
  const reserveUsd = subtotal * reserve;
  const mediaTotalUsd = subtotal + reserveUsd;

  const perVideoUsd = videos > 0 ? mediaTotalUsd / videos : 0;
  const feasibleCount = perVideoUsd > 0 ? Math.floor(i.budgetCapUsd / perVideoUsd) : 0;
  const budgetDeltaUsd = i.budgetCapUsd - mediaTotalUsd;

  return {
    segmentCount,
    totalSeconds,
    videoCostUsd,
    imageCostUsd,
    mediaTotalUsd,
    reserveUsd,
    feasibleCount,
    budgetDeltaUsd,
    shortfallUsd: Math.max(0, -budgetDeltaUsd),
    perVideoUsd,
  };
}

/**
 * "Hero + variantes" recycling: generate 1 hero video, then reuse/recut it
 * into variants (cheaper than generating each variant from scratch).
 */
export function heroPlusVariantsCost(i: MediaPlanInput, variants: number): MediaPlanCost {
  // 1 hero generated, variants are recut (editing only, 0 $) — plus a few extra images.
  const hero = computeMediaCost({ ...i, videos: 1 });
  const total = hero.mediaTotalUsd * 1; // variants don't add generation cost
  const perVariant = variants > 0 ? total / (1 + variants) : total;
  const feasibleCount = perVariant > 0 ? Math.floor(i.budgetCapUsd / perVariant) : 0;
  return {
    ...hero,
    mediaTotalUsd: total,
    reserveUsd: total * clamp(i.reservePct, 0, 0.5),
    feasibleCount: Math.max(feasibleCount, variants + 1),
    budgetDeltaUsd: i.budgetCapUsd - total,
    shortfallUsd: Math.max(0, total - i.budgetCapUsd),
    perVideoUsd: perVariant,
  };
}

// ---------------------------------------------------------------------------
// Split costs (rédaction vs production) — NEVER merged silently
// ---------------------------------------------------------------------------

export interface SplitCosts {
  /** LLM tokens to write the prompts/storyboard (USD) */
  redactionUsd: number;
  /** media generation units (USD) */
  mediaUsd: number;
  /** total = redaction + media, ALWAYS labelled */
  totalUsd: number;
  /** share of each line in the total (0..1) */
  redactionShare: number;
  mediaShare: number;
}

export function splitCosts(redactionUsd: number, mediaUsd: number): SplitCosts {
  const r = Math.max(0, redactionUsd);
  const m = Math.max(0, mediaUsd);
  const total = r + m;
  return {
    redactionUsd: r,
    mediaUsd: m,
    totalUsd: total,
    redactionShare: total > 0 ? r / total : 0,
    mediaShare: total > 0 ? m / total : 0,
  };
}

export function findUsageProfile(id: string): UsageProfile | undefined {
  return USAGE_PROFILES.find(p => p.id === id);
}
