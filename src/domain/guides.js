// Tutos : jeux concernés et chasse proposée par « Chasser avec cette méthode ».
/** @import { Guide } from '../data/guides.js' */
/** @import { OddsConfig } from './types.js' */
/** @import { Settings } from './settings.js' */
import { GAMES, GAME_BY_ID } from '../data/games.js';
import { charmAvailable, oddsAt } from '../data/methods.js';
import { hasCharm, ownsGame } from './settings.js';

/**
 * Jeux d'un tuto, du plus récent au plus ancien : « ÉV · EB · DEPS ».
 * @param {Guide} guide
 * @returns {string}
 */
export const guideGames = guide => GAMES.filter(g => guide.games.includes(g.id)).map(g => g.short).join(' · ');

/**
 * Chasse proposée par un tuto : parmi tes jeux (tous, si tu n'en as aucun de la liste), celui qui offre le meilleur
 * taux avec le Charme que tu as. À égalité, le premier de la liste du tuto.
 * @param {Guide} guide
 * @param {Partial<Settings>} settings
 * @returns {{ cfg: OddsConfig, odds: number, owned: boolean }} `odds` : le meilleur taux, en fin de chaîne.
 */
export function guideHunt(guide, settings) {
  const mine = guide.games.filter(g => ownsGame(settings, g));
  const choices = (mine.length ? mine : guide.games).flatMap(game => (guide.hunt ? [guide.hunt.method] : guide.methods)
    .filter(method => GAME_BY_ID[game].methods.includes(method))
    .map(method => {
      // Réglages de départ : ceux du tuto, sinon ceux de son exemple le plus complet.
      const example = guide.odds.findLast(o => o.cfg.method === method);
      const opts = { ...(guide.hunt ? guide.hunt.opts : example?.cfg.opts) };
      const cfg = { game, method, opts, charm: hasCharm(settings, game) && charmAvailable(game, method, opts) };
      return { cfg, odds: oddsAt(cfg, example?.chain || 0), owned: mine.length > 0 };
    }));
  return choices.reduce((best, c) => (c.odds < best.odds ? c : best));
}
