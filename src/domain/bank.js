// Fermeture de la Banque Pokémon : fin des transferts DS/3DS → Pokémon HOME.
/** @import { BestOption, EncounterData } from './types.js' */
/** @import { BestOptionsPrefs } from './settings.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { GAME_BY_ID } from '../data/games.js';
import { MAIN_DEX } from '../data/pokedex.js';
import { daysUntil } from '../lib/format.js';
import { runSteps } from '../lib/steps.js';
import { bestOptions, optionRank } from './bestOptions.js';

// Noms français des deux applications de la 3DS (Pokémon Bank, Poké Transporter).
export const BANK_NAME = 'Banque Pokémon';
export const TRANSPORTER_NAME = 'Poké Transfert';

// Date officielle : 25 février 2027 à 19 h, heure du Pacifique (= 26 février 03:00 UTC, 4 h en France).
export const BANK_DEADLINE = Date.parse('2027-02-26T03:00:00Z');
// Libellés de la date limite, à réutiliser partout (une seule source).
export const BANK_DEADLINE_SHORT = '25 février 2027';
export const BANK_DEADLINE_TEXT = '25 février 2027 à 19 h heure du Pacifique (26 février, 4 h en France)';

/**
 * @param {number} [now]
 * @returns {boolean}
 */
export const bankOpen = (now = Date.now()) => now < BANK_DEADLINE;
/**
 * @param {number} [now]
 * @returns {number}
 */
export const bankDaysLeft = (now = Date.now()) => Math.max(0, daysUntil(BANK_DEADLINE, now));

/**
 * Jeux dont les Pokémon ne peuvent rejoindre HOME que par Poké Transfert / la Banque Pokémon.
 * @param {string} gameId
 * @returns {boolean}
 */
export const viaBank = gameId => {
  const g = GAME_BY_ID[gameId];
  return !!g && (g.platform === '3ds' || g.platform === 'ds' || !!g.vc3ds);
};

/**
 * Le jeu permet-il d'envoyer ses Pokémon dans Pokémon HOME ? (texte court, en français)
 * @param {string} gameId
 * @param {number} [now]
 * @returns {string}
 */
export function homeTransfer(gameId, now = Date.now()) {
  const g = GAME_BY_ID[gameId];
  if (!g) return 'inconnu';
  const open = bankOpen(now);
  // Champions : un Pokémon venu de HOME peut y retourner, un Pokémon recruté sur place n'en sort pas.
  if (g.id === 'champions') return 'non pour un Pokémon obtenu dans Champions\u00a0; oui pour un Pokémon venu de HOME';
  if (g.platform === 'switch' || g.platform === 'mobile') return 'oui';
  if (viaBank(gameId)) return open ? `oui, via la ${BANK_NAME} jusqu'au ${BANK_DEADLINE_TEXT} seulement` : `non (${BANK_NAME} fermée depuis février 2027)`;
  // Rouge Feu / Vert Feuille sur Switch : compatibles avec HOME depuis la version 4.1.0 (7 octobre 2026).
  if (g.id === 'frlg') return `oui depuis la version Switch (HOME 4.1.0, octobre 2026)\u00a0; depuis la cartouche GBA, seulement via une DS puis la Banque${open ? ` jusqu'au ${BANK_DEADLINE_TEXT}` : ' (plus possible)'}`;
  if (g.platform === 'gba') return open ? `seulement via une DS (Parc des Amis) puis la Banque, jusqu'au ${BANK_DEADLINE_TEXT}` : 'non';
  return 'inconnu';
}

// Refusés par HOME quand ils viennent de ce jeu : le Spinda de Diamant Étincelant / Perle Scintillante.
const NOT_ACCEPTED = { bdsp: new Set(['327']) };
const TRADED = 'Let\'s Go ne le donne que par un échange avec un personnage\u00a0: il porte l\'ID de ce personnage.';
/**
 * Exclusivités qui surprennent : le Pokémon existe sur Switch, mais pas de façon à garder un shiny à toi dans HOME.
 * @type {Record<string, string>}
 */
export const EXCLUSIVE_NOTES = {
  327: 'Pokémon HOME refuse le Spinda de Diamant Étincelant / Perle Scintillante.', '19-alola': TRADED, '20-alola': TRADED
};
/** Option d'un jeu Switch, pour un Pokémon qui pourra rejoindre HOME. */
const reachesHome = (p, gameId) => {
  const g = GAME_BY_ID[gameId];
  return (g?.platform === 'switch' || !!g?.onSwitch) && gameId !== 'champions' && !NOT_ACCEPTED[gameId]?.has(p.key);
};

/**
 * Aucun jeu Switch ne permet-il de le chasser, même par une pré-évolution ou une méthode masquée ? Après la fermeture, il ne
 * pourra plus rejoindre HOME.
 * @param {Pokemon} p
 * @param {EncounterData} data Données de lieux (services/encounters.js).
 * @param {BestOption[]} visible Ses options sans les méthodes masquées, tous jeux compris.
 * @returns {boolean}
 */
