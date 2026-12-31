// Femelles à l'apparence différente (« Évoli ♀ ») : leur proportion, et les rencontres où le jeu impose le genre.
/** @import { Pokemon } from './pokedex.js' */

/** Femelles sur huit individus (`gender_rate` de PokéAPI), quand ce n'est pas la moitié. @type {Record<string, number>} */
const IN_EIGHT = { 3: 1, 64: 2, 65: 2, 133: 1, 154: 1, 255: 1, 256: 1, 257: 1, 369: 1, 415: 1, 668: 7 };

/**
 * Rencontres au genre imposé (tables de PKHeX) : jeu → espèce → méthode → versions où c'est une femelle, en bits dans
 * l'ordre de `versions` (0 : toujours un mâle).
 * @type {Record<string, Record<string, Record<string, number>>>}
 */
const IMPOSED = {
  gsc: { 130: { event: 0 } },
  b2w2: { 443: { event: 0 }, 593: { reset: 2 } },
  oras: { 323: { reset: 3 } },
  swsh: { 678: { wild: 2, raid: 2 }, 876: { wild: 2, raid: 2, dynamax: 0 } }
};

const isFemale = p => p?.variantKind === 'gender';

/**
 * Versions où cette chasse ne donne que des femelles, en bits (0 : que des mâles ; undefined : genre tiré au hasard, ou
 * Pokémon qui n'est pas une variante femelle).
 * @param {Pokemon | null | undefined} p
 * @param {{ game?: string, method?: string }} cfg
 * @returns {number | undefined}
 */
export const femaleVersions = (p, { game, method }) => (isFemale(p) ? IMPOSED[game]?.[p.baseId]?.[method] : undefined);

/**
 * Un individu sur combien est la femelle cherchée ? (1 : rien à partager, le genre est imposé ou ce n'est pas une femelle.)
 * @param {Pokemon | null | undefined} p
 * @param {{ game?: string, method?: string }} [cfg] Chasse, pour les rencontres au genre imposé.
 * @returns {number}
 */
export const femaleShare = (p, cfg = {}) => (!isFemale(p) || femaleVersions(p, cfg) !== undefined ? 1 : 8 / (IN_EIGHT[p.baseId] || 4));

/** Remarque d'une option : « Il faut aussi que ce soit une femelle (1 sur 8). » @param {number} share */
export const femaleNote = share => `Il faut aussi que ce soit une femelle (${share < 2 ? `${8 / share} sur 8` : `1 sur ${share}`}).`;

/** Même chose sous la chance d'une chasse : « Un shiny sur 8 est une femelle. » @param {number} share */
export const femaleOdds = share => (share < 2 ? `${8 / share} shiny sur 8 sont des femelles.` : `Un shiny sur ${share} est une femelle.`);
