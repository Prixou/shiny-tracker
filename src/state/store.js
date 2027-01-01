// État global de l'application (sans React) : données, réglages, interface, annulation et actions.
// Les composants s'y abonnent par sélecteur (voir StoreProvider.jsx) : seuls ceux dont la tranche
// change sont rendus à nouveau.
/** @import { AppData, Catch, Hunt, PokemonList, UndoEntry, Wishlist } from '../domain/types.js' */
/** @import { Settings } from '../domain/settings.js' */
/** @import { PointReason } from '../domain/restorePoints.js' */
import { createStore } from 'zustand/vanilla';
import { changedSlices, revertEntry } from '../domain/history.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { uid } from '../lib/id.js';
import { createCatchActions } from './catchActions.js';
import { createDataActions } from './dataActions.js';
import { createHuntActions } from './huntActions.js';
import { createListActions } from './listActions.js';

const UNDO_LIMIT = 25;

/**
 * Données du store (hors actions).
 * @typedef {object} StoreData
 * @property {Catch[]} catches
 * @property {Hunt[]} hunts
 * @property {Wishlist} wishlist
 * @property {PokemonList[]} lists
 * @property {Settings} settings
 * @property {Record<string, any>} ui
 * @property {number} stamp Horodatage de la dernière modification des données (synchro cloud).
 * @property {UndoEntry[]} undoStack
 * @property {UndoEntry[]} redoStack Actions annulées, à rétablir (vidée par toute nouvelle action annulable).
 * @property {boolean} saveFailed Dernière écriture sur l'appareil impossible (stockage plein ou bloqué).
 */
/** @typedef {ReturnType<typeof createActions>} Actions */
/** @typedef {StoreData & { actions: Actions }} AppState État complet : données, réglages, interface, annulation, actions. */
/** @typedef {import('zustand/vanilla').StoreApi<AppState>} AppStore */
/**
 * Modifie des données : horodatage pour la synchro et, avec un libellé, entrée d'annulation (dans le même rendu).
 * @typedef {(label: string | null | undefined, update: Partial<StoreData> | ((s: AppState) => Partial<StoreData>)) => void} Commit
 */

/** Chasses dont le chrono tournait à la fermeture : le temps est compté jusqu'à leur dernière modification. */
const pauseOnStart = hunts => hunts.map(h => (h.startedAt ? { ...h, elapsedMs: h.elapsedMs + Math.max(0, (h.updatedAt || h.startedAt) - h.startedAt), startedAt: null } : h));

/**
 * Ce que le store demande à l'extérieur : `now`, horloge (injectable pour les tests) ; `onReset`, appelé quand
 * l'utilisateur efface tout ; `beforeLoss`, appelé juste avant de remplacer des données, pour en garder une copie.
 * @typedef {object} StoreEnv
 * @property {() => number} now
 * @property {() => void} onReset
 * @property {(reason: PointReason, state: AppState) => void} beforeLoss
 */

/**
 * Actions du store : toute modification de données passe par `commit`.
 * @param {AppStore['setState']} set
 * @param {AppStore['getState']} get
 * @param {StoreEnv} env
 */
function createActions(set, get, env) {
  const { now } = env;
  const push = (stack, entry) => [...stack.slice(-(UNDO_LIMIT - 1)), entry];
  // Chaque modification a son horodatage, même si l'horloge recule : sinon elle passerait pour déjà synchronisée.
  const nextStamp = s => Math.max(now(), s.stamp + 1);
  /** @type {Commit} */
  const commit = (label, update) => set(s => {
    const patch = typeof update === 'function' ? update(s) : update;
    const stamp = nextStamp(s);
    if (!label) return { ...patch, stamp };
    return { ...patch, undoStack: push(s.undoStack, { id: uid(), label, ...changedSlices(s, patch), at: now() }), redoStack: [], stamp };
  });
  // Défait la dernière entrée d'une pile ; l'opération inverse va sur l'autre pile.
  const revert = (from, to) => {
    const entry = get()[from].at(-1);
    if (!entry) return null;
    set(s => {
      const patch = revertEntry(s, entry, now());
      return { ...patch, [from]: s[from].slice(0, -1), [to]: push(s[to], { id: uid(), label: entry.label, ...changedSlices(s, patch), at: now() }), stamp: nextStamp(s) };
    });
    return entry;
  };

  return {
    /**
     * @param {Partial<Settings>} patch
     */
    setSettings: patch => set(s => ({ settings: { ...s.settings, ...patch } })),
    /**
     * @param {string} key
     * @param {any} value
     */
    setUiValue: (key, value) => set(s => ({ ui: { ...s.ui, [key]: value } })),

    /** Annule la dernière action et la renvoie (null si rien à annuler). */
    undo: () => revert('undoStack', 'redoStack'),
    /** Rétablit la dernière action annulée et la renvoie (null si rien à rétablir). */
    redo: () => revert('redoStack', 'undoStack'),

    ...createCatchActions(get, commit, now),
    ...createListActions(get, commit, now),
    ...createHuntActions(get, commit, now),
    ...createDataActions(get, commit, env)
  };
}

/**
 * Crée le store. `initial` : { catches, hunts, wishlist, lists, settings, ui, stamp } (voir loadState).
 * @param {Partial<AppData & { settings: Partial<Settings>, ui: Record<string, any>, stamp: number }>} [initial]
 * @param {Partial<StoreEnv>} [env]
 * @returns {AppStore}
 */
export function createAppStore(initial = {}, { now = () => Date.now(), onReset = () => {}, beforeLoss = () => {} } = {}) {
  const settings = { ...DEFAULT_SETTINGS, ...(initial.settings || {}) };
  const hunts = initial.hunts || [];
  return createStore(/** @type {import('zustand/vanilla').StateCreator<AppState>} */ ((set, get) => ({
    catches: initial.catches || [],
    hunts: settings.autoPause ? pauseOnStart(hunts) : hunts,
    wishlist: initial.wishlist || {},
    lists: initial.lists || [],
    settings,
    ui: initial.ui || {},
    // Horodatage de la dernière modification des données (utilisé par la synchronisation cloud).
    stamp: initial.stamp || 0,
    undoStack: [],
    redoStack: [],
    saveFailed: false,
    actions: createActions(set, get, { now, onReset, beforeLoss })
  })));
}
