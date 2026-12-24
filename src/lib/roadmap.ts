import { inferIntents, recommendPlatforms, type Platform } from './platforms';
import { classifyDomain, type Domain } from './domain';
export type { Platform };

/**
 * Roadmap (steps → tools) adapted to the DOMAIN of the request:
 * a music request gets music steps (lyrics, instrumental, mix…), an app
 * request gets app steps (front, backend, database…), etc.
 * Each step lists the tools/platforms that fit.
 */

export interface PlanStep {
  step: string;
  platforms: Platform[];
}

type DomainStep = { label: string; intents: string[] };

const DOMAIN_STEPS: Record<Domain, DomainStep[]> = {
  music: [
    { label: 'Définir le style, l\u2019humeur et la structure', intents: ['text'] },
    { label: 'Écrire les paroles / la mélodie', intents: ['text'] },
    { label: 'Générer l\u2019instrumental ou la chanson', intents: ['music'] },
    { label: 'Voix, mix et master', intents: ['music', 'audio'] },
    { label: 'Pochette et métadonnées', intents: ['image'] },
    { label: 'Distribution / publication', intents: ['productivity'] },
  ],
  image: [
    { label: 'Décrire le visuel et le style', intents: ['text'] },
    { label: 'Générer les premières images', intents: ['image'] },
    { label: 'Retoucher / affiner', intents: ['image'] },
    { label: 'Exporter aux bons formats', intents: ['productivity'] },
  ],
  video: [
    { label: 'Rédaction : brief, storyboard & prompts (LLM)', intents: ['text'] },
    { label: 'Image de référence produit (modèle image)', intents: ['image'] },
    { label: 'Génération des segments vidéo (modèle vidéo)', intents: ['video'] },
    { label: 'Assemblage, sous-titres (ffmpeg) & export', intents: ['video'] },
  ],
  text: [
    { label: 'Cadrer le sujet, le ton et le format', intents: ['text'] },
    { label: 'Rédiger le contenu', intents: ['text'] },
    { label: 'Relire, corriger, structurer', intents: ['text'] },
  ],
  audio: [
    { label: 'Enregistrer ou importer l\u2019audio', intents: ['audio'] },
    { label: 'Transcrire', intents: ['audio'] },
    { label: 'Relire et corriger la transcription', intents: ['text'] },
  ],
  website: [
    { label: 'Définir le contenu et les pages', intents: ['text'] },
    { label: 'Créer le design / front', intents: ['design'] },
    { label: 'Intégrer les pages et les formulaires', intents: ['hosting'] },
    { label: 'Héberger et publier', intents: ['hosting'] },
  ],
  app: [
    { label: 'Définir les écrans et le parcours', intents: ['text'] },
    { label: 'Front (interfaces)', intents: ['page', 'design'] },
    { label: 'Backend / API / authentification', intents: ['backend', 'dev'] },
    { label: 'Base de données', intents: ['db'] },
    { label: 'Hébergement et mise en ligne', intents: ['hosting'] },
  ],
};

/** Map a free-form platform intent to the ones declared in platforms.ts. */
export function mapIntent(intent: string): string {
  const map: Record<string, string> = {
    text: 'text', music: 'music', audio: 'audio', image: 'image', video: 'video',
    design: 'design', hosting: 'hosting', backend: 'backend', db: 'db', dev: 'dev',
    page: 'page', app: 'app', productivity: 'productivity', automation: 'automation',
  };
  return map[intent] ?? intent;
}

/** Build the roadmap for a task based on its domain. */
export function buildDomainPlan(task: string, profile: 'economique' | 'rapide' | 'qualite' | 'efficace' = 'economique', domain?: Domain): PlanStep[] {
  const d = domain ?? classifyDomain(task).domain;
  const specs = DOMAIN_STEPS[d] ?? DOMAIN_STEPS.text;
  return specs.map(spec => {
    const recs = recommendPlatforms([spec.intents[0]], profile === 'efficace' ? 'economique' : profile);
    return { step: spec.label, platforms: recs.slice(0, 2).map(r => r.platform) };
  });
}

/**
 * Recommend platforms for a task, driven by its DOMAIN first (music → Suno/Udio,
 * image → Midjourney…), then intents as a secondary signal.
 */
const DOMAIN_INTENTS: Record<Domain, string[]> = {
  music: ['music'], image: ['image'], video: ['video'], audio: ['audio', 'transcribe'], text: ['text'],
  website: ['page', 'hosting'], app: ['app', 'backend', 'db', 'hosting'],
};

export function recommendPlatformsForTask(task: string, profile: 'economique' | 'rapide' | 'qualite' | 'efficace' = 'economique', domains?: Domain[]): { platform: Platform; score: number; reasons: string[] }[] {
  const p = profile === 'efficace' ? 'economique' : profile;
  const doms = domains && domains.length ? domains : [classifyDomain(task).domain];
  const intents: string[] = [];
  for (const d of doms) for (const i of (DOMAIN_INTENTS[d] ?? [])) if (!intents.includes(i)) intents.push(i);
  const out = recommendPlatforms(intents, p);
  if (out.length) return out;
  return recommendPlatforms(inferIntents(task), p);
}

// Re-export so existing imports keep working.
export { inferIntents };
