// État global de l'application (sans React) : données, réglages, interface, annulation et actions.
// Les composants s'y abonnent par sélecteur (voir StoreProvider.jsx) : seuls ceux dont la tranche
// change sont rendus à nouveau.
/** @import { AppData, Catch, Hunt, PokemonList, UndoEntry, Wishlist } from '../domain/types.js' */
/** @import { Settings } from '../domain/settings.js' */
/** @import { CatchPatch } from '../domain/bulkEdit.js' */
import { createStore } from 'zustand/vanilla';
import { createCatch, groupByKey, latestByKey } from '../domain/catch.js';
import { createHunt, huntLuck, huntOdds, huntTotal, lastActivity, pauseForgotten, pauseHunt, withoutIdle } from '../domain/hunt.js';
import { createList, setKeys } from '../domain/lists.js';
import { DEFAULT_SETTINGS } from '../domain/settings.js';
import { mergeData } from '../domain/backup.js';
import { changedSlices, revertEntry } from '../domain/history.js';
import { MAIN_DEX, getPokemon } from '../data/pokedex.js';
import { uid } from '../lib/id.js';
import { applyChange, applyListChange } from '../lib/merge.js';
import { timestampFromIso, unitFor } from '../lib/format.js';
import { editCatch, isEmptyPatch } from '../domain/bulkEdit.js';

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

/* ---------- Sélecteurs dérivés (mémorisés sur la référence des captures) ---------- */
const memoByRef = fn => {
  let lastArg;
  let lastResult;
  return arg => (arg === lastArg ? lastResult : (lastResult = fn((lastArg = arg))));
};
const shiniesOf = memoByRef(latestByKey);
const byKeyOf = memoByRef(groupByKey);

/**
 * Dernière capture de chaque espèce : { clé: capture }.
 * @param {AppState} s
 * @returns {Record<string, Catch>}
 */
export const selectShinies = s => shiniesOf(s.catches);
/**
 * Exemplaires de chaque espèce : { clé: [captures] }.
 * @param {AppState} s
 * @returns {Record<string, Catch[]>}
 */
export const selectCatchesByKey = s => byKeyOf(s.catches);
const caughtCountOf = memoByRef(shinies => MAIN_DEX.reduce((n, p) => n + (shinies[p.key] ? 1 : 0), 0));
/**
 * Nombre d'espèces et formes régionales capturées (hors variantes).
 * @param {AppState} s
 * @returns {number}
 */
export const selectCaughtCount = s => caughtCountOf(selectShinies(s));
/**
 * Données et dérivés, pour les traitements hors React (assistant, export).
 * @param {AppState} s
 * @returns {import('../domain/types.js').Snapshot}
 */
export const selectSnapshot = s => ({
  catches: s.catches, hunts: s.hunts, wishlist: s.wishlist, lists: s.lists, settings: s.settings, ui: s.ui,
  shinies: selectShinies(s), catchesByKey: selectCatchesByKey(s)
});

/** Chasses dont le chrono tournait à la fermeture : le temps est compté jusqu'à leur dernière modification. */
const pauseOnStart = hunts => hunts.map(h => (h.startedAt ? { ...h, elapsedMs: h.elapsedMs + Math.max(0, (h.updatedAt || h.startedAt) - h.startedAt), startedAt: null } : h));

/**
 * Actions du store : toute modification de données passe par `commit`.
 * @param {AppStore['setState']} set
 * @param {AppStore['getState']} get
 * @param {{ now: () => number, onReset: () => void }} env
 */
