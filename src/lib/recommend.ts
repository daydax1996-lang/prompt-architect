import type { ApiModel } from './api';

export type Profile = 'economique' | 'rapide' | 'qualite' | 'efficace';

export interface Recommendation {
  profile: Profile;
  model: ApiModel;
  costPerTaskUsd: number;
  reason: string;
  alternatives: ApiModel[];
}

interface Scored {
  model: ApiModel;
  score: number;
}

/**
 * Local, deterministic model scoring.
 * - economique: minimise le coût estimé pour le nombre de tokens donné.
 * - rapide: privilégie tokens/s.
 * - qualite: privilégie l'indice de qualité (AA Index).
 * - efficace: minimise le COÛT PAR TÂCHE réussi (AA) tout en tenant compte de la
 *   qualité → recommande un modèle plus cher au token mais qui aboutit au
 *   résultat sans relance (ex. GPT-6.2 Sol plutôt qu'un modèle à relancer).
 */
export function recommendModels(models: ApiModel[], profile: Profile, tokensIn: number, tokensOut: number): Recommendation[] {
  const usable = models.filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0);
  const cost = (m: ApiModel) => (tokensIn / 1e6) * m.pricing.inputPerM + (tokensOut / 1e6) * m.pricing.outputPerM;
  const quality = (m: ApiModel) => m.quality?.aaIndex ?? 0;
  const speed = (m: ApiModel) => m.speed?.tokensPerSecond ?? 0;
  const costPerTask = (m: ApiModel) => m.costPerTaskUsd;
  const timePerTask = (m: ApiModel) => m.timePerTaskMin;

  const maxCost = Math.max(...usable.map(cost), 1e-9);
  const maxQuality = Math.max(...usable.map(quality), 1);
  const maxSpeed = Math.max(...usable.map(speed), 1);

  // Scope for "efficace": models that have a measured AA cost per task.
  const withCpt = usable.filter(m => costPerTask(m) !== undefined && costPerTask(m)! > 0);
  const maxCpt = Math.max(...withCpt.map(m => costPerTask(m)!), 1e-9);
  const maxTime = Math.max(...withCpt.map(m => timePerTask(m) ?? 0), 1);

  const scored: Scored[] = (profile === 'efficace' ? withCpt : usable).map(m => {
    const c = cost(m);
    const q = quality(m);
    const s = speed(m);
    let score: number;
    if (profile === 'efficace') {
      // cost per task (low is good) + quality; time acts as a tie-breaker.
      const cpt = costPerTask(m) ?? maxCpt;
      const t = timePerTask(m) ?? maxTime;
      score = (1 - cpt / maxCpt) * 0.55 + (q / maxQuality) * 0.40 + (1 - t / maxTime) * 0.05;
    } else if (profile === 'economique') {
      // Penalise models without a quality score so an unmeasured cheap model
      // does not win over a well-scored one at a similar price.
      score = (1 - c / maxCost) * 0.7 + (1 - q / maxQuality) * 0.3 - (q <= 0 ? 0.25 : 0);
    } else if (profile === 'rapide') {
      score = (s / maxSpeed) * 0.6 + (1 - c / maxCost) * 0.25 + (q / maxQuality) * 0.15;
    } else {
      score = (q / maxQuality) * 0.75 + (1 - c / maxCost) * 0.25;
    }
    return { model: m, score };
  });

  scored.sort((a, b) => b.score - a.score);

  const pick = scored[0];
  if (!pick) return [];
  const reason = buildReason(pick.model, profile);
  const alternatives = scored.slice(1, 4).map(s => s.model);
  return [{
    profile,
    model: pick.model,
    costPerTaskUsd: cost(pick.model),
    reason,
    alternatives,
  }];
}

/**
 * Rédaction recommendation (writing the prompt/storyboard): economical by
 * default — DeepSeek V4.1 Flash or Gemini 3.1 Flash-Lite. A premium model is
 * only suggested when the user picked "qualite" AND the budget allows it.
 */
