import type { ApiModel } from './api';
import type { Profile } from '../context';
import { classifyDomain, type Domain } from './domain';
export type { Domain };

/**
 * Plan par phases : chaque phase d'un projet a une complexité, et donc un
 * modèle adapté (simple → modèle économe ; complexe → modèle puissant).
 *
 * Principe : on ne prend pas un seul modèle pour tout le projet. Une tâche
 * simple (brief, titres, rédaction courte) se fait très bien avec un modèle
 * d'entrée de gamme ; une tâche lourde (architecture, code complexe,
 * raisonnement long, gros volume de données) justifie un modèle plus capable.
 */

export type Complexity = 'simple' | 'moyenne' | 'elevee';

export interface PhaseSpec {
  id: string;
  order: number;
  label: string;
  /** what happens in this phase */
  description: string;
  complexity: Complexity;
  /** model intents used to pick models */
  tags: string[];
  /** platform intents that apply to this phase */
  platformIntents: string[];
}

export const PHASES: PhaseSpec[] = [
  {
    id: 'cadrage', order: 1, label: 'Cadrage & définition',
    description: 'Brief, user stories, critères d\u2019acceptation.',
    complexity: 'simple',
    tags: ['rédaction', 'structure', 'synthèse'],
    platformIntents: [],
  },
  {
    id: 'maquette', order: 2, label: 'Maquette & design',
    description: 'Wireframes, parcours, premières maquettes.',
    complexity: 'moyenne',
    tags: ['design', 'image', 'ui'],
    platformIntents: ['page', 'design'],
  },
  {
    id: 'dev', order: 3, label: 'Développement',
    description: 'Code des écrans, logique métier, intégrations.',
    complexity: 'elevee',
    tags: ['code', 'raisonnement', 'architecture'],
    platformIntents: ['app', 'backend', 'dev'],
  },
  {
    id: 'donnees', order: 4, label: 'Données & backend',
    description: 'Base de données, API, authentification, sécurité.',
    complexity: 'elevee',
    tags: ['code', 'raisonnement', 'données'],
    platformIntents: ['db', 'backend'],
  },
  {
    id: 'tests', order: 5, label: 'Tests & QA',
    description: 'Tests, correction de bugs, revue de code.',
    complexity: 'moyenne',
    tags: ['code', 'vérification'],
    platformIntents: ['dev', 'app'],
  },
  {
    id: 'lancement', order: 6, label: 'Mise en production & suivi',
    description: 'Déploiement, documentation, maintenance.',
    complexity: 'simple',
    tags: ['rédaction', 'synthèse'],
    platformIntents: ['hosting'],
  },
];

/** Phases adapted to the domain of the request (music ≠ app). */
const DOMAIN_PHASES: Record<Domain, { label: string; description: string; complexity: Complexity }[]> = {
  music: [
    { label: 'Style, structure & humeur', description: 'Genre, ambiance, structure du morceau.', complexity: 'simple' },
    { label: 'Paroles / thème', description: 'Écrire les paroles et les idées de mélodie.', complexity: 'moyenne' },
    { label: 'Instrumental / chanson', description: 'Générer la musique (Suno, Udio…).', complexity: 'moyenne' },
    { label: 'Voix, mix & master', description: 'Voix off, mixage, rendu final.', complexity: 'elevee' },
    { label: 'Pochette & métadonnées', description: 'Visuel, titre, description.', complexity: 'simple' },
    { label: 'Distribution / publication', description: 'Diffuser et partager.', complexity: 'simple' },
  ],
  image: [
    { label: 'Brief visuel & style', description: 'Décrire le rendu, le cadrage, la palette.', complexity: 'simple' },
    { label: 'Génération des images', description: 'Premières propositions (Midjourney, Ideogram…).', complexity: 'moyenne' },
    { label: 'Retouche & déclinaisons', description: 'Affiner les variantes.', complexity: 'moyenne' },
    { label: 'Export final', description: 'Formats et livraison.', complexity: 'simple' },
  ],
  video: [
    { label: 'Rédaction : brief, storyboard & prompts', description: 'Le LLM écrit les plans et les prompts (il ne génère PAS la vidéo).', complexity: 'simple' },
    { label: 'Image de référence (produit)', description: 'Modèle image : une image nette du produit (image-first).', complexity: 'moyenne' },
    { label: 'Génération des segments vidéo', description: 'Modèle vidéo : image → vidéo (Veo, Kling, Runway…).', complexity: 'elevee' },
    { label: 'Assemblage & sous-titres (ffmpeg)', description: 'Montage local gratuit (ffmpeg) + sous-titres, puis export.', complexity: 'simple' },
  ],
  text: [
    { label: 'Cadrage du sujet & ton', description: 'Public, objectif, longueur.', complexity: 'simple' },
    { label: 'Rédaction', description: 'Écrire le contenu.', complexity: 'moyenne' },
    { label: 'Révision & livraison', description: 'Relire, structurer, corriger.', complexity: 'simple' },
  ],
  audio: [
    { label: 'Enregistrement / import', description: 'Capter l\u2019audio.', complexity: 'simple' },
    { label: 'Transcription', description: 'Texte fidèle (Groq Whisper, Gemini).', complexity: 'moyenne' },
    { label: 'Relecture', description: 'Corriger et structurer.', complexity: 'simple' },
  ],
  website: PHASES.filter(p => p.id !== 'donnees' && p.id !== 'dev').map(p => ({ label: p.label, description: p.description, complexity: p.complexity })),
  app: PHASES.map(p => ({ label: p.label, description: p.description, complexity: p.complexity })),
};

