// Sauvegardes : export JSON, import (toutes versions), fusion et format compact des QR codes et liens.
/** @import { AppData } from './types.js' */
/** @import { Incoming } from './sync.js' */
import LZString from 'lz-string';
import { isEmptyData, normalizeData } from './appData.js';
import { huntElapsed, normalizeHunt, pauseHunt } from './hunt.js';
import { daysUntil, todayIso } from '../lib/format.js';
import { uid } from '../lib/id.js';
import { asText, isObject } from '../lib/json.js';

export const APP_ID = 'shiny-hunter-pro';

/**
 * Contenu d'un fichier de sauvegarde. Un chrono en marche y est arrêté à maintenant, son temps compté.
 * @param {AppData & { settings?: object }} data
 */
export const buildExport = ({ catches, hunts, wishlist, lists, settings }) => ({
  app: APP_ID,
  version: 3,
  exportedAt: new Date().toISOString(),
  catches,
  hunts: hunts.map(h => pauseHunt(h)),
  wishlist,
  lists,
  settings
});

/**
 * @param {string} text JSON, lien d'import ou code compact.
 * @returns {any}
 */
function readText(text) {
  const data = text.startsWith('{') ? JSON.parse(text) : decodeCompact(text.match(/#import=([^\s&]+)/)?.[1] || text);
  return data.c === 3 ? { ...expandCompact(data), partial: true } : data;
}

/**
 * Lit le format v3, v2 ({ shinies }), v1 ({ shinyState, hunts }) et le format compact des QR codes et des liens.
 * @param {string | object} input JSON, lien d'import, code compact ou objet déjà lu.
 * @returns {Incoming}
 * @throws {Error} Avec une explication à montrer telle quelle.
 */
export function parseImport(input) {
  /** @type {any} Données extérieures, de forme inconnue jusqu'aux vérifications ci-dessous. */
  let data = null;
  try { data = typeof input === 'string' ? readText(input.trim()) : input; } catch { /* expliqué ci-dessous */ }
  if (!isObject(data)) throw new Error('Ce n\'est pas une sauvegarde de cette app, ou elle est coupée\u00a0: vérifie que le fichier ou le code est complet.');
  const raw = data.catches || data.shinies || data.shinyState;
  const read = normalizeData({ ...data, catches: raw });
  const skipped = unread(raw, read.catches) + unread(data.hunts, read.hunts) + unread(data.lists, read.lists);
  // Sauvegarde d'une app encore vide : acceptée. Fichier sans rien de lisible : refusé.
  if (isEmptyData(read) && (!raw || skipped)) throw new Error('Elle ne contient ni shiny, ni chasse, ni liste lisibles.');
  // Anciens formats : captures sans identifiant, reconnues autrement à la fusion.
  const ids = new Set(Object.values(raw || {}).map(c => asText(c?.id)));
  const noId = read.catches.filter(c => !ids.has(c.id)).map(c => c.id);
  return { ...read, settings: data.settings, partial: !!data.partial, noId, skipped };
}

/** Fiches écartées à la lecture, hors Pokémon notés « non capturés » par les anciens formats. */
const unread = (raw, kept) => (raw && typeof raw === 'object' ? Object.values(raw).filter(x => x?.caught !== false).length - kept.length : 0);

const seconds = ms => Math.round((ms || 0) / 1000);
/** Date de modification inconnue : la version déjà présente sur l'appareil est toujours préférée. */
const UNKNOWN_CHANGE = 1;

/**
 * Format compact : suffisamment petit pour tenir dans un QR code (sans les notes ni les détails des captures).
 * @param {AppData} data
 * @returns {string}
 */
export function encodeCompact({ catches, hunts, wishlist, lists }) {
  const compact = {
    c: 3,
    s: catches.map(r => {
      const row = [r.key, r.date ? Number(r.date.replace(/-/g, '')) : 0, r.method, r.ball, r.game || '', r.count || 0, r.odds || 0, seconds(r.elapsedMs), r.id];
      if (r.nickname) row.push(r.nickname);
      return row;
    }),
    h: hunts.filter(h => h.status === 'active').map(h => {
      /** @type {any[]} */
      const row = [h.targetId, h.game, h.method, h.opts, h.charm ? 1 : 0, h.customOdds || 0, h.count, seconds(huntElapsed(h)), h.step, h.id, seconds(h.updatedAt)];
      if (h.phases.length || h.offTimer) row.push(h.phases.map(p => [p.count, seconds(p.at), p.key || '']));
      if (h.offTimer) row.push(h.offTimer);
      return row;
    }),
    w: Object.keys(wishlist).filter(k => wishlist[k]),
    l: lists.map(l => [l.id, l.name, l.emoji, Object.keys(l.keys).filter(k => l.keys[k]), seconds(l.updatedAt)])
  };
  return LZString.compressToEncodedURIComponent(JSON.stringify(compact));
}

/**
 * @param {string} str
 * @returns {any}
 */
export function decodeCompact(str) {
  const json = LZString.decompressFromEncodedURIComponent(str);
  if (!json) throw new Error('Code illisible');
  return JSON.parse(json);
}

function expandCompact(c) {
  const catches = (c.s || []).map(([key, date, method, ball, game, count, odds, secs, id, nickname]) => {
    const d = String(date || '');
    const iso = d.length === 8 ? `${d.slice(0, 4)}-${d.slice(4, 6)}-${d.slice(6)}` : '';
    return { id, key, date: iso, method, ball, game, count, odds, elapsedMs: secs * 1000, nickname: nickname || '', updatedAt: UNKNOWN_CHANGE };
  });
  const hunts = (c.h || []).map(([targetId, game, method, opts, charm, customOdds, count, secs, step, id, changed, phases, offTimer]) => normalizeHunt({
    id: id || uid(), targetId, game, method, opts: opts || {}, charm: !!charm, customOdds: customOdds || null, count,
    elapsedMs: secs * 1000, step, offTimer, updatedAt: changed * 1000 || UNKNOWN_CHANGE,
    phases: (phases || []).map(([n, at, key]) => ({ count: n, at: at * 1000, key, note: '' }))
  }));
  const wishlist = Object.fromEntries((c.w || []).map(k => [k, true]));
  const lists = (c.l || []).map(([id, name, emoji, keys, changed]) => ({ id, name, emoji, keys: Object.fromEntries(keys.map(k => [k, true])), updatedAt: changed * 1000 || UNKNOWN_CHANGE }));
  return { catches, hunts, wishlist, lists };
}

/**
 * Lien d'import à ouvrir sur un autre appareil (`base` : adresse de l'app).
 * @param {AppData} data
 * @param {string} base
 * @returns {string}
 */
export const importLink = (data, base) => `${base}#import=${encodeCompact(data)}`;

export const backupFilename = () => `shiny-hunter-${todayIso()}.json`;

/** Au-delà de ce nombre de jours, le rappel de sauvegarde change de couleur. */
export const BACKUP_DAYS = 30;
/**
 * Jours (du calendrier) depuis la dernière sauvegarde sortie de l'app : fichier, partage ou copie ; null si aucune.
 * @param {unknown} at Date de cette sauvegarde.
 * @param {number} [now]
 * @returns {number | null}
 */
export const daysSinceBackup = (at, now = Date.now()) => (typeof at === 'number' && at > 0 ? Math.max(0, -daysUntil(at, now)) : null);
/**
 * @param {number | null} days
 * @returns {string}
 */
export const backupAge = days => (days == null ? 'aucune connue' : days === 0 ? 'aujourd\'hui' : days === 1 ? 'hier' : `il y a ${days} jours`);
