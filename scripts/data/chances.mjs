// Chance d'apparition : PokéAPI donne une ligne par emplacement et par condition (heure, saison, météo…). On additionne
// celles d'un même moment, et on ne garde un moment que si sa table est complète (100 %, tous Pokémon confondus).
import { isWildMode } from '../../src/data/encounterMethods.js';
import { conditionName, kindOf } from './conditions.mjs';

/** @typedef {{ key: string, chance: number, conditions: string[] }} Slot Emplacement d'une table de rencontres. */

// Tirées au sort avant la rencontre (Arbre à Miel) ou présentes d'office (Pokémon qui se promènent) : une chance n'y dit rien.
const NO_CHANCE = new Set(['honey-tree', 'wanderer', 'wanderer-water', 'chase-water']);
/** Ces rencontres ont-elles une table ? (Let's Go : la source donne 100 % à chaque Pokémon.) */
export const hasTable = (game, method) => game !== 'letsgo' && isWildMode(method) && !NO_CHANCE.has(method);

/** Tous les moments d'une table : une valeur de chaque sorte de condition. */
function momentsOf(slots) {
  const kinds = Map.groupBy(new Set(slots.flatMap(s => s.conditions)), kindOf);
  return [...kinds.values()].reduce((moments, values) => moments.flatMap(m => values.map(v => [...m, v])), [[]]);
}
const appears = (slot, moment) =>
  moment.filter(c => slot.conditions.includes(c)).length === new Set(slot.conditions.map(kindOf)).size;

/** Condition à remplir pour avoir cette chance, au plus simple des moments qui la donnent. */
function conditionOf(best, moments) {
  const texts = best.map(moment => moment.map((_, i) => {
    const values = list => list.filter(m => m.every((c, j) => j === i || c === moment[j])).map(m => m[i]);
    return conditionName(values(best), values(moments));
  }).filter(Boolean));
  return texts.reduce((a, b) => (b.length < a.length ? b : a)).join(', ');
}

/**
 * Chance (%) de chaque Pokémon au meilleur moment, et ce moment s'il a quelque chose de particulier (« la nuit »).
 * Absent : aucune table complète, donc rien de sûr.
 * @param {Slot[]} slots Table d'une zone, d'une version et d'une méthode : tous les Pokémon.
 * @returns {Map<string, { chance: number, when: string }>}
 */
export function chancesOf(slots) {
  const tables = momentsOf(slots).map(moment => {
    const chances = new Map();
    for (const s of slots) if (appears(s, moment)) chances.set(s.key, (chances.get(s.key) || 0) + s.chance);
    return { moment, chances };
  }).filter(t => [...t.chances.values()].reduce((sum, c) => sum + c, 0) === 100);
  const found = new Map();
  for (const key of new Set(tables.flatMap(t => [...t.chances.keys()]))) {
    const chance = Math.max(...tables.map(t => t.chances.get(key) || 0));
    const best = tables.filter(t => t.chances.get(key) === chance).map(t => t.moment);
    found.set(key, { chance, when: conditionOf(best, tables.map(t => t.moment)) });
  }
  return found;
}
