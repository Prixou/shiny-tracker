# Shiny Hunter Pro — consignes du projet

## Règle n° 1 : c'est une application MOBILE

Ce projet est avant tout une **application mobile** (PWA installable, utilisée principalement sur un téléphone Android, Pixel 8 Pro). Toute nouvelle fonctionnalité, tout écran et toute modification doivent être pensés, conçus et testés **d'abord pour le mobile** :

- Mise en page pensée pour ~412 px de large, sans défilement horizontal ; le bureau n'est qu'un bonus. La police et la taille du texte changent d'un téléphone à l'autre : une hauteur qui dépend d'un texte se mesure (`useHeightVar`), elle ne se devine pas.
- Texte agrandi par le téléphone : marges, boutons et images (`--spacing`, `src/index.css`) grossissent avec lui jusqu'à l'équivalent d'un écran de 320 px de large, puis lui laissent la place. Une distance qui va avec eux s'écrit `--spacing(11)`, pas `2.75rem`. À l'inverse, la case d'un émoji ou d'un texte grandit avec lui : `w-[1.5rem]`, pas `w-6`. À côté d'un texte, ce qui doit passer dessous quand la place manque : `flex-wrap`, et `flex-1 min-w-min` sur le texte.
- Cibles tactiles ≥ 44 px, actions principales atteignables au pouce, navigation par la barre du bas. `chip`, `icon-btn` et `Segmented` font déjà 44 px : ne pas les réduire sur place. Nom long dans une puce : `<span className="truncate">`.
- Panneaux glissants (composant `Sheet`) plutôt que des pages ou des modales de bureau ; le bouton retour d'Android doit les fermer.
- Champs de saisie en 16 px minimum (pas de zoom iOS), claviers adaptés (`inputMode`), zones sûres (`pb-safe`, `pt-safe`).
- Fonctionnement hors ligne, données stockées localement, performances sur téléphone (rendu progressif, chargements différés).
- Retours tactiles (vibration) et écran maintenu allumé pendant les chasses quand c'est pertinent. Une animation sans fin avance par paliers (`animate-blink`) : une animation continue empêche le téléphone de se reposer.
- Les images des Pokémon font partie de l'app : jamais retirées ni remplacées par un dessin générique (voir « Images »).
- Vérifier chaque changement dans un viewport mobile (Chromium, 412 × 915, `isMobile`, `hasTouch`) avant de pousser.

## Langue

Interface, textes, commentaires et messages de commit en **français**, au tutoiement.

- Espace insécable avant « : ; ! ? % » et à l'intérieur des guillemets : `&nbsp;` en JSX, `\u00a0` ou `frSpaces()` dans une chaîne, `frFields()` pour une table. Jamais dans un `placeholder` (il tient sur une ligne, et les tests le cherchent avec une espace ordinaire).
- Pas de texte plus sombre que `text-slate-400` (contraste).
- Un nom de Pokémon ou un nombre s'affiche en entier : il passe à la ligne ou rapetisse, jamais coupé par « … ».
- Pluriels et unités : `plural`, `countOf`, `unitFor`, `ofUnit` ; dates et heures : `formatDate`, `dateText`, `formatTime` ; niveaux : `fmtLevels` (`src/lib/format.js`). Vérifié sur tous les fichiers par `tests/unit/screenTexts.test.js`.

## Commandes

```bash
npm run dev      # développement
npm run lint     # ESLint (doit passer)
npm run typecheck # types JSDoc vérifiés par TypeScript (doit passer)
npm run build    # build de production (doit passer)
npm run data     # régénère src/data/*.json depuis PokéAPI (api-data) et PKHeX
npm test         # tests unitaires Vitest (doivent passer)
npm run test:e2e # tests Playwright sur écran de téléphone 412 × 915 (doivent passer)
```

## Tests

