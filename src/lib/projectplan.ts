import type { Platform } from './platforms';
import { inferIntents, recommendPlatforms, PLATFORMS } from './platforms';
import { buildDomainPlan } from './roadmap';
import { classifyDomain } from './domain';

/**
 * Project plan: a step-by-step roadmap adapted to the DOMAIN of the request
 * (app, website, music, image, video, text, audio) with the platforms that
 * fit each step — so a music request gets music steps, not app steps.
 */

export interface PlanStep {
  step: string;
  intent?: string;
  platforms: Platform[];
}

import type { Domain } from './domain';

export function buildPlan(task: string, profile: 'economique' | 'rapide' | 'qualite' | 'efficace' = 'economique', domains?: Domain[]): PlanStep[] {
  const domain = (domains && domains[0]) || classifyDomain(task).domain;
  const plan = buildDomainPlan(task, profile, domain);
  // Fallback: if the domain plan has no platform (rare), fall back to intents.
  if (plan.some(p => p.platforms.length > 0)) return plan;
  const intents = inferIntents(task);
  return intents.map(intent => ({
    step: intent,
    intent,
    platforms: recommendPlatforms([intent], profile === 'efficace' ? 'economique' : profile).slice(0, 2).map(r => r.platform),
  }));
}

/** Cheapest first paid plan (as text) for a platform, using the plans list. */
export function firstPaidPlan(p: Platform): string {
  const paid = p.plans.find(pl => !/^0\s?/.test(pl.price));
  return paid ? `${paid.name} · ${paid.price}` : p.plans[0]?.price ?? '—';
}

/** Rough monthly estimate: free tier shown, first paid plan as the minimum. */
export function platformMonthlyLabel(p: Platform): string {
  if (p.freeTier) return `0 $ → ${firstPaidPlan(p)}`;
  return firstPaidPlan(p);
}

export interface ProjectCost {
  platforms: { platform: Platform; monthly: string; }[];
  /** tokens cost estimate (USD) for one optimal generation + one naive */
  tokenOptimalUsd: number;
  tokenNaiveUsd: number;
}

/** Deduplicated list of recommended platforms for the task. */
export function projectPlatforms(task: string, profile: 'economique' | 'rapide' | 'qualite' | 'efficace' = 'economique'): Platform[] {
  const recs = recommendPlatforms(inferIntents(task), profile === 'efficace' ? 'economique' : profile);
  return recs.map(r => r.platform);
}

/** All platforms belonging to the categories of the inferred intents (fallback). */
export function platformsForIntents(intents: string[]): Platform[] {
  return PLATFORMS.filter(p => p.fits.some(f => intents.includes(f)));
}
