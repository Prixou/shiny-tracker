// Mémoire de la synchro, sur l'appareil : compte lié, dernière version échangée, et version commune qui permet de
// savoir à la synchro suivante ce que chaque appareil a ajouté, changé ou supprimé.
/** @import { SyncBase } from '../domain/sync.js' */
import { normalizeCatches } from '../domain/catch.js';
import { normalizeHunts } from '../domain/hunt.js';
import { normalizeKeys } from '../domain/keys.js';
import { normalizeLists } from '../domain/lists.js';
import { isObject } from '../lib/json.js';

const META_KEY = 'shp:cloud-meta';
/** Captures de la version commune : à part, car elles pèsent bien plus que le reste et changent bien moins souvent. */
export const CLOUD_CATCHES_KEY = 'shp:cloud-catches';

/**
 * @typedef {object} CloudMemory
 * @property {string | null} [userId] Compte lié à cet appareil.
 * @property {boolean} [hasLeft] Déconnexion voulue : le lien reste connu, pour reprendre sans question.
 * @property {number} [remoteStamp] Dernière version du cloud connue ici.
 * @property {number} [pushedStamp] `stamp` du store jusqu'auquel les modifications sont envoyées.
 * @property {number | null} [lastSync]
 * @property {SyncBase | null} [base] Dernière version commune.
 * @property {Array<{ stamp: number, base: Omit<SyncBase, 'catches'> }>} [sent] Envois sans réponse : le cloud les a
 *   peut-être reçus. Si c'est le cas, ce sont eux la version commune ; sans cela, leurs rencontres compteraient deux fois.
 */

const parse = text => {
  try { return text == null ? null : JSON.parse(text); } catch { return null; }
};
/** Éléments relus au format actuel, ou seulement leurs dates. */
const readItems = (v, normalize) => (Array.isArray(v) ? normalize(v) : isObject(v) ? v : {});
/**
 * @param {Record<string, any>} base
 * @returns {SyncBase}
 */
const readBase = ({ catches, hunts, lists, wishlist }) => ({
  catches: readItems(catches, normalizeCatches), hunts: readItems(hunts, normalizeHunts), lists: readItems(lists, normalizeLists), wishlist: normalizeKeys(wishlist)
});
const datesOf = items => Object.fromEntries(items.map(x => [x.id, x.updatedAt || 0]));

/**
 * Stockage plein : les données passent avant cette mémoire. Des captures de la version commune, ne garde que les dates.
 * @param {Pick<Storage, 'getItem' | 'setItem'>} [storage]
 * @returns {boolean} Vrai si de la place a été faite.
 */
export function shrinkCloudMemory(storage = globalThis.localStorage) {
  try {
    const catches = parse(storage.getItem(CLOUD_CATCHES_KEY));
    if (!Array.isArray(catches) || !catches.length) return false;
    storage.setItem(CLOUD_CATCHES_KEY, JSON.stringify(datesOf(catches)));
    return true;
  } catch { return false; }
}

/**
 * @param {Pick<Storage, 'getItem' | 'setItem' | 'removeItem'>} [storage]
 */
export function createCloudMemory(storage = globalThis.localStorage) {
  /** @type {CloudMemory} */
  let current = {};
  // Textes lus ou écrits en dernier : un autre onglet a pu les remplacer.
  let metaText = null;
  let catchesText = null;
  /** Captures déjà écrites (même référence : rien à réécrire). */
  let saved = null;

  const read = key => {
    try { return storage.getItem(key); } catch { return null; }
  };
  const write = (key, text) => {
    try {
      if (text == null) storage.removeItem(key); else storage.setItem(key, text);
      return true;
    } catch { return false; }
  };

  /** @returns {CloudMemory} */
  function load() {
    const [meta, catches] = [read(META_KEY), read(CLOUD_CATCHES_KEY)];
    if (meta === metaText && catches === catchesText) return current;
    [metaText, catchesText] = [meta, catches];
    const m = parse(meta);
    current = isObject(m) ? {
      ...m,
      base: isObject(m.base) ? readBase({ ...m.base, catches: parse(catches) || m.base.catches }) : null,
      sent: (Array.isArray(m.sent) ? m.sent : []).filter(x => isObject(x?.base)).map(x => ({ stamp: Number(x.stamp), base: readBase(x.base) }))
    } : {};
    saved = catches == null ? null : current.base?.catches;
    return current;
  }

  /**
   * @param {CloudMemory} next
   * @param {{ persist?: boolean }} [options] `persist` à faux : retenu pour cette fois, sans l'écrire.
   */
  function save(next, { persist = true } = {}) {
    current = next;
    if (!persist) return;
    const catches = next.base?.catches;
    if (catches !== saved || !saved) {
      const isWritten = Array.isArray(catches) && write(CLOUD_CATCHES_KEY, JSON.stringify(catches));
      if (!isWritten) write(CLOUD_CATCHES_KEY, null);
      saved = isWritten ? catches : null;
    }
    // Plus de place pour les captures : leurs dates suffisent à reconnaître les suppressions.
    const kept = saved ? undefined : Array.isArray(catches) ? datesOf(catches) : catches;
    const sent = next.sent?.map(({ stamp, base: { hunts, lists, wishlist } }) => ({ stamp, base: { hunts, lists, wishlist } }));
    if (!write(META_KEY, JSON.stringify({ ...next, base: next.base && { ...next.base, catches: kept }, sent }))) {
      write(META_KEY, JSON.stringify({ ...next, base: null, sent: [] }));
    }
    metaText = read(META_KEY);
    catchesText = read(CLOUD_CATCHES_KEY);
  }
  return { load, save };
}
