# Prompt Architect — Studio IA

Studio de conseil qui recommande un modèle IA, estime le coût en tokens et rédige un
prompt final à partir de la tâche décrite (FR / EN / ES, thème clair/sombre, mobile).

## Démarrage

```bash
npm install
cp .env.example .env   # renseigner GEMINI_API_KEY / GROQ_API_KEY
npm run dev            # serveur + Vite sur http://localhost:3100
npm test               # tests unitaires (calculateur, manques, coûts, i18n)
npm run lint           # tsc --noEmit
npm run build          # build de production
```

## D'où viennent les prix ?

| Type | Source | Fichier |
|---|---|---|
| Coût de **rédaction** (tokens LLM) | Prix officiels Gemini + OpenRouter (`/api/v1/models`, sans clé) + base curatée | `src/lib/media.ts` (`LLM_REDACTION_PROFILES`), `data/models.curated.json`, `server/data.ts` |
| Coût de **production média** (prix réels par unité) | Base curatée : $/seconde vidéo, $/image, $/minute voix — chaque entrée porte `unitPriceUsd`, `sourceUrl`, `verifiedAt` | `src/lib/media.ts` (`USAGE_PROFILES`) |
| Taux de change | `open.er-api.com` (rafraîchi 1×/jour) | `server/data.ts` (`refreshRates`) |

**Règle importante** : les prix média sont **indicatifs** et datés (`verifiedAt`). L'UI affiche
« Données vérifiées le {date} — à revérifier dans la console ». Aucune valeur n'est présentée
comme un classement officiel.

### Comment mettre à jour les prix

1. Ouvrir la console du fournisseur (`sourceUrl`).
2. Mettre à jour `unitPriceUsd` et `verifiedAt` dans `src/lib/media.ts` (`USAGE_PROFILES`).
3. Pour les modèles texte : mettre à jour `data/models.curated.json` (ou laisser
   OpenRouter rafraîchir automatiquement toutes les 6 h).
4. `npm test` puis relancer le serveur.

## Rédaction vs production : ne jamais les confondre

Le coût d'un projet média a **deux lignes séparées**, toujours affichées ensemble :

1. **Coût de rédaction (tokens)** — écrire le prompt, le storyboard, les variables.
   C'est du LLM (Gemini 3.1 Flash-Lite / DeepSeek V4.1 Flash par défaut). Quelques centimes.
2. **Coût de production média** — générer les segments vidéo, les images de référence, la voix.
   C'est la ligne **dominante** (Veo/Kling/Runway… au prix par seconde × nombre de segments).

La fonction `splitCosts(redactionUsd, mediaUsd)` (`src/lib/media.ts`) calcule les deux parts ;
l'onglet Studio les montre côte à côte dans une *Budget bar* avec le badge
« coût de rédaction ≈ X % du budget total ».

### Calculateur de segments

```
segments  = nbVidéos × segmentsParVidéo × (1 + retakePct)        # retake 0–80 %, défaut 30 %
coût      = segments × duréeSegment × prixParSeconde
total     = coût + images de référence (+ réserve 0–50 %, défaut 10 %)
```

- `feasibleCount` : combien de vidéos tiennent sous le budget ; `shortfallUsd` : ce qu'il
  manque pour tout faire.
- **« Hero + variantes »** : un seul hero généré puis recyclé (recoupé avec ffmpeg, 0 $),
  recommandé quand le budget ne permet pas toutes les vidéos en génération directe.

## Précisions obligatoires

`src/lib/brief.ts` classe le besoin (`text / image / video / audio / code / mixte`) avec une
**confiance**, puis liste les **précisions critiques manquantes** (banque par domaine :
`PRECISIONS`). Tant qu'elles manquent, l'UI affiche un encart « Précisions manquantes » et le
prompt final conserve des variables `{produit}`, `{decors}`, `{duree}`, `{nb_videos}`, `{budget}`.

## Mode dry-run

La partie planification / budget de Studio calcule **tout en local, sans appel API** : c'est un
dry-run à 0 $. Seuls les boutons qui appellent un LLM (rédaction du prompt, 5 questions) ou un
modèle image (aperçu) déclenchent une facturation.

## Export « pack de production »

`src/lib/pack.ts` génère, par vidéo : prompt image de référence, prompt vidéo, storyboard (3–4
plans), aspect ratio et une **commande ffmpeg prête à coller**.

## Conformité

`src/lib/compliance.ts` : badges RGPD / résidence / entraînement / AI Act, profil juridique
sélectionnable dans **Paramètres** — UE (RGPD), **Canada / Québec (Loi 25 + LPRPDE)**, USA.
La résidence est affichée selon le profil (un utilisateur au Québec ne voit jamais « Hors UE »
en vert). Mentions « droits à l'image & CGU commerciales » pour les sorties IA utilisées en
publicité.
