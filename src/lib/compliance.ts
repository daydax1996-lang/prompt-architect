/**
 * Compliance / legal knowledge base.
 *
 * We cannot be legally exhaustive, so we surface the key points a user must
 * know when building a tool on top of an AI provider: data residency, training
 * on your data, retention, DPA, and the applicable regulations (GDPR, AI Act,
 * CCPA...). Flags are shown as coloured badges in the UI; the explanations are
 * synthetic and clearly labelled as indicative, not legal advice.
 */

export type Region = 'EU' | 'US' | 'CH' | 'UK' | 'CA' | 'APAC' | 'GLOBAL';

/** Legal profiles the user can pick (EU/RGPD by default; Québec/Loi 25 available). */
export type LegalProfile = 'eu' | 'qc' | 'us';

export const LEGAL_PROFILES: { id: LegalProfile; label: string }[] = [
  { id: 'eu', label: 'UE — RGPD' },
  { id: 'qc', label: 'Canada / Québec — Loi 25 (QC) + LPRPDE' },
  { id: 'us', label: 'États-Unis' },
];

/**
 * Residency tone: never show "Hors UE" as GREEN for a Québec user — show
 * neutral/informative instead (the data may not be in Québec).
 */
export function residencyBadge(providerId: string, profile: LegalProfile): { label: string; tone: 'good' | 'warn' | 'neutral'; title: string } {
  const c = complianceFor(providerId);
  const eu = !!c?.dataResidencyEU;
  if (profile === 'qc') {
    return {
      label: 'Résidence Québec ?',
      tone: 'warn',
      title: 'Aucune garantie de résidence des données au Québec pour ce fournisseur — à vérifier (Loi 25).',
    };
  }
  if (profile === 'us') {
    return { label: 'Résidence US', tone: eu ? 'good' : 'warn', title: 'Vérifier la région de traitement.' };
  }
  return { label: eu ? 'Résidence UE' : 'Hors UE', tone: eu ? 'good' : 'warn', title: eu ? 'Option de résidence UE disponible selon le palier.' : 'Pas de résidence UE publiée.' };
}

export interface ProviderCompliance {
  /** short id matching server providers ids where possible */
  id: string;
  label: string;
  jurisdiction: string;
  regions: Region[];
  gdpr: 'yes' | 'partial' | 'unknown';
  dataResidencyEU: boolean;
  trainingOnData: 'no' | 'paid-only' | 'free-tier' | 'unknown';
  retention: string;
  dpa: boolean;
  aiAct: 'yes' | 'partial' | 'unknown';
  certifications: string[];
  notes: string;
}

