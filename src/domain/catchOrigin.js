// Jeu, méthode et taux d'une capture : ce que la fiche et la modification groupée du Journal proposent et recalculent.
/** @import { Catch } from './types.js' */
/** @import { Method } from '../data/methods.js' */
/** @import { Settings } from './settings.js' */
import { GAMES } from '../data/games.js';
import { METHODS, METHOD_BY_ID, gameMethods } from '../data/methods.js';
import { isDynamic, luckRatio, oddsAt, oddsContext } from '../data/odds.js';
import { hasCharm } from './settings.js';

/** @typedef {Partial<Catch> & { customOdds?: number | null }} CatchDetails Champs d'une capture, dont son taux saisi à la main (1/x). */

const OFFERED = METHODS.filter(m => GAMES.some(g => g.methods.includes(m.id)));

/**
 * Méthodes proposées pour une capture : celles du jeu, plus la distribution, possible dans tous les jeux (elle se note,
 * mais ne se chasse pas). Jeu non précisé : toutes les méthodes.
 * @param {string} game
 * @returns {Method[]}
 */
export function captureMethods(game) {
  if (!game) return OFFERED;
  const own = gameMethods(game);
  return own.some(m => m.id === 'event') ? own : [...own, METHOD_BY_ID.event];
}

/**
 * Méthode retenue pour un jeu : celle demandée, sinon l'actuelle si le jeu la propose, sinon la première du jeu.
 * @param {string} game
 * @param {string} current
 * @param {string} [wanted]
 * @returns {string}
 */
export function methodFor(game, current, wanted) {
  if (!game) return wanted || current;
  const ids = captureMethods(game).map(m => m.id);
  if (wanted && ids.includes(wanted)) return wanted;
  return ids.includes(current) ? current : ids[0];
}

/**
 * @param {CatchDetails} c
 * @param {boolean} [charm]
 * @returns {import('./types.js').OddsConfig}
 */
const config = (c, charm) => ({ game: c.game || 'other', method: c.method, opts: c.opts || {}, charm });

/**
 * Taux calculé (1/x) d'après le jeu, la méthode, ses options et le Charme Chroma (selon « Mes jeux »).
 * @param {CatchDetails} c
 * @param {Partial<Settings>} [settings]
 * @returns {number}
 */
export const computedOdds = (c, settings) => Math.round(oddsAt(config(c, hasCharm(settings, c.game))));

/**
 * Taux et chance après ces rencontres, comme à la fin d'une chasse : une chaîne ou des KO changent le taux en cours de route.
 * @param {import('./types.js').OddsConfig} cfg
 * @param {number[]} chains Rencontres de chaque chaîne.
 * @returns {{ odds: number, luck: number | null }}
 */
const oddsAfter = (cfg, chains) => ({
  odds: Math.round(oddsAt(cfg, chains.at(-1))), luck: chains.some(n => n > 0) ? luckRatio(cfg, chains) : null
});

/**
 * Taux et chance d'une capture dont on connaît les rencontres (Charme Chroma selon « Mes jeux »).
 * @param {CatchDetails} c
 * @param {Partial<Settings>} [settings]
 * @param {number[]} [chains] Rencontres de chaque chaîne (une seule si on n'en sait pas plus).
 */
export const countedOdds = (c, settings, chains = [c.count || 0]) => oddsAfter(config(c, hasCharm(settings, c.game)), chains);

/**
 * Le taux suit-il les rencontres (chaîne, KO) ?
 * @param {CatchDetails} c
 */
const isChained = c => isDynamic(oddsContext(config(c)));

/**
 * Taux et chance recalculés d'une capture corrigée. Un taux saisi à la main est gardé ; constant, il suffit à déduire la
 * chance des rencontres.
 * @param {CatchDetails} c
 * @param {Partial<Settings>} [settings]
 * @param {number[]} [chains]
 * @returns {{ odds: number, luck: number | null }}
 */
function newOdds(c, settings, chains) {
  if (c.customOdds) return { odds: c.customOdds, luck: null };
  const { odds, luck } = countedOdds(c, settings, chains);
  return { odds, luck: isChained(c) ? luck : null };
}

