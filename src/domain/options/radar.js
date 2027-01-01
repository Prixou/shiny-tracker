// Où le Poké Radar fonctionne : hautes herbes (et fleurs de Kalos), pas dans les grottes, les bâtiments ni les Safaris.
/** @import { Place } from '../places.js' */

// Lieux « Herbes / grotte » sans hautes herbes, ou interdits au Radar.
const NO_GRASS = {
  xy: /^(Cave |Caverne |Grotte |Hôtel |Route Victoire|Safari des Amis)/,
  dpp: /^(Chemin Rocheux|Entrée |Grand Marais|Grotte |Île de Fer|Mine |Mont Abrupt \((caverne|entrée)|Mont Couronné \((RdC|sous-sol|\d)|Route Victoire|Ruines |Temple |Tour |Tunnel |Vieux Château)/,
  bdsp: /^(Chemin Rocheux|Entrée |Grand Marais|Grotte |Île de Fer|Mine |Route Victoire|Ruines |Temple |Tour |Tunnel |Vieux Château)/
};
// DEPS ne distingue pas l'intérieur de l'extérieur de ces montagnes ; Diamant / Perle / Platine, si.
const MOUNTAINS = new Set(['Mont Couronné', 'Mont Abrupt']);
const RADAR_MODES = new Set(['walk', 'yellow-flowers', 'purple-flowers', 'red-flowers']);

/**
 * @param {'xy' | 'dpp' | 'bdsp'} gameId
 * @param {Place[]} places
 * @param {Place[]} [original] Pour DEPS : lieux du même Pokémon dans Diamant / Perle / Platine.
 * @returns {Place[]}
 */
export const radarPlaces = (gameId, places, original = []) => places.filter(x => RADAR_MODES.has(x.mode) && !NO_GRASS[gameId].test(x.name)
  && !(gameId === 'bdsp' && MOUNTAINS.has(x.name) && !original.some(o => o.name.startsWith(`${x.name} (extérieur`))));
