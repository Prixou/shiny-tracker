// Agenda des jeux : ce qu'il y a à faire en ce moment, dates en français, cadeaux déjà reçus.
/** @import { EventGift, GameEvent } from '../data/events.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
/** @import { Settings } from './settings.js' */
/** @import { Catch, OddsConfig } from './types.js' */
import { EVENTS_UPDATED, EVENT_TYPES, eventEnd, eventStatus } from '../data/events.js';
import { GAME_BY_ID, isLockedIn } from '../data/games.js';
import { METHOD_BY_ID } from '../data/methods.js';
import { oddsAt } from '../data/odds.js';
import { getPokemon } from '../data/pokedex.js';
import { NBSP, daysUntil, todayIso } from '../lib/format.js';
import { isProvisionalGift } from './provisional.js';
import { hasCharm } from './settings.js';

/** @typedef {'live' | 'soon' | 'past'} EventStatus */

// Sans mise à jour depuis plus d'un mois, des évènements manquent sûrement.
const OLD_AFTER_DAYS = 31;

const HOUR = 3600000;
// Écart nul entre deux évènements sans date de fin (Infinity - Infinity donnerait NaN).
const compare = (a, b) => (a === b ? 0 : a - b);
const byEnd = (a, b) => compare(eventEnd(a), eventEnd(b));
const byStart = (a, b) => compare(Date.parse(a.start), Date.parse(b.start));

/**
 * Évènements classés par urgence : shiny à obtenir en ce moment, autres évènements en cours (ce qui se
 * termine en premier d'abord), à venir, puis passés du plus récent au plus ancien.
 * @param {GameEvent[]} events
 * @param {number} [now]
 * @returns {{ shiny: GameEvent[], live: GameEvent[], soon: GameEvent[], past: GameEvent[] }}
 */
export function agendaGroups(events, now = Date.now()) {
  const having = status => events.filter(e => eventStatus(e, now) === status);
  const live = having('live').sort(byEnd);
  return {
    shiny: live.filter(e => e.shiny),
    live: live.filter(e => !e.shiny),
    soon: having('soon').sort(byStart),
    past: having('past').sort((a, b) => byEnd(b, a))
  };
}

/**
 * L'agenda date-t-il trop pour s'y fier sans vérifier ?
 * @param {string} [updated] Date de mise à jour (« AAAA-MM-JJ »).
 * @param {number} [now]
 * @returns {boolean}
 */
export const agendaIsOld = (updated = EVENTS_UPDATED, now = Date.now()) => daysUntil(now, Date.parse(updated)) > OLD_AFTER_DAYS;

/**
 * Pastille de l'évènement : ce qu'on y gagne, sinon son type.
 * @param {GameEvent} e
 * @returns {{ label: string, shiny: boolean }}
 */
export function eventBadge(e) {
  if (e.shiny) return { label: e.shiny === 'gift' ? 'Shiny offert' : 'Shiny boosté', shiny: true };
  if (e.stars) return { label: `Raid ${e.stars}★`, shiny: false };
  return { label: e.home ? 'Cadeau HOME' : EVENT_TYPES[e.type].label, shiny: false };
}

/**
 * Où ça se passe : un jeu, Pokémon HOME, ou plusieurs jeux à la fois.
 * @param {GameEvent} e
 * @returns {string}
 */
export const eventPlace = e => (e.game !== 'other' ? GAME_BY_ID[e.game].short : e.home ? 'Pokémon HOME' : 'Plusieurs jeux');

const isDay = iso => iso.length === 10;
// Une date sans heure est la même partout ; un instant s'affiche à l'heure du téléphone.
const dayText = (iso, options) => new Date(iso)
  .toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', ...options, ...(isDay(iso) ? { timeZone: 'UTC' } : {}) })
  .replace(/^1(?=\s)/, '1er');
const fullDay = iso => dayText(iso, { year: 'numeric' });
const hourText = iso => {
  const d = new Date(iso);
  const minutes = d.getMinutes();
  return `${d.getHours()}${NBSP}h${minutes ? `${NBSP}${String(minutes).padStart(2, '0')}` : ''}`;
};

/**
 * Dates de l'évènement : sa fin s'il est en cours (avec l'heure, si elle est annoncée), sinon du début à la fin.
 * @param {Pick<GameEvent, 'start' | 'end'>} e
 * @param {EventStatus} status
 * @returns {string}
 */
