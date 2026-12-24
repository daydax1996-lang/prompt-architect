/**
 * Production pack export + structured final prompt (media).
 * Builds, for each deliverable: reference image prompt, video prompt,
 * duration, aspect ratio and a ready-to-paste ffmpeg command.
 */

import type { PrecisionQuestion } from './brief';

export interface StoryboardScene {
  index: number;
  action: string; // 1 action per shot
  durationSec: number;
}

export interface Deliverable {
  id: string;
  title: string;
  durationSec: number;
  format: string;
  aspectRatio: string;
  storyboard: StoryboardScene[];
}

export interface ProductionPackInput {
  brand: string;
  product: string;
  setting: string;
  human: boolean;
  dialogue: string;
  format: string;
  language: string;
  /** number of deliverables */
  count: number;
  /** duration of one deliverable in seconds */
  durationSec: number;
}

/** Build `count` deliverables with a short 3–4 shot storyboard (1 action per shot). */
export function buildDeliverables(i: ProductionPackInput): Deliverable[] {
  const out: Deliverable[] = [];
  const n = Math.max(1, Math.min(12, i.count));
  const shots = 3;
  const per = Math.max(2, Math.round(i.durationSec / shots));
  for (let k = 0; k < n; k++) {
    const idx = k + 1;
    out.push({
      id: `vid-${idx}`,
      title: `${i.product || 'Produit'} — ${k === 0 ? 'hero' : `variante ${idx}`}`,
      durationSec: i.durationSec,
      format: 'mp4',
      aspectRatio: i.format || '9:16',
      storyboard: [
        { index: 1, action: `Shot d'ouverture : ${i.setting || 'studio'} + ${i.product || 'produit'} en plan serré, lumière naturelle.`, durationSec: per },
        { index: 2, action: i.human ? `Plan humain : utilisation du ${i.product || 'produit'}, action unique (aucun dialogue).` : `Détail produit : geste simple, ${i.dialogue === 'aucun dialogue' ? 'aucun dialogue' : i.dialogue}.`, durationSec: per },
        { index: 3, action: `Plan final : ${i.product || 'produit'} + message clé (texte lisible en ${i.language || 'français'}).`, durationSec: Math.max(1, i.durationSec - 2 * per) },
      ],
    });
  }
  return out;
}

/** Prompt for the reference image (image-first guidance). */
export function buildReferenceImagePrompt(i: ProductionPackInput): string {
  return `Photo publicitaire réaliste, style pub moderne, lumière naturelle douce, produit : ${i.product || '{produit}'}, décor : ${i.setting || '{décors}'}, format ${i.format || '{format}'}. Produit net et cohérent, aucune marque inventée, aucun texte lisible sur l'étiquette.`;
}

/** Prompt for the video (image → video). */
export function buildVideoPrompt(i: ProductionPackInput, d: Deliverable): string {
  const shots = d.storyboard.map(s => `${s.index}. ${s.action} (${s.durationSec}s)`).join(' ');
  return `Générer une vidéo publicitaire réaliste à partir de l'image de référence. Durée : ${d.durationSec}s, format ${d.aspectRatio}, mouvement de caméra fluide, lumière naturelle, cohérence produit. ${shots} Ne pas inventer de marque ni de texte lisible sur les étiquettes.`;
}

/** Ready-to-paste ffmpeg command: concat segments → mp4 with social aspect ratio. */
export function buildFfmpegCommand(d: Deliverable, segmentsFile = `segments-${d.id}.txt`, out = `${d.id}.mp4`): string {
  const [w, h] = d.aspectRatio === '9:16' ? [1080, 1920] : d.aspectRatio === '1:1' ? [1080, 1080] : [1920, 1080];
  return `ffmpeg -f concat -safe 0 -i ${segmentsFile} -vf "scale=${w}:${h}:force_original_aspect_ratio=decrease,pad=${w}:${h}:(ow-iw)/2:(oh-ih)/2" -c:v libx264 -pix_fmt yuv420p ${out}`;
}

