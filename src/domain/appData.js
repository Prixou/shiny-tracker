// Données du joueur prises ensemble : captures, chasses, objectifs et listes.
/** @import { AppData } from './types.js' */
import { normalizeCatches } from './catch.js';
import { normalizeHunts } from './hunt.js';
import { normalizeKeys } from './keys.js';
import { normalizeLists } from './lists.js';

/** @type {AppData} */
export const NO_DATA = Object.freeze({ catches: [], hunts: [], wishlist: {}, lists: [] });

/**
 * Ces données seules, sans réglages ni état de l'interface.
 * @param {AppData} data
 * @returns {AppData}
 */
export const dataOf = ({ catches, hunts, wishlist, lists }) => ({ catches, hunts, wishlist, lists });

/**
 * @param {AppData} data
 * @returns {boolean}
 */
export const isEmptyData = data => !data.catches.length && !data.hunts.length && !data.lists.length && !Object.keys(data.wishlist).length;

/**
 * Données relues (fichier, cloud, point de restauration), au format actuel : une autre version de l'app a pu les écrire.
 * @param {any} raw
 * @returns {AppData}
 */
export const normalizeData = raw => ({
  catches: normalizeCatches(raw?.catches), hunts: normalizeHunts(raw?.hunts), wishlist: normalizeKeys(raw?.wishlist), lists: normalizeLists(raw?.lists)
});
