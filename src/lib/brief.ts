/**
 * Need detection + mandatory precision bank.
 *
 * 1) detectNeed(): classifies the request (text | image | video | audio | code | mixte)
 *    with a confidence score.
 * 2) PRECISIONS: per-domain bank of questions (shown as optional chips). The
 *    critical ones must be known before pricing/recommending; otherwise the app
 *    shows a "Précisions manquantes" box and keeps {variables} in the final prompt.
 */

export type NeedKind = 'text' | 'image' | 'video' | 'audio' | 'code' | 'mixte';

export interface NeedDetection {
  kind: NeedKind;
  confidence: number; // 0..1
  /** which keywords triggered it (for transparency) */
  signals: string[];
}

interface NeedRule { kind: NeedKind; re: RegExp; weight: number; signal: string }

const NEED_RULES: NeedRule[] = [
  { kind: 'video', re: /\b(vid[ée]o|vid[ée]os|clip|pub|publicitaire|publicit[ée]|spot|reel|tiktok|storyboard|film|court-m[ée]trage|montage)\b/i, weight: 5, signal: 'vidéo/pub' },
  { kind: 'image', re: /\b(photo|image|visuel|affiche|logo|illustration|pochette|poster|banni[èe]re)\b/i, weight: 4, signal: 'image' },
  { kind: 'audio', re: /\b(audio|musique|voix|transcri|podcast|son|jingle|musical)\b/i, weight: 4, signal: 'audio' },
  { kind: 'code', re: /\b(code|application|app|api|site web|logiciel|script|d[ée]velopper|backend|frontend|base de donn[ée]es)\b/i, weight: 4, signal: 'code/app' },
  { kind: 'text', re: /\b(texte|article|r[ée]diger|r[ée]daction|post|email|lettre|r[ée]sum[ée]|tradui|brief|contenu)\b/i, weight: 2, signal: 'texte' },
];

/** Classify the request + confidence. */
export function detectNeed(task: string): NeedDetection {
  const s = task.toLowerCase();
  const scored: { kind: NeedKind; score: number; signals: string[] }[] = [];
  for (const r of NEED_RULES) {
    if (r.re.test(s)) scored.push({ kind: r.kind, score: r.weight, signals: [r.signal] });
  }
  if (!scored.length) return { kind: 'text', confidence: 0.3, signals: [] };
  scored.sort((a, b) => b.score - a.score);
  const top = scored[0];
  const second = scored[1];
  // "mixte" when two domains are close (e.g. video + image, video + audio)
  const isMixte = !!second && second.score >= top.score * 0.8 && top.kind !== second.kind;
  const total = scored.reduce((a, b) => a + b.score, 0);
  const kind: NeedKind = isMixte ? 'mixte' : top.kind;
  const signals = isMixte ? [...top.signals, ...second.signals] : top.signals;
  return { kind, confidence: Math.min(0.98, 0.45 + (top.score / Math.max(total, 1)) * 0.5 + (scored.length === 1 ? 0.1 : 0)), signals };
}

// ---------------------------------------------------------------------------
// Precision bank (shown as optional chips)
// ---------------------------------------------------------------------------

export interface PrecisionQuestion {
  /** stable key, also used as the {variable} left in the prompt */
  id: string;
  /** question text (i18n key suffix : clarify.media.<id>) */
  labelFr: string;
  labelEn: string;
  /** critical = must be answered before a reliable price/plan */
  critical: boolean;
  /** suggested quick answers (chips) */
  options?: string[];
}

export interface PrecisionGroup {
  kind: NeedKind;
  questions: PrecisionQuestion[];
}

