// Lecture et écriture du stockage local (localStorage), migration des anciennes clés comprise.
/** @import { AppData } from '../domain/types.js' */
/** @import { Settings } from '../domain/settings.js' */
import { APP_ID } from '../domain/backup.js';
import { normalizeCatches } from '../domain/catch.js';
import { normalizeHunts } from '../domain/hunt.js';
import { normalizeKeys } from '../domain/keys.js';
import { normalizeLists } from '../domain/lists.js';
import { knownSettings } from '../domain/importSettings.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { mergeItems } from '../domain/sync.js';
import { isObject } from '../lib/json.js';
import { applyChange } from '../lib/merge.js';
import { createCloudMemory, shrinkCloudMemory } from '../services/cloudMemory.js';
import { forgetAside, setAside } from './unreadable.js';

export const KEYS = {
  catches: 'shp:catches',
  hunts: 'shp:hunts',
  wishlist: 'shp:wishlist',
  lists: 'shp:lists',
  settings: 'shp:settings',
  ui: 'shp:ui',
  stamp: 'shp:stamp'
};
// Anciennes clés : v2 (un seul shiny par espèce) et v1 (fichier app.jsx d'origine).
const LEGACY = { shinies: 'shp:shinies', v1Shinies: 'shiny_tracker_data_v2', v1Hunts: 'shiny_hunts_v1' };
// Conversation de l'assistant (sa clé API, elle, n'est jamais effacée ni exportée).
const AI_CHAT_KEY = 'shp:ai-chat';

/** Remise au format actuel de chaque tranche lue. */
const PARSE = {
  catches: normalizeCatches,
  hunts: normalizeHunts,
  wishlist: normalizeKeys,
  lists: normalizeLists,
  // Réglage illisible : valeur par défaut. Réglage inconnu : gardé, un onglet plus à jour s'en sert.
  settings: v => ({ ...(isObject(v) ? v : {}), ...DEFAULT_SETTINGS, ...knownSettings(v) }),
  ui: v => (isObject(v) ? v : {}),
  stamp: v => Number(v) || 0
};

const readRaw = key => {
  try { return localStorage.getItem(key); } catch { return null; }
};
const parseRaw = raw => {
  try { return raw == null ? undefined : JSON.parse(raw); } catch { return undefined; }
};
const read = key => parseRaw(readRaw(key));

/** Écrit un texte ; faux si le stockage est plein ou bloqué. */
const writeRaw = (key, raw) => {
  try {
    localStorage.setItem(key, raw);
    return true;
  } catch (e) {
    console.error('Sauvegarde impossible', e);
    return false;
  }
};

/** Stockage plein : la conversation de l'assistant laisse sa place aux données. Faux s'il n'y en a pas. */
const dropChat = () => {
  if (readRaw(AI_CHAT_KEY) == null) return false;
  localStorage.removeItem(AI_CHAT_KEY);
  return true;
};

/** Données de l'utilisateur, par opposition aux réglages et à l'interface. */
const DATA = ['catches', 'hunts', 'wishlist', 'lists'];
/** Données et réglages illisibles : mis de côté, et la place est rendue vide (sinon les clés d'une très ancienne version la prendraient). */
function setAsideUnreadable() {
  const lost = [...DATA, 'settings'].filter(key => readRaw(KEYS[key]) != null && read(KEYS[key]) === undefined);
  if (lost.some(key => DATA.includes(key))) {
    // D'abord, car l'app peut être fermée à tout moment : la prochaine synchro rend ces données, au lieu de les supprimer du cloud.
    const memory = createCloudMemory();
    memory.save(memory.load(), { isAhead: true });
  }
  for (const key of lost) {
    setAside(KEYS[key]);
    writeRaw(KEYS[key], JSON.stringify(PARSE[key](undefined)));
  }
}

/**
 * État initial lu depuis l'appareil, au format actuel.
 * @returns {AppData & { settings: Settings, ui: Record<string, any>, stamp: number }}
 */
export function loadState() {
  setAsideUnreadable();
  let catches = read(KEYS.catches);
  const migrated = catches === undefined;
  if (migrated) {
    const v2 = read(LEGACY.shinies);
    catches = normalizeCatches(v2 !== undefined ? v2 : read(LEGACY.v1Shinies));
  } else {
    catches = normalizeCatches(catches);
  }
  let hunts = read(KEYS.hunts);
  hunts = normalizeHunts(hunts === undefined ? read(LEGACY.v1Hunts) : hunts);
  // Les anciennes clés sont conservées comme copie de secours ; le nouveau format est écrit tout de suite.
  if (migrated && catches.length) {
    writeRaw(KEYS.catches, JSON.stringify(catches));
    writeRaw(KEYS.hunts, JSON.stringify(hunts));
  }
  return {
    catches,
    hunts,
    wishlist: PARSE.wishlist(read(KEYS.wishlist)),
    lists: PARSE.lists(read(KEYS.lists)),
    settings: PARSE.settings(read(KEYS.settings)),
    ui: PARSE.ui(read(KEYS.ui)),
    stamp: PARSE.stamp(read(KEYS.stamp))
  };
}

