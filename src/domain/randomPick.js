// Tirage au sort : filtres proposés, Pokémon possibles et chasse à lancer une fois le Pokémon tiré.
/** @import { EncounterData, OddsConfig } from './types.js' */
/** @import { HuntIndex } from './huntIndex.js' */
/** @import { Settings } from './settings.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { POKEMON_TYPES, REGIONS } from '../data/constants.js';
import { needsLostItem } from '../data/fixed.js';
import { GAMES, isLockedIn } from '../data/games.js';
import { MAIN_DEX, isAvailableIn } from '../data/pokedex.js';
import { directOption } from './bestOptions.js';
import { huntPrefs } from './settings.js';
import { canHuntIn, huntConfigIn } from './zones.js';

/**
 * Filtres du tirage.
 * @typedef {object} RandomOptions
 * @property {'missing' | 'wish' | 'all'} pool Manquants, objectifs ou tous.
 * @property {string} region Région, ou « all ».
 * @property {string} type Type, ou « all ».
 * @property {string} game Jeu, ou « all ».
 * @property {boolean} noLock Seulement des Pokémon qu'on peut chasser.
 */

/** Régions qui ont au moins un Pokémon (la Génération 10 n'en a pas encore). */
export const RANDOM_REGIONS = REGIONS.filter(r => MAIN_DEX.some(p => p.region === r.id));

/**
 * Jeu proposé au tirage : son Pokédex est connu et on y chasse des shiny.
 * @param {{ id: string, dexes?: unknown }} g
 */
export const isRandomGame = g => !!g.dexes && canHuntIn(g.id);

/**
 * Filtres enregistrés, complétés. Un choix qui n'existe plus est remplacé par « tous ».
 * @param {Partial<RandomOptions>} [saved]
 * @returns {RandomOptions}
 */
export function randomOptions(saved = {}) {
  const known = (list, id) => (list.some(x => x.id === id) ? id : 'all');
  return {
    pool: ['missing', 'wish', 'all'].includes(saved.pool) ? saved.pool : 'missing',
    region: known(RANDOM_REGIONS, saved.region),
    type: known(POKEMON_TYPES, saved.type),
    game: known(GAMES.filter(isRandomGame), saved.game),
    noLock: saved.noLock !== false
  };
}

/**
 * Pokémon qui ont au moins une méthode de chasse, dans ce jeu ou dans n'importe lequel : hors rencontres dont l'objet ne
 * s'obtient plus, et hors espèces qu'on ne peut pas viser.
 * @param {HuntIndex | null | undefined} index Pokémon de chaque méthode.
 * @param {string | null} game null : tous les jeux.
 * @param {string[]} [hiddenMethods] Méthodes masquées dans les Réglages.
 * @returns {Set<string> | null} null : données de lieux indisponibles.
 */
export function huntableKeys(index, game, hiddenMethods = []) {
  if (!index) return null;
  // Masuda masquée : les mêmes œufs restent possibles sans elle, comme sur la fiche.
  const hidden = hiddenMethods.includes('egg') ? hiddenMethods : hiddenMethods.filter(m => m !== 'masuda');
  const keys = new Set();
  for (const e of index.entries) {
    if ((game && e.game !== game) || hidden.includes(e.method)) continue;
    for (const key of e.keys) if (!e.random.has(key) && !needsLostItem(e.game, key)) keys.add(key);
  }
  return keys;
}

/**
 * Pokémon possibles avec ces filtres.
 * @param {RandomOptions} opts
 * @param {{ shinies: Record<string, unknown>, wishlist: Record<string, unknown>, huntable: Set<string> | null }} context
 *   `huntable` : résultat de `huntableKeys`. Sans lui, on écarte au moins les Shiny Lock.
 * @returns {Pokemon[]}
 */
export function randomPool(opts, { shinies, wishlist, huntable }) {
  const game = opts.game !== 'all' ? opts.game : null;
  const possible = p => {
    if (!huntable) return (!game || isAvailableIn(p, game)) && !(opts.noLock && isLockedIn(p, game));
    if (huntable.has(p.key)) return true;
    return !opts.noLock && (!game || (isAvailableIn(p, game) && isLockedIn(p, game)));
  };
  return MAIN_DEX.filter(p => (opts.pool !== 'missing' || !shinies[p.key])
    && (opts.pool !== 'wish' || !!wishlist[p.key])
    && (opts.region === 'all' || p.region === opts.region)
    && (opts.type === 'all' || p.types.includes(opts.type))
    && possible(p));
}

/**
 * Réglages de la chasse du Pokémon tiré : sa meilleure option dans le jeu choisi, sinon dans les jeux possédés.
 * @param {Pokemon} p
 * @param {string | null} game Jeu choisi au moment du tirage.
 * @param {EncounterData | null} data
 * @param {Partial<Settings>} settings
 * @returns {OddsConfig | undefined} undefined : aucune option connue, réglages par défaut.
 */
export function randomHunt(p, game, data, settings) {
  if (game) return huntConfigIn(p, game, data, settings);
  return directOption(p, data, huntPrefs(settings))?.cfg;
}