- Lint, `npm run typecheck`, `npm test` et `npm run test:e2e` doivent passer avant chaque push (la CI les relance sur chaque pull request, puis avant la mise en ligne sur GitHub Pages). Vercel et Netlify, reliés au dépôt, publient l'app de leur côté sans attendre les tests : ne fusionner qu'une pull request au vert.
- Toute correction de bug ou nouvelle fonctionnalité s'accompagne d'un test : unitaire dans `tests/unit` pour la logique (taux, meilleures options, Banque, stockage…), de bout en bout dans `tests/e2e` pour un parcours d'écran.
- Les tests e2e tournent sans réseau extérieur (APIs d'IA simulées avec `page.route`) et vérifient qu'il n'y a ni erreur JavaScript ni défilement horizontal. Figer l'horloge (`page.clock.setFixedTime(TODAY)`) pour tout ce qui dépend de la date (Banque, agenda).
- Navigateur déjà installé (environnement sans téléchargement) : `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/opt/pw-browsers/chromium-1194/chrome-linux/chrome npm run test:e2e` (le dossier change selon l'environnement : `ls /opt/pw-browsers`, par exemple `chromium-1243/chrome-linux64/chrome`).
- **Nouvel écran ou panneau : l'ajouter à `SCREENS` dans `tests/e2e/screens.spec.js`**, qui mesure les zones de 44 px et le contraste (`tests/e2e/measure.js`). Cloud simulé : `fakeCloud.js` ; Claude simulé : `fakeClaude.js` ; bouton Retour d'Android : `goBack` (`back.js`). Plusieurs appareils et un cloud simulés en unitaire : `tests/unit/cloudLab.js`.
- La CI affiche l'app dans une police plus large que celle d'Android : un écran qui tient ici peut déborder là-bas, comme sur un téléphone réglé sur une police large. Le voir comme elle : `FONTCONFIG_FILE=$PWD/tests/e2e/github-fonts.conf npm run test:e2e`.
- L'enregistrement sur l'appareil est différé : en e2e, lire `localStorage` avec `expect.poll`.
- Ne jamais affaiblir ou supprimer un test pour le faire passer : corriger le code ou, si le comportement attendu a changé, mettre à jour l'attente.

## Architecture

Couches, de la plus basse à la plus haute. Une couche n'importe que des couches inférieures ; ESLint le vérifie (`no-restricted-imports` dans `eslint.config.js`).

| Dossier | Rôle | Peut importer |
| --- | --- | --- |
| `src/data/` | Tables statiques : jeux, méthodes et moteur de taux, Pokédex, formes, évolutions, rencontres fixes, évènements, constantes | `lib/` |
| `src/lib/` | Utilitaires génériques : textes (`format.js`, `text.js`), données (`id.js`, `json.js`, `merge.js`, `steps.js`), téléphone (`feedback.js`, `share.js`, `backStack.js`, `keyboard.js`, `mediaRemote.js`, `installPrompt.js`, `appUpdate.js`), React (`hooks.js`, `useSteps.js`) | — |
| `src/domain/` | Logique métier **pure, sans React** : chasses, captures, listes, réglages, chance, meilleures options, Banque, stats, filtres du Pokédex, fusion, sauvegardes | `data/`, `lib/` |
| `src/services/` | Accès extérieurs : IA (`services/ai/`), cloud Supabase, données de lieux, images hors ligne, points de restauration (IndexedDB) | `data/`, `lib/`, `domain/` |
| `src/state/` | État global (`store.js`, zustand, sans React), actions par thème (`catchActions.js`, `listActions.js`, `huntActions.js`, `dataActions.js`), valeurs mémorisées (`selectors.js`), branchement React (`StoreProvider.jsx`), sauvegarde locale, points de restauration, synchro cloud, navigation, `useEncounters`, `useHuntIndex` | couches ci-dessus |
| `src/ui/` | Composants d'interface génériques (`Sheet`, contrôles, `NumberInput`, `SearchField`, `BallPicker`, sprites, toast, confirmation, `RetryNotice`), importés via `ui/index.js` | `data/`, `lib/` |
| `src/features/<fonctionnalité>/` | Écrans et panneaux : `dex`, `pokemon`, `hunts`, `journal`, `stats`, `tools`, `settings`, `lists`, `backup`, `assistant`, `bank`, `map`, `boxes` | tout sauf `app/` |
| `src/app/` | Coquille : `App.jsx`, onglets, en-tête, barre du bas, annulation, mises à jour, images déjà vues | tout |

Règles :

- Calcul, règle de jeu, format de données → `domain/` (avec un test unitaire), jamais dans un composant.
- Lire l'état : `useAppState(s => …)` (rendu seulement si la valeur change). Le sélecteur doit renvoyer des valeurs stables : tranches du store, primitives, ou sélecteurs mémorisés de `state/selectors.js` (`selectShinies`, `selectCatchesByKey`, `selectCaughtCount`). Jamais d'objet ou de tableau recalculé à l'intérieur d'un objet (boucle de rendus) ; un tableau filtré seul est accepté (comparé élément par élément).
- Modifier l'état : `useActions()` (référence stable). Toute action de données passe par `commit(libellé, modification)` : horodatage pour la synchro et, avec un libellé, entrée d'annulation (le toast « Annuler » s'affiche tout seul ; « Rétablir » suit). Une action qui efface ou remplace beaucoup de données garde d'abord une copie (`beforeLoss`).
- Calcul long (toutes les options de tous les Pokémon…) : un générateur dans `domain/`, fait d'une traite (`runSteps`) ou réparti pour ne jamais figer l'écran (`spreadSteps`, `useSteps`).
- Lecture ponctuelle sans abonnement (dans un gestionnaire d'évènement) : `useStoreApi().getState()`.
- Panneaux et onglets secondaires chargés à la demande (`lazy`) dans `app/App.jsx`, chaque panneau dans son propre `<Suspense>` : dans une attente commune, le chargement de l'un relance les autres dans le désordre, et celui du dessus se fige. Un onglet quitté reste en mémoire (`<Activity>`, `app/Tabs.jsx`) : il garde recherche, filtres et position, mais ses effets sont nettoyés puis relancés ; un minuteur interrompu doit donc aussi remettre son état à zéro.
- Fenêtre plein écran hors `Sheet` : `useModal`, `useBackClose` et `keyboardTarget()`, comme `Sheet`.
- Saisie ou action en cours hors d'un panneau (formulaire, téléchargement, sélection) : `useHoldReload(active)` (`src/lib/hooks.js`), pour qu'une mise à jour prête ne recharge pas l'app au milieu.
- Un fichier = un rôle ; au-delà d'environ 200 lignes, découper (sous-composants, hook `useXxx.js`, logique vers `domain/`).
- Types : les formes des données (capture, chasse, liste, réglages, Pokémon, jeu, méthode…) sont décrites en JSDoc dans `src/domain/types.js` et à côté de leurs tables (`data/games.js`, `data/methods.js`, `data/pokedex.js`, `domain/settings.js`). Toute nouvelle fonction de `domain/`, `data/`, `services/` ou du store annote ses paramètres et son retour (`@param`, `@returns`, `/** @import { Catch } from './types.js' */`). `npm run typecheck` vérifie ces couches ; les écrans en profitent pour l'autocomplétion.
- Assistant : un outil = un objet `{ name, description, schema, run }` (type `Tool`) dans `services/ai/tools/<thème>.js`, ajouté à `TOOLS` dans `services/ai/tools/index.js`, avec un test dans `tests/unit/aiTools.test.js`. Un outil applique les règles de `domain/`, jamais une copie : l'assistant et l'écran doivent donner la même réponse. Pendant une conversation, les instructions (`system`), les outils et les messages déjà envoyés ne changent jamais, sinon Claude refuse l'historique : ce qui a changé dans l'app part en tête de la question (`stateNote`), et un changement d'outils ouvre une nouvelle conversation (`toolsFingerprint`). La clé API ne quitte jamais l'appareil (ni sauvegarde, ni QR code, ni cloud, ni point de restauration).
- Grilles : toujours une colonne explicite (`grid-cols-1 sm:grid-cols-2`), sinon un texte tronqué élargit la page sur mobile.

## Repères

**Taux et disponibilités**
- Méthodes : `src/data/methods.js` (liste, options, `p` par « tirages ») ; calcul : `src/data/odds.js` (`oddsAt`, chance cumulée, `charmAvailable`) ; jeux, Charme, Shiny Lock et Pokédex régionaux : `src/data/games.js` ; rencontres uniques jamais ou toujours shiny, à l'ID d'un autre Dresseur (`isOthersGift`), ou réservées à un objet de l'époque (`oldGift`) : `src/data/fixed.js`. Un taux n'est jamais écrit à la main dans un texte.
- Femelles à l'apparence différente : leur proportion et les rencontres au genre imposé sont dans `src/data/females.js`. De même pour une évolution réservée à un genre ou tirée au sort (Armulys, Famille de Trois) : `src/data/evolutions.js`, et pour une forme tirée au hasard à la rencontre (lettre d'un Zarbi, couleur d'un Météno) : `src/data/formDraws.js`. Le taux affiché reste celui du jeu ; la part des shiny qui conviennent compte dans le classement et se dit partout où un taux s'affiche, avec les phrases de `src/domain/shares.js`. Avant et pendant une chasse, `huntNotes` y ajoute où et comment faire évoluer (Ultra-Dimension, la nuit…) ; quand on chasse une pré-évolution, `openNewHunt` reçoit aussi le Pokémon voulu. Formes et genres qui ne sont pas partout : `forms` et `svRaids` d'`encounters.json` pour DEPS, LPA, ÉV et Z-A (`scripts/data/variants.mjs`), règles de `src/data/variantPlaces.js` pour les autres jeux, qui dit aussi ce qui décide d'une forme (saison, console, œuf). `knowsPlaces` (`src/domain/places.js`) : l'app connaît-elle les lieux de cette forme ? Sinon, `formCaution` (`src/domain/tips.js`) prévient, sur la fiche et dans l'assistant. Jeu qui n'a que l'autre forme d'une espèce (Bargantua Blanc dans LPA) : `WILD_FORM`, lue par `wildForm` et `localForm` (`src/domain/places.js`), pour que la fiche, la Carte, le filtre et « Nouvelle chasse » s'accordent.
- Lieux et disponibilités : `npm run data` (`scripts/data/`, PokéAPI et tables de PKHeX ; `DATA_CACHE=<dossier>` garde les fichiers téléchargés) écrit `src/data/encounters.json` et `pokedex.json`, à ne jamais modifier à la main. Une erreur de PokéAPI se corrige dans `scripts/data/pokeapi-fixes.mjs` ; chance d'apparition et son moment (« la nuit ») : `chances.mjs`, `conditions.mjs` ; noms français des lieux : `placeNames.mjs`.
- Meilleures options : `src/domain/bestOptions.js` (`huntOptions` liste toutes les méthodes, `bestOptions` garde la meilleure par jeu, la plus rapide à taux égal d'après `data/pace.js`, en écartant les méthodes masquées des Réglages) et `src/domain/options/` (Switch, 3DS et avant, Poké Radar, rencontres communes ; `optionPlaces` : lieux d'une option et ce qu'il faut pour y trouver le Pokémon, sur la fiche et pour l'assistant) ; lieux `src/domain/places.js`, pré-évolutions et espèce à chasser pour une Méga ou un Gigamax (`huntedSpecies`) `src/domain/family.js`. Préférences : `huntPrefs(settings)` renvoie le même objet pour les mêmes réglages, ce qui permet de partager les calculs entre écrans.
- Pokémon disponibles par méthode : `src/domain/huntIndex.js` (filtre « Chassable avec » du Pokédex, tutos). Aucune chasse possible : l'explication vient de `src/domain/tips.js` (`whyNoHunt`).
- L'élevage avec un parent shiny (Gen 2) n'est plus proposé : la méthode reste dans la table pour afficher les anciennes chasses.

**Collection**
- Clés de Pokémon : `readKey` (`src/domain/keys.js`) est le seul endroit qui relit une clé venue de l'extérieur ; une clé abandonnée y est remplacée (`currentKey`, `src/data/pokedex.js`).
- Recherche : `src/domain/search.js` (`pokemonSearch`, `searchPokemon`) et `SearchField` ; ne jamais en recoder une. Noms officiels des formes de base (« Salarsen Forme Aigüe ») : `src/data/formNames.js` (`fullName`).
- Taux d'une capture : `src/domain/catchOrigin.js` (corriger le jeu ou la méthode recalcule le taux et la chance ; `customOdds` : taux saisi à la main, gardé). `hasDetails` (`src/domain/catch.js`) : la capture contient-elle des détails à ne pas perdre ?
- « Il a évolué » : `evolveCatch` et `src/domain/spares.js` (doublons qui comblent un manque). Étoile d'objectif, retirée quand le shiny est obtenu et rendue si on l'efface : `src/domain/goals.js` (deux appareils : `tests/unit/cloudGoals.test.js` essaie toutes les paires de gestes). Exemplaires provisoires : `src/domain/provisional.js`.
- Images : `imageSources` (`src/ui/useRemoteImage.js`) donne les adresses à essayer, de la meilleure à la dernière ; `src/data/pokedex.js` les construit ; `public/sw-images.js` et `src/app/imageCache.js` les gardent hors ligne. Une illustration aux fausses couleurs (surtout chez les derniers venus) va dans `WRONG_ARTWORK`, après comparaison avec Pokémon HOME et le petit sprite.
- Longues listes : `useProgressiveList` (`src/lib/hooks.js`) avec un repère de fin en « ref callback », pour que la grille se recharge toujours jusqu'au bout. Pokédex : `features/dex/DexGrid.jsx` range les cartes par blocs de 60, que le navigateur ne calcule pas hors de l'écran (carte par carte, le défilement saccadait) ; `tests/e2e/dexFull.spec.js` vérifie que tous les Pokémon s'affichent.
- Boîtes HOME du living dex : `src/domain/boxes.js` (ordre, places) et `src/features/boxes/`. Date de fin estimée : `src/domain/forecast.js`.

**Chasses**
- « Nouvelle chasse » : `src/domain/newHunt.js` (`canHuntWith` répond oui, non ou « l'app ne sait pas » ; `quickOptions` ; `newHuntConfig`).
- « Que chasser ce soir ? » : `src/domain/tonight.js` (candidats, classement, sessions), rythme par méthode `src/domain/pace.js` + `src/data/pace.js` (aussi : temps moyen par reset et nombre de resets pour une durée, panneau `features/hunts/AddTimeSheet.jsx`).
- Écran d'une chasse : le gros bouton (`--count`) et « Shiny trouvé ! » (`--row`) se partagent la place qui reste (`--room`, `features/hunts/ActiveHunt.jsx`) sous ce qui est mesuré avec `useHeightVar` : alertes (`--alerts`), rangée des chasses (`--chips`), fiche (`--above`). Le chiffre prend la hauteur que les autres lignes du bouton lui laissent ; la rangée du dessous reste dans son bloc, elle ne peut donc pas couvrir le compteur. Un texte de plus réduit cette place : le vérifier à toutes les hauteurs d'écran, avec un nom très long et un texte agrandi (`tests/e2e/huntScreen.spec.js`).
- Compteur aux écouteurs (Media Session) : `src/lib/mediaRemote.js` et `src/features/hunts/HeadsetRemote.jsx`.

**Outils**
- Recettes de sandwichs : `src/data/sandwiches.js` vient d'un calcul fait hors du dépôt, avec la formule des sandwichs du jeu et les recettes officielles : n'y change pas une recette à la main. Les tests n'en contrôlent que la forme (type, niveau, Épices, quantités). Libellés, provenance et taux partagés par l'onglet Recettes et l'assistant : `src/domain/recipes.js`.
- Tutos des méthodes : `src/data/guides.js` et `src/domain/guides.js` (`guideHunt`), taux calculés par `oddsAt`.
- Agenda : `src/data/events.js` (deux sources par évènement, sinon `approx` ; une date « AAAA-MM-JJ » compte toute la journée ; mettre à jour `EVENTS_UPDATED`) et `src/domain/agenda.js`. Banque : `src/domain/bank.js` (date limite et libellés uniques).
- Tirage : `src/domain/randomPick.js`.

**Données et téléphone**
- Sauvegarde locale : `src/state/persistence.js`. Lecture prudente de tout ce qui vient de l'extérieur : `src/domain/records.js` (un champ inconnu, venu d'une version plus récente, est gardé). Points de restauration : `src/domain/restorePoints.js`, `src/services/restorePoints.js`.
- Fusion (synchro, import, deux onglets) : `src/domain/sync.js`, `huntMerge.js`, `src/lib/merge.js`, avec la dernière version commune (`src/services/cloudMemory.js`) pour distinguer « ajouté ailleurs » de « supprimé ici ». Synchro : `src/state/cloudSync.js`, `src/state/cloud.jsx`, `src/services/cloud.js`, `src/services/cloudTurn.js` (un seul onglet échange à la fois) ; `supabase/schema.sql` doit rester relançable sans perte. Avant d'y toucher : `SYNC_SCENARIOS=5000 npx vitest run cloudChaos` (trois appareils, réseau capricieux, gestes au hasard ; un scénario qui échoue donne son numéro).
- App installée : raccourcis de l'icône dans `vite.config.js` et `START_PANELS` (`src/app/navigation.js`) ; mises à jour `src/lib/appUpdate.js` et `src/app/updates.js` ; installation `src/lib/installPrompt.js`. Bouton retour : `src/lib/backStack.js`.
- Assistant : `src/services/ai/` (`tools/` par thème, `context.js`, `chat.js` pour la conversation, Claude, Gemini) et `src/features/assistant/`. Les modèles proposés sont lus sur le compte de l'utilisateur. Options de l'app vues par les outils : `tools/options.js` ; noms compris (jeux, méthodes, types, Balls) : `tools/resolve.js` ; conversation gardée : `chatStorage.js` ; jetons et coût : `usage.js`, tarifs : `config.js`. Réponses simulées en unitaire : `tests/unit/aiStreams.js`.

Types des données : `src/domain/types.js`. Composants d'interface communs : `src/ui/index.js`.
