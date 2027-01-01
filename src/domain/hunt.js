// Chasses : création, migration des anciennes sauvegardes et calculs (compteur, chrono, chance).
/** @import { Hunt, OddsConfig } from './types.js' */
import { GAME_BY_ID } from '../data/games.js';
import { migrateMethod } from '../data/methods.js';
import { averageEncounters, cumulativeChance, encountersLeft, luckRatio, oddsAt, oddsContext, probAt } from '../data/odds.js';
import { uid } from '../lib/id.js';
import { getPokemon, spriteUrl } from '../data/pokedex.js';
import { fmtNumber, fmtOdds, fmtPercent } from '../lib/format.js';
import { asCount, asText, asTime, isObject, unknownFields } from '../lib/json.js';
import { readKey } from './keys.js';
import { readChoices, readOptions, readPhases } from './records.js';

/**
 * Temps de chasse en ms, chrono en cours compris.
 * @param {Hunt} h
 * @param {number} [now]
 * @returns {number}
 */
export const huntElapsed = (h, now = Date.now()) => h.elapsedMs + (h.startedAt ? Math.max(0, now - h.startedAt) : 0);
/**
 * Rencontres totales (phases précédentes comprises).
 * @param {Hunt} h
 * @returns {number}
 */
export const huntTotal = h => h.count + h.phases.reduce((sum, p) => sum + (p.count || 0), 0);
/**
 * Rencontres faites chrono en marche : ce qui a été compté ailleurs (compteur de départ, correction) fausserait le rythme.
 * @param {Hunt} h
 * @returns {number}
 */
export const timedCount = h => Math.max(0, huntTotal(h) - (h.offTimer || 0));
/**
 * Compteurs de chaque phase, puis de la phase en cours (une chaîne repart à 0 à chaque phase).
 * @param {Hunt} h
 * @returns {number[]}
 */
export const huntSegments = h => [...h.phases.map(p => p.count || 0), h.count];
/**
 * Probabilité d'avoir déjà eu au moins un shiny.
 * @param {Hunt} h
 * @returns {number}
 */
export const huntChance = h => cumulativeChance(h, huntSegments(h));
/**
 * Ratio de chance de la chasse (1 : pile dans le taux ; null : rien compté, ou shiny assuré).
 * @param {Hunt} h
 * @returns {number | null}
 */
export const huntLuck = h => (huntTotal(h) > 0 ? luckRatio(h, huntSegments(h)) : null);
/**
 * Rencontres à faire encore pour que la chance cumulée atteigne `target`, phases et chaîne en cours comprises.
 * @param {Hunt} h
 * @param {number} [target]
 * @returns {number}
 */
export const huntLeft = (h, target = 0.9) => encountersLeft(h, huntSegments(h), target);
/**
 * Ces réglages changent-ils le taux de rencontres déjà comptées ?
 * @param {Hunt} h
 * @param {OddsConfig} cfg
 * @returns {boolean}
 */
export const changesOdds = (h, cfg) => huntTotal(h) > 0 && averageEncounters(cfg) !== averageEncounters(h);
/**
 * Taux actuel (1/x), chaîne en cours comprise.
 * @param {Hunt} h
 * @returns {number}
 */
export const huntOdds = h => 1 / probAt(oddsContext(h), h.count);
/**
 * Lecteur de l'écran verrouillé pendant le compteur aux écouteurs : Pokémon et compteur en titre,
 * taux et chance cumulée en sous-titre.
 * @param {Hunt} h
 * @returns {{ title: string, artist: string, album: string, image: string | undefined }}
 */
export function remoteInfo(h) {
  const p = getPokemon(h.targetId);
  return {
    title: `${p?.name || 'Chasse'} · ${fmtNumber(h.count)}`,
    artist: `${fmtOdds(huntOdds(h))} · ${fmtPercent(huntChance(h))} de chance cumulée`,
    album: `Shiny Hunter · 1 appui\u00a0: +${h.step} · 3 appuis\u00a0: −${h.step}`,
    image: p ? spriteUrl(p) : undefined
  };
}
/**
 * Arrête le chrono en cumulant le temps écoulé.
 * @param {Hunt} h
 * @param {number} [now]
 * @returns {Hunt}
 */
export const pauseHunt = (h, now = Date.now()) => (h.startedAt ? { ...h, elapsedMs: huntElapsed(h, now), startedAt: null } : h);

/**
 * Dernier moment où cette chasse a avancé : dernier appui, ou départ du chrono.
 * @param {Hunt} h
 */
export const lastActivity = h => Math.max(h.updatedAt || 0, h.startedAt || 0);
/**
 * Sans la proposition de retirer un temps d'inactivité (réponse donnée, ou chrono relancé).
 * @param {Hunt} h
 * @returns {Hunt}
 */
export const withoutIdle = h => {
  const { idleMs: _, ...rest } = h;
  return rest;
};

