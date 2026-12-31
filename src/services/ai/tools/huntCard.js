// Chasse proposée par l'assistant : une carte « Chasser », avec un taux et une méthode que l'app connaît.
/** @import { EncounterData } from '../../../domain/types.js' */
/** @import { Game } from '../../../data/games.js' */
/** @import { Pokemon } from '../../../data/pokedex.js' */
/** @import { Tool } from './types.js' */
import { gamesFor, isAvailableIn } from '../../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../../data/games.js';
import { METHOD_BY_ID, oddsAt } from '../../../data/methods.js';
import { bestOptions, huntOptions } from '../../../domain/bestOptions.js';
import { bestOptionsPrefs, hasCharm } from '../../../domain/settings.js';
import { loadEncounters } from '../../encounters.js';
import { resolveOne } from './lookup.js';
import { methodsText, resolveGame, resolveMethod } from './resolve.js';

// Méthodes dont l'app connaît tous les Pokémon possibles : s'il n'y est pas, la chasse est impossible.
const COMPLETE = new Set(['friend_safari', 'radar', 'chain_fishing', 'sos', 'masuda']);

const rate = odds => `1/${Math.round(odds)}`;
const optionText = o => `${o.game} · ${o.cfg.method} (${o.label}, ${rate(o.odds)})`;

/**
 * Lève une erreur si le Pokémon n'existe pas dans ce jeu, ou n'y est jamais shiny.
 * @param {Pokemon} p
 * @param {Game} g
 * @param {EncounterData | null} data
 */
function checkGame(p, g, data) {
  // Disponible s'il est dans un Pokédex du jeu, ou s'il a des lieux de capture connus dans ce jeu.
  const hasEncounters = !!data?.encounters?.[p.baseId]?.some(([gi]) => data.games[gi] === g.id);
  if (g.dexes && !isAvailableIn(p, g.id) && !hasEncounters) {
    throw new Error(`${p.name} n'est pas disponible dans ${g.short} d'après les données de l'app. Jeux possibles : ${gamesFor(p).map(x => `${x.id} (${x.short})`).join(', ') || 'aucun'}.`);
  }
  if (isLockedIn(p, g.id)) throw new Error(`${p.name} est Shiny Lock dans ${g.short}.`);
}

/** @type {Tool} */
export const proposerChasse = {
  name: 'proposer_chasse',
  description: 'Affiche sous ta réponse une carte avec un bouton pour lancer cette chasse dans l\'app (l\'utilisateur confirme lui-même). Utilise-la quand tu recommandes une chasse précise. Sans méthode, la meilleure de ce jeu est prise, avec ses réglages (sandwich, apparition massive…). Lis la réponse : elle donne la méthode et le taux affichés sur la carte, et « confirmee : false » si l\'app ne peut pas vérifier que ce Pokémon s\'obtient ainsi (dis-le alors à l\'utilisateur).',
  schema: {
    type: 'object',
    properties: {
      pokemon: { type: 'string', description: 'Clé interne ou nom' },
      jeu: { type: 'string', description: 'Jeu (identifiant ou nom)' },
      methode: { type: 'string', description: 'Méthode (identifiant ou nom, facultatif)' },
      demande_explicite: { type: 'boolean', description: 'Vrai seulement si l\'utilisateur demande lui-même une méthode qu\'il a masquée' },
      resume: { type: 'string', description: 'Une phrase courte affichée sur la carte' }
    },
    required: ['pokemon', 'jeu']
  },
  async run(args, { s, onAction }) {
    const p = resolveOne(args.pokemon);
    const g = resolveGame(args.jeu);
    const method = args.methode ? resolveMethod(args.methode, g) : null;
    const prefs = bestOptionsPrefs(s.settings);
    const data = await loadEncounters().catch(() => null);
    checkGame(p, g, data);

    // Toutes les façons de l'obtenir, méthodes masquées comprises.
    const all = data ? huntOptions(p, data, prefs, { all: true }) : [];
    const inGame = g.id === 'pogo' && data ? bestOptions(p, data, { charmFor: prefs.charmFor }).extra : all.filter(o => o.game === g.id);
    // Sans les méthodes masquées, ses jeux d'abord, du meilleur taux au moins bon.
    const visible = list => list.filter(o => !prefs.hidden.has(o.cfg.method))
      .sort((a, b) => Number(prefs.owns(b.game)) - Number(prefs.owns(a.game)) || a.odds - b.odds);
    const others = () => {
      const list = visible(inGame).length ? visible(inGame) : visible(all);
      return list.length ? ` Possible : ${list.slice(0, 6).map(optionText).join(' ; ')}.` : '';
    };

    if (method && prefs.hidden.has(method.id) && !args.demande_explicite) {
      throw new Error(`L'utilisateur a masqué « ${method.name} » dans ses réglages : ne la propose que s'il la demande lui-même (demande_explicite).${others()}`);
    }
    const option = method ? inGame.find(o => o.cfg.method === method.id) : visible(inGame)[0];
    if (!option && !method) {
      if (inGame.length) throw new Error(`Pour ${p.name} dans ${g.short}, l'app ne connaît que des méthodes masquées par l'utilisateur.${others()}`);
      const list = methodsText(g);
      throw new Error(`L'app ne connaît pas de méthode pour ${p.name} dans ${g.short}.${list ? ` Précise « methode » : ${list}.` : ''}${others()}`);
    }
    if (!option && method.id === 'egg' && !p.canBreed) throw new Error(`${p.name} ne se reproduit pas : aucun œuf possible.${others()}`);
    // Méga-Évolutions et Gigamax : pas de liste dans l'app, on ne peut rien exclure.
    const listed = data && p.variantKind !== 'mega' && p.variantKind !== 'gmax';
    if (!option && listed && COMPLETE.has(method.id)) {
      throw new Error(`${p.name} ne se chasse pas avec « ${method.name} » dans ${g.short} d'après les données de l'app.${others()}`);
    }

    const cfg = option?.cfg || { game: g.id, method: method.id, opts: {}, charm: hasCharm(s.settings, g.id) };
    const shown = METHOD_BY_ID[cfg.method];
    const confirmed = !!option;
    onAction({ type: 'hunt', key: p.key, cfg, label: args.resume || null, confirmed });
    return {
      ok: true,
      carte: `Carte « Chasser ${p.name} en ${g.short} » affichée.`,
      jeu: GAME_BY_ID[cfg.game].short,
      jeu_id: cfg.game,
      methode: shown.name,
      methode_id: cfg.method,
      reglages: option?.label,
      taux: rate(oddsAt(cfg, shown.chain || 0)),
      confirmee: confirmed,
      a_savoir: confirmed ? undefined : `La possibilité d'avoir ${p.name} ainsi n'est pas confirmée par l'app : dis-le à l'utilisateur.`
    };
  }
};
