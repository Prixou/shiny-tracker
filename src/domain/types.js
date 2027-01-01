// Formes des données de l'application, décrites en JSDoc.
// L'éditeur s'en sert pour l'autocomplétion et `npm run typecheck` (TypeScript) les vérifie.
// Utilisation dans un fichier : /** @import { Catch, Hunt } from './types.js' */

/**
 * Réglages de taux d'une chasse ou d'une option de chasse.
 * @typedef {object} OddsConfig
 * @property {string} game Identifiant de jeu (data/games.js).
 * @property {string} method Identifiant de méthode (data/methods.js).
 * @property {Record<string, number | boolean>} [opts] Options de la méthode (sandwich, apparition massive…).
 * @property {boolean} [charm] Charme Chroma.
 * @property {number | null} [customOdds] Taux saisi à la main (1/x), prioritaire sur le calcul.
 */

/**
 * Exemplaire shiny capturé.
 * @typedef {object} Catch
 * @property {string} id
 * @property {string} key Clé du Pokémon (« 25 », « 37-alola », « v-charizard-mega-x »…).
 * @property {string} date Date locale « AAAA-MM-JJ » ('' si inconnue).
 * @property {number} timestamp
 * @property {string} method
 * @property {Record<string, number | boolean>} opts
 * @property {string} ball Identifiant de Poké Ball (data/constants.js).
 * @property {string} game Identifiant de jeu ('' si non précisé).
 * @property {number} count Rencontres.
 * @property {number} elapsedMs
 * @property {number} odds Taux au moment de la capture (1/x).
 * @property {number | null} luck Ratio de chance (null : déduit de count / odds).
 * @property {number} phases Nombre de phases de la chasse.
 * @property {string} nickname
 * @property {'' | 'm' | 'f'} gender
 * @property {string} notes
 * @property {string | null} huntId Chasse d'origine.
 * @property {string} [phaseOf] Chasse pendant laquelle ce shiny est apparu (phase) : ses rencontres y sont déjà comptées.
 * @property {number} updatedAt
 * @property {string} [nature]
 * @property {string} [ability]
 * @property {number | ''} [level]
 * @property {boolean} [alpha] Baron (Légendes Arceus, Z-A).
 * @property {string} [mark]
 * @property {string} [teraType]
 * @property {string} [language]
 * @property {boolean} [inHome] Transféré dans Pokémon HOME.
 * @property {boolean} [provisional] Exemplaire provisoire (distribution), à remplacer par un shiny chassé soi-même.
 * @property {boolean} [verified] Détails confirmés (édition en lot ou fiche) : n'est plus « à vérifier ».
 * @property {boolean} [boxed] Exemplaire rangé à sa place dans les boîtes HOME du living dex.
 * @property {boolean} [wished] Son Pokémon était un objectif : retirer la capture l'y remet.
 * @property {number} [customOdds] Taux saisi à la main (1/x), gardé quand le jeu ou la méthode changent.
 */

/**
 * Phase terminée d'une chasse (autre shiny apparu ou chaîne rompue).
 * @typedef {object} Phase
 * @property {number} count Compteur au moment de la phase.
 * @property {number} at
 * @property {string} key Pokémon apparu ('' si non précisé).
 * @property {string} note
 */

/**
 * Chasse en cours ou terminée.
 * @typedef {object} Hunt
 * @property {string} id
 * @property {string} targetId Clé du Pokémon ciblé.
 * @property {string} game
 * @property {string} method
 * @property {Record<string, number | boolean>} opts
 * @property {boolean} charm
 * @property {number | null} customOdds
 * @property {number} count Compteur de la phase en cours.
 * @property {number} step Valeur ajoutée à chaque appui.
 * @property {Phase[]} phases
 * @property {number} elapsedMs Temps cumulé hors chrono en cours.
 * @property {number | null} startedAt Début du chrono en cours (null : en pause).
 * @property {number} [offTimer] Rencontres faites sans chrono (compteur de départ, correction à la main) : exclues du rythme.
 * @property {number} [idleMs] Chrono arrêté faute d'appui : temps passé sans rien compter, proposé au retrait.
 * @property {'active' | 'done'} status
 * @property {number} createdAt
 * @property {number} updatedAt
 * @property {number | null} finishedAt
 * @property {boolean} [wished] Chasse terminée : son Pokémon était un objectif, la reprendre l'y remet.
 * @property {string} notes
 */

