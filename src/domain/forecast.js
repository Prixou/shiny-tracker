// Projection de fin du living dex shiny, d'après le rythme récent de nouvelles espèces.
/** @import { Catch } from './types.js' */
import { MAIN_DEX } from '../data/pokedex.js';
import { REGIONS } from '../data/constants.js';
import { daysUntil } from '../lib/format.js';

const DAY = 86400000;
const WINDOWS = [90, 365]; // fenêtre courte d'abord, plus longue si trop peu de captures récentes
/** En dessous, aucune date : trois shiny saisis le même soir ne disent rien du rythme. */
export const MIN_NEW = 3;
export const MIN_DAYS = 14;

/**
 * Rythme de la première fenêtre qui compte assez de nouvelles espèces, réparties sur assez de jours.
 * @param {number[]} times Première capture de chaque espèce (0 : date inconnue).
 * @param {number} now
 * @returns {{ window: number, recent: number, pace: number } | null} `pace` : nouvelles espèces par jour.
 */
function recentPace(times, now) {
  for (const window of WINDOWS) {
    const recent = times.filter(t => t >= now - window * DAY);
    if (recent.length >= MIN_NEW && daysUntil(Math.max(...recent), Math.min(...recent)) >= MIN_DAYS) return { window, recent: recent.length, pace: recent.length / window };
  }
  return null;
}

/**
 * Seules les espèces chassables (hors Shiny Lock) comptent. `eta` : date estimée (null : pas encore assez de captures
 * datées ; 0 pour une région terminée). Chaque région est estimée à son propre rythme, avec la même règle.
 * @param {Catch[]} catches Toutes les captures.
 * @param {number} [now]
 */
export function forecast(catches, now = Date.now()) {
  /** @type {Map<string, number>} */
  const first = new Map();
  for (const c of catches) {
    const t = c.timestamp || 0;
    if (!first.has(c.key) || t < first.get(c.key)) first.set(c.key, t);
  }
  const huntable = MAIN_DEX.filter(p => !p.isShinyLocked);
  const timesOf = list => list.filter(p => first.has(p.key)).map(p => first.get(p.key));
  const times = timesOf(huntable);
  const remaining = huntable.length - times.length;
  const total = recentPace(times, now);
  if (!total) return { remaining, pace: 0, window: null, recent: times.filter(t => t >= now - WINDOWS.at(-1) * DAY).length, eta: null, regions: [] };

  const regions = REGIONS.map(r => {
    const all = huntable.filter(p => p.region === r.id);
    const mine = timesOf(all);
    const left = all.length - mine.length;
    const own = recentPace(mine, now);
    return { ...r, left, total: all.length, eta: left === 0 ? 0 : own ? now + (left / own.pace) * DAY : null };
  }).filter(r => r.total > 0);

  return { remaining, ...total, eta: now + (remaining / total.pace) * DAY, regions };
}
