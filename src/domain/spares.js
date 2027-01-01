// Doublons à faire évoluer : des shiny qui manquent, sans chasser.
/** @import { Catch } from './types.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { EVOLVING_FORM, wildEvolvesIn } from '../data/evolutions.js';
import { GAMES } from '../data/games.js';
import { MAIN_DEX } from '../data/pokedex.js';
import { ancestorsOf, evolutionPath } from './family.js';

// Jeux où un Pokémon peut arriver de Pokémon HOME pour y évoluer.
const HOME_GAMES = GAMES.filter(g => g.platform === 'switch' && g.dexes && g.id !== 'letsgo' && g.id !== 'champions').map(g => g.id);

/**
 * Cet exemplaire peut-il devenir `target` : dans son jeu, ou dans un jeu Switch en passant par Pokémon HOME ?
 * Les évolutions réservées à un genre ou au hasard ne sont pas comptées (on ne le connaît pas toujours).
 * @param {Catch} c
 * @param {Pokemon} from
 * @param {Pokemon} target
 */
function canBecome(c, from, target) {
  return (wildEvolvesIn(target.key, c.game) || from.key === EVOLVING_FORM[target.key]) && [c.game, ...HOME_GAMES].some(id => evolutionPath(from, target, id)?.share === 1);
}

/** Exemplaires à soi (les provisoires seront remplacés). @param {Catch[]} [copies] */
const own = copies => (copies || []).filter(c => !c.provisional);

/**
 * Pré-évolution la plus proche dont on a un exemplaire en trop, qui peut devenir `p` (null : aucune).
 * @param {Pokemon} p
 * @param {Record<string, Catch[]>} catchesByKey
 * @returns {{ from: Pokemon, copies: number } | null}
 */
export function spareFor(p, catchesByKey) {
  if (p.isVariant) return null;
  for (const from of ancestorsOf(p)) {
    const copies = own(catchesByKey[from.key]);
    if (copies.length > 1 && copies.some(c => canBecome(c, from, p))) return { from, copies: copies.length };
  }
  return null;
}

/**
 * Tous les shiny manquants que des doublons peuvent donner en évoluant. Un exemplaire de chaque Pokémon reste dans la
 * collection, et un doublon ne sert qu'une fois.
 * @param {Record<string, Catch[]>} catchesByKey
 * @returns {Array<{ p: Pokemon, from: Pokemon }>}
 */
export function evolvableSpares(catchesByKey) {
  /** @type {Map<string, Catch[]>} */
  const spares = new Map();
  for (const [key, copies] of Object.entries(catchesByKey)) if (own(copies).length > 1) spares.set(key, own(copies));
  const out = [];
  if (!spares.size) return out;
  for (const p of MAIN_DEX) {
    if (own(catchesByKey[p.key]).length) continue;
    for (const from of ancestorsOf(p)) {
      const list = spares.get(from.key) || [];
      const i = list.length > 1 ? list.findIndex(c => canBecome(c, from, p)) : -1;
      if (i < 0) continue;
      list.splice(i, 1);
      out.push({ p, from });
      break;
    }
  }
  return out;
}
