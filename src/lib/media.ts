/**
 * Media production pricing & planning models.
 *
 * Two separate cost lines are always kept apart:
 *  - "rédaction"  = LLM tokens to write the prompts / storyboard
 *  - "production" = media units (video seconds, images, speech) actually generated
 * They are never summed without a clear label (see `splitCosts`).
 *
 * Every price carries its source + a `verifiedAt` date (shown in the UI). The
 * video models expose price VARIANTS (audio on/off, resolution) because the
 * per-second rate depends on them (Veo 3.1 Fast: 0.08 $/s silent 720p vs
 * 0.12 $/s with audio 1080p).
 */

export type UsageKind = 'text' | 'image' | 'video' | 'speech' | 'editing';

/** A pricing variant of a usage profile (resolution / audio). */
export interface UsagePriceVariant {
  id: string;
  label: string;
  /** price per unit (second, image, minute) in USD */
  priceUsd: number;
}

export interface UsageProfile {
  id: string;
  label: string;
  kind: UsageKind;
  /** unit billed by the provider: 'second' | 'image' | '1M tokens' | 'minute' */
  unit: string;
  /** default price in USD per `unit` */
  unitPriceUsd: number;
  /** optional price variants (audio, resolution) */
  variants?: UsagePriceVariant[];
  /** minimum billable duration per generated clip (seconds), video only */
  minDurationSec?: number;
  /** typical retake rate for this model (0..1) */
  defaultRetakePct?: number;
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
  // --- Vidéo (prix par seconde générée; variantes audio/résolution) ---
  {
    id: 'veo-fast', label: 'Veo 3.1 Fast (Gemini)', kind: 'video', unit: 'second',
    unitPriceUsd: 0.08, minDurationSec: 8, defaultRetakePct: 0.35,
    variants: [
      { id: '720p-silent', label: '720p, sans audio', priceUsd: 0.08 },
      { id: '720p-audio', label: '720p, avec audio', priceUsd: 0.10 },
      { id: '1080p-audio', label: '1080p, avec audio', priceUsd: 0.12 },
      { id: '4k-audio', label: '4K, avec audio', priceUsd: 0.30 },
    ],
    notes: 'Veo 3.1 Fast : 0,08 $/s (720p sans audio) → 0,12 $/s (1080p avec son). Clips de 8 s minimum. Vérifié déc. 2026.',
    sourceUrl: 'https://ai.google.dev/gemini-api/docs/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'kling-eco', label: 'Kling AI (éco)', kind: 'video', unit: 'second',
    unitPriceUsd: 0.084, minDurationSec: 5, defaultRetakePct: 0.25,
    variants: [
      { id: 'std', label: 'Standard 720p', priceUsd: 0.084 },
      { id: '1080p-audio', label: '1080p avec son', priceUsd: 0.168 },
    ],
    notes: 'Kling API : 0,6 unité/s ≈ 0,084 $/s (1 unité = 0,14 $) ; ~1,2 unité/s en 1080p avec son. Clips de 5 s minimum. Vérifié déc. 2026.',
    sourceUrl: 'https://app.klingai.com/global/dev/pricing', verifiedAt: '2026-12-24',
  },
  {
    id: 'runway-std', label: 'Runway Gen-4.5', kind: 'video', unit: 'second',
    unitPriceUsd: 0.12, minDurationSec: 5, defaultRetakePct: 0.40,
    variants: [
      { id: 'gen4.5', label: 'Gen-4.5 (qualité)', priceUsd: 0.12 },
      { id: 'gen4-turbo', label: 'Gen-4 Turbo (éco)', priceUsd: 0.05 },
    ],
    notes: 'Runway Gen-4.5 : 12 crédits/s (1 crédit = 0,01 $) ; Gen-4 Turbo : 5 crédits/s = 0,05 $/s. Vérifié déc. 2026.',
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
// Price freshness
// ---------------------------------------------------------------------------

/** A price is "stale" when verified more than 30 days ago. */
export const PRICE_MAX_AGE_DAYS = 30;

export function priceAgeDays(verifiedAt: string, now: Date = new Date()): number {
  const d = new Date(verifiedAt);
  if (Number.isNaN(d.getTime())) return Infinity;
  return Math.floor((now.getTime() - d.getTime()) / 86400000);
}

export function isPriceStale(verifiedAt: string, now: Date = new Date()): boolean {
  return priceAgeDays(verifiedAt, now) > PRICE_MAX_AGE_DAYS;
}

// ---------------------------------------------------------------------------
// Clip-based segment calculator
// ---------------------------------------------------------------------------

export interface MediaPlanInput {
  /** number of deliverables (videos) */
  videos: number;
  /** number of generated clips per video */
  segmentsPerVideo: number;
  /** duration of ONE clip in seconds */
  segmentDurationSec: number;
  /** video model price per second (USD) */
  pricePerSecondUsd: number;
  /** retake rate 0..1 (default 0.30) */
  retakePct: number;
  /** safety reserve 0..1 (default 0.10) */
  reservePct: number;
  /** minimum billable duration per clip (seconds) — e.g. Veo 8 s */
  minDurationSec?: number;
  /** optional reference image price per image */
  imagePriceUsd?: number;
  /** optional images per video (hero image etc.) */
  imagesPerVideo?: number;
  /** optional voice-over price per minute (TTS) */
  speechPricePerMinuteUsd?: number;
  /** optional voice-over minutes per video */
  speechMinutesPerVideo?: number;
  /** optional subtitles (transcription) price per minute */
  subtitlePricePerMinuteUsd?: number;
  /** budget cap in USD */
  budgetCapUsd: number;
}

export interface MediaPlanCost {
  /** number of generated clips incl. retakes */
  segmentCount: number;
  /** total seconds ACTUALLY BILLED incl. retakes + minimum duration */
  totalSeconds: number;
  /** cost of video generation (USD) */
  videoCostUsd: number;
  /** cost of reference images (USD) */
  imageCostUsd: number;
  /** cost of voice-over / subtitles (USD) */
  speechCostUsd: number;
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
  /** cost of one final video (generation + images + voice + reserve) */
  perVideoUsd: number;
  /** true when the cost exceeds 70 % of the budget cap */
  tightBudget: boolean;
}

const clamp = (v: number, min: number, max: number) => Math.max(min, Math.min(max, v));

/**
 * Clip calculator:
 *   clips      = nbVideos × clipsParVidéo × (1 + retakePct)
 *   billedSec  = clips × max(duréeClip, duréeMinimumFacturable)
 *   cost       = billedSec × prixParSeconde
 *   + images de référence + voix off + sous-titres, puis réserve %.
 */
export function computeMediaCost(i: MediaPlanInput): MediaPlanCost {
  const videos = Math.max(0, i.videos);
  const segsPerVideo = Math.max(0, i.segmentsPerVideo);
  const minDur = Math.max(0, i.minDurationSec ?? 0);
  const segDur = Math.max(minDur, i.segmentDurationSec);
  const retake = clamp(i.retakePct, 0, 0.8);
  const reserve = clamp(i.reservePct, 0, 0.5);

  const segmentCount = videos * segsPerVideo * (1 + retake);
  const totalSeconds = segmentCount * segDur;
  const videoCostUsd = totalSeconds * i.pricePerSecondUsd;
  const imageCostUsd = (i.imagesPerVideo ?? 0) * videos * (i.imagePriceUsd ?? 0);
  const speechCostUsd = ((i.speechMinutesPerVideo ?? 0) * videos * (i.speechPricePerMinuteUsd ?? 0))
    + ((i.speechMinutesPerVideo ?? 0) * videos * (i.subtitlePricePerMinuteUsd ?? 0));
  const subtotal = videoCostUsd + imageCostUsd + speechCostUsd;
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
    speechCostUsd,
    mediaTotalUsd,
    reserveUsd,
    feasibleCount,
    budgetDeltaUsd,
    shortfallUsd: Math.max(0, -budgetDeltaUsd),
    perVideoUsd,
    tightBudget: mediaTotalUsd > i.budgetCapUsd * 0.7,
  };
}

/**
 * "Hero + variantes" recycling: generate 1 hero video, then reuse/recut it
 * into variants (cheaper than generating each variant from scratch).
 */
export function heroPlusVariantsCost(i: MediaPlanInput, variants: number): MediaPlanCost {
  const hero = computeMediaCost({ ...i, videos: 1 });
  const total = hero.mediaTotalUsd;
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

/** "Pilot" scenario: generate 1 clip first to validate the look, then decide. */
export function pilotCost(i: MediaPlanInput): MediaPlanCost {
  return computeMediaCost({
    ...i, videos: 1, segmentsPerVideo: 1,
    // the pilot is 1 clip already counted as a retake of the hero
    retakePct: 0,
    imagesPerVideo: i.imagesPerVideo ?? 1,
    speechMinutesPerVideo: 0,
  });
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

/** Resolve the effective price for a model + optional variant id. */
export function resolveVariantPrice(profile: UsageProfile, variantId?: string): { priceUsd: number; variantLabel: string } {
  const v = profile.variants?.find(x => x.id === variantId);
  return v ? { priceUsd: v.priceUsd, variantLabel: v.label } : { priceUsd: profile.unitPriceUsd, variantLabel: 'défaut' };
}
