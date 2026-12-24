/**
 * Curated knowledge base of "build platforms" recommended when the user's task
 * implies building/deploying something (web page, app, backend, database, AI).
 *
 * Each entry is intentionally synthetic: quality, pricing, limits, plans —
 * enough to anticipate the real cost of setting up and maintaining the stack.
 */

export type PlatformCategory =
  | 'hosting' | 'database' | 'backend' | 'ai' | 'nocode' | 'design' | 'payments' | 'automation'
  | 'agents' | 'music' | 'image' | 'video' | 'text' | 'audio';

export interface PlatformPlan {
  name: string;
  price: string;
  note?: string;
}

export interface Platform {
  id: string;
  name: string;
  url: string;
  category: PlatformCategory;
  /** short pitch (1 line) */
  summary: string;
  /** strength, 1..5 */
  quality: number;
  /** pricing model, 1 (cheap) .. 5 (expensive) */
  costLevel: number;
  pricing: string;
  plans: PlatformPlan[];
  limits: string;
  /** free tier available? */
  freeTier: boolean;
  /** small intents for which the platform fits (e.g. 'page', 'app', 'db', 'auth') */
  fits: string[];
}

export const PLATFORMS: Platform[] = [
  // ---------------- Hosting / front ----------------
  {
    id: 'vercel', name: 'Vercel', url: 'https://vercel.com', category: 'hosting',
    summary: 'Hébergement front (Next.js, React) avec déploiement en un clic.',
    quality: 5, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Hobby', price: '0 $', note: 'usage perso' },
      { name: 'Pro', price: '20 $/mois', note: 'par utilisateur' },
      { name: 'Enterprise', price: 'sur devis' },
    ],
    limits: 'Hobby : bande passante mensuelle limitée, pas de usage commercial. Pro : 1 To d\u2019egress inclus.',
    freeTier: true,
    fits: ['page', 'app', 'front', 'web'],
  },
  {
    id: 'netlify', name: 'Netlify', url: 'https://www.netlify.com', category: 'hosting',
    summary: 'Hébergement statique/JAMstack avec formulaires et fonctions.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: '100 Go/mois' },
      { name: 'Pro', price: '19 $/mois' },
      { name: 'Business', price: '99 $/mois' },
    ],
    limits: 'Free : 100 Go de bande passante, 300 min de build/mois.',
    freeTier: true,
    fits: ['page', 'front', 'web'],
  },
  {
    id: 'cloudflare', name: 'Cloudflare Pages', url: 'https://pages.cloudflare.com', category: 'hosting',
    summary: 'Hébergement statique + Workers, très généreux et peu cher.',
    quality: 4, costLevel: 1, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'bande passante illimitée' },
      { name: 'Pro', price: '20 $/mois' },
    ],
    limits: 'Free : builds illimités, 100 000 requêtes/jour sur les Workers.',
    freeTier: true,
    fits: ['page', 'front', 'web'],
  },
  {
    id: 'render', name: 'Render', url: 'https://render.com', category: 'hosting',
    summary: 'Hébergement full-stack (web services, bases, cron).',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'services web + PostgreSQL' },
      { name: 'Starter', price: '7 $/mois' },
      { name: 'Pro', price: '19 $/mois' },
    ],
    limits: 'Free : le service s\u2019endort après inactivité ; bases PostgreSQL gratuites limitées.',
    freeTier: true,
    fits: ['app', 'backend', 'api'],
  },

  // ---------------- Database / backend ----------------
  {
    id: 'supabase', name: 'Supabase', url: 'https://supabase.com', category: 'backend',
    summary: 'Backend complet : Postgres, auth, stockage, API auto-générée.',
    quality: 5, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: '2 projets, pause après 1 sem.' },
      { name: 'Pro', price: '25 $/mois', note: '8 Go base inclus' },
      { name: 'Team', price: '599 $/mois' },
    ],
    limits: 'Free : 500 Mo de base, 1 Go de stockage, 2 Go de transfert ; projets mis en pause s\u2019ils sont inactifs.',
    freeTier: true,
    fits: ['db', 'backend', 'auth', 'api', 'app'],
  },
  {
    id: 'neon', name: 'Neon', url: 'https://neon.tech', category: 'database',
    summary: 'Postgres serverless, branchement de bases et autoscaling.',
    quality: 5, costLevel: 1, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: '0,5 Go stockage' },
      { name: 'Launch', price: '19 $/mois' },
      { name: 'Scale', price: '69 $/mois' },
    ],
    limits: 'Free : 0,5 Go de stockage, historique de 7 jours, limites de calcul mensuelles.',
    freeTier: true,
    fits: ['db', 'backend', 'api'],
  },
  {
    id: 'railway', name: 'Railway', url: 'https://railway.com', category: 'hosting',
    summary: 'Déploiement de backends et bases en conteneurs, simple et rapide.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Hobby', price: '5 $/mois', note: 'usage compris' },
      { name: 'Pro', price: '20 $/mois' },
    ],
    limits: 'Facturation à l\u2019usage (CPU/RAM) au-delà du crédit inclus.',
    freeTier: false,
    fits: ['app', 'backend', 'api'],
  },
  {
    id: 'firebase', name: 'Firebase', url: 'https://firebase.google.com', category: 'backend',
    summary: 'Écosystème Google : base NoSQL, auth, hébergement, fonctions.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Spark', price: '0 $', note: 'gratuit' },
      { name: 'Blaze', price: 'à l\u2019usage' },
    ],
    limits: 'Spark : quotas quotidiens bloquants ; Blaze facturé à l\u2019usage (peut coûter cher en cas d\u2019abus).',
    freeTier: true,
    fits: ['app', 'db', 'auth', 'backend'],
  },
  {
    id: 'pocketbase', name: 'PocketBase', url: 'https://pocketbase.io', category: 'backend',
    summary: 'Backend léger auto-hébergé (SQLite, auth, fichiers).',
    quality: 3, costLevel: 1, pricing: 'Open source',
    plans: [{ name: 'Self-host', price: '0 $', note: 'vous hébergez' }],
    limits: 'Vous gérez vous-même le serveur et les sauvegardes.',
    freeTier: true,
    fits: ['backend', 'auth', 'db'],
  },

  // ---------------- AI platforms / models ----------------
  {
    id: 'google-ai-studio', name: 'Google AI Studio', url: 'https://aistudio.google.com', category: 'ai',
    summary: 'Clé API Gemini et prototypes : texte, image, audio, transcription.',
    quality: 5, costLevel: 1, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'quotas limités' },
      { name: 'Pay as you go', price: '$0,25–4 /M tokens' },
    ],
    limits: 'Free tier : contenus utilisés pour améliorer les produits ; quotas par jour.',
    freeTier: true,
    fits: ['text', 'image', 'audio', 'chatbot', 'ai', 'transcribe', 'mockup'],
  },
  {
    id: 'deepseek', name: 'DeepSeek API', url: 'https://platform.deepseek.com', category: 'ai',
    summary: 'API OpenAI-compatible très économique : texte (V4.1 Flash), transcription (ASR), TTS.',
    quality: 4, costLevel: 1, pricing: 'Pay as you go',
    plans: [
      { name: 'API texte', price: '0,15–0,30 $/M in', note: 'tarif divisé par 2 hors pointe' },
      { name: 'ASR', price: '~0,11 $/h', note: 'WAV/OGG, ≤ 120 s' },
    ],
    limits: 'Pas de free tier permanent ; verbosité élevée à surveiller ; ASR limité à 2 min.',
    freeTier: false,
    fits: ['text', 'chatbot', 'ai', 'reasoning', 'audio', 'transcribe'],
  },
  {
    id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai', category: 'ai',
    summary: 'Une clé pour des centaines de modèles (Gemini, GPT, Claude, Qwen…).',
    quality: 4, costLevel: 1, pricing: 'Freemium',
    plans: [
      { name: 'Pay as you go', price: 'prix des modèles' },
      { name: 'Credits', price: 'à partir de 5 $' },
    ],
    limits: 'Frais de plateforme minimes ; certains modèles ont des limites de débit.',
    freeTier: false,
    fits: ['text', 'ai', 'chatbot'],
  },

  {
    id: 'groq', name: 'Groq (Whisper)', url: 'https://console.groq.com', category: 'ai',
    summary: 'Inférence LPU ultra-rapide : Whisper Large V3 Turbo à 0,04 $/h — la transcription la moins chère.',
    quality: 4, costLevel: 1, pricing: 'Pay as you go',
    plans: [
      { name: 'Free', price: '0 $', note: 'quota, 8k tokens/min' },
      { name: 'Whisper Turbo', price: '0,04 $/h audio' },
      { name: 'Whisper V3', price: '0,111 $/h audio' },
    ],
    limits: '10 s minimum facturé par requête ; fichiers ≤ 25 Mo (free) / 100 Mo (dev).',
    freeTier: true,
    fits: ['audio', 'transcribe', 'text', 'ai'],
  },
  // ---------------- Création de contenu : musique, image, vidéo, texte ----------------
  {
    id: 'suno', name: 'Suno', url: 'https://suno.com', category: 'music',
    summary: 'Génère des chansons complètes (paroles + voix + instrumental) à partir d\u2019un texte.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits quotidiens' },
      { name: 'Pro', price: '10 $/mois' },
      { name: 'Premier', price: '30 $/mois' },
    ],
    limits: 'Crédits mensuels pour générer ; usage commercial sur les plans payants.',
    freeTier: true,
    fits: ['music', 'song', 'audio'],
  },
  {
    id: 'udio', name: 'Udio', url: 'https://www.udio.com', category: 'music',
    summary: 'Génération musicale de haute qualité (chansons et instrumentaux).',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits limités' },
      { name: 'Standard', price: '10 $/mois' },
      { name: 'Pro', price: '30 $/mois' },
    ],
    limits: 'Crédits mensuels ; durée des morceaux limitée selon le plan.',
    freeTier: true,
    fits: ['music', 'song', 'audio'],
  },
  {
    id: 'elevenlabs', name: 'ElevenLabs', url: 'https://elevenlabs.io', category: 'music',
    summary: 'Voix synthétiques très réalistes, voix off et doublage.',
    quality: 5, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: '10k caractères/mois' },
      { name: 'Starter', price: '5 $/mois' },
      { name: 'Creator', price: '22 $/mois' },
    ],
    limits: 'Quota de caractères mensuel ; cloning de voix sur plans payants.',
    freeTier: true,
    fits: ['audio', 'voice', 'podcast', 'transcribe'],
  },
  {
    id: 'midjourney', name: 'Midjourney', url: 'https://www.midjourney.com', category: 'image',
    summary: 'Génération d\u2019images artistiques de très haute qualité.',
    quality: 5, costLevel: 3, pricing: 'Payant',
    plans: [
      { name: 'Basic', price: '10 $/mois' },
      { name: 'Standard', price: '30 $/mois' },
      { name: 'Pro', price: '60 $/mois' },
    ],
    limits: 'Pas d\u2019offre gratuite ; pas de génération commerciale sans plan payant.',
    freeTier: false,
    fits: ['image', 'photo', 'art'],
  },
  {
    id: 'ideogram', name: 'Ideogram', url: 'https://ideogram.ai', category: 'image',
    summary: 'Génération d\u2019images avec texte lisible (affiches, logos).',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits hebdo' },
      { name: 'Basic', price: '8 $/mois' },
      { name: 'Plus', price: '20 $/mois' },
    ],
    limits: 'Crédits hebdomadaires sur le plan gratuit.',
    freeTier: true,
    fits: ['image', 'logo', 'poster', 'design'],
  },
  {
    id: 'kling', name: 'Kling AI', url: 'https://klingai.com', category: 'video',
    summary: 'Clips vidéo réalistes générés à partir d\u2019un texte ou d\u2019une image.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits quotidiens' },
      { name: 'Standard', price: '10 $/mois' },
      { name: 'Pro', price: '37 $/mois' },
    ],
    limits: 'Crédits mensuels ; filigrane sur le plan gratuit.',
    freeTier: true,
    fits: ['video', 'clip'],
  },
  {
    id: 'runway', name: 'Runway', url: 'https://runwayml.com', category: 'video',
    summary: 'Génération et édition vidéo IA (texte → vidéo, montage).',
    quality: 5, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits uniques' },
      { name: 'Standard', price: '15 $/mois' },
      { name: 'Pro', price: '35 $/mois' },
    ],
    limits: 'Crédits mensuels de génération ; résolution limitée selon le plan.',
    freeTier: true,
    fits: ['video', 'clip'],
  },
  {
    id: 'chatgpt-content', name: 'ChatGPT', url: 'https://chatgpt.com', category: 'text',
    summary: 'Rédaction, résumés et brainstorming généralistes (OpenAI).',
    quality: 5, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Plus', price: '20 $/mois' },
    ],
    limits: 'Quota d\u2019usage par fenêtre sur le gratuit ; pas d\u2019API incluse.',
    freeTier: true,
    fits: ['text', 'redaction', 'resume', 'translation'],
  },
  {
    id: 'claude-content', name: 'Claude', url: 'https://claude.ai', category: 'text',
    summary: 'Rédaction longue, analyse et documents (Anthropic).',
    quality: 5, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Pro', price: '17–20 $/mois' },
    ],
    limits: 'Limites d\u2019usage toutes les 5 h et hebdomadaires sur le gratuit.',
    freeTier: true,
    fits: ['text', 'redaction', 'resume', 'translation'],
  },
  {
    id: 'elevenlabs-voice', name: 'ElevenLabs (transcription)', url: 'https://elevenlabs.io', category: 'audio',
    summary: 'Transcription (Scribe) et voix off.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Starter', price: '5 $/mois' },
    ],
    limits: 'Quota de caractères / minutes mensuel.',
    freeTier: true,
    fits: ['audio', 'transcribe', 'voice'],
  },

  // ---------------- No-code / builders ----------------
  {
    id: 'lovable', name: 'Lovable', url: 'https://lovable.dev', category: 'nocode',
    summary: 'Génère une application full-stack à partir d\u2019une description.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'crédits limités' },
      { name: 'Pro', price: '25 $/mois' },
      { name: 'Business', price: '50 $/mois' },
    ],
    limits: 'Crédits mensuels pour la génération ; le code exporté reste à héberger.',
    freeTier: true,
    fits: ['app', 'webapp', 'saas', 'build'],
  },
  {
    id: 'bolt', name: 'Bolt.new', url: 'https://bolt.new', category: 'nocode',
    summary: 'Applications web complètes générées dans le navigateur.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: 'tokens limités' },
      { name: 'Pro', price: '20 $/mois' },
    ],
    limits: 'Coût intégré aux jetons ; déploiement souvent via Netlify/Vercel.',
    freeTier: true,
    fits: ['app', 'webapp', 'saas', 'build'],
  },
  {
    id: 'v0', name: 'v0', url: 'https://v0.dev', category: 'nocode',
    summary: 'Génère des interfaces React/Tailwind (Vercel).',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Premium', price: '20 $/mois' },
    ],
    limits: 'Crédits de génération mensuels ; visuel pur, pas de backend.',
    freeTier: true,
    fits: ['page', 'front', 'ui', 'build'],
  },
  {
    id: 'framer', name: 'Framer', url: 'https://www.framer.com', category: 'design',
    summary: 'Création de sites vitrines avec animations, sans code.',
    quality: 4, costLevel: 2, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Site', price: '10 $/mois' },
      { name: 'Pro', price: '30 $/mois' },
    ],
    limits: 'Domaine personnalisé réservé aux plans payants.',
    freeTier: true,
    fits: ['page', 'site', 'landing', 'design'],
  },
  {
    id: 'webflow', name: 'Webflow', url: 'https://webflow.com', category: 'design',
    summary: 'Site CMS visuel professionnel.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Basic', price: '14 $/mois' },
      { name: 'CMS', price: '29 $/mois' },
    ],
    limits: 'Plan gratuit limité (2 pages, domaine webflow.io).',
    freeTier: true,
    fits: ['page', 'site', 'cms', 'design'],
  },

  // ---------------- Payments / automation ----------------
  {
    id: 'stripe', name: 'Stripe', url: 'https://stripe.com', category: 'payments',
    summary: 'Paiements en ligne, abonnements, factures.',
    quality: 5, costLevel: 2, pricing: 'Commission',
    plans: [{ name: 'Standard', price: '1,5% + 0,25 €', note: 'par transaction (zone euro)' }],
    limits: 'Pas d\u2019abonnement fixe ; frais par transaction ; KYC requis.',
    freeTier: true,
    fits: ['payment', 'payments', 'saas', 'shop'],
  },
  {
    id: 'n8n', name: 'n8n', url: 'https://n8n.io', category: 'automation',
    summary: 'Automatisation de workflows avec IA, auto-hébergeable.',
    quality: 4, costLevel: 2, pricing: 'Freemium / open source',
    plans: [
      { name: 'Community', price: '0 $', note: 'auto-hébergé' },
      { name: 'Starter', price: '20 $/mois', note: 'cloud' },
    ],
    limits: 'Cloud facturé au nombre d\u2019exécutions ; self-host = vous gérez le serveur.',
    freeTier: true,
    fits: ['automation', 'workflow', 'integration', 'ai'],
  },
  // ---------------- Coding agents (help build the thing itself) ----------------
  {
    id: 'opencode', name: 'OpenCode', url: 'https://opencode.ai', category: 'agents',
    summary: 'Agent de code open source, en terminal, multi-modèles (Claude, GPT, Gemini, open weights).',
    quality: 4, costLevel: 1, pricing: 'Open source / BYOK',
    plans: [
      { name: 'Open source', price: '0 $', note: 'vous fournissez la clé du modèle' },
      { name: 'Zen', price: 'à l\u2019usage', note: 'modèles fusionnés' },
    ],
    limits: 'Le coût réel vient des tokens du modèle choisi ; pas de free tier de tokens.',
    freeTier: true,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'claude-code', name: 'Claude Code', url: 'https://claude.com/claude-code', category: 'agents',
    summary: 'Agent de code Anthropic qui lit, modifie et exécute votre projet.',
    quality: 5, costLevel: 3, pricing: 'Abonnement / usage',
    plans: [
      { name: 'Pro', price: '20 $/mois' },
      { name: 'Max', price: '100–200 $/mois' },
      { name: 'API', price: 'à l\u2019usage' },
    ],
    limits: 'Limites d\u2019usage par fenêtre de 5 h et hebdomadaires sur les plans ; API facturée aux tokens.',
    freeTier: false,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'codex', name: 'Codex', url: 'https://chatgpt.com/codex', category: 'agents',
    summary: 'Agent de code OpenAI (ChatGPT) pour générer, corriger et refactoriser.',
    quality: 5, costLevel: 3, pricing: 'Abonnement / API',
    plans: [
      { name: 'ChatGPT Plus', price: '20 $/mois' },
      { name: 'API', price: 'à l\u2019usage' },
    ],
    limits: 'Quotas par plan ; l\u2019API facture les tokens du modèle choisi.',
    freeTier: false,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'cursor', name: 'Cursor', url: 'https://cursor.com', category: 'agents',
    summary: 'Éditeur de code (VS Code) avec agent intégré.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Hobby', price: '0 $' },
      { name: 'Pro', price: '20 $/mois' },
      { name: 'Business', price: '40 $/mois' },
    ],
    limits: 'Hobby : complétions et requêtes agent limitées ; Pro : quota mensuel puis usage.',
    freeTier: true,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'cline', name: 'Cline', url: 'https://cline.bot', category: 'agents',
    summary: 'Agent de code open source dans VS Code, compatible multi-fournisseurs.',
    quality: 4, costLevel: 1, pricing: 'Open source / BYOK',
    plans: [{ name: 'Open source', price: '0 $', note: 'clé du modèle à fournir' }],
    limits: 'Coût = tokens du modèle choisi ; vous contrôlez les approbations.',
    freeTier: true,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'aider', name: 'Aider', url: 'https://aider.chat', category: 'agents',
    summary: 'Agent de code en ligne de commande, édite votre dépôt git.',
    quality: 3, costLevel: 1, pricing: 'Open source / BYOK',
    plans: [{ name: 'Open source', price: '0 $', note: 'clé du modèle à fournir' }],
    limits: 'Coût = tokens du modèle ; demande un usage du terminal.',
    freeTier: true,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'windsurf', name: 'Windsurf', url: 'https://windsurf.com', category: 'agents',
    summary: 'IDE avec agent de code (Cascade).',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $' },
      { name: 'Pro', price: '15 $/mois' },
    ],
    limits: 'Crédits mensuels selon le plan.',
    freeTier: true,
    fits: ['app', 'code', 'dev', 'agent', 'build'],
  },
  {
    id: 'zapier', name: 'Zapier', url: 'https://zapier.com', category: 'automation',
    summary: 'Connecte des milliers d\u2019apps sans code.',
    quality: 4, costLevel: 3, pricing: 'Freemium',
    plans: [
      { name: 'Free', price: '0 $', note: '100 tâches/mois' },
      { name: 'Starter', price: '20 $/mois' },
    ],
    limits: 'Nombre de « tâches » mensuel limité selon le plan.',
    freeTier: true,
    fits: ['automation', 'workflow', 'integration'],
  },
];