const MEDIA: PrecisionQuestion[] = [
  { id: 'produit', labelFr: 'Quel produit / marque (physique, nom, catégorie) ?', labelEn: 'Which product / brand (physical, name, category)?', critical: true },
  { id: 'secteur', labelFr: 'Quel secteur d\u2019activité ?', labelEn: 'Which industry?', critical: false },
  { id: 'decors', labelFr: 'Quel décor (maison, commerce, studio) ?', labelEn: 'Which setting (home, shop, studio)?', critical: true, options: ['maison', 'commerce', 'studio'] },
  { id: 'humain', labelFr: 'Présence humaine ?', labelEn: 'Human presence?', critical: false, options: ['oui', 'non'] },
  { id: 'dialogue', labelFr: 'Dialogue ou non ?', labelEn: 'Dialogue or not?', critical: false, options: ['aucun dialogue', 'voix off', 'dialogue'] },
  { id: 'duree', labelFr: 'Durée cible par vidéo (s) ?', labelEn: 'Target duration per video (s)?', critical: true, options: ['15', '20', '30', '45'] },
  { id: 'format', labelFr: 'Format (9:16, 1:1, 16:9) ?', labelEn: 'Format (9:16, 1:1, 16:9)?', critical: true, options: ['9:16', '1:1', '16:9'] },
  { id: 'nb_videos', labelFr: 'Combien de livrables (vidéos) ?', labelEn: 'How many deliverables (videos)?', critical: true, options: ['1', '2', '3', '5'] },
  { id: 'langue', labelFr: 'Langue ?', labelEn: 'Language?', critical: false, options: ['français', 'anglais', 'espagnol'] },
  { id: 'budget', labelFr: 'Budget total et devise ?', labelEn: 'Total budget and currency?', critical: true, options: ['20 $', '50 $', '100 $'] },
];

const CODE: PrecisionQuestion[] = [
  { id: 'langage', labelFr: 'Langage de programmation ?', labelEn: 'Programming language?', critical: true },
  { id: 'framework', labelFr: 'Framework visé ?', labelEn: 'Target framework?', critical: false },
  { id: 'cible', labelFr: 'Cible de déploiement ?', labelEn: 'Deployment target?', critical: false, options: ['Vercel', 'serveur', 'mobile'] },
  { id: 'securite', labelFr: 'Contraintes de sécurité ?', labelEn: 'Security constraints?', critical: true },
];

const TEXT_Q: PrecisionQuestion[] = [
  { id: 'ton', labelFr: 'Ton souhaité ?', labelEn: 'Desired tone?', critical: false },
  { id: 'longueur', labelFr: 'Longueur cible ?', labelEn: 'Target length?', critical: false },
  { id: 'public', labelFr: 'Public cible ?', labelEn: 'Target audience?', critical: true },
  { id: 'canal', labelFr: 'Canal de diffusion ?', labelEn: 'Distribution channel?', critical: false },
];

export const PRECISIONS: Record<NeedKind, PrecisionQuestion[]> = {
  video: MEDIA, image: MEDIA.filter(q => ['produit','decors','format','langue','budget','nb_videos'].includes(q.id)),
  audio: MEDIA.filter(q => ['langue','duree','budget','nb_videos'].includes(q.id)),
  code: CODE, text: TEXT_Q, mixte: MEDIA,
};

/** Keys of the critical precisions for a need kind. */
export function criticalKeys(kind: NeedKind): string[] {
  return (PRECISIONS[kind] ?? []).filter(q => q.critical).map(q => q.id);
}

/** Which critical precisions are still missing (not in `answers`). */
export function missingCritical(kind: NeedKind, answers: Record<string, string>): string[] {
  return criticalKeys(kind).filter(k => !(answers[k] || '').trim());
}

/** Convert answers into prompt variables: {produit}, {decors}, {duree}... */
export function answersToVariables(answers: Record<string, string>): Record<string, string> {
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(answers)) {
    if (v && v.trim()) out[k] = v.trim();
  }
  return out;
}

/**
 * Fill prompt variables; unknown ones remain as {key} so the final prompt
 * explicitly says "to be completed" instead of guessing.
 */
export function fillTemplate(template: string, vars: Record<string, string>): { text: string; remaining: string[] } {
  const remaining = new Set<string>();
  const text = template.replace(/\{([a-zA-Z0-9_]+)\}/g, (m, k) => {
    if (vars[k]) return vars[k];
    remaining.add(k);
    return m;
  });
  return { text, remaining: [...remaining] };
}
