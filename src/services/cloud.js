// Synchronisation cloud (Supabase) : une ligne par utilisateur dans `shiny_data` contient tout le document.
// Compte et connexion : voir cloudAccount.js.
/** @import { AppData } from '../domain/types.js' */
/** @import { CloudMemory, SentVersion } from './cloudMemory.js' */
import { dataOf, isEmptyData, normalizeData } from '../domain/appData.js';
import { pauseHunt } from '../domain/hunt.js';
import { commonAfterUpdate, repaired } from '../domain/oldVersion.js';
import { isWiped, mergeData } from '../domain/sync.js';
import { uid } from '../lib/id.js';
import { isObject, sameJson } from '../lib/json.js';

export const TABLE = 'shiny_data';

/** Appareils cités dans le document : les plus récents suffisent. */
const MAX_DEVICES = 20;
/** @typedef {[device: string, rev: string]} Seen Dernier envoi d'un appareil que le document contient. */
/** @type {(doc: any) => Seen[]} */
const seenIn = doc => (Array.isArray(doc?.seen) ? doc.seen.filter(Array.isArray) : []);

/**
 * Document envoyé (les réglages restent propres à chaque appareil). Un chrono en marche y est arrêté à `now`, son temps
 * compté. Ce que cette version de l'app ne connaît pas dans le document remplacé y est laissé tel quel.
 *
 * `seen` cite le dernier envoi repris de chaque appareil : resté sans réponse, un appareil y voit si le sien est arrivé,
 * même après beaucoup d'autres. L'heure (`client_stamp`) n'y suffirait pas : deux appareils dont l'horloge retarde
 * peuvent numéroter pareil deux versions différentes.
 * @param {AppData} data
 * @param {{ now?: number, previous?: any, from?: Seen }} [options] `previous` : document remplacé ; `from` : cet envoi.
 */
export function toDoc({ catches, hunts, wishlist, lists }, { now = Date.now(), previous = null, from } = {}) {
  const { v, ...others } = isObject(previous) ? previous : {};
  return {
    ...others, v: Math.max(3, Number(v) || 0), catches, hunts: hunts.map(h => pauseHunt(h, now)), wishlist, lists,
    seen: from ? [...seenIn(previous).filter(([device]) => device !== from[0]), from].slice(-MAX_DEVICES) : seenIn(previous)
  };
}

export async function pullRemote(client, userId) {
  const { data, error } = await client.from(TABLE).select('doc, client_stamp, updated_at').eq('user_id', userId).maybeSingle();
  if (error) throw error;
  return data;
}

/** Code PostgreSQL : la ligne existe déjà. */
const DUPLICATE = '23505';
/**
 * Envoie le document. `known` : version distante sur laquelle il s'appuie (null : première écriture) ; si un autre
 * appareil l'a remplacée entre-temps, rien n'est écrit et la fonction renvoie faux.
 * @param {any} client
 * @param {string} userId
 * @param {object} doc
 * @param {number} stamp Nouvelle version.
 * @param {number | null} known
 * @returns {Promise<boolean>}
 */
export async function pushRemote(client, userId, doc, stamp, known) {
  const row = { user_id: userId, doc, client_stamp: stamp, updated_at: new Date(stamp).toISOString() };
  const table = client.from(TABLE);
  const { data, error } = await (known == null
    ? table.insert(row).select('client_stamp')
    : table.update(row).eq('user_id', userId).eq('client_stamp', known).select('client_stamp'));
  if (error && !(known == null && error.code === DUPLICATE)) throw error;
  return !!data?.length;
}

/**
 * Ce que l'appareil a au moment de fusionner.
 * @typedef {object} Device
 * @property {AppData} local
 * @property {boolean} dirty Modifications pas encore envoyées.
 * @property {CloudMemory} memory
 */
/**
 * @typedef {object} CycleInput
 * @property {any} client
 * @property {string} userId
 * @property {() => Device} read Appelé après la réponse du cloud : pendant l'attente, on a pu compter, ou synchroniser
 *   dans un autre onglet.
 * @property {(sent: SentVersion, arrived?: SentVersion) => void} [remember] Appelé juste avant chaque envoi.
 *   `arrived` : l'envoi précédent dont le cloud descend.
 * @property {'local' | 'cloud' | 'merge' | null} [force] Décision de l'utilisateur.
 * @property {() => number} [now]
 */
/**
 * @typedef {object} CycleResult
 * @property {'conflict' | 'apply' | 'push' | 'merge' | 'none'} action À décider, reçu, envoyé, fusionné (envoyé et à
 *   reprendre ici), rien à faire.
 * @property {'first' | 'empty'} [reason] À décider : premier lien avec des données des deux côtés, ou appareil vidé.
 * @property {AppData | null} [remote] Données du cloud au début du cycle.
 * @property {AppData} [doc] Données à reprendre ici.
 * @property {number} [stamp] Version du cloud.
 * @property {AppData} [base] Nouvelle version commune.
 */

