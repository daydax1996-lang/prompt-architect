import { describe, it } from 'node:test';
import assert from 'node:assert/strict';
import { computeMediaCost, heroPlusVariantsCost, pilotCost, splitCosts, isPriceStale, priceAgeDays, resolveVariantPrice, findUsageProfile } from '../src/lib/media';
import { detectNeed, missingCritical, criticalKeys, fillTemplate, answersToVariables } from '../src/lib/brief';
import { buildDeliverables, buildFinalPrompt, buildFfmpegCommand, buildProductionPack, DEFAULT_BUDGET_CAP_USD } from '../src/lib/pack';
import { recommendByPhase, phaseUsageKind, phasesForDomains } from '../src/lib/phases';
import { getTranslation } from '../src/i18n';

describe('calculateur de segments vidéo', () => {
  const base = { videos: 3, segmentsPerVideo: 2, segmentDurationSec: 5, pricePerSecondUsd: 0.15, retakePct: 0.3, reservePct: 0.1, budgetCapUsd: 50 };

  it('segments = vidéos × segments × (1 + retake)', () => {
    const c = computeMediaCost(base);
    assert.equal(c.segmentCount, 3 * 2 * 1.3); // 7.8
    assert.equal(c.totalSeconds, 7.8 * 5); // 39 s
  });

  it('coût vidéo, réserve et total', () => {
    const c = computeMediaCost(base);
    assert.ok(Math.abs(c.videoCostUsd - 39 * 0.15) < 1e-9); // 5.85
    assert.ok(Math.abs(c.reserveUsd - 0.585) < 1e-9);
    assert.ok(Math.abs(c.mediaTotalUsd - 6.435) < 1e-9);
  });

  it('fait combien de vidéos sous le budget + écart', () => {
    const c = computeMediaCost(base);
    assert.equal(c.feasibleCount, 23); // floor(50 / (6.435/3)) = floor(23.3)
    assert.ok(c.budgetDeltaUsd > 0);
    assert.equal(c.shortfallUsd, 0);
  });

  it('budget serré → shortfall > 0 et pas de vidéos au-dessus du cap', () => {
    const c = computeMediaCost({ ...base, budgetCapUsd: 4 });
    assert.ok(c.shortfallUsd > 0);
    // delta = cap - total (< 0), shortfall = -delta → les deux s'annulent
    assert.ok(Math.abs(c.budgetDeltaUsd + c.shortfallUsd) < 1e-9);
    assert.ok(Math.abs(c.shortfallUsd - (c.mediaTotalUsd - 4)) < 1e-9);
    const feasible = computeMediaCost({ ...base, budgetCapUsd: 2 });
    assert.ok(feasible.feasibleCount >= 0);
  });

  it('hero + variantes : recyclage = coût d\u2019un seul hero', () => {
    const c = heroPlusVariantsCost(base, 4);
    assert.ok(c.mediaTotalUsd <= computeMediaCost(base).mediaTotalUsd);
    assert.ok(c.feasibleCount >= 5);
  });

  it('retake et réserve sont bornés', () => {
    const c = computeMediaCost({ ...base, retakePct: 5, reservePct: 9 });
    assert.equal(c.segmentCount, 3 * 2 * 1.8); // retake borné à 80 %
  });
});

