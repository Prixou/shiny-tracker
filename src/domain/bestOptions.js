// Façons de chasser un Pokémon shiny, jeu par jeu, et la meilleure de chaque jeu. Les règles de chaque jeu sont dans options/.
/** @import { BestOption, EncounterData } from './types.js' */
/** @import { BestOptionsPrefs } from './settings.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { femaleNote, femaleShare } from '../data/females.js';
import { GAME_BY_ID, isLockedIn } from '../data/games.js';
import { METHOD_BY_ID } from '../data/methods.js';
import { oddsAt } from '../data/odds.js';
import { DEFAULT_PACE } from '../data/pace.js';
import { getPokemon } from '../data/pokedex.js';
import { formNoteIn } from '../data/variantPlaces.js';
import { fmtOdds, frSpaces } from '../lib/format.js';
import { ancestorsOf, evolutionPath } from './family.js';
import { classicOptions } from './options/classic.js';
import { eggOptions, guaranteedOptions, plainOptions } from './options/common.js';
import { optionContext } from './options/context.js';
import { switchOptions } from './options/switch.js';

/** Pokémon rencontrés à chaque action (5 dans une horde). @param {BestOption} o */
export const perAction = o => METHOD_BY_ID[o.cfg.method]?.step || 1;
/** Taux par action (1/x) : au moins un shiny dans la horde. @param {BestOption} o */
export const actionOdds = o => (perAction(o) > 1 ? 1 / (1 - Math.pow(1 - 1 / o.odds, perAction(o))) : o.odds);
/** Classement : taux par action, ramené aux individus qui conviennent (genre, forme). @param {BestOption} o */
export const optionRank = o => actionOdds(o) * (o.share || 1);
/** Essais par heure : le rythme moyen de la méthode, sauf option bien plus lente. @param {BestOption} o */
const speed = o => (o.perHour || DEFAULT_PACE[o.cfg.method] || 0) / perAction(o);
/** @param {BestOption} o */
const gen = o => GAME_BY_ID[o.game]?.gen || 0;
// Deux taux à 1 % près se valent.
const SAME_ODDS = 1.01;

/**
 * Du meilleur taux au moins bon. À taux égal, la méthode la plus rapide passe devant, puis le jeu le plus récent.
 * @template {BestOption} T
 * @param {T[]} options
 * @returns {T[]}
 */
function rankOptions(options) {
  // Chaque taux est comparé au meilleur de son groupe, pas à son voisin : sinon des écarts de 1 % s'enchaîneraient.
  let best = 0;
  return [...options].sort((a, b) => optionRank(a) - optionRank(b))
    .map(o => {
      if (optionRank(o) > best * SAME_ODDS) best = optionRank(o);
      return { o, best };
    })
    .sort((a, b) => a.best - b.best || speed(b.o) - speed(a.o) || gen(b.o) - gen(a.o))
    .map(x => x.o);
}

const isEgg = o => !!METHOD_BY_ID[o.cfg.method]?.eggs;
// Méthodes à pleine chance : inutiles là où le jeu en offre une meilleure. (Un fossile, un cadeau ou une rencontre fixe reste
// proposé : on n'a pas toujours de quoi faire une Masuda.)
const PLAIN = new Set(['wild', 'raid', 'egg', 'za_wild']);
const isHuntable = p => !!p && p.variantKind !== 'mega' && p.variantKind !== 'gmax';

/**
 * Toutes les façons de chasser un Pokémon shiny, jeu par jeu (plusieurs méthodes possibles par jeu), sans tri.
 * `all` : ajoute les méthodes à pleine chance des jeux qui en ont une meilleure et les rencontres au hasard (`aside`),
 * pour lister les Pokémon d'une méthode.
 * @param {Pokemon | null | undefined} p
 * @param {EncounterData} data Données de lieux (services/encounters.js).
 * @param {BestOptionsPrefs} [prefs]
 * @param {{ all?: boolean }} [options]
 * @returns {BestOption[]}
 */
