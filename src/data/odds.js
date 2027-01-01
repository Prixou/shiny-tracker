// Moteur de taux : chance d'un shiny à chaque rencontre, puis sur toute une chasse. Les méthodes, elles, sont décrites
// dans methods.js (`p` : probabilité d'une rencontre, par « tirages »).
import { GAME_BY_ID } from './games.js';
import { METHOD_BY_ID } from './methods.js';

/**
 * Le Charme Chroma agit-il sur cette méthode, dans ce jeu ?
 * @param {string} gameId
 * @param {string} methodId
 * @param {Record<string, any>} [opts] Options de la méthode (Soft Reset d'un cadeau : jamais de Charme).
 * @returns {boolean}
 */
export function charmAvailable(gameId, methodId, opts = {}) {
  const game = GAME_BY_ID[gameId];
  if (!game?.charm || METHOD_BY_ID[methodId]?.charm === false) return false;
  if (methodId === 'reset' && (opts.gift || game.charmNoReset)) return false;
  return !game.charmOnly || game.charmOnly.includes(methodId);
}

/**
 * Contexte de calcul pour une configuration de taux.
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number} [part] Part des shiny qui conviennent, de 0 à 1 (genre voulu, espèce qui te manque).
 */
export function oddsContext(cfg, part = 1) {
  const game = GAME_BY_ID[cfg.game] || GAME_BY_ID.other;
  const method = METHOD_BY_ID[cfg.method] || METHOD_BY_ID.wild;
  const charm = cfg.charm && charmAvailable(game.id, method.id, cfg.opts) ? game.charm : 0;
  return { game, method, part, custom: Number(cfg.customOdds) > 0 ? Number(cfg.customOdds) : null, x: { game: game.id, base: game.base, gen: game.gen, charm, o: cfg.opts || {} } };
}

/** Probabilité shiny de la rencontre suivante, pour une chaîne en cours de longueur `c`. */
export function probAt(ctx, c = 0) {
  return ctx.part * (ctx.custom ? 1 / ctx.custom : Math.min(1, Math.max(0, ctx.method.p({ ...ctx.x, c }))));
}

export const isDynamic = ctx => !ctx.custom && !!ctx.method.chain && (ctx.method.id !== 'sv_wild' || !!ctx.x.o.outbreak);

/**
 * Prochain palier de la chaîne (null : taux constant ou déjà au maximum).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number} count
 * @returns {number | null}
 */
export function nextTier(cfg, count) {
  const ctx = oddsContext(cfg);
  if (!isDynamic(ctx)) return null;
  return (ctx.method.tiers || [ctx.method.chain]).find(t => t > count) ?? null;
}

/** Taux actuel (1/x) pour une configuration et une chaîne. */
export const oddsAt = (cfg, c = 0) => 1 / probAt(oddsContext(cfg), c);

// Au-delà de ce seuil, toutes les méthodes ont un taux constant.
const STABLE = 200;

/** Log de la probabilité de n'avoir aucun shiny après `n` tentatives (chaîne partant de 0). */
function logMiss(ctx, n) {
  if (n <= 0) return 0;
  if (!isDynamic(ctx)) return n * Math.log1p(-probAt(ctx, 0));
  let sum = 0;
  const upto = Math.min(n, STABLE);
  for (let c = 0; c < upto; c++) sum += Math.log1p(-probAt(ctx, c));
  if (n > STABLE) sum += (n - STABLE) * Math.log1p(-probAt(ctx, STABLE));
  return sum;
}

/**
 * Probabilité cumulée d'avoir obtenu au moins un shiny sur plusieurs segments (phases / chaînes).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number[]} segments
 * @param {number} [part] Part des shiny qui conviennent.
 * @returns {number}
 */
export function cumulativeChance(cfg, segments, part) {
  const ctx = oddsContext(cfg, part);
  if (probAt(ctx, 0) >= 1) return segments.some(n => n > 0) ? 1 : 0;
  const lm = segments.reduce((s, n) => s + logMiss(ctx, n), 0);
  return 1 - Math.exp(lm);
}

/**
 * Tentatives à faire encore pour que la probabilité cumulée atteigne `target`, après des segments déjà faits
 * (phases, puis chaîne en cours, qui continue).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number[]} segments
 * @param {number} target
 * @returns {number}
 */
export function encountersLeft(cfg, segments, target) {
  const ctx = oddsContext(cfg);
  if (probAt(ctx, 0) >= 1) return segments.some(n => n > 0) ? 0 : 1;
  const chain = segments.at(-1) || 0;
  // Reste à parcourir, en logarithme (négatif) de la probabilité de n'avoir encore rien eu.
  let goal = Math.log1p(-target) - segments.reduce((s, n) => s + logMiss(ctx, n), 0);
  if (goal >= 0) return 0;
  let done = 0;
  if (isDynamic(ctx)) {
    for (let c = chain; c < STABLE; c++) {
      goal -= Math.log1p(-probAt(ctx, c));
      done++;
      if (goal >= 0) return done;
    }
  }
  return done + Math.ceil(goal / Math.log1p(-probAt(ctx, chain + done)));
}

/** Nombre de tentatives (en une seule chaîne) pour atteindre une probabilité cible. */
export const encountersFor = (cfg, target) => encountersLeft(cfg, [0], target);

/**
 * Nombre moyen de tentatives jusqu'au premier shiny, en une seule chaîne partant de 0.
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number} [part] Part des shiny qui conviennent.
 * @returns {number}
 */
export function averageEncounters(cfg, part) {
  const ctx = oddsContext(cfg, part);
  if (!isDynamic(ctx)) return 1 / probAt(ctx, 0);
  let missed = 1; // probabilité de n'avoir encore rien eu
  let sum = 0;
  for (let c = 0; c < STABLE; c++) {
    sum += missed;
    missed *= 1 - probAt(ctx, c);
  }
  return sum + missed / probAt(ctx, STABLE);
}

/**
 * « Ratio de chance » équivalent à rencontres / taux, valable aussi pour les taux dynamiques.
 * null : rien à mesurer (shiny assuré).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number[]} segments Phases, puis chaîne en cours.
 * @returns {number | null}
 */
export function luckRatio(cfg, segments) {
  const ctx = oddsContext(cfg);
  return probAt(ctx, 0) >= 1 ? null : segments.reduce((s, n) => s - logMiss(ctx, n), 0);
}
