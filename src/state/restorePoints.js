// Points de restauration créés tout seuls : avant le premier changement de la journée, et avant tout ce qui efface ou
// remplace beaucoup de données (`beforeLoss` du store, synchro).
/** @import { AppStore } from './store.js' */
/** @import { AppData } from '../domain/types.js' */
/** @import { PointReason } from '../domain/restorePoints.js' */
import { restorePoint } from '../domain/restorePoints.js';
import { addPoint } from '../services/restorePoints.js';

/**
 * Garde une copie de cet état, sans faire attendre l'app.
 * @param {PointReason} reason
 * @param {AppData} state
 */
export const keepPoint = (reason, state) => addPoint(restorePoint(state, reason, Date.now()));

/**
 * Garde chaque jour l'état d'avant le premier changement.
 * @param {AppStore} store
 * @param {typeof keepPoint} [keep]
 * @returns {() => void} Arrête la surveillance.
 */
export function watchDays(store, keep = keepPoint) {
  let day = '';
  return store.subscribe((s, prev) => {
    if (s.catches === prev.catches && s.hunts === prev.hunts && s.wishlist === prev.wishlist && s.lists === prev.lists) return;
    const today = new Date().toDateString();
    if (today === day) return;
    day = today;
    keep('day', prev);
  });
}
