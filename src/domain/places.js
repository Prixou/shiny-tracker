// Lieux où l'on rencontre un Pokémon, jeu par jeu et mode par mode, avec les versions concernées.
/** @import { EncounterData, PlaceRow } from './types.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
/** @import { VariantRule } from '../data/variantPlaces.js' */
import { NO_SHINY_MODES } from '../data/encounterMethods.js';
import { neverShiny } from '../data/fixed.js';
import { REGIONAL_FORMS } from '../data/forms.js';
import { GAME_BY_ID } from '../data/games.js';
import { getPokemon, isAvailableIn } from '../data/pokedex.js';
import { CHANGES_FORM, VARIANT_PLACES, WILD_FORM } from '../data/variantPlaces.js';

/**
 * @typedef {object} Place
 * @property {string} name
 * @property {string} mode Mode de rencontre (data/encounterMethods.js).
 * @property {number} min
 * @property {number} max
 * @property {number} chance Probabilité d'apparition (%), 0 si inconnue.
 * @property {string} when Quand cette probabilité est vraie (« la nuit »…), vide si c'est le cas ordinaire.
 * @property {number} versions Versions concernées (bits, dans l'ordre de `versions`), 0 : toutes.
 */

/** Une forme régionale a ses propres lieux ; une variante (femelle, forme…) a ceux de son espèce, ou une partie (placesOf). */
export const placeKey = p => (p.isForm ? p.key : String(p.baseId));

/**
 * Sait-on où se trouve cette forme dans ce jeu, et pas seulement son espèce ?
 * @param {EncounterData | null} data
 * @param {Pokemon} p
 * @param {string} gameId
 * @returns {boolean}
 */
export const knowsPlaces = (data, p, gameId) => !!data?.forms?.[p.key]?.[gameId] || gameId in (VARIANT_PLACES[p.key] || {});

/**
 * Ce Pokémon tel qu'il vit dans ce jeu : lui-même, ou l'autre forme que le jeu a à la place de la sienne (Bargantua Blanc dans Légendes Arceus).
 * @param {Pokemon} p
 * @param {string} gameId
 * @returns {Pokemon}
 */
export const wildForm = (p, gameId) => getPokemon(WILD_FORM[p.key]?.[gameId]) || p;

/**
 * La forme qu'on rencontre dans ce jeu à la place de celle de cette fiche, forme régionale comprise : Caninos de Hisui dans Légendes
 * Arceus (null : aucune).
 * @param {Pokemon} p
 * @param {string} gameId
 * @returns {Pokemon | null}
 */
export function localForm(p, gameId) {
  const wild = wildForm(p, gameId);
  if (wild !== p) return wild;
  if (p.isForm || p.isVariant || isAvailableIn(p, gameId)) return null;
  return REGIONAL_FORMS.filter(f => f.baseId === p.baseId).map(f => getPokemon(f.id)).find(q => isAvailableIn(q, gameId)) || null;
}

/**
 * La chance d'une forme dans un lieu de son espèce : la sienne, si elle en a une. Une chance inconnue le reste.
 * @param {Place} place
 * @param {VariantRule} rule
 * @returns {Place}
 */
function ownChance(place, { chance = place.chance, when = place.when }) {
  if (!place.chance) return place;
  const own = typeof chance === 'number' ? chance : chance[place.name] || 0;
  return { ...place, chance: own, when: own ? when : '' };
}

/**
 * Un lieu de l'espèce, vu par une forme qui n'est pas partout.
 * @param {string} gameId
 * @param {Place} place
 * @param {VariantRule | null} rule null : la forme n'existe pas dans ce jeu.
 * @returns {Place | null} null : elle n'y est pas.
 */
function ownPlace(gameId, place, rule) {
  const never = Array.isArray(rule?.exceptModes) ? rule.exceptModes : rule?.exceptModes?.[place.name];
  if (!rule || rule.except?.includes(place.name) || never?.includes(place.mode) || (rule.only && !rule.only.includes(place.name))) return null;
  if (rule.ally && place.mode === 'sos') return { ...ownChance(place, rule), mode: 'sos-ally' };
  const rank = typeof rule.version === 'object' ? rule.version[place.mode] : rule.version;
  if (rank === undefined || rule.both?.includes(place.name)) return ownChance(place, rule);
  const versions = (place.versions || allVersions(gameId)) & (1 << rank);
  return versions ? { ...ownChance(place, rule), versions } : null;
}

/**
 * Les lieux de l'espèce, vus par une forme qui n'est pas partout.
 * @param {string} gameId
 * @param {Place[]} places
 * @param {VariantRule | null} rule
 * @returns {Place[]}
 */
