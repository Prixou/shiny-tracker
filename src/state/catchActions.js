// Actions du store sur les captures : ajouter, corriger (une ou plusieurs), faire évoluer, ranger, retirer.
/** @import { Catch } from '../domain/types.js' */
/** @import { CatchPatch } from '../domain/bulkEdit.js' */
/** @import { AppState, Commit } from './store.js' */
import { getPokemon } from '../data/pokedex.js';
import { editCatch, isEmptyPatch } from '../domain/bulkEdit.js';
import { createCatch } from '../domain/catch.js';
import { dropCatches, reachedGoal } from '../domain/goals.js';
import { withoutKey } from '../domain/lists.js';
import { timestampFromIso, unitFor } from '../lib/format.js';
import { selectShinies } from './selectors.js';

/**
 * @param {() => AppState} get
 * @param {Commit} commit
 * @param {() => number} now
 */
export function createCatchActions(get, commit, now) {
  return {
    /**
     * @param {string | number} key
     * @param {Partial<Catch>} [extra]
     * @param {string} [label] Texte du toast « Annuler ».
     * @returns {string} Identifiant de la capture.
     */
    addCatch(key, extra = {}, label = 'Capture ajoutée') {
      const c = createCatch(key, { ...extra, ...reachedGoal(get().wishlist, String(key)) }, get().settings, now());
      commit(label, s => ({ catches: [c, ...s.catches], wishlist: withoutKey(s.wishlist, c.key) }));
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
          const { boxed: _, wished: __, ...next } = c;
          return { ...next, key: to.key, ...reachedGoal(s.wishlist, to.key), updatedAt: now() };
        }),
        wishlist: withoutKey(s.wishlist, to.key)
      }));
    },
    /**
     * @param {string} id
     * @param {string} [label]
     */
    removeCatch(id, label = 'Capture supprimée') {
      commit(label, s => dropCatches(s, c => c.id === id, now()));
    },
    /**
     * @param {string} key
     * @param {string} [label]
     */
    removeCatchesOf(key, label = 'Captures retirées') {
      commit(label, s => dropCatches(s, c => c.key === key, now()));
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
    }
  };
}