describe('calculateur par clips (options audio/résolution, min facturable, voix, pilote)', () => {
  const base = { videos: 2, segmentsPerVideo: 2, segmentDurationSec: 5, pricePerSecondUsd: 0.08, retakePct: 0.3, reservePct: 0.1, budgetCapUsd: 25, imagesPerVideo: 1, imagePriceUsd: 0.004 };

  it('durée minimale facturable (Veo 8 s) : un clip de 5 s est facturé 8 s', () => {
    const c = computeMediaCost({ ...base, minDurationSec: 8 });
    // 2 × 2 × 1.3 = 5.2 clips × 8 s = 41.6 s (au lieu de 26 s)
    assert.ok(Math.abs(c.totalSeconds - 41.6) < 1e-9);
    assert.ok(Math.abs(c.videoCostUsd - 41.6 * 0.08) < 1e-9);
  });

  it('variante audio/résolution applique un prix plus élevé', () => {
    const veo = findUsageProfile('veo-fast')!;
    const silent = resolveVariantPrice(veo, '720p-silent').priceUsd;
    const withAudio = resolveVariantPrice(veo, '1080p-audio').priceUsd;
    assert.equal(silent, 0.08);
    assert.equal(withAudio, 0.12);
    assert.ok(computeMediaCost({ ...base, pricePerSecondUsd: withAudio }).mediaTotalUsd > 1.5 * computeMediaCost(base).mediaTotalUsd * 0.9);
  });

  it('voix off et sous-titres entrent dans le coût média', () => {
    const without = computeMediaCost(base);
    const withVoice = computeMediaCost({ ...base, speechPricePerMinuteUsd: 0.20, speechMinutesPerVideo: 0.33, subtitlePricePerMinuteUsd: 0.000667 });
    assert.ok(withVoice.speechCostUsd > 0);
    assert.ok(withVoice.mediaTotalUsd > without.mediaTotalUsd);
    // 2 vidéos × 0,33 min × 0,20 $ = 0,132 $ + sous-titres
    assert.ok(Math.abs(withVoice.speechCostUsd - (0.132 + 0.00044)) < 1e-6);
  });

  it('coût par vidéo livrée = total / nb vidéos', () => {
    const c = computeMediaCost(base);
    assert.ok(Math.abs(c.perVideoUsd - c.mediaTotalUsd / 2) < 1e-9);
  });

  it('budget serré détecté au-delà de 70 % du plafond', () => {
    const tight = computeMediaCost({ ...base, budgetCapUsd: 2 });
    assert.equal(tight.tightBudget, true);
    const comfortable = computeMediaCost({ ...base, budgetCapUsd: 100 });
    assert.equal(comfortable.tightBudget, false);
  });

  it('scénario pilote : 1 seul clip, sans retake', () => {
    const p = pilotCost(base);
    assert.ok(Math.abs(p.segmentCount - 1) < 1e-9);
    assert.ok(p.mediaTotalUsd < computeMediaCost(base).mediaTotalUsd);
  });

  it('badge prix périmé au-delà de 30 jours', () => {
    const now = new Date('2027-02-15T00:00:00Z');
    assert.equal(isPriceStale('2026-12-24', now), true);
    assert.equal(isPriceStale('2027-02-01', now), false);
    assert.ok(priceAgeDays('2026-12-24', new Date('2026-12-30T00:00:00Z')) >= 5);
  });
});

describe('séparation des coûts rédaction vs production', () => {
  it('somme = rédaction + média, parts cohérentes', () => {
    const s = splitCosts(0.01, 6.435);
    assert.ok(Math.abs(s.totalUsd - 6.445) < 1e-9);
    assert.ok(s.mediaShare > 0.99);
    assert.ok(s.redactionShare < 0.01);
    assert.ok(Math.abs(s.redactionShare + s.mediaShare - 1) < 1e-9);
  });
  it('total nul → parts 0 (pas de NaN)', () => {
    const s = splitCosts(0, 0);
    assert.equal(s.redactionShare, 0);
    assert.equal(s.mediaShare, 0);
  });
});

describe('détection du type de besoin', () => {
  it('détecte vidéo/publicité', () => {
    const d = detectNeed('Je veux 3 vidéos publicitaires pour un produit avec un budget serré');
    assert.ok(d.kind === 'video' || d.kind === 'mixte');
    assert.ok(d.confidence > 0.5);
  });
  it('détecte image, code, audio, texte', () => {
    assert.equal(detectNeed('générer un visuel photo pour une affiche').kind, 'image');
    assert.equal(detectNeed('développer une application web avec une API').kind, 'code');
    assert.equal(detectNeed('enregistrer la transcription audio d\u2019un podcast').kind, 'audio');
    assert.equal(detectNeed('rédiger un article de blog').kind, 'text');
  });
  it('mixte quand deux domaines proches', () => {
    const d = detectNeed('vidéo publicitaire avec des images photo');
    assert.ok(['video', 'mixte', 'image'].includes(d.kind));
  });
});