export function isBankOnly(p, data, visible) {
  if (visible.some(o => reachesHome(p, o.game))) return false;
  const { main } = bestOptions(p, data);
  return main.some(o => viaBank(o.game)) && !main.some(o => reachesHome(p, o.game));
}

/**
 * Shiny à chasser sur DS/3DS avant la fermeture.
 * @typedef {object} BankPriority
 * @property {Pokemon} p
 * @property {BestOption} best Meilleure option DS/3DS.
 * @property {BestOption | null} switchBest Meilleure option Switch dans les jeux de l'utilisateur.
 * @property {number} gain Combien de fois plus facile sur DS/3DS que sur Switch (Infinity : seul moyen).
 * @property {boolean} [notOwned] L'option DS/3DS est dans un jeu non possédé.
 * @property {BestOption} [switchElsewhere] Option Switch dans un jeu non possédé.
 * @property {boolean} [masked] La seule méthode est masquée dans les Réglages.
 */

// Écart minimal de taux pour qu'une chasse DS/3DS soit « bien plus facile ».
export const MIN_GAIN = 3;

/** @typedef {{ only: BankPriority[], easier: BankPriority[] }} BankPriorities */

/**
 * Pokémon manquants à chasser en priorité sur DS/3DS avant la fermeture, un par étape (calcul réparti par l'écran : lib/useSteps.js).
 * `only` : aucune option dans aucun jeu Switch (vraiment perdus après la fermeture) ;
 * `easier` : au moins MIN_GAIN fois plus facile sur DS/3DS que dans tes jeux Switch, ou absent de tes jeux Switch.
 * Méthodes masquées : écartées, sauf pour un Pokémon qui n'a que celles-là.
 * @param {EncounterData} data Données de lieux (services/encounters.js).
 * @param {{ shinies: Record<string, unknown>, prefs?: BestOptionsPrefs }} options
 * @returns {Generator<void, BankPriorities>}
 */
export function* bankSteps(data, { shinies, prefs = {} }) {
  const owns = prefs.owns || (() => true);
  // Tous les jeux (pour savoir si la Switch le permet), avec les Charmes de l'utilisateur ; avec et sans ses méthodes masquées.
  const liked = { charmFor: prefs.charmFor, hidden: prefs.hidden };
  const every = { charmFor: prefs.charmFor };
  const only = [];
  const easier = [];
  // Options classées de la plus facile à la plus difficile : la première suffit.
  const legacyOf = main => {
    const legacy = main.filter(o => viaBank(o.game));
    return { mine: legacy.find(o => owns(o.game)) || null, any: legacy[0] || null };
  };
  for (const p of MAIN_DEX) {
    if (p.isShinyLocked || shinies[p.key]) continue;
    yield;
    const { main } = bestOptions(p, data, liked);
    const { mine, any } = legacyOf(main);
    if (isBankOnly(p, data, main)) {
      const fallback = any ? null : legacyOf(bestOptions(p, data, every).main);
      const best = mine || any || fallback.mine || fallback.any;
      only.push({ p, best, switchBest: null, gain: Infinity, notOwned: !owns(best.game), masked: !!fallback });
      continue;
    }
    if (!mine) continue; // ni dans tes jeux DS/3DS, ni exclusif : rien d'urgent
    const onSwitch = main.filter(o => reachesHome(p, o.game));
    const switchBest = onSwitch.find(o => owns(o.game)) || null;
    const gain = switchBest ? optionRank(switchBest) / optionRank(mine) : Infinity;
    if (!switchBest && !onSwitch.length) continue; // seulement par une méthode masquée sur Switch
    if (gain >= MIN_GAIN) easier.push({ p, best: mine, switchBest, gain, ...(switchBest ? {} : { switchElsewhere: onSwitch[0] }) });
  }
  only.sort((a, b) => a.notOwned - b.notOwned || optionRank(a.best) - optionRank(b.best) || a.p.id - b.p.id);
  easier.sort((a, b) => b.gain - a.gain || optionRank(a.best) - optionRank(b.best) || a.p.id - b.p.id);
  return { only, easier };
}

/**
 * Les mêmes, d'une traite.
 * @param {EncounterData} data
 * @param {{ shinies: Record<string, unknown>, prefs?: BestOptionsPrefs }} options
 * @returns {BankPriorities}
 */
export const bankPriorities = (data, options) => runSteps(bankSteps(data, options));

/**
 * Regroupe des priorités par jeu et méthode (une session de chasse = un jeu, une méthode).
 * @param {BankPriority[]} entries
 * @returns {Array<{ id: string, game: string, method: string, best: BestOption, items: BankPriority[] }>}
 */
export function groupByMethod(entries) {
  const groups = new Map();
  for (const e of entries) {
    const id = `${e.best.game}|${e.best.cfg.method}`;
    if (!groups.has(id)) groups.set(id, { id, game: e.best.game, method: e.best.cfg.method, best: e.best, items: [] });
    const g = groups.get(id);
    g.items.push(e);
    if (optionRank(e.best) < optionRank(g.best)) g.best = e.best;
  }
  return [...groups.values()].sort((a, b) => b.items.length - a.items.length || optionRank(a.best) - optionRank(b.best));
}