export function huntOptions(p, data, prefs = {}, { all = false } = {}) {
  if (!isHuntable(p)) return [];
  const ctx = optionContext(p, data, prefs);
  switchOptions(ctx);
  classicOptions(ctx);
  eggOptions(ctx);
  plainOptions(ctx);
  if (all) return ctx.options;
  const shown = ctx.options.filter(o => !o.aside);
  return shown.filter(o => !PLAIN.has(o.cfg.method) || !shown.some(x => x.game === o.game && optionRank(x) < optionRank(o)));
}

// Une pré-évolution n'est proposée que si elle est nettement plus facile à trouver que le Pokémon lui-même.
const VIA_MARGIN = 1.5;

/**
 * Options de ses pré-évolutions, quand les chasser puis les faire évoluer est plus simple (les œufs comptent déjà la lignée).
 * @param {Pokemon} p
 * @param {BestOption[]} own Options du Pokémon lui-même.
 * @param {(q: Pokemon) => BestOption[]} optionsOf
 * @returns {BestOption[]}
 */
function viaOptions(p, own, optionsOf) {
  const out = [];
  const females = femaleShare(p);
  // Une option réservée à une version n'en remplace pas une autre, possible ailleurs.
  const covers = (o, other) => o.game === other.game && (!o.versions || !!other.versions?.every(v => o.versions.includes(v)));
  const limit = other => Math.min(...own.filter(o => covers(o, other)).map(o => optionRank(o) / (isEgg(o) ? 1 : VIA_MARGIN)));
  for (const from of ancestorsOf(p)) {
    const hunted = (females > 1 && getPokemon(`${from.key}-f`)) || from;
    for (const o of optionsOf(from)) {
      const path = isEgg(o) || isLockedIn(p, o.game) ? null : evolutionPath(from, p, o.game);
      // La pré-évolution la plus proche suffit : inutile de répéter la même méthode pour le stade d'avant.
      const told = out.some(x => covers(x, o) && x.cfg.method === o.cfg.method && Math.round(x.odds) === Math.round(o.odds));
      if (!path?.wild || optionRank(o) * path.share * females > limit(o) || told) continue;
      const share = path.share * females;
      const trade = path.trade ? 'Il évolue par échange : fais-le revenir ensuite, il garde ton ID.' : null;
      const form = frSpaces(formNoteIn(p, o.game) || '');
      const note = frSpaces([...path.notes, trade, !o.note?.includes(form) && form, o.note, females > 1 && femaleNote(females)].filter(Boolean).join(' ')) || null;
      out.push({ ...o, via: hunted.key, label: frSpaces(`${hunted.name} : ${o.label}, puis évolution`), note, ...(share > 1 ? { share } : {}) });
    }
  }
  return out;
}

const ALL_CHARMS = () => true;
const NONE_HIDDEN = new Set();
/** @type {WeakMap<EncounterData, WeakMap<Function, WeakMap<Set<string>, Map<string, BestOption[]>>>>} */
const known = new WeakMap();
const inner = (map, key, make) => {
  if (!map.has(key)) map.set(key, make());
  return map.get(key);
};
/**
 * Options d'un Pokémon, sans les méthodes masquées. Gardées en mémoire pour les mêmes données, Charmes et méthodes masquées :
 * dans une lignée, celles de la pré-évolution servent aussi à ses évolutions, et chaque écran profite du calcul des autres.
 * @param {EncounterData} data
 * @param {BestOptionsPrefs} prefs
 * @returns {(q: Pokemon) => BestOption[]}
 */
function visibleOptions(data, prefs) {
  const hidden = prefs.hidden || NONE_HIDDEN;
  const byCharm = inner(known, data, () => new WeakMap());
  const cache = inner(inner(byCharm, prefs.charmFor || ALL_CHARMS, () => new WeakMap()), hidden, () => new Map());
  return q => {
    // Méthodes masquées : on part de toutes les options, pleine chance comprise, pour que chaque jeu retombe sur la suivante.
    if (!cache.has(q.key)) cache.set(q.key, huntOptions(q, data, prefs, { all: hidden.size > 0 }).filter(o => !o.aside && !hidden.has(o.cfg.method)));
    return cache.get(q.key);
  };
}