/** Infer what the user seems to want to build from the task text. */
export function inferIntents(task: string): string[] {
  const s = task.toLowerCase();
  const rules: [RegExp, string][] = [
    [/\b(page|site|landing|vitrine|front|interface|web)\b/, 'page'],
    [/\b(application|appli|app|saas|webapp|plateforme|dashboard|outil)\b/, 'app'],
    [/\b(code|coder|programmer|d[ée]velopper|dev|script|fonction|api|int[ée]grer|refactor|corriger|bug)\b/, 'dev'],
    [/\b(base de donn[ée]es|database|postgres|sql|stockage|donn[ée]es)\b/, 'db'],
    [/\b(api|backend|serveur|auth|authentification|login|connexion)\b/, 'backend'],
    [/\b(chatbot|assistant|llm|ia|intelligence artificielle|texte|r[ée]sum[ée]|tradui|r[ée]dige)\b/, 'ai'],
    [/\b(paiement|abonnement|facture|e-?commerce|boutique|shop)\b/, 'payment'],
    [/\b(automatis|workflow|int[ée]gration|connecter)\b/, 'automation'],
    [/\b(image|visuel|logo|illustration|photo)\b/, 'image'],
    [/\b(audio|voice|voix|transcri|musique|son)\b/, 'audio'],
    [/\b(audio|voice|voix|dict[ée]e?|transcri|enregistr|micro)\b/, 'transcribe'],
    [/\b(vid[ée]o|filmer|clip|animation)\b/, 'video'],
  ];
  const intents = new Set<string>();
  for (const [re, intent] of rules) if (re.test(s)) intents.add(intent);
  // A "page" always implies hosting; an "app" implies hosting + backend
  if (intents.has('page')) intents.add('hosting');
  if (intents.has('app')) { intents.add('hosting'); intents.add('backend'); intents.add('dev'); }
  if (intents.has('db')) intents.add('backend');
  if (intents.has('dev')) intents.add('code');
  return Array.from(intents);
}

