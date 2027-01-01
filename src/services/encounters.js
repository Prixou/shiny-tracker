// Données de lieux de capture (≈ 840 Ko) : chargées à la demande, une seule fois. Après un échec (hors ligne), on peut réessayer.
/** @import { EncounterData } from '../domain/types.js' */
/** @type {Promise<EncounterData> | null} */
let cache = null;

/** @returns {Promise<EncounterData>} */
export function loadEncounters() {
  cache ||= import('../data/encounters.json')
    .then(m => /** @type {any} */ (m.default || m))
    .catch(e => {
      cache = null;
      throw e;
    });
  return cache;
}
