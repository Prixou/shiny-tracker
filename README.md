# ✨ Shiny Hunter Pro

Tracker de Pokémon chromatiques pensé **d'abord pour le mobile** : Pokédex shiny complet, compteur de rencontres, journal, statistiques et outils. Application web installable (PWA) qui fonctionne **hors ligne**, en français.

## Fonctionnalités

### 📖 Pokédex shiny
- Les **1025 espèces + 57 formes régionales** (Alola, Galar, Hisui, Paldea), noms FR et EN.
- **386 formes et 102 femelles** en option : formes alternatives (Prismillon, Charmilly, Zarbi, Météno…), **Méga-Évolutions** (dont Z-A), **Gigamax** et différences mâle/femelle, chacune avec son illustration shiny et, quand elle existe, son animation. Une variante capturée, en objectif ou rangée dans une liste reste visible à ces endroits même quand les variantes sont masquées.
- **Jeux regroupés par console** (Switch, 3DS, DS, GBA, Game Boy / Console virtuelle 3DS, mobile) et filtre « Disponible sur Nintendo 3DS / Switch / … ».
- **Disponibilité réelle par jeu** d'après les Pokédex régionaux et les tables des jeux (Z-A + Méga-Dimension, ÉV + DLC, Champions, LPA, EB + DLC…) et **Shiny Lock par jeu**.
- **Plusieurs exemplaires** d'un même shiny, chacun avec ses détails (nature, talent, niveau, Baron, insigne ou ruban, type Téra…).
- **Listes perso** (« À faire en Z-A », « Préférés »…) en plus des Objectifs.
- **Meilleures options shiny** sur chaque fiche : les jeux classés par meilleur taux atteignable, la méthode la plus rapide d'abord à taux égal (méthode, bonus, lieux, versions, et à défaut pleine chance ou Soft Reset) avec un bouton « Chasser » pré-réglé. Une pré-évolution plus simple à trouver est proposée à la place (« Chasser Draco », puis évolution).
- **Il a évolué** : un exemplaire devient son évolution d'un geste, avec toutes ses informations ; l'app signale les doublons qui comblent un manque sans chasser.
- **Mes jeux** : jeux possédés et Charme Chroma jeu par jeu ; meilleures options, nouvelles chasses, filtre « Dans mes jeux » et assistant en tiennent compte.
- **Méthodes à ne jamais proposer** (Réglages) : n'importe quelle méthode (Poké Radar, Masuda, SOS, hordes, raids, Pokémon GO…) disparaît des meilleures options, de « Que chasser ce soir ? », du plan Banque et de la carte, qui passent à la méthode suivante.
- **Chassable avec (méthode)** : choisis une méthode dans un jeu (pêche à la chaîne en X / Y, SOS en Ultra-Soleil, Poké Radar, apparitions massives de Hisui…) et le Pokédex montre tous les Pokémon qu'on peut chasser ainsi, tes shiny cochés et en couleur, avec « obtenus / total » pour chaque méthode ; chaque tuto ouvre aussi ses « Pokémon disponibles ».
- **Où le trouver** : lieux de capture de tous les jeux, en français (Gen 1 à 9, Légendes Arceus avec apparitions massives et Mégapparitions, Z-A et Extra Illumis) ; touche un lieu pour voir tous les Pokémon de la zone. Une forme a ses propres lieux et ses propres raids (Vivaldaim Hiver, Flabébé Bleu, Bargantua Blanc…).
- **Exemplaires provisoires** : un shiny Shiny Lock reçu par distribution peut être marqué « Provisoire » ; l'app prévient dès qu'il devient chassable dans tes jeux, pour le remplacer par un shiny à ton ID.
- Recherche instantanée par nom français ou anglais et par numéro, sans se soucier des accents ni de la ponctuation. Les mots se tapent dans n'importe quel ordre (« goupix alola », « mega dracaufeu ») et « #25 » donne exactement le n° 25. La même recherche sert au Journal et au choix d'un Pokémon.
- Filtres dans un panneau glissant : régions, types (double type possible), catégories (légendaires, fabuleux, starters, bébés, formes, Shiny Lock), jeu, méthode de chasse possible, méthode de capture de tes shiny, Poké Ball.
- Onglets Tous / Capturés / Manquants / **Objectifs** (liste de souhaits ⭐), tri par numéro, nom, date ou rencontres, grille à 3 tailles.
- Fiche détaillée : artwork shiny/normal, types, conseils de chasse, édition complète de la capture (date, ou **date inconnue** pour un vieux shiny, jeu, méthode, Ball parmi 37 dont les 10 de Hisui, rencontres, taux, surnom, sexe, notes), lien Poképédia. Corriger le jeu ou la méthode recalcule le taux et la chance ; un taux saisi à la main est gardé.

