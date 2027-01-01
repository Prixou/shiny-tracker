// Points de restauration : copies datées des données, gardées sur l'appareil (services/restorePoints.js).
/** @import { AppData } from './types.js' */
/** @import { Settings } from './settings.js' */
import { dataOf, isEmptyData, normalizeData } from './appData.js';
import { pauseHunt } from './hunt.js';
import { knownSettings } from './importSettings.js';
import { formatTime } from '../lib/format.js';
import { isObject } from '../lib/json.js';

/** Nombre de points gardés : au-delà, le plus ancien laisse sa place. */
export const KEEP = 10;

/** Pourquoi un point a été créé. */
export const POINT_REASONS = /** @type {const} */ ({
  day: 'Avant les changements du jour',
  reset: 'Avant un effacement',
  import: 'Avant un import',
  cloud: 'Avant de garder seulement le cloud',
  restore: 'Avant un retour en arrière',
  remote: 'Avant un effacement venu d\'un autre appareil',
  replaced: 'Contenu du cloud, avant son remplacement'
});
/** @typedef {keyof typeof POINT_REASONS} PointReason */

/**
 * Résumé d'un point, affiché dans la liste.
 * @typedef {object} PointInfo
 * @property {string} id
 * @property {number} at
 * @property {PointReason} reason
 * @property {number | null} stamp Version des données (voir `stamp` du store) : deux points de même version n'en font
 *   qu'un. Inconnue pour une copie du cloud.
 * @property {number} catches
 * @property {number} hunts
 */
/** @typedef {AppData & { settings?: Partial<Settings>, ui?: Record<string, any> }} PointData Contenu restauré (données seules pour une copie du cloud). */
/** @typedef {{ info: PointInfo, data: PointData }} RestorePoint */

/** Où l'on se trouve dans l'app, et la date de la dernière sauvegarde : un retour en arrière n'y change rien. */
const HERE = ['tab', 'toolsSection', 'lastBackup'];

/**
 * Point à garder pour cet état ; null s'il n'y a rien à garder. Seules les données, les réglages et l'avancement de
 * l'interface (check-list Banque…) y entrent : jamais la clé d'API de l'assistant ni sa conversation. Un chrono en
 * marche y est arrêté : le temps passé depuis ne serait pas du temps de chasse.
 * @param {AppData & { settings?: Partial<Settings>, ui?: Record<string, any>, stamp?: number }} state
 * @param {PointReason} reason
 * @param {number} at
 * @returns {RestorePoint | null}
 */
export function restorePoint(state, reason, at) {
  if (isEmptyData(state)) return null;
  return {
    info: { id: `${at}-${reason}`, at, reason, stamp: state.stamp ?? null, catches: state.catches.length, hunts: state.hunts.length },
    data: {
      ...dataOf(state),
      hunts: state.hunts.map(h => pauseHunt(h, at)),
      ...(state.settings ? { settings: knownSettings(state.settings) } : {}),
      ...(state.ui ? { ui: Object.fromEntries(Object.entries(state.ui).filter(([k]) => !HERE.includes(k))) } : {})
    }
  };
}

/**
 * Contenu d'un point relu, au format actuel.
 * @param {any} raw
 * @returns {PointData}
 */
export const readPointData = raw => ({
  ...normalizeData(raw),
  ...(raw.settings ? { settings: knownSettings(raw.settings) } : {}),
  ...(isObject(raw.ui) ? { ui: raw.ui } : {})
});

/** Deux moments du même jour, à l'heure de l'appareil ? */
const isSameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();

/**
 * Où ranger un nouveau point : ceux qu'il remplace ou dont il prend la place. Renvoie null s'il est inutile : un seul
 * point par jour pour les changements courants, jamais deux du même contenu.
 * @param {PointInfo[]} points Points déjà gardés.
 * @param {PointInfo} next
 * @returns {{ remove: string[] } | null}
 */
export function placePoint(points, next) {
  const same = points.filter(p => next.stamp != null && p.stamp === next.stamp);
  if (next.reason === 'day' && (same.length || points.some(p => p.reason === 'day' && isSameDay(p.at, next.at)))) return null;
  // Même contenu : la raison d'un effacement en dit plus que « changements du jour ».
  const others = points.filter(p => !same.includes(p)).sort((a, b) => b.at - a.at);
  return { remove: [...same, ...others.slice(KEEP - 1)].map(p => p.id) };
}

/**
 * Date d'un point ou d'une synchro : « 12 octobre à 8 h 42 », avec l'année si ce n'est pas la nôtre.
 * @param {number} at
 * @param {number} [now]
 * @returns {string}
 */
export function pointDate(at, now = Date.now()) {
  const isThisYear = new Date(at).getFullYear() === new Date(now).getFullYear();
  return `${new Date(at).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: isThisYear ? undefined : 'numeric' })} à ${formatTime(at)}`;
}
