// Tutos des méthodes de chasse : les étapes de l'app, avec les taux de son moteur.
/** @import { Guide } from '../../../data/guides.js' */
/** @import { Tool } from './types.js' */
import { GAME_BY_ID } from '../../../data/games.js';
import { GUIDES } from '../../../data/guides.js';
import { METHOD_BY_ID } from '../../../data/methods.js';
import { oddsAt } from '../../../data/odds.js';
import { fmtOdds, withPoint } from '../../../lib/format.js';
import { matching, resolveGame } from './resolve.js';

const gameNames = guide => guide.games.map(id => GAME_BY_ID[id]?.short || id);
const summary = guide => ({ titre: guide.title, jeux: gameNames(guide), methodes: guide.methods });

/** @param {Guide} guide */
const full = guide => ({
  ...summary(guide),
  resume: guide.intro,
  preparation: guide.needs,
  etapes: guide.steps,
  conseils: guide.tips,
  taux: guide.odds.map(o => ({ cas: o.label, taux: fmtOdds(oddsAt(o.cfg, o.chain || 0)) })),
  voir_aussi: guide.recipes ? 'L\'outil recettes donne les sandwichs ou les donuts.' : undefined
});

/** @type {Tool} */
export const tutoriel = {
  name: 'tutoriel',
  description: 'Tuto de l\'app pour une méthode de chasse : préparation, étapes, conseils et taux calculés. À appeler quand l\'utilisateur demande comment faire une méthode. Sans méthode : la liste des tutos (d\'un jeu, s\'il est donné).',
  schema: {
    type: 'object',
    properties: {
      methode: { type: 'string', description: 'Méthode ou titre du tuto (identifiant ou nom)' },
      jeu: { type: 'string', description: 'Jeu (identifiant ou nom, facultatif)' }
    }
  },
  async run(args) {
    const game = args.jeu ? resolveGame(args.jeu) : null;
    const guides = game ? GUIDES.filter(g => g.games.includes(game.id)) : GUIDES;
    if (!guides.length) throw new Error(`${withPoint(`Aucun tuto pour ${game.short}`)} Jeux couverts : ${[...new Set(GUIDES.flatMap(gameNames))].join(', ')}.`);
    if (!args.methode) return guides.length === 1 ? full(guides[0]) : { tutoriels: guides.map(summary) };
    const found = matching(args.methode, guides.map(g => ({
      item: g, id: g.id, label: g.title, names: [g.id, g.title, ...g.methods.flatMap(id => [id, METHOD_BY_ID[id]?.name || id])]
    })));
    if (!found.length) throw new Error(`Aucun tuto pour « ${args.methode} »${game ? ` dans ${game.short}` : ''}. Tutos : ${guides.map(g => g.title).join(', ')}.`);
    return found.length === 1 ? full(found[0].item) : { tutoriels: found.map(c => summary(c.item)) };
  }
};
