// Rythme de chasse par méthode : le tien (d'après tes chasses chronométrées), sinon une estimation.
/** @import { Hunt } from './types.js' */
import { DEFAULT_PACE } from '../data/pace.js';
import { huntElapsed, timedCount } from './hunt.js';

// Une chasse compte à partir de 10 minutes de chrono ; un rythme personnel à partir de 30 minutes cumulées.
const MIN_HUNT_MS = 10 * 60000;
const MIN_TOTAL_MS = 30 * 60000;
const HOUR = 3600000;
// Au-delà de 5 fois l'estimation, le compteur vient d'ailleurs (chasse commencée sans l'app) : ce n'est pas un rythme.
const MAX_FACTOR = 5;

/**
 * Rythme mesuré sur une chasse, en unités par heure (0 : trop court ou pas crédible).
 * @param {Hunt} h
 * @param {number} ms Temps de chrono retenu.
 * @returns {number}
 */
function measuredPace(h, ms) {
  const pace = ms >= MIN_HUNT_MS ? timedCount(h) / (ms / HOUR) : 0;
  return pace <= MAX_FACTOR * (DEFAULT_PACE[h.method] || DEFAULT_PACE.other) ? pace : 0;
}

/**
 * Ton rythme par méthode (unités par heure), d'après tes chasses en cours et terminées.
 * @param {Hunt[]} hunts
 * @param {number} [now]
 * @returns {Record<string, { pace: number, hours: number }>}
 */
export function personalPace(hunts, now = Date.now()) {
  /** @type {Record<string, { n: number, ms: number }>} */
  const acc = {};
  for (const h of hunts) {
    const ms = huntElapsed(h, now);
    if (!measuredPace(h, ms)) continue;
    const a = (acc[h.method] ||= { n: 0, ms: 0 });
    a.n += timedCount(h);
    a.ms += ms;
  }
  return Object.fromEntries(Object.entries(acc)
    .filter(([, a]) => a.ms >= MIN_TOTAL_MS)
    .map(([method, a]) => [method, { pace: a.n / (a.ms / HOUR), hours: a.ms / HOUR }]));
}

/**
 * Rythme retenu pour une méthode : le tien s'il est connu, sinon l'estimation (null : ne se chasse pas).
 * @param {string} method
 * @param {Record<string, { pace: number }>} [personal]
 * @returns {{ pace: number, mine: boolean } | null}
 */
export function paceFor(method, personal = {}) {
  if (personal[method]?.pace > 0) return { pace: personal[method].pace, mine: true };
  return DEFAULT_PACE[method] ? { pace: DEFAULT_PACE[method], mine: false } : null;
}

/**
 * Temps moyen par unité (reset, rencontre, œuf…), pour ajouter d'un coup ce qu'on a fait sans compter :
 * celui de cette chasse si elle a au moins 10 minutes de chrono, sinon ton rythme sur la méthode, sinon l'estimation.
 * @param {Hunt} hunt
 * @param {Hunt[]} hunts Toutes les chasses (rythme personnel).
 * @param {number} [now]
 * @param {number} [uncounted] Temps déjà au chrono pendant lequel rien n'a été compté (ms) : exclu de la moyenne.
 * @returns {{ seconds: number, source: 'hunt' | 'mine' | 'estimate' }}
 */
export function secondsPerUnit(hunt, hunts, now = Date.now(), uncounted = 0) {
  const measured = measuredPace(hunt, huntElapsed(hunt, now) - uncounted);
  if (measured) return { seconds: 3600 / measured, source: 'hunt' };
  const pace = paceFor(hunt.method, personalPace(hunts, now)) || { pace: DEFAULT_PACE.other, mine: false };
  return { seconds: 3600 / pace.pace, source: pace.mine ? 'mine' : 'estimate' };
}

/**
 * Nombre d'unités faites en `ms` à raison de `seconds` par unité (arrondi ; 0 si une valeur manque).
 * @param {number} ms
 * @param {number} seconds
 * @returns {number}
 */
export const countForDuration = (ms, seconds) => (ms > 0 && seconds > 0 ? Math.round(ms / 1000 / seconds) : 0);