export function pickRedactionModel(models: ApiModel[], profile: Profile, budgetCapUsd: number): { model: ApiModel; premium: boolean; reason: string } | null {
  const usable = models.filter(m => m.pricing.inputPerM > 0 && m.pricing.outputPerM > 0);
  if (!usable.length) return null;
  const isPremium = (m: ApiModel) => (m.pricing.inputPerM >= 1) || (m.costPerTaskUsd ?? 0) >= 1;
  const allowPremium = profile === 'qualite' && budgetCapUsd >= 1;
  const pool = allowPremium ? usable : usable.filter(m => !isPremium(m));
  // Prefer the known economical redaction models first.
  const preferred = ['gemini-3.1-flash-lite', 'deepseek-flash', 'deepseek-v4.1-flash'];
  const found = preferred.map(p => pool.find(m => m.id === p)).find(Boolean);
  const pick = found ?? pool.sort((a, b) => (a.pricing.inputPerM + a.pricing.outputPerM) - (b.pricing.inputPerM + b.pricing.outputPerM))[0];
  const premium = isPremium(pick);
  return {
    model: pick,
    premium,
    reason: premium
      ? `Profil Qualité + budget suffisant : ${pick.name} pour une rédaction plus soignée.`
      : `${pick.name} : rédaction économe par défaut (les modèles premium ne sont proposés qu\u2019en profil Qualité et si le budget le permet).`,
  };
}

function buildReason(m: ApiModel, profile: Profile): string {
  const q = m.quality?.aaIndex;
  const cost = `≈ ${(m.pricing.inputPerM).toFixed(2)} $/M entrée et ${(m.pricing.outputPerM).toFixed(2)} $/M sortie`;
  const quality = q !== undefined ? `indice de qualité ${q}` : 'qualité non mesurée';
  if (profile === 'economique') return `Le moins cher par requête (${cost}) pour une qualité correcte (${quality}).`;
  if (profile === 'rapide') return `Débit élevé${m.speed?.tokensPerSecond ? ` (${m.speed.tokensPerSecond} tok/s)` : ''}, ${quality}, à ${cost}.`;
  if (profile === 'efficace') {
    const cpt = m.costPerTaskUsd !== undefined ? `coût par tâche réussi ≈ ${m.costPerTaskUsd.toFixed(2)} $ (AA)` : 'coût par tâche non mesuré';
    return `Meilleur rendement : ${quality}, ${cpt}, ${cost}. Plus cher au token que les modèles d\u2019entrée de gamme, mais aboutit sans relance.`;
  }
  return `Meilleur score de qualité (${quality}) avec un coût maîtrisé (${cost}).`;
}

/** Build a model-agnostic prompt scaffold; the LLM call (in the UI) refines it. */
export function buildPromptScaffold(task: string, profile: Profile, model: ApiModel): string {
  return [
    `Tu es un assistant expert. Effectue la tâche ci-dessous de façon rigoureuse et concise.`,
    '',
    '### Tâche',
    task.trim(),
    '',
    '### Consignes',
    '- Réponds dans la langue de la tâche.',
    '- Structure la réponse (titres courts, listes si pertinent).',
    '- Pas de préambule ni de méta-commentaire.',
    profile === 'qualite' ? '- Prends le temps de vérifier ton raisonnement avant de répondre.' : '- Va à l\u2019essentiel, sans remplissage.',
    '',
    `### Format de sortie`,
    'Réponse structurée en Markdown.',
  ].join('\n');
}

export function systemInstructionForAdvisor(profile: Profile): string {
  return [
    'Tu es « Prompt Architect », un assistant de décision IA.',
    'On te donne une tâche utilisateur et un profil de priorité (économie, rapidité ou qualité).',
    'Ta mission :',
    '1. Reformuler la tâche en une instruction claire.',
    '2. Proposer une STRATÉGIE de prompt adaptée (structure recommandée, règles, pièges).',
    '3. Rédiger le PROMPT FINAL prêt à copier, sans méta-commentaire dans le prompt.',
    '',
    'Réponds STRICTEMENT en JSON valide :',
    '{ "strategy": { "structure": string, "rules": string[], "pitfalls": string[] }, "prompt": string }',
    'Aucun texte hors JSON.',
  ].join('\n');
}