/** Essais successifs quand un autre appareil écrit en même temps. */
const MAX_TRIES = 4;

/**
 * Un cycle de synchronisation.
 * @param {CycleInput} input
 * @returns {Promise<CycleResult>}
 */
export async function syncCycle(input) {
  for (let i = 0; i < MAX_TRIES; i++) {
    const result = await attempt(input);
    if (result) return result;
  }
  throw new Error('Synchronisation occupée par un autre appareil, réessaie dans un instant');
}

/**
 * Lecture, décision et écriture ; null si un autre appareil a écrit entre les deux (on repart alors de sa version).
 * @param {CycleInput} input
 * @returns {Promise<CycleResult | null>}
 */
async function attempt({ client, userId, read, remember = () => {}, force = null, now = Date.now }) {
  const row = await pullRemote(client, userId);
  const remote = row && normalizeData(row.doc);
  const known = row ? Number(row.client_stamp) : null;
  const { local, dirty, memory } = read();
  const t = now();
  // Envoi précédent resté sans réponse, mais bien arrivé : le cloud en descend.
  const arrived = seenIn(row?.doc).find(([device]) => device === memory.device)?.[1];
  const sent = memory.sent?.find(x => x.rev === arrived);

  /** @type {(data: AppData, action: 'push' | 'merge') => Promise<CycleResult | null>} */
  const push = async (data, action) => {
    const rev = uid();
    const doc = toDoc(data, { now: t, previous: row?.doc, from: [memory.device, rev] });
    // Toujours plus grand que la version remplacée, même si l'horloge de cet appareil retarde.
    const stamp = Math.max(t, (known || 0) + 1);
    const base = dataOf(doc);
    // Sans réponse, cet appareil n'aura rien repris du cloud : il repartira de ce qu'il a maintenant, pas de la fusion.
    remember({ rev, isChoice: !!force, base: data === local ? base : dataOf(toDoc(local, { now: t })) }, sent);
    return await pushRemote(client, userId, doc, stamp, known) ? { action, stamp, base, remote, ...(action === 'merge' ? { doc: data } : {}) } : null;
  };
  /** @type {(doc: AppData) => CycleResult} */
  const apply = doc => ({ action: 'apply', doc, stamp: known, base: remote });

  if (!row || force === 'local') return push(local, 'push');
  if (force === 'cloud') return apply(remote);
  const isLinked = memory.userId === userId || !!sent;
  if (!isLinked && !force) {
    if (isEmptyData(local)) return apply(remote);
    if (isEmptyData(remote)) return push(local, 'push');
    if (sameJson(local, remote)) return { action: 'none', stamp: known, base: remote };
    return { action: 'conflict', reason: 'first', remote };
  }
  // Données perdues par l'appareil (`isAhead`) : ce vide n'est pas un choix, et la fusion va les rendre.
  if (dirty && !force && memory.remoteStamp !== 0 && isWiped(local, remote)) return { action: 'conflict', reason: 'empty', remote };
  // La mise à jour vient d'arriver sur cet appareil : l'ancienne version ne gardait pas de version commune.
  const isUpdated = isLinked && !sent && memory.base === undefined;
  // Différente, et pas seulement plus récente : les horloges des appareils ne sont pas à la même heure.
  const isChanged = known !== Number(memory.remoteStamp || 0) || isUpdated;
  if (!isChanged && !force) return dirty ? push(local, 'push') : { action: 'none', stamp: known };
  // Fusion demandée : rien n'est supprimé. Demandée une deuxième fois alors que la première est bien arrivée, c'est une
  // fusion ordinaire. Rien à envoyer : les données d'ici sont la dernière version commune.
  const isFirst = !isLinked || (force && !sent?.isChoice);
  const mine = isUpdated ? repaired(local, remote) : local;
  const base = isFirst ? null : isUpdated ? commonAfterUpdate(mine, remote, dirty) : (sent || memory).base || (dirty ? null : local);
  // L'ancienne version de l'app ne cite personne : elle a écrit ce document, ou un appareil tout juste mis à jour est
  // reparti du sien, et celui-ci n'y est plus cité.
  const isOld = !arrived && (memory.isCited || !Array.isArray(row.doc?.seen));
  const theirs = isOld ? repaired(remote, base) : remote;
  const merged = mergeData(mine, theirs, base, t);
  // Un chrono en marche ne compte pas comme une modification. Arrêté par la fusion (chasse finie ailleurs), son temps part.
  const isStopped = merged.hunts.some(h => !h.startedAt && local.hunts.some(x => x.id === h.id && x.startedAt));
  return dirty || force || isStopped || theirs !== remote ? push(merged, 'merge') : apply(merged);
}
