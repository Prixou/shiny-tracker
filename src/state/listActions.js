// Actions du store sur les objectifs et les listes perso.
/** @import { PokemonList } from '../domain/types.js' */
/** @import { AppState, Commit } from './store.js' */
import { createList, setKeys } from '../domain/lists.js';

/**
 * @param {() => AppState} get
 * @param {Commit} commit
 * @param {() => number} now
 */
export function createListActions(get, commit, now) {
  const actions = {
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
    }
  };
  return actions;
}
