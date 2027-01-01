// Annulation et rétablissement. Une entrée garde les tranches modifiées par une action, avant et après elle
// (de simples références : l'état n'est jamais modifié sur place). Revenir en arrière ne défait que ce que
// l'action a changé : rencontres comptées, temps de chrono et détails modifiés depuis sont conservés.
/** @import { Hunt, Phase, UndoEntry } from './types.js' */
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
 * Phases, repérées par leur date : celles que l'action avait ajoutées partent, celles qu'elle avait supprimées
 * reviennent, et celles reçues depuis d'un autre appareil restent.
 * @param {Phase[]} current
 * @param {Phase[]} after
 * @param {Phase[]} before
 * @returns {{ phases: Phase[], moved: number }} `moved` : rencontres que la synchro a ajoutées entre-temps aux phases
 *   qui partent, ou leur a retirées (nombre négatif).
 */
function revertPhases(current, after, before) {
  if (after === before) return { phases: current, moved: 0 };
  if (current === after) return { phases: before, moved: 0 };
  const [was, had, is] = [before, after, current].map(phases => new Map(phases.map(p => [p.at, p])));
  const isAdded = p => had.has(p.at) && !was.has(p.at);
  const kept = current.filter(p => !isAdded(p)).map(p => (had.has(p.at) ? applyChange(p, had.get(p.at), was.get(p.at)) : p));
  const back = before.filter(p => !had.has(p.at) && !is.has(p.at));
  return {
    phases: [...kept, ...back].sort((a, b) => a.at - b.at),
    moved: current.filter(isAdded).reduce((n, p) => n + p.count - had.get(p.at).count, 0)
  };
}

/**
 * Rencontres à retirer que le compteur n'a plus : elles sont passées dans une phase terminée depuis (l'autre appareil a pu
 * le faire). Les phases d'avant l'action (`known`) n'en contiennent aucune.
 * @param {Phase[]} phases
 * @param {Phase[]} known
 * @param {number} missing
 */
function takeBack(phases, known, missing) {
  const isKnown = p => known.some(k => k.at === p.at);
  const next = [...phases];
  for (let i = next.length - 1; i >= 0 && missing > 0; i--) {
    const taken = isKnown(next[i]) ? 0 : Math.min(missing, next[i].count);
    next[i] = { ...next[i], count: next[i].count - taken };
    missing -= taken;
  }
  return next;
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
  const { phases, moved } = revertPhases(current.phases, after.phases, before.phases);
  const count = current.count - (after.count - before.count) + moved;
  // Chrono lancé par l'action, et rien compté depuis : il n'aurait pas tourné.
  const isLaunched = !before.startedAt && !!after.startedAt && current.startedAt === after.startedAt && current.updatedAt === after.updatedAt;
  const until = isLaunched ? at : now;
  return {
    ...applyChange(current, after, before),
    phases: count < 0 ? takeBack(phases, after.phases, -count) : phases,
    count: Math.max(0, count),
    elapsedMs: Math.max(0, huntElapsed(current, until) - (huntElapsed(after, at) - huntElapsed(before, at))),
    startedAt: current.startedAt && !isLaunched ? now : null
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