/** Pokémon GO en complément (taux différents, jeu à part). @returns {BestOption} */
const goOption = p => {
  const cfg = { game: 'pogo', method: p.isLegendary ? 'go_raid' : 'go_standard', opts: {}, charm: false };
  const rate = method => fmtOdds(oddsAt({ game: 'pogo', method }));
  const label = p.isLegendary ? 'Raids légendaires, si son shiny est sorti' : `Sauvage, si son shiny est sorti (${rate('go_boosted')} en œuf ou en raid, environ ${rate('go_cday')} en Journée Communauté)`;
  return { game: 'pogo', cfg, odds: oddsAt(cfg), label, locations: [] };
};

/**
 * Meilleures façons d'obtenir un Pokémon shiny, classées par `rankOptions` : une option par jeu, avec les autres
 * méthodes du jeu dans `more`. Chaque option contient une configuration de chasse prête à l'emploi (`cfg`).
 * `prefs.owns(jeu)` limite `main` aux jeux possédés (les autres vont dans `others`) ;
 * `prefs.charmFor(jeu)` indique si le Charme Chroma est compté ; `prefs.hidden` retire des méthodes.
 * `sure` : shinies assurés (un par partie), à part, puisqu'il n'y a rien à chasser.
 * @param {Pokemon | null | undefined} p
 * @param {EncounterData} data Données de lieux (services/encounters.js).
 * @param {BestOptionsPrefs} [prefs]
 * @returns {{ main: RankedOption[], extra: BestOption[], others: RankedOption[], sure: BestOption[] }}
 */
export function bestOptions(p, data, prefs = {}) {
  if (!isHuntable(p)) return { main: [], extra: [], others: [], sure: [] };
  const owns = prefs.owns || (() => true);
  const hidden = prefs.hidden || new Set();
  const optionsOf = visibleOptions(data, prefs);
  const own = optionsOf(p);
  /** @type {Map<string, BestOption[]>} */
  const byGame = new Map();
  for (const o of [...own, ...viaOptions(p, own, optionsOf)]) {
    if (!byGame.has(o.game)) byGame.set(o.game, []);
    byGame.get(o.game).push(o);
  }
  /** @type {RankedOption[]} */
  const ranked = rankOptions([...byGame.values()].map(list => {
    const [best, ...more] = rankOptions(list);
    return { ...best, more };
  }));
  const go = !p.isMythical && !p.isShinyLocked && owns('pogo') ? goOption(p) : null;
  return {
    main: ranked.filter(o => owns(o.game)),
    others: ranked.filter(o => !owns(o.game)),
    extra: go && !hidden.has(go.cfg.method) ? [go] : [],
    sure: guaranteedOptions(p, data)
  };
}

/**
 * La meilleure de ces options pour chasser le Pokémon lui-même, sans passer par sa pré-évolution.
 * @param {Array<BestOption & { more?: BestOption[] }>} options
 * @returns {BestOption | null}
 */
export const bestDirect = options => rankOptions(options.flatMap(o => [o, ...(o.more || [])]).filter(o => !o.via))[0] || null;

/**
 * Meilleure option pour chasser ce Pokémon lui-même, d'abord dans les jeux possédés.
 * @param {Pokemon | null | undefined} p
 * @param {EncounterData} data
 * @param {BestOptionsPrefs} prefs
 * @param {string | null} [game] Seulement dans ce jeu.
 * @returns {BestOption | null}
 */
export function directOption(p, data, prefs, game = null) {
  const { main, others } = bestOptions(p, data, prefs);
  const inGame = o => !game || o.game === game;
  return bestDirect(main.filter(inGame)) || bestDirect(others.filter(inGame));
}

/** @typedef {BestOption & { more: BestOption[] }} RankedOption Meilleure option d'un jeu, et les autres du même jeu. */