### ⏱️ Compteur de chasse
- **Énorme bouton tactile** (+1 ou pas personnalisé : hordes, œufs…), −1, vibration et son optionnels.
- **Nouvelle chasse** : dès le Pokémon choisi, ses trois meilleures options remplissent le jeu, la méthode et les réglages d'un appui.
- Plusieurs chasses en parallèle, chronomètre (pause auto quand l'app passe en arrière-plan, temps d'inactivité à retirer d'un geste, chrono oublié arrêté au dernier appui), **écran maintenu allumé**.
- **Compter avec les écouteurs**, téléphone en poche : un appui sur les écouteurs Bluetooth = +1, trois appuis = −1, avec un bip de confirmation dans les écouteurs. Le lecteur de l'écran verrouillé affiche le Pokémon, le compteur et la chance cumulée, et ses boutons comptent aussi (▶ / ⏭ = +1, ⏮ = −1). Fonctionne depuis n'importe quel onglet, sans pause automatique du chrono, et s'arrête tout seul quand le shiny est trouvé (Media Session, sans installation).
- **Taux exacts par jeu** (1/8192 en Gen 2-5, 1/4096 ensuite, Charme Chroma ×4 en Z-A…) calculés par « tirages » et combinables : Brillance (sandwich / donut), recherche Pokédex LPA, apparitions massives, Parfum…
- **Taux dynamiques** qui évoluent avec la chaîne : Combo Capture, SOS, pêche à la chaîne, Poké Radar, Navi-Dex, KO en apparition massive (ÉV).
- **Apparitions massives boostées** d'ÉV : option « Évènement shiny boosté » (+0,5 %, tirée avant sandwich et Charme).
- **Mode œufs** (+30 = une boîte, décompte des boîtes) et hordes (+5).
- **Méthodes Z-A** : téléportation en boucle, banc jour/nuit et escalier de la Zone Sauvage 3, avec le nombre de Pokémon ciblés par cycle.
- **Phases** (un autre shiny apparaît : le compteur repart, le total est conservé), chance cumulée, rythme/heure, temps estimé.
- **Ajouter des resets par durée** : tu as chassé 1 h 30 sans compter ? Indique la durée, et le compteur gagne le nombre de resets (ou de rencontres, d'œufs…) d'après le temps moyen par reset : celui de la chasse, sinon ton rythme sur la méthode, sinon une estimation, toujours modifiable. Le temps s'ajoute aussi au chrono (au choix), en une seule annulation. Pas pour les chaînes (Poké Radar, SOS…), où le compteur est la chaîne.
- « Shiny trouvé ! » : enregistrement de la capture + célébration. Historique des chasses terminées (reprise possible).
- **« Que chasser ce soir ? »** : selon le temps disponible (30 min à 3 h) et les consoles à portée de main, les sessions (un jeu, une méthode) où tu as le plus de chances de trouver un shiny manquant, avec la probabilité de réussir dans ce temps et la durée moyenne. Toutes les méthodes de tes jeux sont comparées à **ton rythme** (d'après tes chasses chronométrées, sinon un rythme moyen), avec un bonus pour les évènements shiny en cours de l'Agenda, tes objectifs ⭐ et les shiny à chasser sur DS / 3DS avant la fermeture de la Banque. Un toucher sur un Pokémon lance la chasse pré-réglée.
- Raccourcis clavier : Espace / Entrée / ↑ = +1, ↓ / − = −1. Sur un bouton atteint avec Tab, Entrée et Espace l'activent au lieu de compter.

### 📚 Journal & 📊 Statistiques
- Journal groupé par mois (ou par région avec le tri « N° du Pokédex »), recherche (nom, numéro, surnom, notes), tris (chance, rencontres…), **export CSV**.
- **Édition en lot** : filtre **« À vérifier »** (shiny cochés d'un geste, avec le jeu, la méthode et la Ball par défaut) et « Sans date », mode sélection (un shiny, ou toute une région / un mois d'un coup), puis même jeu (ou « Jeu inconnu »), méthode, Ball, date ou statut HOME pour tous, annulable en un geste. « Détails justes » les confirme sans rien changer. Le plan Banque Pokémon se met à jour avec les bons jeux.
- **Historique saisi d'un coup** : le journal repère les jours où beaucoup de shiny ont été ajoutés à la main (sans chasse) et propose de les passer en **date inconnue** en un geste (annulable, aussi dans Outils → Données). Les shiny sans date ne faussent ni le journal, ni la courbe des 12 mois, ni la date de fin estimée.
- Stats : progression globale (et hors Shiny Lock), **date de fin estimée** du living dex (au total et par région, selon ton rythme récent, dès 3 nouvelles espèces datées sur au moins 14 jours), par région, type, méthode, jeu, Ball, répartition de la chance, podiums, captures sur 12 mois.

### 📦 Boîtes HOME du living dex
- **Place de chaque shiny** dans les boîtes de Pokémon HOME : 30 par boîte (6 × 5), dans l'ordre du Pokédex, formes régionales juste après l'espèce ou toutes à la fin, à partir de la boîte de ton choix (jusqu'à la 300e).
- Boîte par boîte (flèches, liste ou glissement du doigt) : ✓ rangé, ● à ranger, grisé manquant, 🔒 Shiny Lock. Un toucher marque un shiny rangé, « Tout ranger » range la boîte d'un coup (annulable) ; raccourci vers la prochaine boîte à ranger.
- La fiche de chaque Pokémon et l'écran « Félicitations » indiquent sa place (« boîte 7, ligne 2, colonne 5 »).

### 🧰 Outils
- **Carte des zones** : pour chaque jeu, ses lieux (routes, villes, grottes…) avec le nombre de shiny qui te manquent ; une zone montre ses Pokémon (mode, niveaux, %) avec un bouton « Chasser » pré-réglé. Hors ligne, sans Rouge / Bleu / Jaune (pas de shiny).
- **Tirage aléatoire** de la prochaine cible (manquants / objectifs / tous, par région, type et jeu) : seulement des Pokémon que tu peux chasser, puis la chasse s'ouvre dans le jeu choisi avec sa meilleure méthode.
- **Agenda des jeux** : les shiny offerts en ce moment en tête (code à copier, bouton « Je l'ai reçu » qui ajoute l'exemplaire à la collection), puis raids, apparitions massives, distributions, codes et échéances (fermeture de la Banque Pokémon) ; évènements passés repliés. Mis à jour à la main (`src/data/events.js`) : l'app prévient quand il date de plus d'un mois.
- **Recettes**, toutes vérifiées : sandwichs **Brillance + Insigne + Rencontre Nv. 3** par type (1 garniture + 2 Épices secrètes, avec **toutes les paires d'Épices qui marchent** — toujours au moins une salée), sandwichs **sans Épice secrète** pour l'**Aura Rencontre Nv. 2** des 18 types (recette du jeu quand elle existe, plus une recette libre « testée en jeu » ou « calculée ») et l'**Aura Œuf Nv. 2** (Masuda), donuts Brillance de Z-A (ce qui est sûr, et ce qui reste aléatoire). Les recettes ont été calculées et vérifiées avec la formule des sandwichs du jeu (reproduit les 147 sandwichs relevés en jeu du [simulateur de cecilbowen](https://github.com/cecilbowen/pokemon-sandwich-simulator)) et les recettes officielles du jeu ; les taux affichés sont calculés par le moteur de l'app.
- **Tutos des méthodes** : apparitions massives + sandwich, Masuda, Poké Radar, pêche à la chaîne, Safari des Amis, hordes, Navi-Dex, SOS, Ultra-Brèches, Combo Capture, Expéditions Dynamax, Grands Souterrains, Légendes Arceus, Légendes Z-A, raids, Pokémon GO, Soft Reset — prérequis, étapes, astuces et taux calculés ; « Chasser avec cette méthode » pré-règle une chasse, et chaque chasse a son bouton « Tuto ».
- **Calculateur de probabilités** avec courbe interactive (glisser le doigt) et rencontres nécessaires pour 50/75/90/95/99 %.
- **Annuler et rétablir** n'importe quelle action (toast « Annuler », boutons dans l'en-tête, Ctrl+Z / Ctrl+Maj+Z).
- **Réglages** : vibrations, sons, écran allumé, pause auto, affichage, jeu par défaut, « Mes jeux » et leurs Charmes Chroma, méthodes masquées, date des shiny cochés d'un geste (**« Sans date »** pour saisir son historique), version de l'app et recherche d'une mise à jour.

### 💾 Données et synchronisation
- **Sauvegarde** en fichier ou par le partage du téléphone, avec un rappel de la dernière copie (en orange au-delà de 30 jours) ; restauration par fusion ou remplacement, réglages compris. « Partager » envoie un fichier .txt (Chrome sur Android refuse les .json) ; l'import accepte les deux.
- **Points de restauration** sur l'appareil : dix copies au plus, une par jour de changement et une avant chaque effacement ou remplacement (import « Remplacer », retour en arrière, cloud). Si le stockage du téléphone est abîmé, l'app le dit et garde le texte illisible de côté.
- **Transfert PC ⇄ mobile par QR code** généré localement, scanner intégré (Chrome Android), ou par lien.
- **Synchronisation cloud** (optionnelle) : compte par e-mail, données à jour en direct entre téléphone et PC. Une même chasse avancée sur deux appareils additionne ses rencontres ; une suppression reste une suppression ; un appareil vidé ne peut pas écraser le cloud sans ton accord. Une panne qui dure ou une session perdue est signalée en haut de tous les écrans.
- **Effacer ses données** : cet appareil seulement, ou partout, avec une seconde confirmation.
- **Images hors ligne** : l'app compte celles qui sont vraiment gardées et ne redemande que celles qui manquent. En attendant, une image introuvable est remplacée par un autre visuel du même Pokémon.

### ⏳ Plan « Banque Pokémon »
- Compte à rebours jusqu'à la fin des transferts Banque → HOME (25 février 2027, 19 h heure du Pacifique), rappel dans le Pokédex et dans l'Agenda.
- **Shiny à chasser en priorité** sur DS/3DS : « Seul moyen » (aucun jeu Switch ne permet de les chasser), puis « Bien plus faciles » (au moins 3 fois, ou absents de tes jeux Switch), regroupés par jeu et méthode, avec bouton « Chasser » et ajout à une liste « Avant la Banque ».
- **À transférer** : tes shiny DS/3DS pas encore marqués « Transféré dans HOME » (case dans la fiche de capture).
- Check-list (Banque installée, Premium HOME, transfert test, sauvegardes PKSM) et conseils (Ultra-Brèches, Masuda).

### 🤖 Assistant de chasse (IA)
- **Bouton flottant** ✨ : une discussion en panneau glissant, qui connaît ta collection, tes chasses, tes objectifs et les meilleures options de l'app.
- Il répond avec les outils de l'app : taux et lieux, « Que chasser ce soir ? », recettes vérifiées, tutos, plan Banque.
- **Cartes « Chasser »** : quand l'assistant recommande une chasse, un bouton la lance pré-réglée (jeu, méthode, bonus).
- **Cartes « Enregistrer la capture »** : « j'ai eu Évoli en 312 œufs » prépare la capture ; un appui l'enregistre.
- **Cartes « Appliquer »** : l'assistant peut proposer d'ajouter des objectifs, créer ou remplir une liste, mettre un chrono en pause ; rien n'est fait sans ta validation (et tout est annulable).
- Réponse arrêtée, connexion coupée ou app fermée : la question et le début de réponse sont gardés, avec « Continuer » ou « Réessayer ».
- **Recherche web** (avec Claude) pour l'actualité : raids, évènements, codes, avec les sources affichées (≈ 1 centime par recherche, désactivable).
- **Deux fournisseurs au choix** : **Gemini** avec une clé gratuite Google AI Studio (quota quotidien), ou **Claude** avec une clé API Anthropic payante à l'usage. Les modèles proposés viennent de ton compte ; la consommation réelle s'affiche.
- **Clé gardée sur l'appareil** : jamais incluse dans les sauvegardes, points de restauration, QR codes ni la synchro cloud. Les bibliothèques IA ne sont téléchargées qu'à la première utilisation.
- Champ « Ce que l'assistant doit savoir sur toi » (préférences, consoles, règles de ton living dex) et rappel de la fermeture de la Banque Pokémon (25/02/2027 à 19 h, heure du Pacifique).

### 📱 Optimisations mobile
- Navigation par barre du bas (chaque onglet garde sa recherche, ses filtres et sa position), panneaux glissants (bottom sheets), cibles tactiles ≥ 44 px et contraste mesurés sur chaque écran.
- Le **bouton retour d'Android** ferme les panneaux, puis ramène au Pokédex, au lieu de quitter l'app.
- **Appui long sur l'icône** : Compteur de chasse, Que chasser ce soir ?, Nouvelle chasse, Pokédex shiny (Android n'affiche que les trois premiers).
- **Mises à jour** : une app laissée ouverte en cherche une au retour, au plus une fois par heure, et propose de l'installer.
- Zones sûres (encoche, barre de geste), pas de zoom intempestif sur les champs, pas de délai au toucher, pas de pull-to-refresh accidentel.
- Données du Pokédex **embarquées** (plus aucun appel API au démarrage), rendu progressif de la grille (les 1082 Pokémon se chargent toujours en défilant, même après une recherche effacée), images gardées par le service worker, calculs longs découpés pour ne jamais bloquer l'écran.
- Données stockées localement ; les sauvegardes de l'ancienne version sont **migrées automatiquement**.

## Développement

```bash
npm install
npm run dev       # serveur de dev
npm run lint      # ESLint
npm run typecheck # vérification des types (JSDoc + TypeScript)
npm run build     # build de production dans dist/
npm run preview   # prévisualiser le build
npm run data      # régénérer src/data/pokedex.json et encounters.json (PokéAPI et tables de PKHeX)
npm test          # tests unitaires (Vitest)
npm run test:e2e  # tests de bout en bout sur écran de téléphone (Playwright)
```

Stack : React 19, Vite, Tailwind CSS 4, vite-plugin-pwa (Workbox), zustand (état global), TypeScript (vérification des types JSDoc), lucide-react, qrcode, lz-string, supabase-js (chargé seulement si la synchro est configurée).

### Architecture

```
src/
  data/       tables statiques (jeux, méthodes et taux, Pokédex, évènements)
  lib/        utilitaires génériques (formats, texte, partage, vibrations, hooks)
  domain/     logique métier pure et testée (chasses, captures, meilleures options, Banque, stats…)
  services/   accès extérieurs (IA, cloud, données de lieux, points de restauration)
  state/      store zustand à sélecteurs, sauvegarde locale, synchro, navigation
  ui/         composants d'interface génériques (Sheet, contrôles, sprites, toasts)
  features/   écrans et panneaux par fonctionnalité (dex, hunts, pokemon, assistant, bank…)
  app/        coquille : en-tête, barre du bas, onglets, annulation
```

Chaque couche n'importe que les couches inférieures (vérifié par ESLint). Les données (captures, chasses, listes, réglages, Pokémon…) sont typées en JSDoc (`src/domain/types.js`) et vérifiées par TypeScript, sans réécrire le code en TypeScript. Les composants s'abonnent à l'état par sélecteur : un appui sur le compteur ne redessine que l'écran de chasse. Le détail des règles est dans [`CLAUDE.md`](CLAUDE.md).

### Tests automatiques

- **Unitaires** (`tests/unit`, Vitest, quelques secondes) : taux publiés de chaque méthode, meilleures options et disponibilité de chaque Pokémon, recettes et tutos, Banque, « Que chasser ce soir ? », boîtes HOME, journal et statistiques, store (annulation, sauvegarde automatique, import, points de restauration), synchro entre plusieurs appareils simulés, outils de l'assistant et dialogue avec Gemini et Claude (réseau simulé), images, textes de tous les écrans (typographie, contraste).
- **De bout en bout** (`tests/e2e`, Playwright) : l'app de production tourne dans Chromium en **412 × 915, tactile, en français**, sans réseau extérieur. Chaque parcours vérifie aussi l'absence d'erreur JavaScript et de défilement horizontal ; `screens.spec.js` mesure chaque écran (zones à toucher d'au moins 44 px, contraste).
- Première fois : `npx playwright install chromium` (ou `PLAYWRIGHT_CHROMIUM_EXECUTABLE=/chemin/vers/chrome` pour utiliser un navigateur déjà installé).
- Le workflow `.github/workflows/ci.yml` lance le lint, la vérification des types et tous les tests sur chaque pull request, et de nouveau avant la mise en ligne sur GitHub Pages.

## Déploiement (GitHub Pages)

À chaque push sur `main`, le workflow `.github/workflows/deploy.yml` lance tous les tests, écrans de téléphone compris, puis construit et publie l'app. Si un seul test échoue, cette version en ligne ne change pas.
Dans **Settings → Pages**, choisir la source **GitHub Actions**. L'app sera disponible sur
`https://<utilisateur>.github.io/shiny-tracker/` ; sur le téléphone, ouvrir ce lien puis « Ajouter à l'écran d'accueil » / « Installer ».

Le dépôt est aussi relié à Vercel et à Netlify, qui publient l'app de leur côté sans attendre les tests : ne fusionner une pull request qu'une fois ses tests passés.

## Synchronisation cloud (Supabase, optionnel)

1. Créer un projet gratuit sur [supabase.com](https://supabase.com).
2. Dans **SQL Editor**, exécuter [`supabase/schema.sql`](supabase/schema.sql) (table `shiny_data` protégée par RLS + temps réel). Il peut être relancé sans risque : les données déjà là sont gardées. Si l'app affiche « Accès refusé par le cloud », relance-le : Supabase n'ouvre plus d'office les nouvelles tables aux applications, et le script donne maintenant ces droits.
3. Dans **Authentication → URL Configuration**, ajouter l'URL du site (ex. `https://<utilisateur>.github.io/shiny-tracker/`).
4. Pour se connecter depuis l'app installée, ajouter le code au modèle d'e-mail **Magic Link** (`{{ .Token }}`), sinon utiliser le lien.
5. Renseigner l'URL du projet et sa clé publique (« publishable », ou « anon » sur un projet plus ancien) :
   - soit dans l'app (**Outils → Données → Synchronisation cloud → Configurer le serveur**, qui redonne toutes ces étapes, avec le script à copier),
   - soit au build via les secrets GitHub `VITE_SUPABASE_URL` et `VITE_SUPABASE_ANON_KEY` (utilisés par le workflow de déploiement).

Chaque utilisateur ne peut lire et modifier que sa propre ligne. En cas de modifications simultanées sur deux appareils, les données sont fusionnées. Un projet Supabase gratuit est mis en pause après 7 jours sans activité : l'app signale alors la panne en haut de l'écran, et il suffit de relancer le projet sur supabase.com.

## Sources des données

- **PokéAPI** : Pokédex, noms, types, Pokédex régionaux, lieux des Gen 1 à 7 et d'Épée / Bouclier.
- **PKHeX** (tables extraites des jeux, non officielles) : lieux de Diamant Étincelant / Perle Scintillante (dont Grands Souterrains), Légendes Arceus (apparitions massives et Mégapparitions exactes), Écarlate / Violet + DLC, Légendes Z-A + Méga-Dimension, forme par forme (Vivaldaim, Flabébé, Prismillon, Zarbi…), rencontres fixes et Shiny Lock ; dans les jeux plus anciens, les lieux et les versions propres à une forme ou à un genre.
- Les apparitions massives d'ÉV sont déduites des espèces sauvages (hors Zone Zéro, hors légendaires). La liste publiée par Serebii les confirme toutes, forme par forme, sauf trois, retirées : Tournegrin, Corvaillus et Gigansel.

## Crédits

Données et sprites : [PokéAPI](https://pokeapi.co). Icônes de types : [duiker101/pokemon-type-svg-icons](https://github.com/duiker101/pokemon-type-svg-icons).
Pokémon est une marque de Nintendo / Game Freak / The Pokémon Company. Application de fan non officielle.
