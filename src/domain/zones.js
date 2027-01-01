// Explorateur par zones : lieux d'un jeu et Pokémon qu'on y rencontre, avec la progression shiny.
/** @import { Catch, EncounterData, OddsConfig } from './types.js' */
/** @import { Settings } from './settings.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
/** @import { Place } from './places.js' */
import { getPokemon } from '../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../data/games.js';
import { encounterMethodName } from '../data/encounterMethods.js';
import { OTHER_VERSION_FORM } from '../data/variantPlaces.js';
import { collator, normalize } from '../lib/text.js';
import { directOption } from './bestOptions.js';
import { defaultMethodFor } from './hunt.js';
import { canShine, placesOf, versionsOf, wildForm } from './places.js';
import { hasCharm, huntPrefs } from './settings.js';

/**
 * Un Pokémon rencontré dans une zone.
 * @typedef {object} ZoneEncounter
 * @property {Pokemon} p
 * @property {string[]} methods Modes de rencontre (« Herbes / grotte », « Canne »…).
 * @property {number} minLevel
 * @property {number} maxLevel
 * @property {number} chance Meilleure probabilité d'apparition connue (%), 0 si inconnue.
 * @property {string} when Quand cette probabilité est vraie (« la nuit »…), vide si c'est le cas ordinaire.
 * @property {boolean} huntable Un shiny à soi y est possible (ni Shiny Lock, ni échange en jeu…).
 * @property {string[] | null} versions Versions concernées (null : toutes).
 * @property {{ name: string, versions: string[] } | null} other Ce que l'autre version a ici à sa place : sa femelle, son autre motif.
 */

/**
 * Lieu d'un jeu.
 * @typedef {object} Zone
 * @property {string} name
 * @property {ZoneEncounter[]} encounters Par numéro de Pokédex.
 */

// Zones calculées une fois par jeu (les données de lieux ne changent pas pendant la session).
/** @type {WeakMap<EncounterData, Map<string, Zone[]>>} */
const cache = new WeakMap();

/**
 * Peut-on chasser des shiny dans ce jeu ? (Rouge / Bleu / Jaune : pas de shiny en Gen 1.)
 * @param {string} gameId
 */
export const canHuntIn = gameId => (GAME_BY_ID[gameId]?.methods || []).some(m => m !== 'other');

/**
 * Jeux pour lesquels on connaît des lieux et où l'on peut chasser des shiny.
 * @param {EncounterData} data
 * @returns {Set<string>}
 */
export function gamesWithZones(data) {
  const used = new Set();
  for (const rows of Object.values(data?.encounters || {})) for (const [g] of rows) used.add(data.games[g]);
  return new Set([...used].filter(canHuntIn));
}

/** @param {EncounterData} data @param {string} gameId @param {string} zone @param {string} key @returns {ZoneEncounter['other']} */
function otherForm(data, gameId, zone, key) {
  const form = getPokemon(OTHER_VERSION_FORM[key]);
  const versions = form && versionsOf(gameId, (placesOf(data, form)[gameId] || []).filter(x => x.name === zone));
  return versions ? { name: form.name, versions } : null;
}

/**
 * Zones d'un jeu, triées par nom (« Route 2 » avant « Route 10 »).
 * @param {EncounterData} data
 * @param {string} gameId
 * @returns {Zone[]}
 */
export function zonesOf(data, gameId) {
  if (!data?.encounters) return [];
  let byGame = cache.get(data);
  if (!byGame) cache.set(data, (byGame = new Map()));
  if (byGame.has(gameId)) return byGame.get(gameId);

  /** @type {Map<string, Map<string, { methods: Set<string>, minLevel: number, maxLevel: number, chance: number, when: string, shine: boolean, rows: Place[] }>>} */
  const places = new Map();
  const here = key => wildForm(getPokemon(key), gameId);
  for (const key of Object.keys(data.encounters)) {
    for (const row of placesOf(data, here(key))[gameId] || []) {
      const { name, mode, min, max, chance, when } = row;
      if (!places.has(name)) places.set(name, new Map());
      const zone = places.get(name);
      const e = zone.get(key) || { methods: new Set(), minLevel: min, maxLevel: max, chance: 0, when: '', shine: false, rows: [] };
      e.methods.add(encounterMethodName(mode));
      e.minLevel = Math.min(e.minLevel, min);
      e.maxLevel = Math.max(e.maxLevel, max);
      if (chance > e.chance || (chance === e.chance && !when)) Object.assign(e, { chance, when });
      e.shine ||= canShine(gameId, mode, key);
      e.rows.push(row);
      zone.set(key, e);
    }
  }

  const zones = [...places].map(([name, entries]) => ({
    name,
    encounters: [...entries].map(([key, { methods, shine, rows, ...e }]) => {
      const p = here(key);
      const versions = versionsOf(gameId, rows);
      return { ...e, p, methods: [...methods], huntable: shine && !isLockedIn(p, gameId), versions, other: versions && otherForm(data, gameId, name, key) };
    }).sort((x, y) => x.p.id - y.p.id || x.p.key.localeCompare(y.p.key))
  })).sort((x, y) => collator.compare(x.name, y.name));
  byGame.set(gameId, zones);
  return zones;
}

/**
 * Zones dont le nom contient le texte tapé ; sinon, celles qui ont un mot commençant par chacun des mots tapés
 * (« zone sauvage 5 » pour « Zone sauvage nº 5 », « foret jade » pour « Forêt de Jade »).
 * @param {Zone[]} zones
 * @param {string} query
 * @returns {Zone[]}
 */
export function searchZones(zones, query) {
  const q = normalize(query);
  const found = zones.filter(z => normalize(z.name).includes(q));
  return found.length ? found : zones.filter(z => q.split(' ').every(w => ` ${normalize(z.name)}`.includes(` ${w}`)));
}

/**
 * Un Pokémon de la zone manque-t-il (pas encore shiny, et chassable à cet endroit) ?
 * @param {ZoneEncounter} e
 * @param {Record<string, Catch>} shinies
 */
export const isMissingHere = (e, shinies) => e.huntable && !shinies[e.p.key];

/**
 * Progression d'une zone : shiny manquants (chassables ici) et déjà obtenus.
 * @param {Zone} zone
 * @param {Record<string, Catch>} shinies
 * @returns {{ missing: number, caught: number, total: number }}
 */
export const zoneProgress = (zone, shinies) => ({
  missing: zone.encounters.filter(e => isMissingHere(e, shinies)).length,
  caught: zone.encounters.filter(e => shinies[e.p.key]).length,
  total: zone.encounters.length
});

/**
 * Espèces manquantes trouvables dans au moins une zone du jeu.
 * @param {Zone[]} zones
 * @param {Record<string, Catch>} shinies
 * @returns {number}
 */
export function missingInGame(zones, shinies) {
  const keys = new Set();
  for (const z of zones) for (const e of z.encounters) if (isMissingHere(e, shinies)) keys.add(e.p.key);
  return keys.size;
}

/**
 * Réglages d'une nouvelle chasse de ce Pokémon dans ce jeu : la meilleure option connue du jeu,
 * sinon la méthode par défaut.
 * @param {Pokemon} p
 * @param {string} gameId
 * @param {EncounterData} data
 * @param {Partial<Settings>} settings
 * @returns {OddsConfig}
 */
export function huntConfigIn(p, gameId, data, settings) {
  const option = directOption(p, data, huntPrefs(settings), gameId);
  return option ? option.cfg : { game: gameId, method: defaultMethodFor(gameId), opts: {}, charm: hasCharm(settings, gameId) };
}