function createActions(set, get, { now, onReset }) {
  const push = (stack, entry) => [...stack.slice(-(UNDO_LIMIT - 1)), entry];
  // Modifie des données : horodatage pour la synchro et, si `label`, entrée d'annulation (dans le même rendu).
  const commit = (label, update) => set(s => {
    const patch = typeof update === 'function' ? update(s) : update;
    if (!label) return { ...patch, stamp: now() };
    return { ...patch, undoStack: push(s.undoStack, { id: uid(), label, ...changedSlices(s, patch), at: now() }), redoStack: [], stamp: now() };
  });
  // Défait la dernière entrée d'une pile ; l'opération inverse va sur l'autre pile.
  const revert = (from, to) => {
    const entry = get()[from].at(-1);
    if (!entry) return null;
    set(s => {
      const patch = revertEntry(s, entry, now());
      return { ...patch, [from]: s[from].slice(0, -1), [to]: push(s[to], { id: uid(), label: entry.label, ...changedSlices(s, patch), at: now() }), stamp: now() };
    });
    return entry;
  };
  const mapHunt = (id, fn) => s => ({ hunts: s.hunts.map(h => (h.id === id ? { ...h, ...fn(h), updatedAt: now() } : h)) });
  const dropWish = (wishlist, key) => {
    if (!wishlist[key]) return wishlist;
    const next = { ...wishlist };
    delete next[key];
    return next;
  };

  const actions = {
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

    /* ---------- Captures ---------- */
    /**
     * @param {string | number} key
     * @param {Partial<Catch>} [extra]
     * @param {string} [label] Texte du toast « Annuler ».
     * @returns {string} Identifiant de la capture.
     */
    addCatch(key, extra = {}, label = 'Capture ajoutée') {
      const c = createCatch(key, extra, get().settings, now());
      commit(label, s => ({ catches: [c, ...s.catches], wishlist: dropWish(s.wishlist, c.key) }));
      return c.id;
    },
    /**
     * @param {string} id
     * @param {Partial<Catch>} patch
     */
    updateCatch(id, patch) {
      commit(null, s => ({ catches: s.catches.map(c => (c.id === id ? { ...c, ...patch, updatedAt: now() } : c)) }));
    },
    /**
     * L'exemplaire a évolué dans le jeu : il compte désormais pour son évolution, qui a une autre place dans les boîtes HOME.
     * @param {string} id
     * @param {string} key Clé de l'évolution.
     */
    evolveCatch(id, key) {
      const from = getPokemon(get().catches.find(c => c.id === id)?.key);
      const to = getPokemon(key);
      if (!from || !to) return;
      commit(`${from.name} a évolué en ${to.name} ✨`, s => ({
        catches: s.catches.map(c => {
          if (c.id !== id) return c;
          const next = { ...c, key: to.key, updatedAt: now() };
          delete next.boxed;
          return next;
        }),
        wishlist: dropWish(s.wishlist, to.key)
      }));
    },
    /**
     * @param {string} id
     * @param {string} [label]
     */
    removeCatch(id, label = 'Capture supprimée') {
      commit(label, s => ({ catches: s.catches.filter(c => c.id !== id) }));
    },
    /**
     * @param {string} key
     * @param {string} [label]
     */
    removeCatchesOf(key, label = 'Captures retirées') {
      commit(label, s => ({ catches: s.catches.filter(c => c.key !== key) }));
    },
    /**
     * Change la date de plusieurs captures d'un coup (une seule entrée d'annulation).
     * @param {string[]} ids
     * @param {string} date « AAAA-MM-JJ », ou '' pour une date inconnue.
     * @param {string} [label]
     */
    setCatchDates(ids, date, label) {
      if (!ids.length) return;
      const selected = new Set(ids);
      const timestamp = date ? timestampFromIso(date) : 0;
      commit(label || (date ? `Date changée (${ids.length} shiny)` : `Date inconnue pour ${ids.length} shiny`), s => ({
        catches: s.catches.map(c => (selected.has(c.id) ? { ...c, date, timestamp, updatedAt: now() } : c))
      }));
    },
    /**
     * Édition en lot : même jeu, méthode, Ball, date ou HOME pour plusieurs captures, qui deviennent
     * « vérifiées » (une seule entrée d'annulation). Changement vide : confirme seulement les détails.
     * @param {string[]} ids
     * @param {CatchPatch} patch
     * @param {string} [label]
     */
    editCatches(ids, patch, label) {
      if (!ids.length) return;
      const selected = new Set(ids);
      const { settings } = get();
      commit(label || `${ids.length} shiny ${unitFor(ids.length, isEmptyPatch(patch) ? 'vérifiés' : 'modifiés')}`, s => ({
        catches: s.catches.map(c => (selected.has(c.id) ? { ...editCatch(c, patch, settings), updatedAt: now() } : c))
      }));
    },
    /**
     * Range (ou retire des boîtes HOME) des espèces : rangé = le dernier exemplaire est marqué ; retiré = plus
     * aucun exemplaire marqué. Une seule entrée d'annulation.
     * @param {string[]} keys
     * @param {boolean} on
     * @param {string} [label]
     */
    setBoxed(keys, on, label) {
      const shinies = selectShinies(get());
      const wanted = new Set(keys.filter(k => shinies[k]));
      if (!wanted.size) return;
      const latest = new Set([...wanted].map(k => shinies[k].id));
      commit(label || (on ? `${wanted.size} shiny rangé${wanted.size > 1 ? 's' : ''}` : `${wanted.size} shiny retiré${wanted.size > 1 ? 's' : ''} des boîtes`), s => ({
        catches: s.catches.map(c => {
          if (!wanted.has(c.key)) return c;
          const next = { ...c, updatedAt: now() };
          if (on && latest.has(c.id)) next.boxed = true; else delete next.boxed;
          return next;
        })
      }));
    },
    /**
     * Marque des captures comme transférées dans Pokémon HOME (une seule entrée d'annulation).
     * @param {string[]} ids
     * @param {boolean} on
     */
    markInHome(ids, on) {
      if (!ids.length) return;
      const set_ = new Set(ids);
      commit(on ? 'Marqué comme transféré dans HOME' : 'Marque HOME retirée', s => ({
        catches: s.catches.map(c => {
          if (!set_.has(c.id)) return c;
          const next = { ...c, updatedAt: now() };
          if (on) next.inHome = true; else delete next.inHome;
          return next;
        })
      }));
    },

    /* ---------- Objectifs et listes ---------- */
    /**
     * @param {string} key
     */
    toggleWish(key) {
      commit('Objectifs modifiés', s => ({ wishlist: setKeys(s.wishlist, [key], !s.wishlist[key]) }));
    },
    /**
     * @param {string[]} keys
     * @param {boolean} on
     */
    setWishes(keys, on) {
      commit(on ? 'Objectifs ajoutés' : 'Objectifs retirés', s => ({ wishlist: setKeys(s.wishlist, keys, on) }));
    },
    /**
     * @param {{ name: string, emoji?: string, keys?: Record<string, boolean> }} fields
     * @returns {string}
     */
    createList(fields) {
      const list = createList(fields, now());
      commit(`Liste «\u00a0${list.name}\u00a0» créée`, s => ({ lists: [...s.lists, list] }));
      return list.id;
    },
    /**
     * @param {string} id
     * @param {Partial<PokemonList>} patch
     */
    updateList(id, patch) {
      commit(null, s => ({ lists: s.lists.map(l => (l.id === id ? { ...l, ...patch, updatedAt: now() } : l)) }));
    },
    /**
     * @param {string} id
     */
    deleteList(id) {
      const list = get().lists.find(l => l.id === id);
      commit(`Liste «\u00a0${list?.name || ''}\u00a0» supprimée`, s => ({ lists: s.lists.filter(l => l.id !== id) }));
    },
    /**
     * @param {string} listId
     * @param {string[]} keys
     * @param {boolean} on
     * @param {string} [label]
     */
    setInList(listId, keys, on, label = 'Liste modifiée') {
      commit(label, s => ({
        lists: s.lists.map(l => (l.id === listId ? { ...l, keys: setKeys(l.keys, keys, on), updatedAt: now() } : l))
      }));
    },
    /**
     * @param {string} listId
     * @param {string} key
     */
    toggleInList(listId, key) {
      const list = get().lists.find(l => l.id === listId);
      if (list) actions.setInList(listId, [key], !list.keys[key]);
    },

    /* ---------- Chasses ---------- */
    /**
     * @param {Partial<Hunt> & { targetId: string | number }} fields
     * @returns {string}
     */
    createHunt(fields) {
      const hunt = createHunt(fields, { defaultGame: get().settings.defaultGame, now: now() });
      commit('Chasse créée', s => ({ hunts: [hunt, ...s.hunts], ui: { ...s.ui, activeHuntId: hunt.id } }));
      return hunt.id;
    },
    /**
     * @param {string} id
     * @param {Partial<Hunt> | ((h: Hunt) => Partial<Hunt>)} patch
     * @param {string | null} [undoLabel] Libellé d'annulation (null : non annulable).
     */
    updateHunt(id, patch, undoLabel = null) {
      commit(undoLabel, mapHunt(id, h => (typeof patch === 'function' ? patch(h) : patch)));
    },
    /**
     * Compte des rencontres ; le premier ajout démarre le chrono et arrête celui d'une chasse délaissée.
     * @param {string} id
     * @param {number} delta
     * @param {string | null} [label] Libellé d'annulation (ajout de plusieurs d'un coup).
     */
    increment(id, delta, label = null) {
      const t = now();
      commit(label, s => ({
        hunts: s.hunts.map(h => {
          if (h.id !== id) return delta > 0 ? pauseForgotten(h, t) : h;
          return { ...h, count: Math.max(0, h.count + delta), startedAt: delta > 0 && !h.startedAt ? t : h.startedAt, updatedAt: t };
        })
      }));
    },
    /**
     * @param {string} id
     */
    toggleTimer(id) {
      commit(null, s => ({ hunts: s.hunts.map(h => (h.id === id ? { ...withoutIdle(h.startedAt ? pauseHunt(h, now()) : { ...h, startedAt: now() }), updatedAt: now() } : h)) }));
    },
    /**
     * L'écran n'a plus été touché depuis longtemps : les chronos s'arrêtent. Le temps passé sans rien compter n'est
     * pas retiré d'office (on peut chasser sans compter) : la chasse le propose.
     */
    stopIdleTimers() {
      if (!get().hunts.some(h => h.startedAt)) return;
      const t = now();
      commit(null, s => ({ hunts: s.hunts.map(h => (h.startedAt ? { ...pauseHunt(h, t), idleMs: t - lastActivity(h), updatedAt: t } : h)) }));
    },
    /**
     * Réponse à la proposition : retire du chrono le temps passé sans rien compter, ou le garde.
     * @param {string} id
     * @param {boolean} remove
     */
    settleIdleTime(id, remove) {
      commit(remove ? 'Temps sans appui retiré' : null, s => ({
        hunts: s.hunts.map(h => (h.id === id ? { ...withoutIdle(h), elapsedMs: remove ? Math.max(0, h.elapsedMs - (h.idleMs || 0)) : h.elapsedMs, updatedAt: now() } : h))
      }));
    },
    /**
     * Ajoute d'un coup des rencontres faites sans compter (estimées d'après le temps), et ce temps au chrono.
     * @param {string} id
     * @param {{ count: number, ms?: number }} added
     * @param {string} label Libellé d'annulation.
     */
    addHuntTime(id, { count, ms = 0 }, label) {
      actions.updateHunt(id, h => ({ count: h.count + Math.max(0, Math.round(count) || 0), elapsedMs: h.elapsedMs + Math.max(0, ms) }), label);
    },
    /**
     * Phase terminée : le compteur repart à 0. `keep` : le shiny apparu (`key`) rejoint aussi la collection, dans la
     * même entrée d'annulation.
     * @param {string} id
     * @param {{ key?: string, note?: string, keep?: boolean }} [phase]
     * @param {string} [label]
     */
    addPhase(id, { key = '', note = '', keep = false } = {}, label = 'Phase ajoutée') {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return;
      const t = now();
      const caught = key && keep ? createCatch(key, {
        method: h.method, opts: h.opts, game: h.game, count: h.count, odds: Math.round(huntOdds(h)), phaseOf: id,
        notes: [`Phase de la chasse ${getPokemon(h.targetId)?.name || ''}`.trim(), note].filter(Boolean).join(' · ')
      }, get().settings, t) : null;
      commit(label, s => ({
        ...mapHunt(id, x => ({ phases: [...x.phases, { count: x.count, at: t, key, note }], count: 0 }))(s),
        ...(caught ? { catches: [caught, ...s.catches], wishlist: dropWish(s.wishlist, caught.key) } : {})
      }));
    },
    /**
     * @param {string} id
     * @param {number} index
     */
    removePhase(id, index) {
      actions.updateHunt(id, h => ({ phases: h.phases.filter((_, i) => i !== index) }), 'Phase supprimée');
    },
    /**
     * Termine la chasse et enregistre la capture ; renvoie la capture.
     * @param {string} id
     * @param {Partial<Catch>} [details] Ball, date, surnom…
     * @returns {Catch | null}
     */
    finishHunt(id, details = {}) {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return null;
      const t = now();
      const done = pauseHunt(h, t);
      const c = createCatch(h.targetId, {
        method: h.method, opts: h.opts, game: h.game, count: huntTotal(h), elapsedMs: done.elapsedMs,
        odds: Math.round(huntOdds(h)), luck: huntLuck(h), phases: h.phases.length, huntId: h.id, timestamp: t, ...details
      }, get().settings, t);
      commit('Capture enregistrée', s => ({
        catches: [c, ...s.catches],
        hunts: s.hunts.map(x => (x.id === id ? { ...pauseHunt(x, t), status: 'done', finishedAt: t, updatedAt: t } : x)),
        wishlist: dropWish(s.wishlist, h.targetId)
      }));
      return c;
    },
    /**
     * Rouvre une chasse terminée. `dropCatch` : ce n'était pas le bon shiny, sa capture quitte la collection.
     * @param {string} id
     * @param {{ dropCatch?: boolean }} [options]
     */
    resumeHunt(id, { dropCatch = false } = {}) {
      commit('Chasse reprise', s => ({
        ...mapHunt(id, () => ({ status: 'active', finishedAt: null }))(s),
        ...(dropCatch ? { catches: s.catches.filter(c => c.huntId !== id) } : {}),
        ui: { ...s.ui, activeHuntId: id }
      }));
    },
    /**
     * Nouvelle chasse identique (même Pokémon, jeu, méthode et options), compteur à 0.
     * @param {string} id
     * @returns {string | null}
     */
    repeatHunt(id) {
      const h = get().hunts.find(x => x.id === id);
      if (!h) return null;
      const { targetId, game, method, opts, charm, customOdds, step } = h;
      return actions.createHunt({ targetId, game, method, opts, charm, customOdds, step });
    },
    /**
     * @param {string} id
     */
    deleteHunt(id) {
      commit('Chasse supprimée', s => ({ hunts: s.hunts.filter(h => h.id !== id) }));
    },
    /** Met en pause tous les chronos (application en arrière-plan). */
    pauseAll() {
      if (!get().hunts.some(h => h.startedAt)) return;
      const t = now();
      set(s => ({ hunts: s.hunts.map(h => pauseHunt(h, t)), stamp: t }));
    },

    /* ---------- Sauvegardes et synchronisation ---------- */
    /**
     * @param {AppData & { settings?: Partial<Settings> }} incoming
     * @param {'merge' | 'replace'} [mode]
     */
    importData(incoming, mode = 'merge') {
      commit('Import de données', s => {
        const next = mode === 'replace'
          ? { catches: incoming.catches, hunts: incoming.hunts, wishlist: incoming.wishlist || {}, lists: incoming.lists || [] }
          : mergeData(s, incoming);
        return mode === 'replace' && incoming.settings ? { ...next, settings: { ...s.settings, ...incoming.settings } } : next;
      });
    },
    /**
     * Remplacement silencieux par la synchronisation cloud (sans annulation). `sent` : données au début de
     * l'échange ; ce qui a changé ici depuis (rencontres comptées pendant la requête…) est conservé.
     * @param {AppData} doc
     * @param {AppData} [sent]
     * @returns {number} Horodatage jusqu'auquel les données sont synchronisées.
     */
    replaceData(doc, sent) {
      const s = get();
      const from = sent || s;
      const how = { change: (theirs, before, mine) => mine };
      const running = new Map(s.hunts.filter(h => h.startedAt).map(h => [h.id, h.startedAt]));
      commit(null, {
        catches: applyListChange(doc.catches, from.catches, s.catches, how),
        // Un chrono en cours sur cet appareil continue.
        hunts: applyListChange(doc.hunts, from.hunts, s.hunts, how)
          .map(h => (running.has(h.id) && !h.startedAt ? { ...h, startedAt: running.get(h.id) } : h)),
        wishlist: applyChange(doc.wishlist || {}, from.wishlist, s.wishlist),
        lists: applyListChange(doc.lists || [], from.lists, s.lists, how)
      });
      const changed = s.catches !== from.catches || s.hunts !== from.hunts || s.wishlist !== from.wishlist || s.lists !== from.lists;
      return get().stamp - (changed ? 1 : 0);
    },
    resetAll() {
      onReset();
      commit('Données effacées', { catches: [], hunts: [], wishlist: {}, lists: [], settings: DEFAULT_SETTINGS, ui: { tab: 'dex' } });
    }
  };
  return actions;
}

/**
 * Crée le store. `initial` : { catches, hunts, wishlist, lists, settings, ui, stamp } (voir loadState).
 * `now` : horloge injectable pour les tests ; `onReset` : appelé quand l'utilisateur efface tout.
 * @param {Partial<AppData & { settings: Partial<Settings>, ui: Record<string, any>, stamp: number }>} [initial]
 * @param {{ now?: () => number, onReset?: () => void }} [options]
 * @returns {AppStore}
 */
export function createAppStore(initial = {}, { now = () => Date.now(), onReset = () => {} } = {}) {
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
    actions: createActions(set, get, { now, onReset })
  })));
}
