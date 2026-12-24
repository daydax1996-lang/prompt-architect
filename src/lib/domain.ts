/**
 * Domain classification of the user's need.
 *
 * The tool is not only for "building an app": the user may want to create
 * music, an image/photo, a text/content, a video, a transcription, etc.
 * Each domain drives: the mockup prompt, the roadmap steps, the tools to
 * recommend and the model choice.
 */

export type Domain = 'app' | 'music' | 'image' | 'text' | 'video' | 'audio' | 'website';

export interface DomainInfo {
  domain: Domain;
  label: string;
  confidence: number;
}

interface DomainRule {
  domain: Domain;
  patterns: RegExp[];
  weight: number;
}

const RULES: DomainRule[] = [
  {
    domain: 'music',
    weight: 6,
    patterns: [
      /\b(musique|morceau|chanson|composer|composition|beat|m[ée]lodie|instrumental|paroles|lyrics|jazz|rock|rap|pop|reggae|m[ée]tal|classique|[ée]lectro|ambiance sonore|track)\b/,
      /\b(song|music|melody|beat|lyrics)\b/,
    ],
  },
  {
    domain: 'website',
    weight: 4,
    patterns: [/\b(site|landing|page web|site vitrine|page d['’]accueil|portfolio|blog|vitrine)\b/],
  },
  {
    domain: 'app',
    weight: 4,
    patterns: [/\b(application|appli|app|saas|webapp|plateforme|dashboard|tableau de bord|back-?office|outil interne|logiciel)\b/],
  },
  {
    domain: 'image',
    weight: 5,
    patterns: [/\b(image|photo|visuel|logo|illustration|affiche|poster|pochette|dessin|banni[èe]re|banner|artwork|couverture)\b/],
  },
  {
    domain: 'video',
    weight: 5,
    patterns: [/\b(vid[ée]o|vid[ée]os|clip|film|montage|animation|court-m[ée]trage|reel|reels|tiktok|motion|pub|publicitaire|publicit[ée]|spot|storyboard)\b/],
  },
  {
    domain: 'audio',
    weight: 4,
    patterns: [/\b(transcri|transcription|dict[ée]e|enregistrement|podcast|voix off|vocal|audio|speech)\b/],
  },
  {
    domain: 'text',
    weight: 3,
    patterns: [/\b(texte|r[ée]diger|r[ée]daction|article|email|e-mail|post|r[ée]sum[ée]|summary|tradui|traduction|lettre|script|r[ée]ponse|copie|prsentation|pr[ée]sentation|brief|plan)\b/],
  },
];

/** Return the most probable domain for a task. */
export function classifyDomain(task: string): DomainInfo {
  const s = task.toLowerCase();
  const scores = new Map<Domain, number>();
  for (const rule of RULES) {
    let hits = 0;
    for (const re of rule.patterns) if (re.test(s)) hits++;
    if (hits > 0) scores.set(rule.domain, (scores.get(rule.domain) ?? 0) + hits * rule.weight);
  }
  if (!scores.size) {
    // default: text if it looks like a writing task, otherwise app
    return { domain: 'text', label: 'Texte / contenu', confidence: 0.3 };
  }
  const [domain, score] = [...scores.entries()].sort((a, b) => b[1] - a[1])[0];
  const total = [...scores.values()].reduce((a, b) => a + b, 0);
  return { domain, label: DOMAIN_LABELS[domain], confidence: Math.min(1, score / total) };
}

export const DOMAIN_LABELS: Record<Domain, string> = {
  app: 'Application / web app',
  website: 'Site / page web',
  music: 'Musique',
  image: 'Image / photo',
  text: 'Texte / contenu',
  video: 'Vidéo',
  audio: 'Audio / transcription',
};

/** All domains that match a task (multi-domain: e.g. app + image). */
export function classifyDomains(task: string): DomainInfo[] {
  const s = task.toLowerCase();
  const scores: { domain: Domain; score: number }[] = [];
  for (const rule of RULES) {
    let hits = 0;
    for (const re of rule.patterns) if (re.test(s)) hits++;
    if (hits > 0) scores.push({ domain: rule.domain, score: hits * rule.weight });
  }
  if (!scores.length) return [{ domain: 'text', label: DOMAIN_LABELS.text, confidence: 0.3 }];
  const total = scores.reduce((a, b) => a + b.score, 0);
  return scores
    .sort((a, b) => b.score - a.score)
    .map(x => ({ domain: x.domain, label: DOMAIN_LABELS[x.domain], confidence: Math.min(1, x.score / total) }));
}

/** Main domain = the strongest; secondary = others above a threshold. */
export function pickDomains(task: string): Domain[] {
  const all = classifyDomains(task);
  const main = all[0]?.domain ?? 'text';
  const secondary = all.slice(1).filter(d => d.confidence >= 0.25).map(d => d.domain);
  return [main, ...secondary].slice(0, 3);
}

/** UI copy (FR/EN/ES) key for the domain title. */
export function domainKey(d: Domain): string {
  return d;
}