/** Full production pack as text (copy-paste) — one block per deliverable. */
export function buildProductionPack(pack: { input: ProductionPackInput; deliverables: Deliverable[]; missing: string[] }): string {
  const { input, deliverables, missing } = pack;
  const lines: string[] = [];
  lines.push(`# Pack de production — ${input.brand || 'sans marque'} (${deliverables.length} livrable(s), ${input.durationSec}s, ${input.format})`);
  lines.push('');
  lines.push(`## Image de référence (à générer en premier)`);
  lines.push(buildReferenceImagePrompt(input));
  lines.push('');
  deliverables.forEach((d, k) => {
    lines.push(`## ${k + 1}. ${d.title} — ${d.durationSec}s · ${d.aspectRatio}`);
    lines.push('### Prompt vidéo');
    lines.push(buildVideoPrompt(input, d));
    lines.push('### Storyboard');
    d.storyboard.forEach(s => lines.push(`- Plan ${s.index} (${s.durationSec}s) : ${s.action}`));
    lines.push('### Montage (ffmpeg)');
    lines.push('```bash');
    lines.push(buildFfmpegCommand(d));
    lines.push('```');
    lines.push('');
  });
  if (missing.length) {
    lines.push(`## Précisions à compléter avant génération : ${missing.join(', ')}`);
  }
  return lines.join('\n');
}

/** Final prompt (structured) — includes context, storyboard, rendering constraints, missing vars. */
export function buildFinalPrompt(i: ProductionPackInput, missingKeys: string[]): string {
  const lines: string[] = [];
  lines.push('### Contexte');
  lines.push(`- Produit / marque : ${i.product || '{produit}'}${i.brand ? ` (${i.brand})` : ''}`);
  lines.push(`- Décor : ${i.setting || '{décors}'}`);
  lines.push(`- Présence humaine : ${i.human ? 'oui' : 'non'}`);
  lines.push(`- Dialogue : ${i.dialogue || 'aucun'}`);
  lines.push(`- Format : ${i.format || '{format}'}, durée cible : ${i.durationSec || '{duree}'}s, langue : ${i.language || 'français'}`);
  lines.push(`- Nombre de livrables : ${i.count || '{nb_videos}'}`);
  lines.push('');
  lines.push('### Storyboard (3–4 plans max, 1 action par plan)');
  lines.push('1. Ouverture : plan serré sur le produit, lumière naturelle.');
  lines.push('2. Action : geste unique (utilisation / détail produit).');
  lines.push('3. Final : produit + message clé lisible.');
  lines.push('');
  lines.push('### Contraintes de rendu');
  lines.push('- Style publicité réaliste, lumière naturelle, cohérence produit à chaque plan.');
  lines.push('- Pas de dialogue, pas de watermark, respect du format et de la durée.');
  lines.push('');
  lines.push('### Garde-fous');
  lines.push('- Ne pas inventer de marque ni de texte lisible sur les étiquettes.');
  if (missingKeys.length) {
    lines.push('');
    lines.push('### Précisions à compléter');
    lines.push(missingKeys.map(k => `- {${k}} : à préciser`).join('\n'));
  }
  return lines.join('\n');
}

/** Variable names kept in the prompt for missing critical answers. */
export const VARIABLE_ALIASES: Record<string, string> = {
  produit: 'produit', decors: 'décors', duree: 'durée', nb_videos: 'nb_videos', budget: 'budget', format: 'format', langue: 'langue',
};

/** Default budget cap (USD) when the user has not entered one. */
export const DEFAULT_BUDGET_CAP_USD = 50;
export const DEFAULT_RETAKE_PCT = 0.30;
export const DEFAULT_RESERVE_PCT = 0.10;

/** Human label for a precision question (use the right language). */
export function questionLabel(q: PrecisionQuestion, lang: string): string {
  return lang === 'en' ? q.labelEn : q.labelFr;
}
