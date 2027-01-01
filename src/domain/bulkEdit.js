// Édition en lot des captures : shiny « à vérifier » (ajoutés d'un geste, détails par défaut) et
// application d'un même changement (jeu, méthode, Ball, date, HOME) à plusieurs captures.
/** @import { Catch } from './types.js' */
/** @import { Settings } from './settings.js' */
import { timestampFromIso } from '../lib/format.js';
import { hasDetails } from './catch.js';
import { changeOrigin } from './catchOrigin.js';

/**
 * Changements d'une édition en lot. Champ absent : inchangé.
 * @typedef {object} CatchPatch
 * @property {string} [game] '' : jeu non précisé.
 * @property {string} [method]
 * @property {string} [ball]
 * @property {string} [date] Date « AAAA-MM-JJ » ('' : date inconnue).
 * @property {boolean} [inHome]
 */

/**
 * Shiny à vérifier : ajouté d'un geste dans le Pokédex (jeu, méthode et Ball par défaut), sans aucun détail saisi ni
 * confirmé. Le ranger dans HOME ne confirme pas ses détails.
 * @param {Catch} c
 * @returns {boolean}
 */
export const needsReview = c => !hasDetails(c.boxed ? { ...c, boxed: false } : c);

/**
 * Valeur commune d'un champ (undefined si les captures diffèrent ou s'il n'y en a aucune).
 * @template {keyof Catch} K
 * @param {Catch[]} catches
 * @param {K} field
 * @returns {Catch[K] | undefined}
 */
export function commonValue(catches, field) {
  if (!catches.length) return undefined;
  const first = catches[0][field];
  return catches.every(c => c[field] === first) ? first : undefined;
}

/**
 * Applique une édition en lot à une capture, qui devient « vérifiée ». Nouveau jeu ou nouvelle méthode : taux et
 * chance suivent, comme dans la fiche (changeOrigin).
 * @param {Catch} c
 * @param {CatchPatch} patch
 * @param {Partial<Settings>} settings
 * @returns {Catch}
 */
export function editCatch(c, patch, settings) {
  const next = { ...c, verified: true };
  if (patch.ball) next.ball = patch.ball;
  if (patch.date !== undefined) {
    next.date = patch.date;
    next.timestamp = patch.date ? timestampFromIso(patch.date) : 0;
  }
  if (patch.inHome === true) next.inHome = true;
  if (patch.inHome === false) delete next.inHome;
  return { ...next, ...changeOrigin(c, patch, settings) };
}

/**
 * Le changement modifie-t-il quelque chose ? (Sinon, l'édition sert seulement à confirmer les détails.)
 * @param {CatchPatch} patch
 */
export const isEmptyPatch = patch => Object.values(patch).every(v => v === undefined);
