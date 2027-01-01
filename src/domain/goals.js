// Objectifs (⭐) : capturer un Pokémon atteint le sien ; retirer la capture, cochée par erreur, le rend.
/** @import { AppData, Catch } from './types.js' */
import { setKeys } from './lists.js';

/**
 * Ce que retient une capture (ou une chasse terminée) de l'objectif qu'elle atteint, pour pouvoir le rendre.
 * @param {Record<string, boolean>} wishlist
 * @param {string} key
 * @returns {{ wished?: true }}
 */
export const reachedGoal = (wishlist, key) => (wishlist[key] ? { wished: true } : {});

/**
 * Retire des captures. Un Pokémon qui était un objectif le redevient ; s'il en reste un exemplaire, l'objectif est
 * toujours atteint, et c'est cet exemplaire qui s'en souvient.
 * @param {Pick<AppData, 'catches' | 'wishlist'>} data
 * @param {(c: Catch) => boolean} isRemoved
 * @param {number} now
 * @returns {Pick<AppData, 'catches' | 'wishlist'>}
 */
export function dropCatches({ catches, wishlist }, isRemoved, now) {
  let left = catches.filter(c => !isRemoved(c));
  const back = [];
  for (const key of new Set(catches.filter(c => c.wished && isRemoved(c)).map(c => c.key))) {
    const heir = left.find(c => c.key === key);
    if (!heir) back.push(key);
    else if (!heir.wished) left = left.map(c => (c === heir ? { ...c, wished: true, updatedAt: now } : c));
  }
  return { catches: left, wishlist: back.length ? setKeys(wishlist, back, true) : wishlist };
}

/**
 * Objectifs après une fusion : retirée ici, une capture a rendu son objectif ; si elle revient de l'autre côté, où il
 * était atteint, il l'est de nouveau.
 * @param {Record<string, boolean>} wishlist Objectifs fusionnés.
 * @param {Catch[]} catches Captures fusionnées.
 * @param {AppData[]} sides Données d'ici et d'ailleurs, avant la fusion.
 * @returns {Record<string, boolean>}
 */
export function withoutReached(wishlist, catches, sides) {
  const keys = catches.filter(c => c.wished && wishlist[c.key]).filter(c => {
    const owners = sides.filter(s => s.catches.some(x => x.id === c.id));
    return owners.length === 1 && !owners[0].wishlist[c.key];
  }).map(c => c.key);
  return keys.length ? setKeys(wishlist, keys, false) : wishlist;
}
