export type ToolCategory = 'text' | 'image' | 'video' | 'music' | 'code' | 'research' | 'productivity';
export type ToolPricing = 'free' | 'freemium' | 'paid';

export interface IndustryTool {
  id: string;
  name: string;
  url: string;
  category: ToolCategory;
  pricing: ToolPricing;
  description: string;
}

/** Curated directory (~40 tools). Descriptions are in French; category/pricing are localized in UI. */
export const TOOLS: IndustryTool[] = [
  // --- Texte / assistants ---
  { id: 'chatgpt', name: 'ChatGPT', url: 'https://chatgpt.com', category: 'text', pricing: 'freemium', description: 'Assistant généraliste d\u2019OpenAI (GPT-6).' },
  { id: 'claude', name: 'Claude', url: 'https://claude.ai', category: 'text', pricing: 'freemium', description: 'Rédaction longue, analyse et code (Anthropic).' },
  { id: 'gemini-app', name: 'Gemini', url: 'https://gemini.google.com', category: 'text', pricing: 'freemium', description: 'Assistant Google, multimodal, intégré à Workspace.' },
  { id: 'deepseek', name: 'DeepSeek', url: 'https://chat.deepseek.com', category: 'text', pricing: 'free', description: 'Raisonnement à très bas coût (V4.1 Flash).' },
  { id: 'mistral-le-chat', name: 'Le Chat', url: 'https://chat.mistral.ai', category: 'text', pricing: 'freemium', description: 'Assistant Mistral, européen, rapide.' },
  { id: 'perplexity', name: 'Perplexity', url: 'https://www.perplexity.ai', category: 'research', pricing: 'freemium', description: 'Recherche web avec sources citées.' },
  { id: 'notebooklm', name: 'NotebookLM', url: 'https://notebooklm.google.com', category: 'research', pricing: 'free', description: 'Synthèse de documents et podcasts à partir de sources.' },
  { id: 'openrouter', name: 'OpenRouter', url: 'https://openrouter.ai', category: 'text', pricing: 'freemium', description: 'Une seule clé API pour des centaines de modèles.' },
  { id: 'poe', name: 'Poe', url: 'https://poe.com', category: 'text', pricing: 'freemium', description: 'Accès multi-modèles de Quora.' },
  { id: 'copy-ai', name: 'Copy.ai', url: 'https://www.copy.ai', category: 'text', pricing: 'freemium', description: 'Génération de contenu marketing.' },
  { id: 'jasper', name: 'Jasper', url: 'https://www.jasper.ai', category: 'text', pricing: 'paid', description: 'Plateforme de contenu marketing.' },

  // --- Image ---
  { id: 'midjourney', name: 'Midjourney', url: 'https://www.midjourney.com', category: 'image', pricing: 'paid', description: 'Génération artistique de haute qualité.' },
  { id: 'dalle', name: 'DALL·E / GPT Image', url: 'https://openai.com/index/new-chatgpt-images-is-here/', category: 'image', pricing: 'freemium', description: 'Génération d\u2019images OpenAI.' },
  { id: 'nano-banana', name: 'Nano Banana (Gemini)', url: 'https://gemini.google.com', category: 'image', pricing: 'freemium', description: 'Génération/édition d\u2019images Google, très économe.' },
  { id: 'flux', name: 'FLUX', url: 'https://blackforestlabs.ai', category: 'image', pricing: 'freemium', description: 'Modèles d\u2019image open (Black Forest Labs).' },
  { id: 'leonardo', name: 'Leonardo.Ai', url: 'https://leonardo.ai', category: 'image', pricing: 'freemium', description: 'Génération d\u2019assets visuels de jeu.' },
  { id: 'ideogram', name: 'Ideogram', url: 'https://ideogram.ai', category: 'image', pricing: 'freemium', description: 'Génération d\u2019images avec typographie.' },
  { id: 'adobe-firefly', name: 'Adobe Firefly', url: 'https://firefly.adobe.com', category: 'image', pricing: 'freemium', description: 'Images commercialement sûres, intégrées à Adobe.' },
  { id: 'krea', name: 'Krea', url: 'https://www.krea.ai', category: 'image', pricing: 'freemium', description: 'Génération visuelle en temps réel.' },

  // --- Vidéo ---
  { id: 'sora', name: 'Sora', url: 'https://sora.com', category: 'video', pricing: 'paid', description: 'Génération vidéo OpenAI.' },
  { id: 'runway', name: 'Runway', url: 'https://runwayml.com', category: 'video', pricing: 'freemium', description: 'Génération et édition vidéo IA.' },
  { id: 'kling', name: 'Kling AI', url: 'https://klingai.com', category: 'video', pricing: 'freemium', description: 'Clips vidéo réalistes (Kuaishou).' },
  { id: 'veo', name: 'Veo', url: 'https://deepmind.google/models/veo/', category: 'video', pricing: 'paid', description: 'Génération vidéo Google DeepMind.' },
  { id: 'pika', name: 'Pika', url: 'https://pika.art', category: 'video', pricing: 'freemium', description: 'Effets vidéo créatifs.' },
  { id: 'heygen', name: 'HeyGen', url: 'https://www.heygen.com', category: 'video', pricing: 'freemium', description: 'Avatars et vidéos de présentation.' },
  { id: 'capcut', name: 'CapCut', url: 'https://www.capcut.com', category: 'video', pricing: 'freemium', description: 'Montage vidéo avec fonctions IA.' },
  { id: 'descript', name: 'Descript', url: 'https://www.descript.com', category: 'video', pricing: 'freemium', description: 'Montage basé sur la transcription.' },

  // --- Musique ---
  { id: 'suno', name: 'Suno', url: 'https://suno.com', category: 'music', pricing: 'freemium', description: 'Chansons complètes à partir d\u2019un texte.' },
  { id: 'udio', name: 'Udio', url: 'https://www.udio.com', category: 'music', pricing: 'freemium', description: 'Génération musicale de haute qualité.' },
  { id: 'elevenlabs', name: 'ElevenLabs', url: 'https://elevenlabs.io', category: 'music', pricing: 'freemium', description: 'Voix synthétiques et doublage.' },
  { id: 'lyria', name: 'Lyria', url: 'https://deepmind.google/models/lyria/', category: 'music', pricing: 'paid', description: 'Génération musicale Google.' },
  { id: 'mubert', name: 'Mubert', url: 'https://mubert.com', category: 'music', pricing: 'freemium', description: 'Création de musique libre de droits.' },

  // --- Code ---
  { id: 'cursor', name: 'Cursor', url: 'https://cursor.com', category: 'code', pricing: 'freemium', description: 'Éditeur de code piloté par IA.' },
  { id: 'github-copilot', name: 'GitHub Copilot', url: 'https://github.com/features/copilot', category: 'code', pricing: 'freemium', description: 'Assistant de code dans l\u2019IDE et GitHub.' },
  { id: 'v0', name: 'v0', url: 'https://v0.dev', category: 'code', pricing: 'freemium', description: 'Génération d\u2019interfaces React/Vercel.' },
  { id: 'bolt', name: 'Bolt.new', url: 'https://bolt.new', category: 'code', pricing: 'freemium', description: 'Création d\u2019applications web complètes.' },
  { id: 'lovable', name: 'Lovable', url: 'https://lovable.dev', category: 'code', pricing: 'freemium', description: 'Applications full-stack à partir d\u2019une description.' },
  { id: 'replit', name: 'Replit', url: 'https://replit.com', category: 'code', pricing: 'freemium', description: 'Environnement de développement assisté par IA.' },

  // --- Productivité ---
  { id: 'notion-ai', name: 'Notion AI', url: 'https://www.notion.com', category: 'productivity', pricing: 'paid', description: 'Notes et documents augmentés par IA.' },
  { id: 'gamma', name: 'Gamma', url: 'https://gamma.app', category: 'productivity', pricing: 'freemium', description: 'Présentations et documents générés.' },
  { id: 'otter', name: 'Otter.ai', url: 'https://otter.ai', category: 'productivity', pricing: 'freemium', description: 'Transcription de réunions.' },
  { id: 'fathom', name: 'Fathom', url: 'https://fathom.video', category: 'productivity', pricing: 'freemium', description: 'Compte rendu automatique de visioconférences.' },
  { id: 'n8n', name: 'n8n', url: 'https://n8n.io', category: 'productivity', pricing: 'freemium', description: 'Automatisation de workflows avec IA.' },
  { id: 'make', name: 'Make', url: 'https://www.make.com', category: 'productivity', pricing: 'freemium', description: 'Automatisation no-code.' },
];
