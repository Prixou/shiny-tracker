// Collecte des lieux de capture : une ligne par Pokémon (clé de l'application), jeu, lieu et mode de rencontre.
import { GAMES } from '../../src/data/games.js';
import { cleanPlace, isGhostPlace } from './placeNames.mjs';

const GAME_IDS = GAMES.map(g => g.id);
const indexer = list => {
  const known = new Map();
  return name => {
    if (!known.has(name)) { known.set(name, list.length); list.push(name); }
    return known.get(name);
  };
};

/**
 * Ligne : [jeu, lieu, mode, niveau min, niveau max, probabilité (%, 0 = inconnue), versions, condition].
 * `versions` : un bit par version du jeu (dans l'ordre de `versions` de data/games.js), absent (ou 0) si toutes conviennent.
 * `condition` : quand cette probabilité est vraie (« la nuit »…), absent si c'est le cas ordinaire.
 */
export function createPlaces() {
  const rows = new Map(); // clé du Pokémon → Map(« jeu|lieu|mode » → ligne)

  /**
   * @param {string | number} key Clé du Pokémon.
   * @param {string} game
   * @param {string} place
   * @param {string} method
   * @param {number} min
   * @param {number} max
   * @param {{ chance?: number, when?: string, version?: number }} [more] `version` : rang de la version (toutes si absent).
   */
  const add = (key, game, place, method, min, max, { chance = 0, when = '', version } = {}) => {
    if (isGhostPlace(place)) return;
    const name = cleanPlace(place);
    const id = `${game}|${name}|${method}`;
    const all = (1 << (GAMES[GAME_IDS.indexOf(game)].versions?.length || 1)) - 1;
    const bit = version == null ? all : 1 << version;
    if (!rows.has(String(key))) rows.set(String(key), new Map());
    const own = rows.get(String(key));
    const row = own.get(id);
    if (!row) { own.set(id, { game, name, method, min, max, chance, when, bits: bit, all }); return; }
    row.min = Math.min(row.min, min);
    row.max = Math.max(row.max, max);
    if (chance > row.chance || (chance === row.chance && !when)) Object.assign(row, { chance, when });
    row.bits |= bit;
  };

  /** Retire des lignes (source remplacée par une meilleure). */
  const drop = test => {
    for (const own of rows.values()) for (const [id, row] of own) if (test(row)) own.delete(id);
  };

  const build = () => {
    const methods = [];
    const locations = [];
    const conditions = [];
    const methodIdx = indexer(methods);
    const locIdx = indexer(locations);
    const conditionIdx = indexer(conditions);
    const order = k => Number(k.split('-')[0]) || Infinity; // les formes (« v-… ») à la fin
    const keys = [...rows.keys()].filter(k => rows.get(k).size).sort((a, b) => order(a) - order(b) || a.localeCompare(b));
    const encounters = {};
    for (const key of keys) {
      const own = [...rows.get(key).values()].sort((a, b) => GAME_IDS.indexOf(a.game) - GAME_IDS.indexOf(b.game));
      encounters[key] = own.map(r => {
        const row = [GAME_IDS.indexOf(r.game), locIdx(r.name), methodIdx(r.method), r.min, r.max, r.chance];
        const bits = r.bits === r.all ? 0 : r.bits;
        if (r.when) row.push(bits, conditionIdx(r.when));
        else if (bits) row.push(bits);
        return row;
      });
    }
    return { games: GAME_IDS, methods, locations, conditions, encounters };
  };

  return { add, drop, build, rows };
}
