// Objectifs (⭐) : capturer un Pokémon atteint le sien ; retirer la capture, cochée par erreur, le rend.
/** @import { AppData, Catch } from './types.js' */
import { setKeys, withoutKey } from './lists.js';

/** @typedef {Pick<AppData, 'catches' | 'wishlist'>} Collection */

/**
 * Ce que retient une capture (ou une chasse terminée) de l'objectif qu'elle atteint, pour pouvoir le rendre.
 * @param {Record<string, boolean>} wishlist
 * @param {string} key
 * @returns {{ wished?: true }}
 */
export const reachedGoal = (wishlist, key) => (wishlist[key] ? { wished: true } : {});

/**
 * Confie un objectif atteint à un autre exemplaire du même Pokémon (null : il n'y en a plus).
 * @param {Catch[]} catches
 * @param {string} key
 * @param {number} now
 * @returns {Catch[] | null}
 */
function entrust(catches, key, now) {
  const copies = catches.filter(c => c.key === key);
  if (!copies.length) return null;
  return copies.some(c => c.wished) ? catches : catches.map(c => (c === copies[0] ? { ...c, wished: true, updatedAt: now } : c));
}

/**
 * Retire des captures. Un Pokémon qui était un objectif le redevient ; s'il en reste un exemplaire, l'objectif est
 * toujours atteint, et c'est cet exemplaire qui s'en souvient.
 * @param {Collection} data
 * @param {(c: Catch) => boolean} isRemoved
 * @param {number} now
 * @returns {Collection}
 */
export function dropCatches({ catches, wishlist }, isRemoved, now) {
  let left = catches.filter(c => !isRemoved(c));
  const back = [];
  for (const key of new Set(catches.filter(c => c.wished && isRemoved(c)).map(c => c.key))) {
    const next = entrust(left, key, now);
    if (next) left = next; else back.push(key);
  }
  return { catches: left, wishlist: back.length ? setKeys(wishlist, back, true) : wishlist };
}

/**
 * Un exemplaire a évolué : il compte pour son évolution, dont il atteint l'objectif, et perd sa place dans les boîtes HOME.
 * L'objectif de sa pré-évolution reste à un autre exemplaire, s'il y en a un.
 * @param {Collection} data
 * @param {string} id
 * @param {string} key Clé de l'évolution.
 * @param {number} now
 * @returns {Collection}
 */
export function evolveCopy({ catches, wishlist }, id, key, now) {
  const from = catches.find(c => c.id === id);
  const next = catches.map(c => {
    if (c !== from) return c;
    const { boxed: _, wished: __, ...kept } = c;
    return { ...kept, key, ...reachedGoal(wishlist, key), updatedAt: now };
  });
  return { catches: (from?.wished && entrust(next, from.key, now)) || next, wishlist: withoutKey(wishlist, key) };
}

/**
 * Pokémon voulus : ceux des objectifs, et ceux dont une capture s'en souvient.
 * @param {Catch[]} catches
 * @param {Record<string, boolean>} wishlist
 * @returns {Record<string, boolean>}
 */
export const goalsOf = (catches, wishlist) => setKeys(wishlist, catches.filter(c => c.wished).map(c => c.key), true);

/**
 * Objectifs après une fusion. Chaque Pokémon voulu est dans la liste tant qu'il manque ; sinon, c'est un de ses exemplaires
 * qui s'en souvient. Une étoile mise à la main sur un Pokémon déjà capturé y reste.
 * @param {Collection} merged Captures et liste fusionnées.
 * @param {Collection[]} sides Données d'ici et d'ailleurs, avant la fusion.
 * @param {Record<string, boolean>} wanted Pokémon encore voulus (goalsOf), fusionnés.
 * @param {number} now
 * @returns {Collection}
 */
export function settleGoals({ catches, wishlist }, sides, wanted, now) {
  /** @type {Map<string, string>} Premier exemplaire de chaque Pokémon. */
  const first = new Map();
  const held = new Set();
  for (const c of catches) {
    if (!first.has(c.key)) first.set(c.key, c.id);
    if (c.wished) held.add(c.key);
  }
  const isByHand = key => wishlist[key] && sides.some(s => s.wishlist[key] && s.catches.some(c => c.key === key));
  const stars = Object.keys(wanted).filter(key => !first.has(key) || isByHand(key));
  const missing = new Set(Object.keys(wanted).filter(key => first.has(key) && !held.has(key) && !stars.includes(key)).map(key => first.get(key)));
  // Une marque sans objectif : abandonné ailleurs, ou celui d'un Pokémon qui a évolué entre-temps.
  const isStale = c => c.wished && !wanted[c.key];
  const mark = c => {
    if (!missing.has(c.id) && !isStale(c)) return c;
    const { wished: _, ...rest } = c;
    return { ...rest, ...(missing.has(c.id) ? { wished: true } : {}), updatedAt: Math.max(now, (c.updatedAt || 0) + 1) };
  };
  return {
    catches: missing.size || catches.some(isStale) ? catches.map(mark) : catches,
    wishlist: setKeys({}, stars, true)
  };
}