function ownPlaces(gameId, places, rule) {
  const found = places.map(x => ownPlace(gameId, x, rule)).filter(x => x !== null);
  // L'appel à l'aide, devenu celui d'un allié, était peut-être déjà dans la liste.
  const same = (/** @type {Place} */ a, /** @type {Place} */ b) => a.name === b.name && a.mode === b.mode && a.min === b.min && a.max === b.max;
  return rule?.ally ? found.filter((x, i) => found.findIndex(y => same(x, y)) === i) : found;
}

/** @param {EncounterData} data @param {PlaceRow} row @returns {Place} */
const readRow = (data, [, loc, m, min, max, chance, versions, when]) => ({
  name: data.locations[loc], mode: data.methods[m], min, max, chance: chance || 0, when: data.conditions?.[when] || '', versions: versions || 0
});

/** @type {WeakMap<EncounterData, Map<string, Record<string, Place[]>>>} */
const known = new WeakMap();
/**
 * Lieux d'un Pokémon, par jeu (lus une fois, puis gardés : ne pas les modifier).
 * @param {EncounterData | null} data
 * @param {Pokemon} p
 * @returns {Record<string, Place[]>}
 */
export function placesOf(data, p) {
  if (!data?.encounters) return {};
  if (!known.has(data)) known.set(data, new Map());
  const cache = known.get(data);
  const key = placeKey(p);
  if (!cache.has(key)) {
    /** @type {Record<string, Place[]>} */
    const byGame = {};
    for (const row of data.encounters[key] || []) (byGame[data.games[row[0]]] ||= []).push(readRow(data, row));
    cache.set(key, byGame);
  }
  const rules = VARIANT_PLACES[p.key] || {};
  const own = data.forms?.[p.key] || {};
  // Forme dont l'app ne connaît que les lieux de l'espèce : la chance de l'espèce n'est pas la sienne.
  const unsure = p.variantKind === 'form' && !CHANGES_FORM.has(p.baseId);
  if (!unsure && !Object.keys(rules).length && !Object.keys(own).length) return cache.get(key);
  const ownKey = `${p.key} seulement`; // à part de `key` : la fiche de l'espèce peut avoir une règle aussi
  if (!cache.has(ownKey)) {
    /** @type {Record<string, Place[]>} */
    const byGame = {};
    for (const [game, places] of Object.entries(cache.get(key))) {
      const found = own[game] ? own[game].map(row => readRow(data, row))
        : game in rules ? ownPlaces(game, places, rules[game])
          : unsure ? places.map(x => ownChance(x, { chance: 0 })) : places;
      if (found.length) byGame[game] = found;
    }
    cache.set(ownKey, byGame);
  }
  return cache.get(ownKey);
}

/**
 * Peut-on obtenir un shiny à soi avec cette rencontre ? (Non : échange en jeu, rencontre bloquée…)
 * @param {string} gameId
 * @param {string} mode
 * @param {string} key Clé des lieux (placeKey).
 * @returns {boolean}
 */
export const canShine = (gameId, mode, key) => !NO_SHINY_MODES.has(mode) && !neverShiny(gameId, mode, key);

/** Toutes les versions du jeu, en bits. */
const allVersions = gameId => (1 << (GAME_BY_ID[gameId]?.versions?.length || 1)) - 1;

/**
 * Noms des versions concernées (null : toutes).
 * @param {string} gameId
 * @param {number} [bits]
 * @returns {string[] | null}
 */
export function versionNames(gameId, bits) {
  const names = GAME_BY_ID[gameId]?.versions;
  if (!bits || !names || (bits & allVersions(gameId)) === allVersions(gameId)) return null;
  return names.filter((_, i) => bits & (1 << i));
}

/**
 * Versions qui ont au moins un de ces lieux (null : toutes).
 * @param {string} gameId
 * @param {Array<{ versions: number }>} places
 * @returns {string[] | null}
 */
export const versionsOf = (gameId, places) => versionNames(gameId, places.reduce((bits, x) => bits | (x.versions || allVersions(gameId)), 0));

/**
 * Noms des lieux, sans doublon. Un lieu propre à une version la précise, sauf si toute la liste est dans ce cas.
 * @param {string} gameId
 * @param {Place[]} places
 * @returns {string[]}
 */
export function placeNames(gameId, places) {
  const all = allVersions(gameId);
  if (places.every(x => !x.versions || x.versions === all)) return [...new Set(places.map(x => x.name))];
  const common = versionsOf(gameId, places)?.join();
  /** @type {Map<string, number>} */
  const byName = new Map();
  for (const x of places) byName.set(x.name, (byName.get(x.name) || 0) | (x.versions || all));
  return [...byName].map(([name, bits]) => {
    const only = versionNames(gameId, bits);
    return only && only.join() !== common ? `${name} (${only.join(', ')})` : name;
  });
}
