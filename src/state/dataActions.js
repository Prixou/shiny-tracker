// Actions du store qui remplacent beaucoup de données d'un coup : import, synchro, retour en arrière, effacement.
/** @import { AppData } from '../domain/types.js' */
/** @import { Settings } from '../domain/settings.js' */
/** @import { Incoming } from '../domain/sync.js' */
/** @import { PointData, PointReason } from '../domain/restorePoints.js' */
/** @import { AppState, StoreData, StoreEnv } from './store.js' */
import { NO_DATA, dataOf, isEmptyData } from '../domain/appData.js';
import { knownSettings, settingsToTake } from '../domain/importSettings.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { mergeData } from '../domain/sync.js';

/**
 * @param {() => AppState} get
 * @param {(label: string | null | undefined, update: Partial<StoreData> | ((s: AppState) => Partial<StoreData>)) => void} commit
 * @param {StoreEnv} env
 */
export function createDataActions(get, commit, { now, onReset, beforeLoss }) {
  return {
    /**
     * Fusionne une sauvegarde avec les données d'ici, ou les remplace. Les réglages encore à leur valeur par défaut
     * sont repris du fichier (tous, en mode remplacement).
     * @param {Incoming} incoming
     * @param {'merge' | 'replace'} [mode]
     */
    importData(incoming, mode = 'merge') {
      const replace = mode === 'replace';
      if (replace) beforeLoss('import', get());
      commit('Import de données', s => {
        const taken = replace ? knownSettings(incoming.settings) : settingsToTake(s.settings, incoming.settings, isEmptyData(s));
        return {
          ...mergeData(replace ? NO_DATA : s, incoming, null, now()),
          ...(Object.keys(taken).length ? { settings: { ...s.settings, ...taken } } : {})
        };
      });
    },
    /**
     * Reprend les données d'une synchro. `sent` : celles d'ici au début de l'échange ; ce qui a changé depuis
     * (rencontres comptées pendant la requête…) est conservé.
     * @param {AppData} doc
     * @param {AppData} [sent]
     * @param {{ label?: string, reason?: PointReason }} [loss] Remplacement voulu, ou grosse perte : annulable, et une
     *   copie des données d'avant est gardée.
     * @returns {number} Horodatage jusqu'auquel les données sont synchronisées.
     */
    replaceData(doc, sent, { label, reason } = {}) {
      const s = get();
      const from = sent || s;
      if (reason) beforeLoss(reason, s);
      const next = mergeData(s, doc, from, now());
      // Un chrono en cours sur cet appareil continue.
      for (const { id, startedAt } of s.hunts.filter(h => h.startedAt)) {
        next.hunts = next.hunts.map(h => (h.id === id && !h.startedAt && h.status === 'active' ? { ...h, startedAt } : h));
      }
      commit(label, next);
      const changed = s.catches !== from.catches || s.hunts !== from.hunts || s.wishlist !== from.wishlist || s.lists !== from.lists;
      return get().stamp - (changed ? 1 : 0);
    },
    /**
     * Revient à un point de restauration.
     * @param {PointData} point
     * @param {string} label
     */
    restore(point, label) {
      beforeLoss('restore', get());
      commit(label, s => ({
        ...dataOf(point),
        ...(point.settings ? { settings: { ...DEFAULT_SETTINGS, ...point.settings } } : {}),
        ui: { ...s.ui, ...point.ui }
      }));
    },
    resetAll() {
      beforeLoss('reset', get());
      onReset();
      commit('Données effacées', { catches: [], hunts: [], wishlist: {}, lists: [], settings: DEFAULT_SETTINGS, ui: { tab: 'dex' } });
    }
  };
}
