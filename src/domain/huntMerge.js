// Fusion d'une même chasse avancée à deux endroits : téléphone et PC, deux onglets, compteur touché pendant un échange.
/** @import { Hunt, Phase } from './types.js' */
import { huntElapsed, huntTotal } from './hunt.js';
import { sameJson } from '../lib/json.js';
import { mergeChanges } from '../lib/merge.js';

/**
 * Ce que la fusion calcule : phases, compteur, rencontres faites sans chrono et temps total.
 * @typedef {{ phases: Phase[], count: number, offTimer: number, elapsed: number }} Progress
 */

const sum = phases => phases.reduce((n, p) => n + (p.count || 0), 0);

/**
 * Retire de ces phases, l'une après l'autre, des rencontres déjà comptées ailleurs.
 * @param {Phase[]} phases
 * @param {number} count
 * @returns {{ phases: Phase[], rest: number }} `rest` : ce que ces phases n'avaient pas, à retirer du compteur.
 */
function without(phases, count) {
  let rest = count;
  const next = phases.map(p => {
    const taken = Math.max(0, Math.min(rest, p.count));
    rest -= taken;
    return taken ? { ...p, count: p.count - taken } : p;
  });
  return { phases: next, rest };
}

/**
 * Rencontres et temps ajoutés (ou retirés) de chaque côté depuis la version commune, mis bout à bout. Renvoie null si
 * les deux versions partagent une phase que `base` n'a pas : elles ont une version commune plus récente, et
 * additionner compterait deux fois ce qui les en sépare.
 *
 * Les deux côtés sont partis du même compteur : ce qu'il contenait reste dans la phase terminée en premier, et se retire
 * de l'autre côté, de ses nouvelles phases puis de son compteur. De même pour une phase annulée d'un côté : ce que la
 * fusion précédente en avait déplacé est déjà compté de l'autre.
 * @param {Hunt} mine
 * @param {Hunt} theirs
 * @param {Hunt} base
 * @param {number} now
 * @returns {Progress | null}
 */
function addUp(mine, theirs, base, now) {
  const [was, here, there] = [base, mine, theirs].map(h => new Map(h.phases.map(p => [p.at, p])));
  const [addedHere, addedThere] = [mine, theirs].map(h => h.phases.filter(p => !was.has(p.at)));
  if (addedThere.some(p => here.has(p.at))) return null;
  // Phase déjà connue : absente d'un côté, elle y a été supprimée ; sinon, la version qui a changé depuis.
  const known = mine.phases.filter(p => was.has(p.at) && there.has(p.at)).map(p => (sameJson(p, was.get(p.at)) ? there.get(p.at) : p));
  const isMineLater = !addedHere.length || (addedThere.length > 0 && addedThere[0].at <= addedHere[0].at);
  const moved = (side, other) => base.phases.filter(p => !side.has(p.at) && other.has(p.at)).reduce((n, p) => n + p.count - other.get(p.at).count, 0);
  const ours = without(addedHere, moved(here, there) + (isMineLater ? base.count : 0));
  const others = without(addedThere, moved(there, here) + (isMineLater ? 0 : base.count));
  const both = of => Math.max(0, of(mine) + of(theirs) - of(base));
  return {
    phases: [...known, ...ours.phases, ...others.phases].sort((a, b) => a.at - b.at),
    // Compteur baissé ou remis à zéro d'un côté, déjà rangé dans une phase de l'autre : dans le doute, la phase garde tout.
    count: Math.max(0, mine.count + theirs.count - ours.rest - others.rest),
    offTimer: both(h => h.offTimer || 0),
    elapsed: both(h => huntElapsed(h, now))
  };
}

/**
 * Sans version commune, on ne sait pas qui a ajouté quoi : le plus grand nombre de phases, de rencontres et de temps.
 * @param {Hunt} mine
 * @param {Hunt} theirs
 * @param {Hunt} recent
 * @param {number} now
 * @returns {Progress}
 */
function furthest(mine, theirs, recent, now) {
  const { phases } = mine.phases.length === theirs.phases.length ? recent : mine.phases.length > theirs.phases.length ? mine : theirs;
  const longest = huntTotal(theirs) > huntTotal(mine) ? theirs : mine;
  return {
    phases,
    count: Math.max(0, huntTotal(longest) - sum(phases)),
    offTimer: longest.offTimer || 0,
    elapsed: Math.max(huntElapsed(mine, now), huntElapsed(theirs, now))
  };
}

/**
 * Chrono : en marche, il garde son heure de départ ; le temps cumulé est ajusté autour.
 * @param {number} elapsed
 * @param {number | null} startedAt
 * @param {number} now
 * @returns {Pick<Hunt, 'elapsedMs' | 'startedAt'>}
 */
function clock(elapsed, startedAt, now) {
  const running = startedAt ? Math.max(0, now - startedAt) : 0;
  return running > elapsed ? { elapsedMs: elapsed, startedAt: now } : { elapsedMs: elapsed - running, startedAt };
}

/**
 * Même chasse modifiée des deux côtés. Notes et réglages suivent le côté qui les a changés (les deux : la version la
 * plus récente) ; compteur, phases et temps, voir ci-dessus.
 * @param {Hunt} mine
 * @param {Hunt} theirs
 * @param {Hunt | null} base Dernière version commune, si elle est connue.
 * @param {number} now
 * @returns {Hunt}
 */
export function mergeHunt(mine, theirs, base, now) {
  const recent = (theirs.updatedAt || 0) > (mine.updatedAt || 0) ? theirs : mine;
  const { phases, count, offTimer, elapsed } = (base && addUp(mine, theirs, base, now)) || furthest(mine, theirs, recent, now);
  const { offTimer: _, ...fields } = base ? mergeChanges(mine, theirs, base, recent) : recent;
  // Un chrono n'est lancé ou arrêté que d'un côté ; une chasse finie n'en a plus.
  const { startedAt } = base && sameJson(mine.startedAt, base.startedAt) ? theirs : mine;
  return {
    ...fields, phases, count, ...clock(elapsed, fields.status === 'done' ? null : startedAt, now),
    ...(offTimer ? { offTimer } : {})
  };
}