export interface PlatformReco {
  platform: Platform;
  score: number;
  reasons: string[];
}

/** Score platforms for the inferred intents (best first). */
export function recommendPlatforms(intents: string[], profile: 'economique' | 'rapide' | 'qualite' = 'economique'): PlatformReco[] {
  if (!intents.length) return [];
  const wanted = new Set(intents);
  const out: PlatformReco[] = [];
  for (const p of PLATFORMS) {
    const matches = p.fits.filter(f => wanted.has(f));
    if (!matches.length) continue;
    // base score: number of matched intents + quality
    let score = matches.length * 2 + p.quality * 0.5;
    // profile adjustments
    if (profile === 'economique') score += (6 - p.costLevel) * 0.6 + (p.freeTier ? 1 : 0);
    if (profile === 'qualite') score += p.quality * 0.8;
    if (profile === 'rapide') score += p.freeTier ? 0.5 : 0; // quick start = free tier / hosted
    out.push({
      platform: p,
      score,
      reasons: matches.map(m => `convient pour : ${m}`),
    });
  }
  out.sort((a, b) => b.score - a.score);
  return out.slice(0, 6);
}

/** Cost level as 1-5 dots/labels. */
export function costLabel(level: number): string {
  return '$'.repeat(Math.max(1, Math.min(5, Math.round(level))));
}