export function eventPeriod(e, status) {
  if (status === 'live') {
    if (!e.end) return 'Sans date de fin connue';
    return `Jusqu'au ${fullDay(e.end)}${isDay(e.end) ? '' : ` à ${hourText(e.end)}`}`;
  }
  const start = fullDay(e.start);
  if (!e.end) return `À partir du ${start}`;
  const end = fullDay(e.end);
  if (start === end) return `Le ${end}`;
  const sameYear = start.slice(-4) === end.slice(-4);
  return `Du ${sameYear ? dayText(e.start) : start} au ${end}`;
}

/**
 * Temps restant avant le début ou la fin, au jour près quand l'heure n'est pas annoncée (null : rien à attendre).
 * @param {Pick<GameEvent, 'type' | 'start' | 'end'>} e
 * @param {EventStatus} status
 * @param {number} [now]
 * @returns {string | null}
 */
export function eventCountdown(e, status, now = Date.now()) {
  const target = status === 'soon' ? e.start : e.end;
  if (status === 'past' || !target) return null;
  const starts = status === 'soon';
  // Midi, pour rester le même jour quel que soit le fuseau du téléphone.
  const days = daysUntil(isDay(target) ? new Date(`${target}T12:00:00`).getTime() : Date.parse(target), now);
  const verb = starts ? 'Commence' : 'Se termine';
  const deadline = !starts && e.type === 'deadline';

  if (isDay(target) && days <= 0) return starts ? 'Commence aujourd\'hui' : 'Dernier jour';
  const hours = (Date.parse(target) - now) / HOUR;
  if (!isDay(target) && hours < 24) {
    const span = hours >= 1 ? `${Math.floor(hours)}${NBSP}h` : 'moins d\'une heure';
    return deadline ? `Plus que ${span}` : `${verb} dans ${span}`;
  }
  if (days <= 1) return deadline ? 'Plus qu\'un jour' : `${verb} demain`;
  return deadline ? `Plus que ${days}${NBSP}j` : `${verb} dans ${days}${NBSP}j`;
}

/**
 * Pokémon de l'évènement, chacun une seule fois ; `gift` pour ceux qui sont offerts chromatiques.
 * @param {GameEvent} e
 * @returns {Array<{ p: Pokemon, gift: EventGift | null }>}
 */
export function eventPokemon(e) {
  const gifts = new Map((e.gifts || []).map(g => [g.key, g]));
  const keys = new Set([...gifts.keys(), ...(e.hunt?.keys || []), ...(e.pokemon || [])]);
  return [...keys].map(key => ({ p: getPokemon(key), gift: gifts.get(key) || null }));
}

/**
 * Chasse proposée par l'évènement, au Charme de l'utilisateur et au meilleur taux de la méthode (null : aucune).
 * @param {GameEvent} e
 * @param {Partial<Settings>} settings
 * @returns {{ cfg: OddsConfig, odds: number } | null}
 */
export function eventHunt(e, settings) {
  if (!e.hunt) return null;
  const cfg = { ...e.hunt.cfg, charm: hasCharm(settings, e.hunt.cfg.game) };
  return { cfg, odds: oddsAt(cfg, METHOD_BY_ID[cfg.method]?.chain || 0) };
}

/**
 * Capture pré-remplie d'un cadeau reçu. Provisoire si ce shiny ne se chasse pas : c'est un exemplaire à
 * remplacer le jour où il deviendra chassable.
 * @param {EventGift} gift
 * @returns {Partial<Catch>}
 */
export function giftCatch(gift) {
  const p = getPokemon(gift.key);
  return {
    game: gift.game,
    method: 'event',
    date: todayIso(),
    ball: gift.ball || 'pokeball',
    ...(gift.level ? { level: gift.level } : {}),
    provisional: isProvisionalGift(p, gift.game)
  };
}

/**
 * Le cadeau est-il déjà noté ? Un exemplaire chassé ne compte pas : le cadeau reste à prendre.
 * @param {EventGift} gift
 * @param {Catch[]} [copies] Exemplaires de ce Pokémon.
 * @param {string} [since] Début de la distribution : une capture notée « Autre / Évènement » depuis compte aussi.
 * @returns {boolean}
 */
export function isReceived(gift, copies = [], since = '') {
  const home = gift.game === 'other';
  // Bloqué dans ce jeu : un shiny noté là vient forcément du cadeau, quelle que soit la méthode choisie.
  const locked = !home && isLockedIn(getPokemon(gift.key), gift.game);
  return copies.some(c => {
    const given = c.method === 'event' || !!c.provisional;
    // Cadeau de HOME : à transférer ensuite n'importe où, sauf dans Pokémon GO.
    if (home) return given && c.game !== 'pogo';
    if (c.game === gift.game) return given || locked;
    return given && !!since && (!c.game || c.game === 'other') && c.date >= since.slice(0, 10);
  });
}