/**
 * Liste perso de Pokémon.
 * @typedef {object} PokemonList
 * @property {string} id
 * @property {string} name
 * @property {string} emoji
 * @property {Record<string, boolean>} keys Clés des Pokémon de la liste.
 * @property {number} updatedAt
 */

/** @typedef {Record<string, boolean>} Wishlist Objectifs : { clé du Pokémon: true }. */

/**
 * Données synchronisées et sauvegardées.
 * @typedef {object} AppData
 * @property {Catch[]} catches
 * @property {Hunt[]} hunts
 * @property {Wishlist} wishlist
 * @property {PokemonList[]} lists
 */

/**
 * Instantané de l'état, pour les traitements hors React (assistant, export) : voir selectSnapshot.
 * @typedef {AppData & {
 *   settings: import('./settings.js').Settings,
 *   ui: Record<string, any>,
 *   shinies: Record<string, Catch>,
 *   catchesByKey: Record<string, Catch[]>
 * }} Snapshot
 */

/**
 * Façon d'obtenir un shiny (écran « Meilleures options », assistant, plan Banque).
 * @typedef {object} BestOption
 * @property {string} game
 * @property {OddsConfig} cfg Réglages prêts pour une nouvelle chasse.
 * @property {number} odds Meilleur taux atteignable (1/x).
 * @property {string} label
 * @property {string[]} locations
 * @property {string | null} [note]
 * @property {string[]} [versions] Versions où cette option existe, si ce n'est pas dans toutes.
 * @property {string} [via] Clé de la pré-évolution à chasser, puis à faire évoluer.
 * @property {number} [perHour] Essais par heure, si la méthode est ici bien plus lente que d'habitude.
 * @property {number} [share] Un individu sur combien convient (femelle cherchée, évolution réservée à un genre, forme tirée au hasard) :
 *   compté dans le classement.
 * @property {boolean} [guaranteed] Shiny assuré (un par partie) : rien à compter.
 * @property {boolean} [aside] Rencontre au hasard, impossible à cibler : jamais proposée comme meilleure option.
 */

/**
 * Un lieu où l'on rencontre un Pokémon : [jeu, lieu, mode, niveau min, niveau max, chance %, versions, condition].
 * `versions` est absent (ou 0) quand toutes les versions du jeu sont concernées (sinon : bits, dans l'ordre de `versions`),
 * `condition` quand la chance est celle du cas ordinaire.
 * @typedef {[number, number, number, number, number, number, number?, number?]} PlaceRow
 */

/**
 * Données de lieux de capture (src/data/encounters.json, chargées à la demande).
 * Les chaînes sont dédupliquées : les rencontres pointent vers leurs index.
 * @typedef {object} EncounterData
 * @property {string[]} games Identifiants de jeu.
 * @property {string[]} methods Modes de rencontre PokéAPI (« walk », « old-rod »…).
 * @property {string[]} locations
 * @property {string[]} [conditions] Quand une chance est vraie : « la nuit », « apparition massive »…
 * @property {Record<string, PlaceRow[]>} encounters Par Pokémon (clé d'espèce ou de forme régionale).
 * @property {Record<string, Record<string, PlaceRow[]>>} [forms] Lieux des formes (clé → jeu → lignes) dans les jeux dont les tables
 *   les distinguent. Liste vide : l'espèce est dans ce jeu, pas cette forme.
 * @property {Record<string, number>} [svRaids] Raids Téracristal classiques d'ÉV : versions (bits) par Pokémon, et par forme de `forms`.
 * @property {boolean} [error] Chargement impossible.
 */

/**
 * Entrée des piles d'annulation et de rétablissement : tranches changées par l'action, avant et après elle
 * (voir domain/history.js).
 * @typedef {object} UndoEntry
 * @property {string} id
 * @property {string} label Texte du toast « Annuler ».
 * @property {Record<string, any>} before
 * @property {Record<string, any>} after
 * @property {number} at
 */

export {};
