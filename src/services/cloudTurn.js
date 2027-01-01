// App installée et onglet Chrome partagent les données et la mémoire de la synchro : un seul à la fois échange avec le
// cloud. À deux en même temps, chacun ajouterait ici ce qui vient d'un même autre appareil.

/** Un onglet gelé en plein échange n'est pas attendu plus longtemps (ms). */
const MAX_WAIT = 10_000;

/**
 * Fait ce travail quand aucun autre onglet n'échange.
 * @template T
 * @param {() => Promise<T>} work Ne signale jamais d'erreur.
 * @returns {Promise<T>}
 */
export const inTurn = work => (navigator.locks && AbortSignal.timeout
  ? navigator.locks.request('shp:cloud', { signal: AbortSignal.timeout(MAX_WAIT) }, work).catch(work)
  : work());
