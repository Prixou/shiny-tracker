// Nouvelle chasse : une méthode qui existe vraiment pour le Pokémon choisi, et ses meilleures options d'un appui.
/** @import { BestOption, EncounterData, OddsConfig } from './types.js' */
/** @import { Settings } from './settings.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { GIFT_MODES, RESET_MODES } from '../data/encounterMethods.js';
import { isOthersGift, oldGift } from '../data/fixed.js';
import { GAME_BY_ID, isLockedIn } from '../data/games.js';
import { METHOD_BY_ID } from '../data/methods.js';
import { charmAvailable } from '../data/odds.js';
import { getPokemon, isAvailableIn } from '../data/pokedex.js';
import { ofUnit, withPoint } from '../lib/format.js';
import { bestDirect, bestOptions, huntOptions } from './bestOptions.js';
import { eggOf } from './family.js';
import { defaultMethodFor } from './hunt.js';
import { canShine, localForm, placeKey, placesOf } from './places.js';
import { hasCharm, huntPrefs } from './settings.js';

/** Nombre d'options proposées d'un appui. */
const QUICK = 3;

/** Méthodes dont on ne connaît pas tous les Pokémon : cadeaux et rencontres fixes, évènements, Pokémon GO, méthode libre. */
const placesUnknown = (game, method) => ['reset', 'event', 'other'].includes(method) || game === 'pogo';

/** Méthodes sans condition, à défaut d'une méthode connue. */
const PLAIN = ['sv_wild', 'wild', 'pla_wild', 'za_wild', 'go_standard', 'event', 'other'];
const PLAIN_LEGENDARY = ['go_raid', 'reset', ...PLAIN];

/** Méga et Gigamax : on chasse l'espèce de base, puis on la transforme. */
const hunted = p => (p.variantKind === 'mega' || p.variantKind === 'gmax' ? getPokemon(p.baseId) || p : p);

/**
 * Méthodes de ce jeu avec lesquelles on sait chasser ce Pokémon.
 * @param {Pokemon} p
 * @param {string} game
 * @param {EncounterData | null} data null : lieux pas chargés, seuls les œufs sont sûrs.
 * @returns {Set<string>}
 */
function knownMethods(p, game, data) {
  const species = hunted(p);
  if (isLockedIn(species, game) || (species !== p && !isAvailableIn(p, game))) return new Set();
  const placed = new Set(data ? huntOptions(species, data, {}, { all: true }).filter(o => o.game === game).map(o => o.cfg.method) : []);
  const hatches = isAvailableIn(species, game) && !!eggOf(species, game);
  return new Set((GAME_BY_ID[game]?.methods || []).filter(m => placed.has(m) || (hatches && METHOD_BY_ID[m]?.eggs)));
}

/**
 * Pourquoi le Soft Reset est exclu, alors que l'app connaît les cadeaux et les rencontres fixes de ce Pokémon dans ce
 * jeu : aucun ne donnerait aujourd'hui un shiny à soi. ('' : elle n'en connaît pas, ou l'un d'eux convient.)
 * @param {Pokemon} p
 * @param {string} game
 * @param {EncounterData | null} data
 * @returns {string}
 */
export function whyNoReset(p, game, data) {
  const species = hunted(p);
  const key = placeKey(species);
  const fixed = (placesOf(data, species)[game] || []).filter(x => RESET_MODES.has(x.mode) || GIFT_MODES.has(x.mode));
  if (!fixed.length || fixed.some(x => canShine(game, x.mode, key))) return '';
  const gift = fixed.map(x => oldGift(game, x.mode, key)).find(Boolean);
  const why = gift ? `demande un ${gift} qui n'est plus distribué`
    : fixed.some(x => isOthersGift(game, x.mode, key)) ? 'est offert par un autre Dresseur\u00a0: même shiny, il porterait son ID, pas le tien'
      : 'n\'est jamais shiny en cadeau ou en rencontre unique';
  return `dans ${GAME_BY_ID[game].short}, ${species.name} ${why}.`;
}

/**
 * Ce Pokémon se chasse-t-il ainsi dans ce jeu ? `null` : on ne sait pas (lieux pas chargés, ou méthode dont on ne
 * connaît pas les Pokémon : raids, cadeaux…).
 * @param {Pokemon} p
 * @param {{ game: string, method: string }} cfg
 * @param {EncounterData | null} data
 * @returns {boolean | null}
 */
export function canHuntWith(p, { game, method }, data) {
  if (knownMethods(p, game, data).has(method)) return true;
  if (METHOD_BY_ID[method]?.eggs || isLockedIn(hunted(p), game) || (method === 'reset' && whyNoReset(p, game, data))) return false;
  return !data || placesUnknown(game, method) ? null : false;
}

/**
 * Ce qui cloche entre ce Pokémon et ces réglages, en une phrase ('' : rien).
 * @param {Pokemon} p
 * @param {{ game: string, method: string }} cfg
 * @param {EncounterData | null} data
 * @returns {string}
 */
