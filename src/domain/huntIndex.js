// Pokémon disponibles par méthode de chasse : pour chaque jeu et chaque méthode, les espèces (et formes
// régionales) qu'on peut y chasser, d'après les mêmes règles que les meilleures options de la fiche.
/** @import { EncounterData } from './types.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { GAMES, GAME_BY_ID } from '../data/games.js';
import { METHOD_BY_ID } from '../data/methods.js';
import { MAIN_DEX } from '../data/pokedex.js';
import { WILD_FORM } from '../data/variantPlaces.js';
import { runSteps } from '../lib/steps.js';
import { huntOptions } from './bestOptions.js';
import { wildForm } from './places.js';

/**
 * Une méthode dans un jeu, avec les Pokémon qu'on peut y chasser.
 * @typedef {object} HuntMethodEntry
 * @property {string} id « jeu|méthode » (filtre du Pokédex).
 * @property {string} game
 * @property {string} method
 * @property {Set<string>} keys Clés des Pokémon disponibles.
 * @property {Set<string>} random Ceux d'entre eux qu'on ne peut pas viser : croisés au hasard en expédition Dynamax, ou alliés d'une autre espèce.
 */

/** @typedef {{ entries: HuntMethodEntry[], byId: Map<string, HuntMethodEntry> }} HuntIndex */

/** @type {WeakMap<EncounterData, HuntIndex>} */
const cache = new WeakMap();

/**
 * Index déjà calculé (undefined : pas encore).
 * @param {EncounterData} data
 */
export const knownHuntIndex = data => cache.get(data);

/**
 * Toutes les options de ce Pokémon. Là où le jeu a une autre forme à la place de la sienne, celles de cette forme s'y ajoutent, sauf
 * par une méthode qui donne aussi la sienne (l'œuf) : Bargantua Blanc dans Légendes Arceus.
 * @param {Pokemon} p
 * @param {EncounterData} data
 */
function optionsOf(p, data) {
  const own = huntOptions(p, data, {}, { all: true }).map(o => ({ key: p.key, ...o }));
  return own.concat(Object.keys(WILD_FORM[p.key] || {}).flatMap(game => {
    const local = wildForm(p, game);
    return huntOptions(local, data, {}, { all: true })
      .filter(o => o.game === game && !own.some(x => x.game === game && x.cfg.method === o.cfg.method)).map(o => ({ key: local.key, ...o }));
  }));
}

/**
 * Index des méthodes de chasse, un Pokémon par étape (calcul réparti par l'écran : lib/useSteps.js), puis gardé :
 * du jeu le plus récent au plus ancien, dans l'ordre des méthodes de chaque jeu.
 * @param {EncounterData} data
 * @returns {Generator<void, HuntIndex>}
 */
export function* huntIndexSteps(data) {
  /** @type {Map<string, HuntMethodEntry>} */
  const byId = new Map();
  for (const p of MAIN_DEX) {
    for (const o of optionsOf(p, data)) {
      const id = huntMethodId(o.game, o.cfg.method);
      if (!byId.has(id)) byId.set(id, { id, game: o.game, method: o.cfg.method, keys: new Set(), random: new Set() });
      byId.get(id).keys.add(o.key);
      if (o.aside) byId.get(id).random.add(o.key);
    }
    yield;
  }
  const gameRank = new Map(GAMES.map((g, i) => [g.id, i]));
  const methodRank = e => GAME_BY_ID[e.game]?.methods.indexOf(e.method) ?? 99;
  const entries = [...byId.values()].sort((a, b) => (gameRank.get(a.game) ?? 99) - (gameRank.get(b.game) ?? 99) || methodRank(a) - methodRank(b));
  const index = { entries, byId };
  cache.set(data, index);
  return index;
}

/**
 * Le même, d'une traite.
 * @param {EncounterData} data
 * @returns {HuntIndex}
 */
export const huntMethodIndex = data => cache.get(data) || runSteps(huntIndexSteps(data));

/**
 * @param {string} game
 * @param {string} method
 * @returns {string}
 */
export const huntMethodId = (game, method) => `${game}|${method}`;

/**
 * Libellé court : « 📡 Poké Radar · XY ».
 * @param {string} id
 * @returns {string}
 */
export function huntMethodLabel(id) {
  const [game, method] = id.split('|');
  const m = METHOD_BY_ID[method];
  return `${m?.icon || ''} ${m?.name || method} · ${GAME_BY_ID[game]?.short || game}`.trim();
}

/**
 * Pokémon déjà obtenus parmi ceux d'une méthode.
 * @param {HuntMethodEntry} entry
 * @param {Record<string, unknown>} shinies
 * @returns {number}
 */
export const caughtIn = (entry, shinies) => [...entry.keys].filter(k => shinies[k]).length;
