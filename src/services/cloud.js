/** @import { AppData } from '../domain/types.js' */
/** @import { SyncBase } from '../domain/backup.js' */
import { mergeData, syncBase } from '../domain/backup.js';
import { normalizeCatches } from '../domain/catch.js';
import { normalizeHunts } from '../domain/hunt.js';
import { normalizeLists } from '../domain/lists.js';

// Synchronisation cloud (Supabase). Une ligne par utilisateur dans `shiny_data` contient tout le document.
export const TABLE = 'shiny_data';
const CONFIG_KEY = 'shp:cloud-config';
const META_KEY = 'shp:cloud-meta';

export function getCloudConfig() {
  const env = { url: import.meta.env?.VITE_SUPABASE_URL, key: import.meta.env?.VITE_SUPABASE_ANON_KEY };
  if (env.url && env.key) return { ...env, source: 'build' };
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
    if (saved?.url && saved?.key) return { ...saved, source: 'local' };
  } catch { /* ignoré */ }
  return null;
}
export const saveCloudConfig = cfg => (cfg ? localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)) : localStorage.removeItem(CONFIG_KEY));

export const loadMeta = () => {
  try { return JSON.parse(localStorage.getItem(META_KEY) || '{}') || {}; } catch { return {}; }
};
export const saveMeta = meta => localStorage.setItem(META_KEY, JSON.stringify(meta));

let clientPromise = null;
export function getClient(cfg) {
  if (!cfg) return null;
  clientPromise ||= import('@supabase/supabase-js').then(({ createClient }) => createClient(cfg.url, cfg.key, {
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: true }
  }));
  return clientPromise;
}
export const resetClient = () => { clientPromise = null; };

// Document synchronisé (les réglages restent propres à chaque appareil).
export const toDoc = ({ catches, hunts, wishlist, lists }) => ({
  v: 3, catches, hunts: hunts.map(h => ({ ...h, startedAt: null })), wishlist, lists
});
export const fromDoc = doc => ({
  catches: normalizeCatches(doc?.catches || []),
  hunts: normalizeHunts(doc?.hunts || []),
  wishlist: doc?.wishlist && typeof doc.wishlist === 'object' ? doc.wishlist : {},
  lists: normalizeLists(doc?.lists || [])
});
export const isEmptyDoc = d => !d.catches.length && !d.hunts.length && !d.lists.length && !Object.keys(d.wishlist).length;

export async function pullRemote(client, userId) {
  const { data, error } = await client.from(TABLE).select('doc, client_stamp, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

/**
 * Envoie le document. `known` : version distante sur laquelle il s'appuie ; si un autre appareil l'a remplacée
 * entre-temps, rien n'est écrit et la fonction renvoie null (null : première écriture, ou remplacement voulu).
 * @param {any} client
 * @param {string} userId
 * @param {object} doc
 * @param {number | null} [known]
 * @returns {Promise<number | null>}
 */
export async function pushRemote(client, userId, doc, known = null) {
  // Toujours plus grand que la version remplacée, même si l'horloge de cet appareil retarde.
  const stamp = Math.max(Date.now(), Number(known || 0) + 1);
  const row = { user_id: userId, doc, client_stamp: stamp, updated_at: new Date(stamp).toISOString() };
  const table = client.from(TABLE);
  const { data, error } = await (known == null
    ? table.upsert(row)
    : table.update(row).eq('user_id', userId).eq('client_stamp', known).select('client_stamp'));
  if (error) throw error;
  return known != null && !data?.length ? null : stamp;
}

/** Essais successifs quand un autre appareil écrit en même temps. */
const MAX_TRIES = 4;

/**
 * Un cycle de synchronisation.
 * - local : données actuelles ; dirty : modifications locales non envoyées.
 * - meta.remoteStamp : dernière version distante connue ; meta.userId : compte lié à cet appareil ;
 *   meta.base : dernière version commune (pour reconnaître les suppressions).
 * Renvoie { action, doc?, stamp?, base? } :
 *   'conflict' (premier lien avec des données des deux côtés), 'apply' (remplacer localement),
 *   'push' (envoyé), 'merge' (fusionné, envoyé et à appliquer), 'none'.
 * @param {{ client: any, userId: string, local: AppData, dirty: boolean, meta: { userId?: string, remoteStamp?: number, base?: SyncBase | null }, force?: 'local' | 'cloud' | 'merge' | null }} input
 * @param {number} [tries]
 * @returns {Promise<{ action: 'conflict' | 'apply' | 'push' | 'merge' | 'none', doc?: AppData, stamp?: number, base?: SyncBase, remote?: AppData }>}
 */
export async function syncCycle(input, tries = MAX_TRIES) {
  const { client, userId, local, dirty, meta, force = null } = input;
  const row = await pullRemote(client, userId);
  const remote = row ? fromDoc(row.doc) : null;
  const known = row ? Number(row.client_stamp) : null;

  const push = async (doc, action, replace = false) => {
    const stamp = await pushRemote(client, userId, toDoc(doc), replace ? null : known);
    // Un autre appareil vient d'écrire : on repart de sa version plutôt que de l'écraser.
    if (stamp == null) {
      if (tries <= 1) throw new Error('Synchronisation occupée par un autre appareil, réessaie dans un instant');
      return syncCycle(input, tries - 1);
    }
    return { action, stamp, base: syncBase(doc), ...(action === 'merge' ? { doc } : {}) };
  };
  const apply = () => ({ action: /** @type {const} */ ('apply'), doc: remote, stamp: known, base: syncBase(remote) });

  if (force === 'local' || !row) return push(local, 'push', true);
  if (force === 'cloud') return apply();
  if (force === 'merge') return push(mergeData(local, remote), 'merge');
  if (meta.userId !== userId) {
    if (isEmptyDoc(local)) return apply();
    if (isEmptyDoc(remote)) return push(local, 'push');
    return { action: 'conflict', remote, stamp: known };
  }
  // Différent, et pas seulement plus récent : les horloges des appareils ne sont pas à la même heure.
  const remoteChanged = known !== Number(meta.remoteStamp || 0);
  if (remoteChanged) return dirty ? push(mergeData(local, remote, meta.base), 'merge') : apply();
  return dirty ? push(local, 'push') : { action: 'none', stamp: known };
}
