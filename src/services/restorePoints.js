// Points de restauration dans IndexedDB : bien plus de place que le stockage local, et l'app n'attend jamais.
// Navigation privée, stockage bloqué ou plein : il n'y a pas de points, et tout le reste marche à l'identique.
/** @import { PointData, PointInfo, RestorePoint } from '../domain/restorePoints.js' */
import { placePoint, readPointData } from '../domain/restorePoints.js';

const DB_NAME = 'shiny-hunter-points';
/** Résumés, puis contenus : la liste s'affiche sans charger les collections. */
const STORES = ['info', 'data'];
/** Certains navigateurs ne répondent jamais : on n'attend pas plus longtemps. */
const PATIENCE = 4000;

/** @type {Promise<IDBDatabase> | null} */
let opening = null;
const open = () => (opening ||= new Promise((resolve, reject) => {
  const req = indexedDB.open(DB_NAME, 1);
  req.onupgradeneeded = () => STORES.forEach(name => req.result.createObjectStore(name));
  req.onsuccess = () => {
    const db = req.result;
    db.onclose = () => { opening = null; };
    // Une version plus récente de l'app, dans un autre onglet, veut changer de format.
    db.onversionchange = () => { db.close(); opening = null; };
    resolve(db);
  };
  req.onerror = () => reject(req.error);
}).catch(e => { opening = null; throw e; }));

/**
 * Une transaction, menée par `run` ; renvoie ce qu'il a rangé dans `out.value`, ou `fallback` à la moindre erreur.
 * @template T
 * @param {IDBTransactionMode} mode
 * @param {T} fallback
 * @param {(stores: Record<string, IDBObjectStore>, out: { value: T }) => void} run
 * @returns {Promise<T>}
 */
async function transact(mode, fallback, run) {
  const work = async () => {
    const tx = (await open()).transaction(STORES, mode);
    const out = { value: fallback };
    run(Object.fromEntries(STORES.map(name => [name, tx.objectStore(name)])), out);
    await new Promise((resolve, reject) => {
      tx.oncomplete = resolve;
      tx.onabort = () => reject(tx.error);
    });
    return out.value;
  };
  let timer;
  const giveUp = new Promise(resolve => { timer = setTimeout(resolve, PATIENCE, fallback); });
  try {
    return await Promise.race([work(), giveUp]);
  } catch (e) {
    console.warn('Points de restauration indisponibles', e);
    return fallback;
  } finally {
    clearTimeout(timer);
  }
}

/** @type {Set<() => void>} */
const watchers = new Set();
/**
 * Prévient à chaque point gardé ou supprimé.
 * @param {() => void} watcher
 * @returns {() => void} Arrête de prévenir.
 */
export function watchPoints(watcher) {
  watchers.add(watcher);
  return () => { watchers.delete(watcher); };
}
/** @type {(done: Promise<boolean>) => Promise<boolean>} */
const announced = async done => {
  const isChanged = await done;
  if (isChanged) watchers.forEach(watcher => watcher());
  return isChanged;
};

/**
 * Garde un point (les plus anciens laissent leur place). Lecture et écriture dans une même transaction : deux onglets
 * ne créent pas deux fois le point du jour.
 * @param {RestorePoint | null} point
 * @returns {Promise<boolean>} Vrai si le point est enregistré.
 */
export const addPoint = async point => !!point && announced(transact('readwrite', false, ({ info, data }, out) => {
  info.getAll().onsuccess = e => {
    const place = placePoint(/** @type {IDBRequest<PointInfo[]>} */ (e.target).result, point.info);
    if (!place) return;
    for (const id of place.remove) { info.delete(id); data.delete(id); }
    info.put(point.info, point.info.id);
    data.put(point.data, point.info.id);
    out.value = true;
  };
}));

/**
 * Points gardés, du plus récent au plus ancien ; null si l'appareil ne permet pas d'en garder.
 * @returns {Promise<PointInfo[] | null>}
 */
export const listPoints = () => transact('readonly', /** @type {PointInfo[] | null} */ (null), ({ info }, out) => {
  info.getAll().onsuccess = e => { out.value = /** @type {IDBRequest<PointInfo[]>} */ (e.target).result.sort((a, b) => b.at - a.at); };
});

/**
 * Contenu d'un point ; null s'il n'est plus là.
 * @param {string} id
 * @returns {Promise<PointData | null>}
 */
export const readPoint = id => transact('readonly', /** @type {PointData | null} */ (null), ({ data }, out) => {
  data.get(id).onsuccess = e => {
    const { result } = /** @type {IDBRequest} */ (e.target);
    if (result) out.value = readPointData(result);
  };
});

/**
 * Supprime tous les points.
 * @returns {Promise<boolean>}
 */
export const clearPoints = () => announced(transact('readwrite', false, ({ info, data }, out) => {
  info.clear();
  data.clear();
  out.value = true;
}));
