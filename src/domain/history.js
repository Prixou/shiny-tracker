// Annulation et rétablissement. Une entrée garde les tranches modifiées par une action, avant et après elle
// (de simples références : l'état n'est jamais modifié sur place). Revenir en arrière ne défait que ce que
// l'action a changé : rencontres comptées, temps de chrono et détails modifiés depuis sont conservés.
/** @import { Hunt, UndoEntry } from './types.js' */
import { huntElapsed } from './hunt.js';
import { applyChange, applyListChange } from '../lib/merge.js';

/** Tranches suivies : listes d'éléments (repérés par `id`) et objets (clé par clé). */
const LISTS = ['catches', 'hunts', 'lists'];
const MAPS = ['wishlist', 'settings', 'ui'];

/**
 * Tranches d'une modification, avant et après elle.
 * @param {Record<string, any>} state État avant la modification.
 * @param {Record<string, any>} patch Tranches remplacées.
 * @returns {{ before: Record<string, any>, after: Record<string, any> }}
 */
export function changedSlices(state, patch) {
  const keys = [...LISTS, ...MAPS].filter(k => patch[k] !== undefined && patch[k] !== state[k]);
  return {
    before: Object.fromEntries(keys.map(k => [k, state[k]])),
    after: Object.fromEntries(keys.map(k => [k, patch[k]]))
  };
}

/**
 * Le compteur et le chrono avancent sans passer par l'annulation : on ne retire que ce que l'action leur
 * avait ajouté (ou on rend ce qu'elle avait enlevé, comme une phase qui remet le compteur à 0).
 * @param {Hunt} current
 * @param {Hunt} after
 * @param {Hunt} before
 * @param {number} now
 * @returns {Hunt}
 */
function revertHunt(current, after, before, now) {
  const at = after.updatedAt || now;
  return {
    ...applyChange(current, after, before),
    count: Math.max(0, current.count - (after.count - before.count)),
    elapsedMs: Math.max(0, huntElapsed(current, now) - (huntElapsed(after, at) - huntElapsed(before, at))),
    startedAt: current.startedAt ? now : null
  };
}

/**
 * Défait une entrée sur l'état actuel. Les éléments touchés sont horodatés à `now` : pour la synchro, une
 * annulation est une modification comme une autre.
 * @param {Record<string, any>} state
 * @param {Pick<UndoEntry, 'before' | 'after'>} entry
 * @param {number} now
 * @returns {Record<string, any>} Tranches à remplacer.
 */
export function revertEntry(state, { before, after }, now) {
  const stamp = x => ({ ...x, updatedAt: now });
  const revertList = slice => applyListChange(state[slice], after[slice], before[slice], {
    change: (c, a, b) => stamp(slice === 'hunts' ? revertHunt(c, a, b, now) : applyChange(c, a, b)),
    add: stamp
  });
  return Object.fromEntries(Object.keys(before).map(slice => [slice, LISTS.includes(slice)
    ? revertList(slice)
    : applyChange(state[slice], after[slice], before[slice])]));
}
