// Lieux d'une option de chasse, tels qu'ils s'affichent sur la fiche et que l'assistant les reçoit.
/** @import { BestOption, EncounterData } from '../types.js' */
/** @import { Pokemon } from '../../data/pokedex.js' */
/** @import { Place } from '../places.js' */
import { isWildMode } from '../../data/encounterMethods.js';
import { frSpaces } from '../../lib/format.js';
import { placesOf } from '../places.js';

// Méthodes qui dépendent de l'heure, de la saison, de la météo… : au Poké Radar, dans les herbes seulement ; une chaîne d'appels
// à l'aide commence par une rencontre ordinaire.
/** @type {Record<string, (mode: string) => boolean>} */
const CONDITIONAL = { wild: isWildMode, radar: mode => mode === 'walk', sos: mode => isWildMode(mode) && !mode.startsWith('sos') };

/** Ce qu'il faut pour cette chance, sans répéter la méthode. @param {Place} place @param {string} method */
const needed = ({ when }, method) => (method === 'radar' ? when.split(', ').filter(x => x !== 'Poké Radar').join(', ') : when);

/**
 * Lieux d'une option de chasse. Là où la meilleure chance de rencontre demande une condition, les deux sont dites :
 * « Route 29 : 30 % (la nuit) », « Forêt Vestigion (Platine) : 4 % (cartouche Rouge Feu) ».
 * @param {Pick<BestOption, 'game' | 'cfg' | 'locations'>} option
 * @param {Pokemon} hunted Le Pokémon à chasser : celui de la fiche, ou sa pré-évolution.
 * @param {EncounterData} data
 * @returns {string[]}
 */
export function optionPlaces({ game, cfg, locations }, hunted, data) {
  const concerned = CONDITIONAL[cfg.method];
  const rows = concerned ? (placesOf(data, hunted)[game] || []).filter(x => concerned(x.mode)) : [];
  return locations.map(name => {
    const here = rows.filter(x => name === x.name || name.startsWith(`${x.name} (`));
    if (!here.length || here.some(x => !needed(x, cfg.method))) return name;
    const top = here.reduce((a, b) => (b.chance > a.chance ? b : a));
    return frSpaces(`${name} : ${top.chance} % (${needed(top, cfg.method)})`);
  });
}