export function huntWarning(p, cfg, data) {
  const game = GAME_BY_ID[cfg.game]?.short || '';
  if (isLockedIn(p, cfg.game) && isAvailableIn(p, cfg.game)) return `${p.name} est probablement Shiny Lock dans ce jeu.`;
  const can = canHuntWith(p, cfg, data);
  if (can) return '';
  const blocked = cfg.method === 'reset' && whyNoReset(p, cfg.game, data);
  if (blocked) return `«\u00a0${METHOD_BY_ID.reset.name}\u00a0»\u00a0: ${blocked}`;
  const local = localForm(p, cfg.game);
  if (local) return `Dans ${game}, on rencontre ${local.name}, pas cette forme.`;
  if (!isAvailableIn(p, cfg.game)) return withPoint(`${p.name} n'apparaît pas dans le Pokédex ${ofUnit(game)}`);
  if (can === null) return '';
  const method = METHOD_BY_ID[cfg.method];
  if (!method?.eggs) return `«\u00a0${method?.name}\u00a0»\u00a0: aucun lieu connu pour ${p.name} dans ${game}, hors évènement.`;
  return hunted(p).canBreed ? withPoint(`Aucun œuf ne donne ${p.name} dans ${game}`) : `${p.name} ne se reproduit pas\u00a0: pas d'œufs possibles.`;
}

/**
 * Méthode proposée pour ce Pokémon dans ce jeu : `current` si elle y convient, sinon la première du jeu avec laquelle
 * on sait le chasser (hors méthodes masquées), sinon une méthode sans condition.
 * @param {Pokemon} p
 * @param {string} game
 * @param {{ data: EncounterData | null, settings: Partial<Settings>, current?: string }} context
 * @returns {string}
 */
export function huntMethodIn(p, game, { data, settings, current }) {
  const methods = GAME_BY_ID[game]?.methods || [defaultMethodFor(game)];
  const possible = method => canHuntWith(p, { game, method }, data) !== false;
  if (current && current !== 'other' && methods.includes(current) && possible(current)) return current;
  const shown = methods.filter(m => !settings.hiddenMethods?.includes(m));
  const known = knownMethods(p, game, data);
  return shown.find(m => known.has(m))
    || (p.isLegendary || p.isMythical ? PLAIN_LEGENDARY : PLAIN).find(m => shown.includes(m) && possible(m))
    || methods.at(-1);
}

/**
 * Options de ce Pokémon dans les jeux de l'utilisateur, Pokémon GO à part (`go`), puis dans les autres. Méga et Gigamax :
 * seulement les jeux où la transformation existe.
 * @param {Pokemon} p
 * @param {EncounterData} data
 * @param {Partial<Settings>} settings
 */
function optionsOf(p, data, settings) {
  const species = hunted(p);
  const { main, extra, others } = bestOptions(species, data, huntPrefs(settings));
  const fits = o => species === p || isAvailableIn(p, o.game);
  return { main: main.filter(fits), go: extra.filter(fits), others: others.filter(fits) };
}

/**
 * Meilleures options à choisir d'un appui, au taux de l'utilisateur (Charme compté seulement s'il l'a). Dans ses
 * jeux, celle du jeu principal toujours comprise ; `mine` est faux quand il n'y en a que dans d'autres jeux.
 * @param {Pokemon} p
 * @param {EncounterData} data
 * @param {Partial<Settings>} settings
 * @returns {{ options: BestOption[], mine: boolean }}
 */
export function quickOptions(p, data, settings) {
  const { main, go, others } = optionsOf(p, data, settings);
  const mine = [...main, ...go];
  if (!mine.length) return { options: others.slice(0, QUICK), mine: !others.length };
  const options = mine.slice(0, QUICK);
  const home = mine.find(o => o.game === settings.defaultGame);
  if (home && !options.includes(home)) options[QUICK - 1] = home;
  return { options, mine: true };
}

/**
 * Réglages proposés à l'ouverture. Un préréglage fait pour ce Pokémon (fiche, « Ce soir », agenda, assistant…) est
 * suivi tel quel ; celui d'un tuto, choisi avant le Pokémon, seulement s'il lui convient. Sinon le jeu principal,
 * ou la meilleure option connue quand ce Pokémon ne s'y chasse pas.
 * @param {Pokemon | null} p
 * @param {{ data: EncounterData | null, settings: Partial<Settings>, preset?: Partial<OddsConfig> | null, exact?: boolean }} context
 *   `exact` : préréglage fait pour ce Pokémon.
 * @returns {OddsConfig}
 */
export function newHuntConfig(p, { data, settings, preset = null, exact = false }) {
  const game = preset?.game || settings.defaultGame || 'sv';
  const config = cfg => ({ customOdds: null, ...cfg, opts: { ...cfg.opts }, charm: cfg.charm ?? hasCharm(settings, cfg.game) });
  const asked = preset?.method;
  if (asked && (exact || !p || canHuntWith(p, { game, method: asked }, data) !== false)) return config({ ...preset, game, method: asked });
  if (!p) return config({ game, method: defaultMethodFor(game) });
  const method = huntMethodIn(p, game, { data, settings });
  const elsewhere = method === 'other' || !isAvailableIn(p, game) || isLockedIn(p, game);
  if (!data || !elsewhere) return config({ game, method });
  // Pokémon GO, à part comme sur la fiche : seulement à défaut d'un autre de ses jeux.
  const { main, go, others } = optionsOf(p, data, settings);
  return config((bestDirect(main) || go[0] || bestDirect(others))?.cfg || { game, method });
}

/**
 * Ces réglages sont-ils ceux de cette option ? (Option montrée comme choisie.)
 * @param {OddsConfig} a
 * @param {OddsConfig} b
 * @returns {boolean}
 */
export function sameHuntConfig(a, b) {
  const chosen = cfg => JSON.stringify(Object.entries(cfg.opts || {}).filter(([, v]) => v).sort());
  return a.game === b.game && a.method === b.method && (a.customOdds || null) === (b.customOdds || null) && chosen(a) === chosen(b)
    && (!charmAvailable(a.game, a.method) || !!a.charm === !!b.charm);
}
