// Sauvegardes : export JSON, import (toutes versions), fusion et format compact des QR codes et liens.
/** @import { AppData, Hunt } from './types.js' */
/** @typedef {AppData & { settings?: object, partial?: boolean }} Incoming Données importées ; `partial` : format compact, sans notes ni détails. */
import LZString from 'lz-string';
import { normalizeCatches } from './catch.js';
import { normalizeHunt, normalizeHunts } from './hunt.js';
import { normalizeLists } from './lists.js';
import { todayIso } from '../lib/format.js';
import { uid } from '../lib/id.js';

export const APP_ID = 'shiny-hunter-pro';

/**
 * @param {AppData & { settings?: object }} data
 */
export const buildExport = ({ catches, hunts, wishlist, lists, settings }) => ({
  app: APP_ID,
  version: 3,
  exportedAt: new Date().toISOString(),
  catches,
  hunts: hunts.map(h => ({ ...h, startedAt: null })),
  wishlist,
  lists,
  settings
});

// Accepte le format v3, v2 ({ shinies }), v1 ({ shinyState, hunts }) et le format compact des QR codes / liens.
/**
 * @param {string | object} input JSON, lien d'import, code compact ou objet déjà lu.
 * @returns {Incoming}
 */
export function parseImport(input) {
  /** @type {any} Données extérieures, de forme inconnue jusqu'aux vérifications ci-dessous. */
  let data = input;
  if (typeof input === 'string') {
    const text = input.trim();
    const hash = text.match(/#import=([^\s&]+)/);
    if (hash) data = decodeCompact(hash[1]);
    else if (text.startsWith('{')) data = JSON.parse(text);
    else data = decodeCompact(text);
  }
  if (!data || typeof data !== 'object') throw new Error('Format inconnu');
  const partial = data.c === 3;
  if (partial) data = expandCompact(data);
  const hasCatches = data.catches || data.shinies || data.shinyState;
  const catches = normalizeCatches(data.catches || data.shinies || data.shinyState);
  const hunts = normalizeHunts(data.hunts);
  const wishlist = data.wishlist && typeof data.wishlist === 'object' ? data.wishlist : {};
  const lists = normalizeLists(data.lists);
  if (!hasCatches && !hunts.length && !Object.keys(wishlist).length && !lists.length) throw new Error('Aucune donnée trouvée');
  return { catches, hunts, wishlist, lists, settings: data.settings, partial };
}

/**
 * Version commune à deux appareils après une synchro : date de modification de chaque élément. À la fusion
 * suivante, elle distingue un élément supprimé d'un côté d'un élément ajouté de l'autre.
 * @typedef {{ catches: Record<string, number>, hunts: Record<string, number>, lists: Record<string, number>, wishlist: Record<string, boolean> }} SyncBase
 */

/**
 * @param {AppData} data
 * @returns {SyncBase}
 */
export function syncBase({ catches, hunts, lists, wishlist }) {
  const dates = items => Object.fromEntries(items.map(x => [x.id, x.updatedAt || 0]));
  return { catches: dates(catches), hunts: dates(hunts), lists: dates(lists), wishlist };
}

// Fusion : pour chaque élément (même identifiant), la version modifiée le plus récemment gagne. Un élément que
// l'autre côté n'a plus a été supprimé s'il est inchangé depuis la version commune (`base`) ; sinon il est gardé.
const mergeById = (mine, theirs, { take = (m, t) => t, base = null } = {}) => {
  const deleted = x => !!base && x.id in base && (x.updatedAt || 0) <= base[x.id];
  const there = new Set(theirs.map(x => x.id));
  const map = new Map(mine.filter(x => there.has(x.id) || !deleted(x)).map(x => [x.id, x]));
  for (const t of theirs) {
    const m = map.get(t.id);
    if (m ? (t.updatedAt || 0) > (m.updatedAt || 0) : !deleted(t)) map.set(t.id, m ? take(m, t) : t);
  }
  return [...map.values()];
};
/** Ensembles { clé: true } : une clé présente d'un seul côté y a été ajoutée, ou retirée de l'autre si `base` l'avait. */
const mergeKeys = (mine, theirs, base) => Object.fromEntries(Object.entries({ ...theirs, ...mine })
  .filter(([k]) => (mine[k] && theirs[k]) || !base?.[k]));

/** Un chrono en cours sur cet appareil continue. */
const keepTimer = (m, t) => (m.startedAt && !t.startedAt ? { ...t, startedAt: m.startedAt } : t);
/**
 * Le format compact ne transporte pas les notes : celles de cet appareil restent.
 * @param {Hunt} m
 * @param {Hunt} t
 * @returns {Hunt}
 */
const keepNotes = (m, t) => keepTimer(m, {
  ...t, notes: m.notes, createdAt: m.createdAt,
  phases: t.phases.map(p => m.phases.find(x => seconds(x.at) === seconds(p.at)) || p)
});

/**
 * @param {AppData} current
 * @param {Incoming} incoming
 * @param {SyncBase | null} [base] Dernière version commune (synchro) ; sans elle, rien n'est supprimé.
 * @returns {AppData}
 */
export function mergeData(current, incoming, base = null) {
  // Les anciens formats n'ont pas d'identifiant de capture : on évite les doublons (même Pokémon, même date).
  const sig = c => `${c.key}|${c.date}|${c.ball}|${c.count}`;
  const existing = new Set(current.catches.map(sig));
  const ids = new Set(current.catches.map(c => c.id));
  const incomingCatches = incoming.catches.filter(c => ids.has(c.id) || !existing.has(sig(c)));
  return {
    catches: mergeById(current.catches, incomingCatches, { base: base?.catches }),
    hunts: mergeById(current.hunts, incoming.hunts, { take: incoming.partial ? keepNotes : keepTimer, base: base?.hunts }),
    wishlist: mergeKeys(current.wishlist, incoming.wishlist, base?.wishlist),
    lists: mergeById(current.lists, incoming.lists, { base: base?.lists })
  };
}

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
      const row = [h.targetId, h.game, h.method, h.opts, h.charm ? 1 : 0, h.customOdds || 0, h.count, seconds(h.elapsedMs), h.step, h.id, seconds(h.updatedAt)];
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
