# Document de design — « Prompt Architect » v2

> **Statut** : cadrage (phase design). Ce document décrit *ce que l'on veut* avant de coder.
> Rédigé le 22 décembre 2026. Sources de prix et de benchmarks vérifiées à cette date.

---

## 1. Vision & principes

**Vision.** Un *assistant de décision IA* : l'utilisateur décrit ce qu'il veut faire, l'outil lui indique **le modèle le plus efficace** (qualité / vitesse / coût), **combien ça coûte**, et **comment formuler sa demande** (stratégie de prompt). Il peut ensuite exécuter sur place (transcrire, créer une image) ou être redirigé vers le bon outil.

**Principes directeurs.**

| # | Principe | Traduction concrète |
|---|---|---|
| 1 | **Efficacité avant tout** | « le plus d'information, le moins de temps, le moins de tokens » ; 3 profils affichés : Économique / Rapide / Qualité, au choix de l'utilisateur |
| 2 | **Transparence des coûts** | tout en devise au choix (USD, EUR, XAF, XOF, CHF) ; coût par tâche (pas seulement $/M) pour capturer la verbosité |
| 3 | **Multi-API, pas de dépendance** | interface `providers` commune ; Gemini, DeepSeek, xAI, OpenRouter, etc. activables par clé ; fallback automatique |
| 4 | **Données vivantes** | prix, benchmarks et taux de change rafraîchis automatiquement, avec historique pour les graphes |
| 5 | **Confidentialité** | pas de données personnelles/sensibles ; pas d'upload de PDF ; message affiché ; clés stockées côté serveur uniquement |
| 6 | **Utile, pas gadget** | 5 modules max ; pas de génération vidéo/musique (redirection via l'annuaire) |
| 7 | **Interopérable** | export JSON/Markdown/CSV, webhooks, MCP — pour alimenter Muse et autres plateformes |
| 8 | **FR + EN + ES** | trois langues d'interface, changées à la volée |

**Nom.** « Prompt Architect » est conservé (souvent associé au projet) ; sous-titre : *« Studio IA multi-modèles »*.

---

## 2. Personae & cas d'usage

| Persona | Besoin | Parcours |
|---|---|---|
| **Le curieux** | « Quel outil/ modèle pour traduire un document ?… et combien ça coûte ? » | Décrit sa tâche → Conseil → voit le modèle recommandé + coût estimé + prompt prêt |
| **Le maker** | « Je veux transcrire mes réunions et générer des visuels » | Transcrire → texte éditable ; Créer → image |
| **Le gestionnaire frugal** | « J'ai 50 $/mois, quel modèle pour 2 000 requêtes ? » | Comparer → entre tokens/volume → graphes + classement |
| **L'intégrateur** | « Je veux brancher les résultats dans Muse / Notion / un pipeline » | Exporter (JSON/webhook/MCP) |

---

## 3. Architecture multi-providers

### 3.1 Interface commune

```
interface AIProvider {
  id: string;                       // 'gemini' | 'deepseek' | 'xai' | 'openrouter' | 'mistral'
  label: string;
  capabilities: { text?: boolean; transcribe?: boolean; image?: boolean };
  isConfigured(): boolean;          // clé présente côté serveur
  generateText(req): Promise<TextResult>;
  transcribe(req): Promise<TranscribeResult>;
  generateImage(req): Promise<ImageResult>;
}
```

Le **routeur** (`resolve(providerId, task, profile)`) choisit le fournisseur selon :
1. la tâche (`text` / `transcribe` / `image`),
2. le profil (`economique` | `rapide` | `qualite`),
3. les fournisseurs configurés (clé présente) et disponibles,
4. un **fallback** ordonné si erreur/quota.

### 3.2 Fournisseurs prévus (v2)

| Provider | Clé | Modèles visés | Usage |
|---|---|---|---|
| **Gemini** (Google) | `GEMINI_API_KEY` | `gemini-3.1-flash-lite`, `gemini-3.8-flash`, `gemini-transcribe-1`, `gemini-3.1-flash-lite-image` | assistant, transcription, image (image = Gemini uniquement) |
| **DeepSeek** | `DEEPSEEK_API_KEY` | `deepseek-flash` (V4.1 Flash, API OpenAI-compatible : `https://api.deepseek.com`) | assistant (texte + lecture d'image), pas de génération d'image |
| **xAI (Grok)** | `XAI_API_KEY` | `grok-voice-transcribe-2.0` (`POST https://api.grok.com/v1/stt`) | transcription à 0,10 $/h |
| **OpenRouter** | `OPENROUTER_API_KEY` | Qwen 3.8 Flash, GLM 5.3 Flash, Kimi K3.1, Mistral 5 Flash, Grok… | assistant (accès multi-modèles via une seule clé) |
| **Mistral** | `MISTRAL_API_KEY` | optionnel | assistant / image |

### 3.3 Sécurité & configuration des clés

- Clés **uniquement côté serveur** (`.env`), jamais exposées au navigateur ; l'UI affiche seulement « Configuré ✓ / Clé manquante ».
- Page **Paramètres › Fournisseurs** : statut par provider, **modèle par défaut pour chaque tâche**, test de connexion (« Vérifier la clé »).
- Un fournisseur sans clé n'est jamais bloquant : le routeur l'ignore.
- Quotas/timeouts par provider ; messages d'erreur normalisés (`provider_unavailable`, `invalid_key`, `rate_limit`, `quota_exceeded`).

### 3.4 Modèle de commodité (données de référence au 22 déc. 2026)

**Texte** ($/M tokens entrée · sortie) — indicatif, mis à jour par le refresh auto :

| Modèle | Entrée | Sortie | Points forts |
|---|---|---|---|
| DeepSeek V4.1 Flash (1214) | 0,30 (0,15 off-peak) | 1,20 (0,60 off-peak) | intelligence AA ~38–41, 1M ctx, **très verbeux** (235k tok/tâche), ~220–245 tok/s |
| Gemini 3.1 Flash-Lite | 0,25 | 1,50 | économe, concis, multimodal (texte+image+audio), ~300+ tok/s |
| Qwen 3.8 Flash / GLM 5.3 Flash | 0,15 | 0,47 / 0,50 | très économiques (open weights) |
| GPT-6 Luna | 0,10 | 0,50 | ultra-bas coût |
| Gemini 3.8 Flash | 0,75 → 1,50 (1er janv. 2027) | ~3,75 | polyvalent |
| Gemini Helium | 1,50 | ~7,50 | frontier, volume |
| DeepSeek V4.1 Flash (high) | 0,30 | 1,20 | AA 36 |

**Transcription** (précision AA-WER v2) :

| Modèle | Prix | Remarque |
|---|---|---|
| Grok Voice Transcribe 2.0 | **0,10 $/h** (REST) · 0,20 $/h (stream) | WER 2,2 % — le moins cher |
| Gemini Transcribe 1 | 0,114 $/h (1,25 $/M ≈ 0,0019 $/min) | 93 langues, diarisation, timestamps |
| Gemini 3.1 Flash-Lite | 0,50 $/M audio (~0,01 $/min) | si on veut réutiliser le même modèle |

**Image** :

| Modèle | Prix | Remarque |
|---|---|---|
| Gemini 3.1 Flash-Lite Image (Nano Banana 2 Lite) | 0,25–0,50 $/M (centimes/image) | génération + édition, gratuit sur free tier |
| Gemini 3.1 Flash Image (Nano Banana 2) | 0,50 $/M | plus fidèle |

> ⚠️ **Règle d'affichage** : ne jamais se contenter de $/M. On affiche aussi le **coût par tâche** (ex. AA « cost per task ») pour capter la verbosité de DeepSeek.

---

## 4. Les 5 modules fonctionnels

### 4.1 Conseil — assistant de décision + stratégie de prompt

**Entrée** : décrire sa tâche en texte libre (ou via micro → transcription). Aucun champ « ancien monde » (Rôle/Tâche/Contexte/Restrictions à rallonge) — on reste **naturel**.

**Traitement** :
1. Le LLM (gratuit/très bas coût côté utilise) classe la tâche (catégorie, complexité, volume, contraintes : budget, confidentialité, vitesse, besoin multimodal).
2. Le **moteur de recommandation** (local, déterministe) croise : base de modèles × profil utilisateur (Économique / Rapide / Qualité) → 3 recommandations justifiées + coût estimé.
3. Le LLM génère la **stratégie de prompt** (type de structure : instruction courte, XML, few-shot, chain-of-thought ; préambule ; format de sortie ; pièges) et le **prompt final** adapté au modèle choisi.

**Sortie** : carte « Modèle conseillé » (+ alternatives), « Coût estimé », « Stratégie », « Prompt prêt à copier ».

### 4.2 Comparer — simulateur de coûts + graphes

**Entrée** : tâche (ou juste type), tokens entrée/sortie (ou estimation auto depuis le texte), volume (requêtes/mois), options (batch −50 %, cache), devise.

**Sortie** :
- Classement (barres horizontales) du **coût estimé** par modèle ;
- **Nuage qualité/prix** (x = coût, y = score AA) ;
- **Barres empilées** (entrée vs sortie vs cache) ;
- **Courbe de tendance** des prix (historique depuis les refreshes) ;
- Tableau détaillé + badge fraîcheur des données ;
- Profils **Économique / Rapide / Qualité** (bascule).

### 4.3 Créer & Transcrire

Deux sous-panels (onglet fusionné) :
- **Transcrire** : micro (MediaRecorder → fichier) ou upload audio (mp3/wav/m4a…) → texte éditable (design : mode *smart* = ponctuation/nettoyage) ; bouton « Envoyer vers Conseil ».
- **Créer** : image (génération ou édition : upload image + instruction) → téléchargement ; (pas de vidéo, pas de musique).

### 4.4 Outils IA — annuaire + redirection

Catalogue curaté (~35–45 outils) **filtrable** : catégorie (texte, image, vidéo, musique, code, recherche, productivité…), modèle économique (**gratuit / freemium / payant**), usage (« pour quoi faire »), lien officiel.
Inclut les outils de **vidéo** (Runway, Kling, Veo…) et **musique** (Suno, Udio, Lyria…) → redirection, pas de génération dans l'app.

### 4.5 Exporter — interopérabilité (phase 2, designé dès maintenant)

**Principe** : un artefact auto-descriptif et versionné, transmissible par plusieurs canaux, pour qu'une plateforme tierce (Muse ou autre) puisse consommer les résultats sans dépendre de l'API de l'outil.

**Format canonique `AtlasArtifact` (JSON, schéma `atlas.artifact/v1`)**

```json
{
  "schema": "atlas.artifact/v1",
  "id": "art_8f3a...",
  "type": "prompt | recommendation | transcript | image",
  "createdAt": "2026-12-22T09:15:00.000Z",
  "source": "prompt-architect",
  "locale": "fr",
  "currency": "EUR",
  "title": "Résumé d'un article marketing",
  "payload": {
    "prompt": "...",
    "result": "...",
    "recommendation": { "profile": "economique", "modelId": "gemini-3.1-flash-lite", "costUsd": 0.0006, "reason": "..." },
    "strategy": { "structure": "few-shot", "rules": ["..."] },
    "transcript": { "text": "...", "language": "fr", "durationSec": 183 },
    "image": { "mimeType": "image/png", "dataUrl": "data:...", "prompt": "..." }
  },
  "tags": ["marketing", "résumé"]
}
```

- `payload` est un objet libre par `type` ; un bloc `metadata` optionnel accueille des champs propres à un connecteur.
- Formats de sortie dérivés : **JSON** (canonique), **Markdown** (lisible), **CSV** (tabulaire), **`.prompt`** (texte brut du prompt final).

**Trois canaux de transmission**

| Canal | Usage | Détail |
|---|---|---|
| **Webhook** | Muse, tout service tiers | `POST <url>` avec l'artefact, signature HMAC `X-Atlas-Signature`, 3 retries + backoff, journal des envois |
| **Connecteurs** | Notion, Airtable, Google Sheets, n8n, Make, Zapier | via leur API/webhook ; mapping champ→champ configurable |
| **MCP (Model Context Protocol)** | Muse **et** agents IA | serveur MCP exposant `generate_prompt`, `compare_costs`, `transcribe`, `recommend_model`, `export_artifact` |

**API interne** : `POST /api/exports` (créer + envoyer), `GET /api/exports?type=&since=` (synchronisation), `GET /api/artifacts/:id`, `POST /api/webhooks/subscribe` (URL + secret).

> Le module Exporter n'est pas dans la v1 : il est **designé** ici pour ne pas être un ajout rétro-conflictuel. Scénario Muse : soit Muse accepte un webhook (URL + secret dans *Paramètres › Exporter*), soit Muse est un client MCP.

---

## 5. Données & actualisation

### 5.1 Sources

| Source | Auth | Contenu | Cadence |
|---|---|---|---|
| **OpenRouter** `/api/v1/models` | aucune | ~490 modèles : prix $/M, cache, contexte, modalités, batch | 6 h |
| **Artificial Analysis** `/api/v2/language/models/free` | clé gratuite (`AA_API_KEY`, créée sur artificialanalysis.ai — commence par `aa_`) | indices qualité (intelligence, coding, agentic), prix, vitesse | 6 h |
| **Prix officiels** (table curatée `data/models.json`) | — | modèles spéciaux (Transcribe, TTS, image, vidéo, musique), liens outils | à chaque release du code |
| **Taux de change** `open.er-api.com/v6/latest/USD` | aucune | 166 devises (XAF, XOF, EUR, CHF, USD) | 24 h (quotidien) |

### 5.2 Pipeline

```
[refresh] ──► fetch OpenRouter ─┐
  (6 h)    ──► fetch AA (si clé)├─► normalisation ─► fusion avec curated ─► data/models-cache.json
                               ┘                                            └► append data/price-history.json
[rates]  ──► fetch open.er-api ──► data/rates-cache.json (daily)
```

- **Déclencheurs** : au démarrage si cache périmé ; intervalle 6 h ; bouton **« Rafraîchir »** manuel.
- **Résilience** : si un refresh échoue, on **conserve le cache précédent** (jamais d'écran vide) et on affiche l'âge des données.
- **Fraîcheur visible** : « Données du 22 déc. 09 h 00 · Rafraîchir ».
- **Historique** : `price-history.json` = série temporelle (prix min/médo/max par famille) → alimente le graphe de tendance.
- **Quotas** : AA free = 100 req/j → très largement suffisant.
- **Région** : pays / devise par défaut de l'utilisateur via paramètres.

### 5.3 Endpoints internes

| Route | Retourne |
|---|---|
| `GET /api/ai/data` | `{ updatedAt, stale, models[], sources[], history[] }` |
| `POST /api/ai/refresh` | force un refresh, renvoie le nouveau `updatedAt` |
| `GET /api/rates` | `{ base:'USD', rates:{...}, updatedAt }` |
| `GET/PUT /api/settings` | préférences serveur (devise, langue, modèles par défaut, providers) |

---

## 6. Interface & expérience

### 6.1 Navigation

**5 entrées** (onglets + accès Exporter), 4 visibles en v1 :

| Onglet | Icône | Rôle |
|---|---|---|
| **Conseil** | ✨ | Assistant de décision + prompts |
| **Comparer** | 📊 | Coûts + graphes |
| **Créer & Transcrire** | 🎨 / 🎙️ | Image + transcription (2 sous-panels) |
| **Outils IA** | 🧭 | Annuaire + redirection |
| *(Exporter)* | ↪️ | Phase 2 — export/interop |

- Barre supérieure : logo + nom, **langue** (FR/EN/ES), **devise** (USD/EUR/XAF/XOF/CHF), **thème** (clair/sombre/système), bibliothèque, paramètres.
- **Bandeau confidentialité** discret et permanent : *« Ne saisissez pas de données personnelles ou sensibles. Pas d'upload de PDF/documents. »*
- Page d'accueil légère → choix du mode (ou dernière action).

### 6.2 Design system — v2 « professionnel, sobre »

**Objectif** : une interface qui paraît conçue par une équipe produit, pas générée — moins « AI-studio », plus outil sérieux.

- **Formes** : coins **peu arrondis** (rayon 4–6 px pour champs/boutons, 8 px pour cartes ; pas de pilules géantes ni de glassmorphism), bordures fines 1 px, ombres discrètes.
- **Palette** : neutres froids (slate/gris graphite) + **une** couleur d'accent maîtrisée (bleu acier ou indigo, à trancher) ; l'émeraude actuelle est reléguée si besoin. Contraste élevé, pas de dégradés criards ni de halos.
- **Typo** : Space Grotesk (titres) ou une sans-serif neutre (Inter) ; échelle typographique stricte (labels 11–12 px en capitales espacées, corps 14–15 px, titres 20–24 px) ; JetBrains Mono pour le code.
- **Thème clair / sombre** : les deux supportés (classe `dark` sur `<html>`, tokens CSS `--surface`, `--border`, `--text`, `--accent`), **bascule dans le header** + option *Système* ; persistance `localStorage` (`app_theme`), pas de flash au chargement (`color-scheme` + script inline).
- **Composants** : `panel`, `card`, `input-field`, `btn-primary`, `btn-ghost`, `chip` (badge rectangulaire, pas de pill), `field-label`, `data-table`, `stat-card`.
- **Cartes de recommandation** (modèle + badges Économique/Rapide/Qualité), **tableaux** triables, **graphiques** Recharts dans une palette de données cohérente (série 1–5).
- **États** : chargement (skeletons), vide, erreur (message clair + retry), données périmées (badge).
- **Accessibilité** : focus visibles, `aria-*`, `role="dialog"`, `prefers-reduced-motion`, contrastes AA, navigation clavier, libellés de champs.
- **Responsive** : mobile-first (1 colonne), tablette, desktop 3 colonnes.

### 6.3 Internationalisation

- Langues : **Français, English, Español** — dico i18n existant (`src/i18n.ts`, ~170 clés) étendu aux nouveaux écrans.
- Détection navigateur au 1er lancement, persistance `localStorage` (`app_lang`).
- Devises : formats `Intl.NumberFormat` (ex. `12 345 FCFA`, `$12.34`, `€11.50`).

### 6.4 Vue « graphes » (comparer)

| Graphe | Type | Axes / lecture |
|---|---|---|
| Coût par modèle | Barres horizontales | x = $ estimés (pour le volume saisi) |
| Qualité vs prix | Nuage (scatter) | x = coût par tâche, y = AA Index ; « bonnes affaires » en haut-gauche |
| Décomposition coût | Barres empilées | entrée / sortie / cache |
| Tendance | Courbe | prix moyen par famille dans le temps (historique) |

---

## 7. Modèle de données (esquisse)

```
ModelInfo {
  id, provider, name,
  pricing: { inputPerM, outputPerM, cacheReadPerM?, cacheWritePerM? },
  contextWindow, modalities:('text'|'image'|'audio'|'video')[],
  quality?: { aaIndex?, coding?, agentic? },
  speed?: { tokensPerSecond?, ttftSeconds?, timePerTaskMin? },
  costPerTaskUsd?, source: 'openrouter' | 'aa' | 'curated', updatedAt
}
IndustryTool { id, name, url, category, pricing:'free'|'freemium'|'paid', description, tags[] }
Recommendation { profile:'economique'|'rapide'|'qualite', modelId, estimatedCostUsd, reason }
PromptStrategy { structure, preamble, rules[], fewShot[], outputFormat, pitfalls[], finalPrompt }
ExportArtifact { id, type:'prompt'|'recommendation'|'transcript'|'image', payload, createdAt, source }
```

Historique / bibliothèque : localStorage (`prompt_library`, `app_lang`, `app_currency`) + données serveur en cache JSON (`data/`).

---

## 8. Sécurité & vie privée

- Clés API **serveur uniquement** ; `.env` ignoré du git ; jamais dans le bundle front.
- **Pas de données personnelles** : bandeau permanent ; pas d'upload de PDF/doc ; seuls du texte, de l'audio et des images sont envoyés à l'API pour traitement.
- Validation des entrées ; **timeouts** et retry avec backoff sur tous les appels ; limites de taille (JSON 50 Mo à réduire ; images/audio en `data:` à éviter).
- CORS/WS : désactiver les anciens endpoints (Live Voice) ; rate-limit simple par IP pour éviter l'abus de clé.
- Journalisation minimale (pas de contenu sensible dans les logs).

---

## 9. Coûts & efficience — recommandation

**Profils proposés dans l'UI** (bascule dans Comparer / paramètres) :

| Profil | Critère | Exemples (déc. 2026) |
|---|---|---|
| **Économique** | min coût par tâche, verbosité maîtrisée | Gemini 3.1 Flash-Lite ; GPT-6 Luna ; Qwen/GLM Flash |
| **Rapide** | tok/s + 1er token bas | Gemini Flash-Lite, DeepSeek V4.1 Flash (non-reasoning) |
| **Qualité** | AA Index élevé | Gemini 4 Neon / Carbon, GPT-6.2 Sol / 6.3 Astra, Claude Opus/Sonnet |

**Règle de recommandation** : on classe par *coût par tâche* (pas $/M seul), on affiche la **verbosité** estimée, et on signale quand un modèle « qualité » coûte proportionnellement plus cher que le gain de score.

---

## 10. Roadmap & décisions

### Phases

| Phase | Contenu | Statut |
|---|---|---|
| **0 — Design** (ce doc) | Vision, architecture, modules, données, UI, sécurité, roadmap | ✅ en cours |
| **1 — Socle** | Restructuration UI 5 onglets (FR/EN/ES, devise), provider Gemini, `/api/ai/data`, `/api/rates`, refresh 6 h + manuel | à faire |
| **2 — Comparer & Conseil** | Moteur de coût, Recharts, base de modèles, recommandation + stratégie de prompt | à faire |
| **3 — Créer & Transcrire** | Transcription (micro/fichier), image (génération/édition) | à faire |
| **4 — Outils IA** | Annuaire + filtre + redirection | à faire |
| **5 — Multi-API** | DeepSeek, xAI (Grok), OpenRouter, Mistral + page Fournisseurs | à faire |
| **6 — Exporter** | Formats, webhooks, MCP | backlog |

### Décisions prises

- ✅ UI FR + EN + ES.
- ✅ Devises : USD, EUR, XAF, XOF, CHF — taux quotidien via `open.er-api.com`, fallback intégré, option manuelle.
- ✅ Refresh modèles 6 h (démarrage + intervalle + bouton manuel), cache résilient + historique.
- ✅ Recharts ajouté.
- ✅ Pas de génération vidéo/musique → annuaire + redirection.
- ✅ Pas de PDF/document upload ; bandeau « pas de données personnelles ».
- ✅ Multi-providers dès la conception (interface commune), pas d'API unique.
- ✅ 5 onglets : Conseil, Comparer, Créer & Transcrire, Outils IA (+ Exporter en P2).
- ✅ Profils Économique / Rapide / Qualité.

### Questions ouvertes

- 🔲 Clé `GEMINI_API_KEY` pour les tests réels (et clés DeepSeek/xAI le cas échéant).
- ✅ Clé Artificial Analysis gratuite : **optionnelle** (`AA_API_KEY`, créée sur artificialanalysis.ai). Par défaut, le comparateur utilise des **scores qualité curatés** ; la clé active l'API AA automatiquement, sans changement de code.
- ✅ Devise par défaut à l'installation : **EUR (€)** ; devises disponibles : USD, EUR, XAF, XOF, CHF (choix dans les paramètres, persisté).
- ✅ UI v2 : design professionnel/sobre, coins peu arrondis, palette neutre + accent unique, **thème clair & sombre commutable**.
- ✅ Format d'échange **`AtlasArtifact`** + canaux webhook / connecteurs / MCP (section 4.5).
- 🔲 Périmètre exact du catalogue Outils IA (liste à valider : ~35–45).
- 🔲 « Muse » : préciser l'API/format d'échange attendu pour le connecteur Exporter.
- 🔲 Stratégie de stockage : `data/*.json` sur disque (simple) vs base (SQLite) si multi-utilisateurs.
