import { USAGE_PROFILES, type UsageProfile } from './media';

/**
 * User-editable media prices (persisted in localStorage). Lets the user
 * re-verify a price and update `verifiedAt` from the app (Paramètres).
 */
const KEY = 'media_price_overrides';

export interface PriceOverride {
  unitPriceUsd?: number;
  /** overrides for variants: { [variantId]: priceUsd } */
  variantPrices?: Record<string, number>;
  verifiedAt?: string;
  sourceUrl?: string;
}

type Overrides = Record<string, PriceOverride>;

function read(): Overrides {
  try {
    const raw = localStorage.getItem(KEY);
    return raw ? (JSON.parse(raw) as Overrides) : {};
  } catch {
    return {};
  }
}

function write(o: Overrides) {
  try { localStorage.setItem(KEY, JSON.stringify(o)); } catch { /* ignore */ }
}

export function getPriceOverrides(): Overrides {
  return read();
}

/** Merge user overrides into the curated usage profiles. */
export function mergedUsageProfiles(): UsageProfile[] {
  const o = read();
  return USAGE_PROFILES.map(p => {
    const x = o[p.id];
    if (!x) return p;
    return {
      ...p,
      unitPriceUsd: x.unitPriceUsd ?? p.unitPriceUsd,
      verifiedAt: x.verifiedAt ?? p.verifiedAt,
      sourceUrl: x.sourceUrl ?? p.sourceUrl,
      variants: p.variants?.map(v => ({ ...v, priceUsd: x.variantPrices?.[v.id] ?? v.priceUsd })),
    };
  });
}

export function setPriceOverride(id: string, patch: PriceOverride) {
  const o = read();
  o[id] = { ...(o[id] || {}), ...patch };
  write(o);
}

export function clearPriceOverride(id: string) {
  const o = read();
  delete o[id];
  write(o);
}

/** Mark a provider's media price as re-verified today. */
export function markVerifiedToday(id: string) {
  setPriceOverride(id, { verifiedAt: new Date().toISOString().slice(0, 10) });
}

export function resetAllPriceOverrides() {
  try { localStorage.removeItem(KEY); } catch { /* ignore */ }
}