export const COMPLIANCE: ProviderCompliance[] = [
  {
    id: 'gemini', label: 'Google Gemini (API)', jurisdiction: 'États-Unis (Google LLC)',
    regions: ['GLOBAL', 'EU', 'US'],
    gdpr: 'partial', dataResidencyEU: true,
    trainingOnData: 'free-tier',
    retention: '55 jours (journalisation anti-abus) ; pas de rétention garantie sur le free tier',
    dpa: true, aiAct: 'partial', certifications: ['ISO 27001', 'SOC 2'],
    notes: 'API Developer (AI Studio) : pas de résidence économique UE garantie ; le free tier peut être relu par des humains → requiert le palier payant. La résidence UE (endpoint eu / europe-west) existe sur Vertex AI / Gemini Enterprise.',
  },
  {
    id: 'groq', label: 'Groq (Whisper)', jurisdiction: 'États-Unis (Groq, Inc.)',
    regions: ['US', 'GLOBAL'],
    gdpr: 'partial', dataResidencyEU: false,
    trainingOnData: 'no',
    retention: '0 par défaut ; logs jusqu\u2019à 30 jours ; ZDR activable dans les Data Controls',
    dpa: true, aiAct: 'partial', certifications: ['SOC 2 Type II'],
    notes: 'Données stockées aux USA (buckets GCP US). Pas d\u2019entraînement sur les entrées/sorties. Pour la production, activer ZDR et signer le DPA ; hébergement régional sur accord entreprise.',
  },
  {
    id: 'deepseek', label: 'DeepSeek (API)', jurisdiction: 'Chine (Hangzhou DeepSeek)',
    regions: ['GLOBAL'],
    gdpr: 'unknown', dataResidencyEU: false,
    trainingOnData: 'unknown',
    retention: 'non établi publiquement (hors UE)',
    dpa: false, aiAct: 'unknown', certifications: [],
    notes: 'Hébergement hors UE/US. Protection des données à vérifier au cas par cas ; à éviter pour des données personnelles ou sensibles en Europe.',
  },
  {
    id: 'openai', label: 'OpenAI (API)', jurisdiction: 'États-Unis (OpenAI)',
    regions: ['US', 'GLOBAL'],
    gdpr: 'partial', dataResidencyEU: false,
    trainingOnData: 'no',
    retention: '0 par défaut (API, hors logs anti-abus ~30 j) ; résidence UE sur demande/Enterprise',
    dpa: true, aiAct: 'partial', certifications: ['SOC 2', 'ISO 27001'],
    notes: 'API payante : pas d\u2019entraînement sur les données. Résidence régionale possible sur certains plans/Enterprise.',
  },
  {
    id: 'anthropic', label: 'Anthropic (Claude API)', jurisdiction: 'États-Unis (Anthropic)',
    regions: ['US', 'GLOBAL'],
    gdpr: 'partial', dataResidencyEU: false,
    trainingOnData: 'no',
    retention: '0 par défaut (sauf usage politique de rétention) ; ~30 j max',
    dpa: true, aiAct: 'partial', certifications: ['SOC 2', 'ISO 42001'],
    notes: 'Pas d\u2019entraînement sur les données API par défaut ; résidence UE non proposée en standard.',
  },
  {
    id: 'qwen', label: 'Alibaba Qwen (via OpenRouter)', jurisdiction: 'Chine / États-Unis (route OpenRouter)',
    regions: ['GLOBAL'],
    gdpr: 'unknown', dataResidencyEU: false,
    trainingOnData: 'unknown', retention: 'variable selon le routeur (OpenRouter)',
    dpa: false, aiAct: 'unknown', certifications: [],
    notes: 'Modèles open weights (MIT/Apache) : auto-hébergeables pour garder la maîtrise des données. Sinon dépend du routeur.',
  },
  {
    id: 'zai', label: 'Z.ai GLM (via OpenRouter)', jurisdiction: 'Chine / États-Unis (route OpenRouter)',
    regions: ['GLOBAL'],
    gdpr: 'unknown', dataResidencyEU: false,
    trainingOnData: 'unknown', retention: 'variable selon le routeur (OpenRouter)',
    dpa: false, aiAct: 'unknown', certifications: [],
    notes: 'Modèles open weights : hébergement souverain possible. Via routeur, vérifier le DPA du routeur.',
  },
  {
    id: 'mistral', label: 'Mistral (API)', jurisdiction: 'France (UE)',
    regions: ['EU', 'GLOBAL'],
    gdpr: 'yes', dataResidencyEU: true,
    trainingOnData: 'no',
    retention: 'rétention courte, pas d\u2019entraînement sur l\u2019API',
    dpa: true, aiAct: 'partial', certifications: ['ISO 27001', 'SOC 2'],
    notes: 'Fournisseur européen : meilleur profil RGPD/résidence UE. Recommandé pour les données personnelles en Europe.',
  },
  {
    id: 'moonshot', label: 'Moonshot Kimi (via OpenRouter)', jurisdiction: 'Chine / États-Unis (route OpenRouter)',
    regions: ['GLOBAL'],
    gdpr: 'unknown', dataResidencyEU: false,
    trainingOnData: 'unknown', retention: 'variable selon le routeur (OpenRouter)',
    dpa: false, aiAct: 'unknown', certifications: [],
    notes: 'Modèles open weights : hébergement souverain possible. Via routeur, vérifier le DPA du routeur.',
  },
];

export function complianceFor(providerOrModelId: string): ProviderCompliance | undefined {
  const s = providerOrModelId.toLowerCase();
  return COMPLIANCE.find(c => s.includes(c.id) || (c.id === 'xai' && s.includes('grok')));
}

/** The primary provider whose compliance applies to a model id (openrouter ids look like "vendor/model"). */
export function providerKeyOf(modelId: string): string {
  const s = modelId.toLowerCase();
  if (s.includes('gemini') || s.includes('lyria') || s.includes('veo') || s.includes('gemma')) return 'gemini';
  if (s.includes('deepseek')) return 'deepseek';
  if (s.includes('grok')) return 'xai';
  if (s.includes('llama') || s.includes('whisper') || s.includes('groq')) return 'groq';
  if (s.includes('claude')) return 'anthropic';
  if (s.includes('gpt') || s.includes('openai')) return 'openai';
  if (s.includes('qwen')) return 'qwen';
  if (s.includes('glm')) return 'zai';
  if (s.includes('mistral') || s.includes('mixtral')) return 'mistral';
  if (s.includes('kimi') || s.includes('moonshot')) return 'moonshot';
  return 'unknown';
}

export type ComplianceTone = 'good' | 'warn' | 'bad' | 'neutral';

