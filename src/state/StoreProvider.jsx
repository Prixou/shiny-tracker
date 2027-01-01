import { createContext, useContext, useEffect, useState } from 'react';
import { useStore } from 'zustand';
import { useShallow } from 'zustand/react/shallow';
/** @import { AppState, AppStore, Actions } from './store.js' */
import { selectCatchesByKey, selectShinies } from './selectors.js';
import { createAppStore } from './store.js';
import { attachPersistence, clearAll, loadState } from './persistence.js';
import { keepPoint, watchDays } from './restorePoints.js';
import { feedback } from '../lib/feedback.js';
import { getRemoteState, subscribeRemote } from '../lib/mediaRemote.js';

const StoreContext = createContext(null);
const DiskContext = createContext(null);

/** Fournit le store (créé depuis le stockage local) et gère sauvegarde, pause auto et retours tactiles. */
export function StoreProvider({ children, store: provided = null }) {
  // Branché au stockage dès sa lecture : ce qu'une autre fenêtre de l'app y enregistre ensuite est repéré, jamais écrasé.
  const [{ store, disk }] = useState(() => {
    const store = provided || createAppStore(loadState(), { onReset: clearAll, beforeLoss: keepPoint });
    return { store, disk: attachPersistence(store) };
  });

  useEffect(() => {
    const { flush, refresh } = disk;
    refresh(); // enregistré ailleurs avant que les évènements ci-dessous soient écoutés
    const offDays = watchDays(store);
    const applyFeedback = ({ settings }) => {
      feedback.enabledHaptics = settings.haptics;
      feedback.enabledSound = settings.sound;
    };
    applyFeedback(store.getState());
    const unsubscribe = store.subscribe((s, prev) => { if (s.settings !== prev.settings) applyFeedback(s); });
    // Application en arrière-plan : pause des chronos (si réglé, et sauf compteur aux écouteurs, qui
    // continue écran verrouillé), puis écriture immédiate. Au retour, on reprend ce que l'app ouverte
    // ailleurs (onglet Chrome à côté de l'app installée) a enregistré, et on retente une écriture ratée.
    const pauseIfAway = () => {
      const { settings, actions } = store.getState();
      if (document.visibilityState === 'hidden' && settings.autoPause && !getRemoteState().active) actions.pauseAll();
    };
    const onVisibility = () => {
      if (document.visibilityState === 'hidden') pauseIfAway();
      else refresh();
      flush();
    };
    // Écouteurs rangés ou son repris par une autre app, téléphone en poche : le chrono s'arrête aussi.
    const offRemote = subscribeRemote(() => { pauseIfAway(); flush(); });
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pageshow', refresh);
    window.addEventListener('storage', refresh);
    window.addEventListener('pagehide', flush);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pageshow', refresh);
      window.removeEventListener('storage', refresh);
      window.removeEventListener('pagehide', flush);
      offRemote();
      offDays();
      unsubscribe();
      flush();
    };
  }, [store, disk]);

  return <StoreContext.Provider value={store}><DiskContext.Provider value={disk}>{children}</DiskContext.Provider></StoreContext.Provider>;
}

/**
 * Stockage de l'appareil : écrire tout de suite ce qui attend, relire ce qu'un autre onglet a enregistré.
 * @returns {{ flush: () => void, refresh: () => void }}
 */
export const useDisk = () => useContext(DiskContext);

/**
 * Le store lui-même (lecture ponctuelle avec getState(), sans abonnement).
 * @returns {AppStore}
 */
export const useStoreApi = () => useContext(StoreContext);

/**
 * Abonnement à une partie de l'état : le composant n'est rendu à nouveau que si elle change.
 * Ex. : `const hunts = useAppState(s => s.hunts)` ou `const { ui, settings } = useAppState(s => ({ ui: s.ui, settings: s.settings }))`.
 * @template T
 * @param {(s: AppState) => T} selector
 * @returns {T}
 */
export const useAppState = selector => useStore(useStoreApi(), useShallow(selector));

/**
 * Actions du store (référence stable, sans abonnement).
 * @returns {Actions}
 */
export const useActions = () => useStoreApi().getState().actions;

/** Dernière capture de chaque espèce : { clé: capture }. */
export const useShinies = () => useAppState(selectShinies);
/** Exemplaires de chaque espèce : { clé: [captures] }. */
export const useCatchesByKey = () => useAppState(selectCatchesByKey);