export function phasesForDomain(domain: Domain): PhaseSpec[] {
  const list = DOMAIN_PHASES[domain] ?? DOMAIN_PHASES.app;
  return list.map((p, i) => ({
    id: `${domain}-${i}`, order: i + 1, label: p.label, description: p.description,
    complexity: p.complexity, tags: [], platformIntents: [],
  }));
}

/** Phases for multiple domains: concatenate unique steps in order (deduplicated). */
export function phasesForDomains(domains: Domain[]): PhaseSpec[] {
  const seen = new Set<string>();
  const out: PhaseSpec[] = [];
  for (const d of domains.length ? domains : ['app' as Domain]) {
    for (const p of phasesForDomain(d)) {
      const key = p.label.toLowerCase().trim();
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({ ...p, order: out.length + 1 });
    }
  }
  return out;
}

/**
 * Kind (UsageKind) of each phase for a given domain: the LLM writes text only,
 * video generation points to a VIDEO model, montage to editing (ffmpeg, 0 $).
 */
export function phaseUsageKind(phaseId: string, domain: Domain): 'text' | 'image' | 'video' | 'speech' | 'editing' {
  // phase ids look like "video-2" (index) → resolve the real label from the spec.
  const impl = implDomain(domain);
  const spec = impl?.phases[parseInt(phaseId.split('-').pop() || '0', 10)];
  const id = (spec?.label || phaseId).toLowerCase();
  if (id.includes('sous-titre') || id.includes('montage') || id.includes('assemblage')) return 'editing';
  if (id.includes('segment') || id.includes('instrumental') || (id.includes('chanson') && domain === 'music')) return 'video';
  if (id.includes('pochette') || id.includes('image') || id.includes('reference') || id.includes('référence')) return 'image';
  if (id.includes('voix') || id.includes('transcription')) return 'speech';
  return 'text';
}

/** The 4 media deliverables: 1 hero image first, then image → video segments, then free ffmpeg assembly. */
function implDomain(d: Domain): { phases: { label: string }[] } | null {
  if (d === 'video') {
    return { phases: [
      { label: 'Rédaction : brief, storyboard & prompts (LLM)' },
      { label: 'Image de référence produit (modèle image)' },
      { label: 'Génération des segments vidéo (modèle vidéo)' },
      { label: 'Assemblage, sous-titres (ffmpeg) & export' },
    ] };
  }
  return null;
}