export interface ComplianceBadge {
  label: string;
  tone: ComplianceTone;
  title: string;
}

/** Short badges for a model/provider, used in the UI (Référence + Comparer). */
export function complianceBadges(modelId: string): ComplianceBadge[] {
  const key = providerKeyOf(modelId);
  const c = complianceFor(key);
  if (!c) return [{ label: 'Données non vérifiées', tone: 'neutral', title: 'Fournisseur non référencé dans la base de conformité' }];
  const badges: ComplianceBadge[] = [];
  badges.push({
    label: 'RGPD',
    tone: c.gdpr === 'yes' ? 'good' : c.gdpr === 'partial' ? 'warn' : 'neutral',
    title: `Conformité RGPD : ${c.gdpr === 'yes' ? 'oui' : c.gdpr === 'partial' ? 'partielle / sous conditions' : 'inconnue'}. ${c.notes}`,
  });
  badges.push({
    label: c.dataResidencyEU ? 'Résidence UE' : 'Hors UE',
    tone: c.dataResidencyEU ? 'good' : 'warn',
    title: c.dataResidencyEU ? 'Des options de résidence UE existent (selon le palier / l\u2019endpoint).' : 'Pas de résidence UE publiée.',
  });
  badges.push({
    label: c.trainingOnData === 'no' ? 'Pas d\u2019entraînement' : c.trainingOnData === 'free-tier' ? 'Entraîn. free tier' : c.trainingOnData === 'paid-only' ? 'Entraîn. payant' : 'Entraîn. ?',
    tone: c.trainingOnData === 'no' ? 'good' : c.trainingOnData === 'free-tier' ? 'bad' : 'warn',
    title: c.trainingOnData === 'free-tier'
      ? 'Sur le free tier, les données peuvent être utilisées pour améliorer les produits (et relues par des humains).'
      : 'Utilisation des données pour l\u2019entraînement.',
  });
  if (c.aiAct !== 'unknown') {
    badges.push({
      label: 'AI Act',
      tone: 'good',
      title: 'Obligations liées au règlement européen sur l\u2019IA (AI Act) — évaluation au cas par cas.',
    });
  }
  return badges;
}

/** Legal warnings to surface in a recommendation for a given task. */
export function legalWarnings(task: string, modelId?: string): string[] {
  const s = task.toLowerCase();
  const out: string[] = [];
  const hasPersonal = /\b(donn[ée]es personnelles?|rgpd|gdpr|sant[ée]|patient|client|e-?mail|adresse|identit[ée]|cv|r[ée]sum[ée]|paie|financ|banque|mineur|enfant)\b/.test(s);
  if (hasPersonal) {
    out.push('Données personnelles détectées : privilégiez un fournisseur avec DPA + résidence UE (Vertex EU, Groq avec ZDR) et évitez le free tier pour toute donnée réelle.');
    out.push('Documentez la base légale (consentement, contrat…), la durée de conservation et le droit d\u2019opposition (RGPD art. 6, 17).');
  }
  if (/\b(contenu|article|texte|image|son|musique|vid[ée]o)\b/.test(s)) {
    out.push('Droits d\u2019auteur : vérifiez la licence du contenu généré et mentionnez l\u2019IA (transparence AI Act).');
  }
  if (/\b(decision|recrutement|cr[ée]dit|scoring|classement|allocation|sant[ée])\b/.test(s)) {
    out.push('Système à haut risque potentiel (AI Act) : évaluation d\u2019impact, supervision humaine et journalisation requises.');
  }
  if (/\b(marque|logo|brevet|plagiat|publicit[ée])\b/.test(s)) {
    out.push('Vérifiez la propriété intellectuelle et le droit de la publicité (allégations, mentions).');
  }
  if (/\b(vid[ée]o|pub|publicit[ée]|photo|image|visuel|affiche|contenu|g[ée]n[ée]r)\b/.test(s)) {
    out.push('Droits à l\u2019image & CGU commerciales : vérifiez que le fournisseur autorise l\u2019usage commercial des sorties IA et n\u2019utilise pas vos données pour s\u2019entraîner (palier payant recommandé).');
    out.push('Si des personnes apparaissent : consentement image requis (personnage généré = préciser qu\u2019il est fictif ; personne réelle = autorisation écrite).');
  }
  if (modelId) {
    const c = complianceFor(providerKeyOf(modelId));
    if (c) {
      if (c.trainingOnData === 'free-tier') out.push(`Le free tier de ${c.label} peut utiliser vos données pour s\u2019améliorer : passez au palier payant pour des données sensibles.`);
      if (!c.dataResidencyEU) out.push(`${c.label} ne garantit pas de résidence UE dans son offre standard.`);
    }
  }
  return out;
}
