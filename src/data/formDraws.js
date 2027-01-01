// Formes que le jeu tire au hasard à chaque rencontre (lettre d'un Zarbi, couleur d'un Météno) : on vise le Pokémon, pas sa forme.
/** @import { Pokemon } from './pokedex.js' */
import { METHOD_BY_ID } from './methods.js';
import { TANOBY } from './variantPlaces.js';

/**
 * Tirage d'une forme : un individu sur `share` l'a (`only` : seulement ces formes ; `outbreak` : dans une apparition massive). Sans
 * `note`, la remarque de l'espèce le dit déjà (`formNoteIn`, variantPlaces.js).
 * @typedef {{ species: number, games: string[], only?: string[], outbreak?: true, share: number, note?: string }} FormDraw
 */

/** @param {string[]} letters */
const unown = (...letters) => letters.map(x => `v-unown-${x}`);

/**
 * Le premier tirage qui convient compte. D'après PKHeX (`FormRandom`, `EncounterSlot9`, `SolaceonRuins4`, `RuinsOfAlph4`), le code des
 * jeux (pret/pokeplatinum, pret/pokefirered) et la table des apparitions de Légendes Arceus.
 * @type {FormDraw[]}
 */
const DRAWS = [
  { species: 201, games: ['pla'], share: 28, note: 'La lettre est tirée au hasard parmi les 28.' },
  { species: 201, games: ['oras'], share: 28 },
  { species: 201, games: ['gsc'], share: 2 },
  // Ruines de Sinnoh : une salle pour chaque lettre de FRIEND, une pour les deux signes, et les vingt autres lettres dans les culs-de-sac.
  { species: 201, games: ['dpp', 'bdsp', 'hgss'], only: unown('exclamation', 'question'), share: 2, note: 'Une salle des ruines n\'a que les deux signes, autant l\'un que l\'autre.' },
  { species: 201, games: ['dpp', 'bdsp'], only: unown(...'friend'), share: 1, note: 'Une salle des ruines n\'a que cette lettre.' },
  { species: 201, games: ['dpp', 'bdsp'], share: 20, note: 'Dans les culs-de-sac des ruines, la lettre est tirée au hasard parmi 20.' },
  { species: 201, games: ['hgss'], share: 26, note: 'La lettre est tirée au hasard parmi celles que tu as débloquées : 26 une fois les quatre puzzles résolus.' },
  ...Object.values(TANOBY).flatMap(room => Object.entries(room)).map(([letter, part]) => (
    { species: 201, games: ['frlg'], only: unown(letter), share: 100 / part, note: `Dans sa salle, ${part} % des Zarbi ont cette lettre.` })),
  // La sauvegarde d'Écarlate / Violet garde une seule forme par apparition massive (PKHeX, `EncountOutbreakSave_formno`).
  { species: 774, games: ['sv'], outbreak: true, share: 1, note: 'Une apparition massive n\'a qu\'une couleur : attends-en une de la bonne.' },
  { species: 774, games: ['sm', 'usum', 'sv'], share: 7, note: 'La couleur est tirée au hasard parmi les 7.' }
];

// Un raid impose la forme ; de ces autres méthodes, l'app ne sait pas ce qu'on rencontre.
const NOT_WILD = new Set(['raid', 'reset', 'event', 'other']);

/**
 * Tirage dont dépend cette forme, dans une rencontre sauvage (null : aucun). Un œuf suit son parent, et la fiche de l'espèce accepte
 * toutes les formes.
 * @param {Pokemon | null | undefined} p
 * @param {{ game?: string, method?: string, opts?: Record<string, any> }} cfg
 * @returns {FormDraw | null}
 */
export const formDraw = (p, { game, method, opts }) => (p?.variantKind !== 'form' || METHOD_BY_ID[method]?.eggs || NOT_WILD.has(method) ? null
  : DRAWS.find(x => x.species === p.baseId && x.games.includes(game) && (!x.only || x.only.includes(p.key)) && (!x.outbreak || opts?.outbreak)) || null);

/** Sous la chance d'une chasse : « Un shiny sur 28 a cette forme. » @param {number} share */
export const drawOdds = share => (Number.isInteger(share) ? `Un shiny sur ${share} a cette forme.` : `${Math.round(100 / share)}\u00a0% des shiny ont cette forme.`);