describe('précisions manquantes (manques)', () => {
  it('liste les clés critiques non répondues', () => {
    const k = detectNeed('3 vidéos publicitaires').kind;
    const crit = criticalKeys('video');
    assert.ok(crit.includes('produit'));
    const missing = missingCritical('video', { produit: 'Café bio' });
    assert.ok(!missing.includes('produit'));
    assert.ok(missing.includes('decors'));
    assert.equal(missing.length, crit.length - 1);
  });
  it('toutes répondues → aucun manque', () => {
    const answers: Record<string, string> = {};
    for (const k of criticalKeys('code')) answers[k] = 'x';
    assert.equal(missingCritical('code', answers).length, 0);
  });
  it('les variables non remplies restent en {clé}', () => {
    const tpl = 'Produit {produit} dans {decors}, budget {budget}';
    const { text, remaining } = fillTemplate(tpl, answersToVariables({ produit: 'Café' }));
    assert.ok(text.includes('Café'));
    assert.ok(remaining.sort().join(',') === 'budget,decors');
  });
});

describe('prompt final & pack de production', () => {
  const input = { brand: 'Bio', product: 'Café bio', setting: 'maison', human: true, dialogue: 'aucun dialogue', format: '9:16', language: 'français', count: 2, durationSec: 20 };

  it('3–4 plans max, 1 action par plan', () => {
    const ds = buildDeliverables(input);
    assert.equal(ds.length, 2);
    for (const d of ds) {
      assert.ok(d.storyboard.length >= 3 && d.storyboard.length <= 4);
      assert.equal(d.aspectRatio, '9:16');
    }
  });
  it('prompt final contient contexte, storyboard, contraintes, garde-fous, manques', () => {
    const p = buildFinalPrompt(input, ['budget']);
    assert.ok(p.includes('### Contexte'));
    assert.ok(p.includes('### Storyboard'));
    assert.ok(p.includes('### Contraintes de rendu'));
    assert.ok(p.includes('### Précisions à compléter'));
    assert.ok(p.includes('{budget}'));
    assert.ok(p.includes('Ne pas inventer de marque'));
  });
  it('commande ffmpeg prête à coller avec le bon format', () => {
    const d = buildDeliverables(input)[0];
    const cmd = buildFfmpegCommand(d);
    assert.ok(cmd.startsWith('ffmpeg -f concat'));
    assert.ok(cmd.includes('1080:1920'));
    assert.ok(cmd.endsWith('vid-1.mp4'));
  });
  it('pack complet : image de référence + prompt vidéo + storyboard + ffmpeg', () => {
    const pack = buildProductionPack({ input, deliverables: buildDeliverables(input), missing: ['budget'] });
    assert.ok(pack.includes('Image de référence'));
    assert.ok(pack.includes('Prompt vidéo'));
    assert.ok(pack.includes('ffmpeg -f concat'));
    assert.ok(pack.includes('Précisions à compléter'));
  });
});

describe('plan par phases (correction 3.1)', () => {
  it('une phase vidéo pointe un type d\u2019outil médias ou d\u2019édition, jamais un LLM pour générer', () => {
    const phases = phasesForDomains(['video']);
    const kinds = phases.map(p => phaseUsageKind(p.id, 'video'));
    assert.ok(kinds.includes('text')); // rédaction
    assert.ok(kinds.includes('image')); // image de référence
    assert.ok(kinds.includes('video')); // segments vidéo
    assert.ok(kinds.includes('editing')); // montage ffmpeg
  });

  it('les étapes sont dédupliquées et la dernière est l\u2019assemblage/export', () => {
    const phases = phasesForDomains(['video', 'video']);
    const labels = phases.map(p => p.label.toLowerCase());
    assert.equal(new Set(labels).size, labels.length);
    assert.ok(labels[labels.length - 1].includes('assemblage') || labels[labels.length - 1].includes('export'));
  });
});

describe('mapping i18n (FR / EN)', () => {
  it('aucune clé clé-en-français ne fuit en anglais', () => {
    for (const k of ['advise.title', 'compare.title', 'domain.label', 'phases.title', 'compliance.title']) {
      const fr = getTranslation('fr', k);
      const en = getTranslation('en', k);
      assert.ok(fr && fr !== k, `clé FR manquante: ${k}`);
      assert.ok(en && en !== k, `clé EN manquante: ${k}`);
    }
  });
  it('les nouvelles clés consulting existent en FR et EN', () => {
    for (const k of ['consulting.budget.title', 'consulting.precision.missing', 'consulting.cost.redaction', 'consulting.cost.production']) {
      for (const lang of ['fr', 'en', 'es'] as const) {
        assert.ok(getTranslation(lang, k) !== k, `clé manquante ${lang}:${k}`);
      }
    }
  });
});