/**
 * Même taux, à l'arrondi près (Masuda en 4G : 1/1638 ou 1/1639 selon les guides).
 * @param {number} a
 * @param {number} b
 */
export const sameOdds = (a, b) => Math.abs(a - b) <= 1;

/**
 * Champs à changer quand on corrige le jeu ou la méthode d'une capture (aucun si rien ne change) : méthode du jeu,
 * options d'une autre méthode oubliées, taux et chance recalculés. Un taux saisi à la main est gardé.
 * @param {CatchDetails} c
 * @param {{ game?: string, method?: string }} change
 * @param {Partial<Settings>} [settings]
 * @param {number[]} [chains] Rencontres de chaque phase, quand on les connaît.
 * @returns {CatchDetails}
 */
export function changeOrigin(c, change, settings, chains) {
  const game = change.game ?? c.game;
  // Rien de corrigé : une méthode que l'app ne propose plus reste celle de ce shiny.
  if (game === c.game && (change.method ?? c.method) === c.method) return {};
  const method = methodFor(game, c.method, change.method);
  if (game === c.game && method === c.method) return {};
  const origin = { game, method, opts: method === c.method ? c.opts : {} };
  return { ...origin, ...newOdds({ ...c, ...origin }, settings, chains) };
}

/**
 * Correction faite dans la fiche, complétée par ce qu'elle entraîne : taux et chance suivent le jeu et la méthode (sauf
 * si la correction les donne aussi), ainsi que les rencontres d'une chaîne ; un taux saisi seul l'est à la main (champ
 * vidé : retour au taux calculé) ; et les détails sont confirmés.
 * @param {CatchDetails} c
 * @param {CatchDetails} patch
 * @param {Partial<Settings>} [settings]
 * @returns {CatchDetails}
 */
export function detailsPatch(c, patch, settings) {
  if (patch.game !== undefined || patch.method !== undefined) return { ...changeOrigin(c, patch, settings), ...patch, verified: true };
  if (patch.odds === undefined) {
    if (patch.count === undefined || c.customOdds || !isChained(c)) return { ...patch, verified: true };
    // Le même calcul que pour le taux enregistré, avec ou sans Charme (on a pu l'obtenir depuis) ; venu d'ailleurs, il ne bouge pas.
    const charm = [false, true].find(x => sameOdds(oddsAfter(config(c, x), [c.count || 0]).odds, c.odds));
    return { ...patch, ...(charm === undefined ? {} : oddsAfter(config(c, charm), [patch.count])), verified: true };
  }
  const auto = newOdds({ ...c, customOdds: null }, settings);
  const odds = patch.odds || auto.odds;
  return { ...patch, odds, ...(sameOdds(odds, auto.odds) ? { customOdds: null, luck: auto.luck } : { customOdds: odds, luck: null }), verified: true };
}

/**
 * Taux d'un shiny ajouté d'un geste, dans chaque jeu : les anciennes versions le laissaient quand on corrigeait la méthode.
 * 1/4100 était celui du Poké Radar de DEPS, avant la table exacte du jeu.
 */
const QUICK_ODDS = [4100, ...GAMES.flatMap(g => [true, false].map(charm => Math.round(oddsAt(config({ game: g.id, method: g.methods[0] }, charm)))))];

/**
 * Taux calculé à proposer quand celui de la capture ne correspond à rien (null sinon) : jeu ou méthode corrigés avec
 * une ancienne version, ou taux saisi à la main. Celui d'une chasse reste tel quel.
 * @param {CatchDetails} c
 * @param {Partial<Settings>} [settings]
 * @returns {number | null}
 */
export function suggestedOdds(c, settings) {
  if (c.huntId || c.phaseOf || ['event', 'other'].includes(c.method)) return null;
  // Avec ou sans Charme Chroma : on a pu l'obtenir après ce shiny.
  if ([true, false].some(charm => sameOdds(oddsAt(config(c, charm), c.count), c.odds))) return null;
  // Après plusieurs chaînes, le nombre total ne dit pas le taux : celui qui a été noté reste.
  if (isChained(c) && !(c.count && QUICK_ODDS.includes(c.odds))) return null;
  return countedOdds(c, settings).odds;
}