/**
 * Sauvegarde (JSON) lue directement dans le stockage : reste possible quand l'affichage est en panne.
 * @returns {string}
 */
export const storedBackup = () => JSON.stringify({
  app: APP_ID, version: 3, exportedAt: new Date().toISOString(),
  catches: read(KEYS.catches) || [], hunts: read(KEYS.hunts) || [], wishlist: read(KEYS.wishlist) || {}, lists: read(KEYS.lists) || [], settings: read(KEYS.settings) || {}
}, null, 1);

export const clearAll = () => {
  Object.values(KEYS).forEach(k => localStorage.removeItem(k));
  Object.values(LEGACY).forEach(k => localStorage.removeItem(k));
  forgetAside();
  localStorage.removeItem(AI_CHAT_KEY);
};

// Tranches enregistrées, chacune sous sa propre clé.
const SAVED = ['catches', 'hunts', 'wishlist', 'lists', 'settings', 'ui', 'stamp'];

/**
 * Changements faits ici (`base` → `mine`) reportés sur la version enregistrée par un autre onglet : captures, chasses
 * et listes se fusionnent comme entre deux appareils (deux compteurs avancés s'additionnent).
 */
const rebase = (key, theirs, base, mine) => (Array.isArray(mine) ? mergeItems(/** @type {any} */ (key), mine, theirs, base, Date.now())
  : isObject(mine) ? applyChange(theirs, base, mine)
    // Plus tard que ce que l'autre onglet vient peut-être de synchroniser : ce changement-ci n'est pas parti.
    : Math.max(theirs + 1, mine));

/**
 * Enregistre automatiquement les tranches modifiées du store (regroupées par `delay` ms) et reprend celles
 * qu'un autre onglet a enregistrées entre-temps (app installée et onglet Chrome partagent le même stockage) :
 * sans cela, le dernier à écrire effacerait les captures de l'autre.
 * `flush` écrit tout de suite ce qui est en attente ; `refresh` relit le stockage. Si l'écriture échoue
 * (stockage plein ou bloqué), `saveFailed` passe à vrai dans le store et l'écriture est retentée plus tard.
 * @param {import('zustand/vanilla').StoreApi<any>} store
 * @param {{ delay?: number }} [options]
 */
export function attachPersistence(store, { delay = 250 } = {}) {
  const timers = new Map();
  const failed = new Set();
  // Dernière version commune avec le stockage, par tranche : le texte (repère une écriture d'ailleurs) et la valeur.
  const raws = new Map(SAVED.map(key => [key, readRaw(KEYS[key])]));
  const bases = new Map(SAVED.map(key => [key, store.getState()[key]]));
  let adopting = false;

  const adopt = key => {
    const raw = readRaw(KEYS[key]);
    if (raw == null || raw === raws.get(key)) return;
    raws.set(key, raw);
    const read = parseRaw(raw);
    if (read === undefined) return;
    const theirs = PARSE[key](read);
    const mine = store.getState()[key];
    const base = bases.get(key);
    bases.set(key, theirs);
    adopting = true;
    store.setState({ [key]: mine === base ? theirs : rebase(key, theirs, base, mine) });
    adopting = false;
  };

  const write = key => {
    clearTimeout(timers.get(key));
    timers.delete(key);
    adopt(key);
    const value = store.getState()[key];
    const raw = JSON.stringify(value);
    if (writeRaw(KEYS[key], raw) || (shrinkCloudMemory() && writeRaw(KEYS[key], raw)) || (dropChat() && writeRaw(KEYS[key], raw))) {
      raws.set(key, raw);
      bases.set(key, value);
      failed.delete(key);
    } else {
      failed.add(key);
    }
    if (store.getState().saveFailed !== failed.size > 0) store.setState({ saveFailed: failed.size > 0 });
  };

  const unsubscribe = store.subscribe((state, prev) => {
    if (adopting) return;
    for (const key of SAVED) {
      if (state[key] === prev[key]) continue;
      clearTimeout(timers.get(key));
      timers.set(key, setTimeout(() => write(key), delay));
    }
  });

  const flush = () => [...new Set([...timers.keys(), ...failed])].forEach(write);
  const refresh = () => SAVED.forEach(adopt);
  return { flush, refresh, detach: () => { unsubscribe(); flush(); } };
}
