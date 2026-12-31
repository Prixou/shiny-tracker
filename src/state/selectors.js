// Valeurs calculées depuis l'état et gardées en mémoire (mémorisées sur la référence des captures) : un même état
// donne toujours le même objet, ce qu'exigent les abonnements des composants (useAppState).
/** @import { Catch } from '../domain/types.js' */
/** @import { AppState } from './store.js' */
import { MAIN_DEX } from '../data/pokedex.js';
import { groupByKey, latestByKey } from '../domain/catch.js';

const memoByRef = fn => {
  let lastArg;
  let lastResult;
  return arg => (arg === lastArg ? lastResult : (lastResult = fn((lastArg = arg))));
};
const shiniesOf = memoByRef(latestByKey);
const byKeyOf = memoByRef(groupByKey);

/**
 * Dernière capture de chaque espèce : { clé: capture }.
 * @param {AppState} s
 * @returns {Record<string, Catch>}
 */
export const selectShinies = s => shiniesOf(s.catches);
/**
 * Exemplaires de chaque espèce : { clé: [captures] }.
 * @param {AppState} s
 * @returns {Record<string, Catch[]>}
 */
export const selectCatchesByKey = s => byKeyOf(s.catches);
const caughtCountOf = memoByRef(shinies => MAIN_DEX.reduce((n, p) => n + (shinies[p.key] ? 1 : 0), 0));
/**
 * Nombre d'espèces et formes régionales capturées (hors variantes).
 * @param {AppState} s
 * @returns {number}
 */
export const selectCaughtCount = s => caughtCountOf(selectShinies(s));
/**
 * Données et dérivés, pour les traitements hors React (assistant, export).
 * @param {AppState} s
 * @returns {import('../domain/types.js').Snapshot}
 */
export const selectSnapshot = s => ({
  catches: s.catches, hunts: s.hunts, wishlist: s.wishlist, lists: s.lists, settings: s.settings, ui: s.ui,
  shinies: selectShinies(s), catchesByKey: selectCatchesByKey(s)
});