/**
 * Compteurs facultatifs à zéro retirés, comme à la lecture d'une sauvegarde : deux appareils à jour ont la même chasse,
 * au lieu de se la renvoyer.
 * @param {Hunt} h
 * @returns {Hunt}
 */
export const withoutZeros = ({ offTimer, idleMs, ...h }) => ({ ...h, ...(offTimer ? { offTimer } : {}), ...(idleMs ? { idleMs } : {}) });

/** Rien compté depuis ce temps, chrono en marche : il est sans doute oublié. */
export const IDLE_MS = 60 * 60000;
/** Une chasse à laquelle on n'a pas touché depuis ce temps, alors qu'on compte sur une autre, est finie pour ce soir. */
export const FORGOTTEN_MS = 15 * 60000;
/**
 * Chrono oublié sur une chasse pendant qu'on compte sur une autre : arrêté à l'heure du dernier appui. Deux chasses
 * menées en même temps (deux consoles) gardent chacune leur chrono.
 * @param {Hunt} h
 * @param {number} now
 * @returns {Hunt}
 */
export const pauseForgotten = (h, now) => (h.startedAt && now - lastActivity(h) > FORGOTTEN_MS ? pauseHunt(h, lastActivity(h)) : h);

/**
 * Méthode proposée par défaut pour un jeu.
 * @param {string} gameId
 * @returns {string}
 */
export const defaultMethodFor = gameId => (GAME_BY_ID[gameId]?.methods || ['wild'])[0];

/**
 * Nouvelle chasse active, compteur à `count`.
 * @param {Partial<Hunt> & { targetId: string | number }} fields
 * @param {{ defaultGame?: string, now?: number }} [options]
 * @returns {Hunt}
 */
export function createHunt({ targetId, game, method, opts = {}, charm, customOdds = null, step, count = 0 }, { defaultGame = 'sv', now = Date.now() } = {}) {
  const g = game || defaultGame;
  const start = Math.max(0, Number(count) || 0);
  return {
    id: uid(), targetId: String(targetId), game: g, method: method || defaultMethodFor(g), opts, charm: !!charm, customOdds: Number(customOdds) || null,
    count: start, step: Math.max(1, Number(step) || 1),
    phases: [], elapsedMs: 0, startedAt: null, status: 'active',
    createdAt: now, updatedAt: now, finishedAt: null, notes: '',
    // Déjà compté ailleurs, sans chrono.
    ...(start > 0 ? { offTimer: start } : {})
  };
}

/**
 * Chasse au format actuel à partir de n'importe quelle version (null si inexploitable).
 * @param {any} h Chasse lue (toutes versions).
 * @returns {Hunt | null}
 */
export function normalizeHunt(h) {
  const targetId = isObject(h) && readKey(h.targetId);
  if (!targetId) return null;
  const { values: { game, method: asked }, later } = readChoices(h, { game: 'sv', method: 'wild' });
  const { method, opts } = migrateMethod(asked);
  const legacyOdds = asCount(h.odds) || asCount(h.baseOdds);
  // Ancien format : le taux était saisi à la main ; on le garde s'il diffère du calcul automatique.
  const auto = Math.round(oddsAt({ game, method, charm: !!h.charm, opts }));
  const customOdds = asCount(h.customOdds) || (legacyOdds && Math.abs(legacyOdds - auto) > 1 && h.opts === undefined ? legacyOdds : null);
  /** @type {Hunt} */
  const out = {
    id: asText(h.id) || uid(),
    targetId,
    game,
    method,
    opts: { ...opts, ...readOptions(h.opts) },
    charm: !!h.charm,
    customOdds,
    count: asCount(h.count),
    step: Math.max(1, asCount(h.step)),
    phases: readPhases(h.phases),
    elapsedMs: asCount(h.elapsedMs) || asCount(h.elapsedSeconds) * 1000,
    startedAt: asTime(h.startedAt) || null,
    status: h.status === 'done' ? 'done' : 'active',
    createdAt: asTime(h.createdAt) || Date.now(),
    // Date inconnue : la plus ancienne possible, pour ne pas l'emporter à la fusion.
    updatedAt: asTime(h.updatedAt) || 1,
    finishedAt: asTime(h.finishedAt) || null,
    notes: asText(h.notes)
  };
  if (asCount(h.offTimer)) out.offTimer = asCount(h.offTimer);
  if (asCount(h.idleMs)) out.idleMs = asCount(h.idleMs);
  if (h.wished === true) out.wished = true;
  if (Object.keys(later).length) Object.assign(out, { later });
  return { ...unknownFields(h, out, ['offTimer', 'idleMs', 'wished', 'later', 'odds', 'baseOdds', 'elapsedSeconds', 'isRunning']), ...out };
}
/**
 * @param {unknown} arr
 * @returns {Hunt[]}
 */
export const normalizeHunts = arr => (Array.isArray(arr) ? arr.map(normalizeHunt).filter(Boolean) : []);