/** Profile → which base model tier we aim for at each complexity level. */
const TIER_BY_PROFILE: Record<Profile, { simple: string; moyenne: string; elevee: string }> = {
  // economical: entry-level for all phases, a bit stronger for complex ones
  economique: { simple: 'low', moyenne: 'low', elevee: 'mid' },
  // efficace: low for simple, mid for medium, strong for complex
  efficace: { simple: 'low', moyenne: 'mid', elevee: 'high' },
  rapide: { simple: 'low', moyenne: 'mid', elevee: 'high' },
  qualite: { simple: 'mid', moyenne: 'high', elevee: 'high' },
};

/** Rough tier of a model based on its AA index (0..100). */
function tierOf(m: ApiModel): 'low' | 'mid' | 'high' {
  const aa = m.quality?.aaIndex ?? 0;
  if (aa >= 48) return 'high';
  if (aa >= 31) return 'mid';
  return 'low';
}

function scoreFor(m: ApiModel, complexity: Complexity, profile: Profile): number {
  const aa = m.quality?.aaIndex ?? 0;
  const cpt = m.costPerTaskUsd;
  const inCost = m.pricing.inputPerM;
  const tier = tierOf(m);
  const want = TIER_BY_PROFILE[profile]?.[complexity] ?? 'mid';

  // Base: match the desired tier.
  let score = tier === want ? 3 : (tier === 'low' ? 2 : tier === 'high' ? 1.5 : 1.5);

  // Quality matters more when the phase is complex.
  score += (aa / 100) * (complexity === 'elevee' ? 1.2 : complexity === 'moyenne' ? 0.7 : 0.3);

  // Cost matters more for simple phases / economical profile.
  const costWeight = profile === 'economique' ? 1.0 : profile === 'qualite' ? 0.3 : 0.6;
  if (cpt !== undefined && cpt > 0) score += (1 / (1 + cpt)) * costWeight * 2;
  else score += (1 / (1 + inCost)) * costWeight * 2;

  return score;
}

export interface PhaseRecommendation {
  phase: PhaseSpec;
  model: ApiModel;
  reason: string;
  alternatives: ApiModel[];
  costPerTaskUsd?: number;
}

/** Recommend a model per phase for a given task and profile. */
export function recommendByPhase(models: ApiModel[], task: string, profile: Profile, domains?: Domain[]): PhaseRecommendation[] {
  const usable = models.filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0 && (m.quality?.aaIndex ?? 0) > 0);

  // Phases follow the domain(s) of the request (music ≠ app).
  const doms = domains && domains.length ? domains : [classifyDomain(task).domain];
  return phasesForDomains(doms).map(phase => {
    const scored = usable
      .map(m => ({ m, s: scoreFor(m, phase.complexity, profile) }))
      .sort((a, b) => b.s - a.s);
    const top = scored[0]?.m;
    const alts = scored.slice(1, 3).map(x => x.m);
    const reason = buildPhaseReason(top, phase.complexity, profile);
    return {
      phase,
      model: top,
      reason,
      alternatives: alts,
      costPerTaskUsd: top.costPerTaskUsd,
    };
  });
}

function buildPhaseReason(m: ApiModel, complexity: Complexity, profile: Profile): string {
  const tier = tierOf(m);
  const tierName = tier === 'high' ? 'haut de gamme' : tier === 'mid' ? 'intermédiaire' : 'économique';
  const aa = m.quality?.aaIndex;
  const cpt = m.costPerTaskUsd !== undefined ? `≈ ${m.costPerTaskUsd.toFixed(2)} $/tâche` : `${m.pricing.inputPerM.toFixed(2)} $/M in`;
  if (complexity === 'elevee') {
    return `Phase complexe : ${m.name} (${tierName}${aa ? `, AA ${aa}` : ''}) pour une fiabilité maximale, ${cpt}.`;
  }
  if (complexity === 'moyenne') {
    return `Phase intermédiaire : ${m.name} (${tierName}${aa ? `, AA ${aa}` : ''}), bon compromis, ${cpt}.`;
  }
  return `Phase simple : ${m.name} (${tierName}${aa ? `, AA ${aa}` : ''}) suffit et coûte ${cpt}.`;
}

/** Short complexity label for the UI. */
export function complexityLabel(c: Complexity): string {
  return c === 'elevee' ? 'Élevée' : c === 'moyenne' ? 'Moyenne' : 'Simple';
}
