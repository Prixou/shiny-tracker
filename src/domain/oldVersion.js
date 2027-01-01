// Cohabitation avec la version de l'app d'avant la fusion entre appareils. Là où la mise à jour n'est pas encore
// arrivée, elle renvoie toute la collection sans ce qu'elle ne connaît pas ; là où elle vient d'arriver, elle laisse une
// mémoire de synchro sans version commune. À retirer quand plus aucun appareil ne l'utilise.
/** @import { AppData } from './types.js' */
/** @import { SyncBase } from './sync.js' */
import { BALL_BY_ID } from '../data/constants.js';
import { isObject } from '../lib/json.js';
import { versionsOf } from './sync.js';

/** Champs qu'elle efface. */
const NEW_FIELDS = { catches: ['customOdds', 'phaseOf'], hunts: ['offTimer'] };
/** Méthodes qu'elle remplace par une rencontre sauvage. */
const NEW_METHODS = ['wormhole', 'underground'];

/** Fiche `x`, avec les détails de `was` qu'elle lui a fait perdre, sans jamais en retirer. */
function repair(slice, x, was) {
  const lost = {};
  for (const f of NEW_FIELDS[slice]) if (x[f] == null && was[f] != null) lost[f] = was[f];
  if (x.ball === 'pokeball' && BALL_BY_ID[was.ball]?.hisui) lost.ball = was.ball;
  if (x.method === 'wild' && NEW_METHODS.includes(was.method)) lost.method = was.method;
  // Même date, moins de temps : elle a remis sa copie d'une chasse dont le chrono tournait ailleurs.
  if (x.updatedAt === was.updatedAt && x.elapsedMs < was.elapsedMs) lost.elapsedMs = was.elapsedMs;
  // Objectif atteint par cette capture, ou par cette chasse toujours terminée : il doit encore pouvoir revenir.
  if (was.wished && !x.wished && x.key === was.key && x.finishedAt === was.finishedAt) lost.wished = true;
  return Object.keys(lost).length ? { ...x, ...lost } : x;
}

/**
 * Données passées par elle, remises en état d'après une version plus complète.
 * @param {AppData} data
 * @param {SyncBase | null} full
 * @returns {AppData} Le même objet s'il n'y manquait rien.
 */
export function repaired(data, full) {
  let next = data;
  for (const slice of /** @type {const} */ (['catches', 'hunts'])) {
    const versions = versionsOf(/** @type {any} */ (full?.[slice]));
    const items = data[slice].map(x => {
      const was = versions.get(x.id);
      return isObject(was) ? repair(slice, x, was) : x;
    });
    if (items.some((x, i) => x !== data[slice][i])) next = { ...next, [slice]: items };
  }
  return next;
}

/**
 * Version commune d'un appareil où la mise à jour vient d'arriver. Ce qui n'a pas changé ici suit le cloud, où les
 * fiches ont gardé tous leurs détails : tout, ou les fiches de même date des deux côtés s'il reste des modifications à
 * envoyer (`dirty`). Le temps de chrono qui n'était pas encore parti reste.
 * @param {AppData} mine
 * @param {AppData} theirs
 * @param {boolean} dirty
 * @returns {SyncBase}
 */
export function commonAfterUpdate(mine, theirs, dirty) {
  const common = slice => {
    const there = new Map(theirs[slice].map(x => [x.id, x]));
    return mine[slice].filter(x => !dirty || there.get(x.id)?.updatedAt === x.updatedAt).map(x => (slice === 'hunts' && there.has(x.id)
      ? { ...x, startedAt: null, elapsedMs: Math.min(x.elapsedMs, there.get(x.id).elapsedMs) } : x));
  };
  return { catches: common('catches'), hunts: common('hunts'), lists: common('lists'), wishlist: dirty ? {} : mine.wishlist };
}
