// Mémoire de la synchro, sur l'appareil : compte lié, dernière version échangée, et version commune qui permet de
// savoir à la synchro suivante ce que chaque appareil a ajouté, changé ou supprimé.
/** @import { SyncBase } from '../domain/sync.js' */
/** @import { Catch } from '../domain/types.js' */
import { normalizeCatches } from '../domain/catch.js';
import { normalizeHunts } from '../domain/hunt.js';
import { normalizeKeys } from '../domain/keys.js';
import { normalizeLists } from '../domain/lists.js';
import { isChanged, versionsOf } from '../domain/sync.js';
import { uid } from '../lib/id.js';
import { isObject } from '../lib/json.js';

const META_KEY = 'shp:cloud-meta';
/** Captures de la version commune : à part, car elles pèsent bien plus que le reste et changent bien moins souvent. */
export const CLOUD_CATCHES_KEY = 'shp:cloud-catches';

/**
 * @typedef {object} CloudMemory
 * @property {string} [device] Nom de cet appareil dans le document (au hasard).
 * @property {string | null} [userId] Compte lié à cet appareil.
 * @property {boolean} [hasLeft] Déconnexion voulue : le lien reste connu, pour reprendre sans question.
 * @property {number} [remoteStamp] Dernière version du cloud connue ici ; 0 : des données manquent sur l'appareil (`isAhead`).
 * @property {number} [pushedStamp] `stamp` du store jusqu'auquel les modifications sont envoyées.
 * @property {number | null} [lastSync]
 * @property {number} [failingSince] Premier échange raté depuis la dernière synchro réussie : une panne se voit même
 *   si l'app n'est jamais ouverte longtemps.
 * @property {SyncBase | null} [base] Dernière version commune ; null faute de place, absente si c'est la version
 *   précédente de l'app qui a laissé cette mémoire.
 * @property {SentVersion[]} [sent] Envois sans réponse, que le cloud a peut-être reçus.
 * @property {boolean} [isCited] Le document du cloud cite cet appareil (`seen`), depuis son premier envoi.
 */
/**
 * Envoi : signature, et données de cet appareil à ce moment-là. S'il est arrivé, ce sont elles la version commune ;
 * sans cela, leurs rencontres compteraient deux fois. `isChoice` : réponse de l'utilisateur à « À décider ».
 * @typedef {{ rev: string, base: SyncBase, isChoice?: boolean }} SentVersion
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

/** Premier envoi d'une grande collection : au-delà de ce nombre, seules les dates sont retenues (la place est comptée). */
const MAX_CHANGED = 200;
/** Captures d'un envoi, réduites à ce qui diffère de la version commune : elles pèsent lourd, et changent peu. */
function changesOf(items, common) {
  const [here, was] = [versionsOf(items), versionsOf(common)];
  const isSame = x => was.has(x.id) && (x === was.get(x.id) || !isChanged(x, was.get(x.id)));
  const changed = [...here.values()].filter(x => isObject(x) && !isSame(x));
  return {
    changed: changed.length > MAX_CHANGED ? datesOf(changed) : changed,
    removed: [...was.keys()].filter(id => !here.has(id))
  };
}
/**
 * Les mêmes captures, retrouvées à partir de la version commune.
 * @param {SyncBase['catches'] | undefined} common
 * @param {{ changed?: any, removed?: string[] }} [changes]
 * @returns {Record<string, Catch | number>}
 */
function withChanges(common, { changed, removed = [] } = {}) {
  const versions = versionsOf(common);
  for (const id of removed) versions.delete(id);
  /** @type {SyncBase['catches']} */
  const changes = readItems(changed, normalizeCatches);
  for (const [id, x] of versionsOf(changes)) versions.set(id, x);
  return Object.fromEntries(versions);
}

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
  let device = uid();
  /** @type {CloudMemory} */
  let current = { device };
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
    if (typeof m?.device === 'string') device = m.device;
    const base = isObject(m?.base) ? readBase({ ...m.base, catches: parse(catches) || m.base.catches }) : m?.base;
    current = isObject(m) ? {
      ...m,
      device,
      base,
      sent: (Array.isArray(m.sent) ? m.sent : []).filter(x => x?.rev && isObject(x.base))
        .map(x => ({ ...x, base: { ...readBase(x.base), catches: withChanges(base?.catches, x.base.catches) } }))
    } : { device };
    saved = catches == null ? null : current.base?.catches;
    return current;
  }

  /**
   * @param {CloudMemory} next
   * @param {{ isAhead?: boolean }} [options] `isAhead` : les données qui vont avec manquent sur l'appareil (stockage plein,
   *   ou devenues illisibles). Relue sans elles, la version commune ferait passer pour supprimé ce qui manque : elle ne
   *   sert que jusqu'à la fermeture, et l'app rouverte fusionne avec le cloud sans rien supprimer.
   */
  function save(next, { isAhead = false } = {}) {
    current = { ...next, device };
    next = isAhead ? { ...current, remoteStamp: 0, base: null, sent: [] } : current;
    const catches = next.base?.catches;
    if (catches !== saved || !saved) {
      const isWritten = Array.isArray(catches) && write(CLOUD_CATCHES_KEY, JSON.stringify(catches));
      if (!isWritten) write(CLOUD_CATCHES_KEY, null);
      saved = isWritten ? catches : null;
    }
    // Plus de place pour les captures : leurs dates suffisent à reconnaître les suppressions.
    const kept = saved ? undefined : Array.isArray(catches) ? datesOf(catches) : catches;
    const sent = next.sent?.map(x => ({ ...x, base: { ...x.base, catches: changesOf(x.base.catches, catches) } }));
    if (!write(META_KEY, JSON.stringify({ ...next, base: next.base && { ...next.base, catches: kept }, sent }))) {
      write(META_KEY, JSON.stringify({ ...next, base: null, sent: [] }));
    }
    metaText = read(META_KEY);
    catchesText = read(CLOUD_CATCHES_KEY);
  }
  return { load, save };
}
