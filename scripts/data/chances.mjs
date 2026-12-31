// Chance d'apparition : PokéAPI donne une ligne par emplacement et par condition (heure, saison, météo…). On additionne
// celles d'un même moment, et on ne garde un moment que si sa table est complète (100 %, tous Pokémon confondus).
import { isWildMode } from '../../src/data/encounterMethods.js';

/** @typedef {{ key: string, chance: number, conditions: string[] }} Slot Emplacement d'une table de rencontres. */

// Tirées au sort avant la rencontre (Arbre à Miel) ou présentes d'office (Pokémon qui se promènent) : une chance n'y dit rien.
const NO_CHANCE = new Set(['honey-tree', 'wanderer', 'wanderer-water', 'chase-water']);
/** Ces rencontres ont-elles une table ? (Let's Go : la source donne 100 % à chaque Pokémon.) */
export const hasTable = (game, method) => game !== 'letsgo' && isWildMode(method) && !NO_CHANCE.has(method);

// « time-night » → « time » : les valeurs d'une même condition s'excluent. À la source, l'avant-Panthéon de la Plaine
// Verdoyante porte le nom d'une rareté d'Antre.
const kindOf = condition => (condition === 'max-den-rarity-special' ? 'story' : condition.split('-')[0]);

/** Tous les moments d'une table : une valeur de chaque condition. */
function momentsOf(slots) {
  const kinds = Map.groupBy(new Set(slots.flatMap(s => s.conditions)), kindOf);
  return [...kinds.values()].reduce((moments, values) => moments.flatMap(m => values.map(v => [...m, v])), [[]]);
}
const appears = (slot, moment) =>
  moment.filter(c => slot.conditions.includes(c)).length === new Set(slot.conditions.map(kindOf)).size;

/**
 * Chance (%) de chaque Pokémon au meilleur moment. Absent : aucune table complète, donc rien de sûr.
 * @param {Slot[]} slots Table d'une zone, d'une version et d'une méthode : tous les Pokémon.
 * @returns {Map<string, number>}
 */
export function chancesOf(slots) {
  const best = new Map();
  for (const moment of momentsOf(slots)) {
    const now = new Map();
    for (const s of slots) if (appears(s, moment)) now.set(s.key, (now.get(s.key) || 0) + s.chance);
    if ([...now.values()].reduce((sum, c) => sum + c, 0) !== 100) continue;
    for (const [key, chance] of now) best.set(key, Math.max(best.get(key) || 0, chance));
  }
  return best;
}
