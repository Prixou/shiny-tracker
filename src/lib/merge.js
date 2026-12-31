// Appliquer à une version des données ce qui a changé entre deux autres (`from` → `to`) : annulation d'une
// action sans perdre la suite, reprise des données enregistrées par un autre onglet, synchro entre appareils.
import { isObject, sameJson } from './json.js';

/**
 * Objet : seuls les champs changés de `from` à `to` sont reportés, y compris dans les objets qu'il contient (un
 * Pokémon ajouté à une liste ne remplace pas toute la liste).
 * @template {Record<string, any>} T
 * @param {T} target
 * @param {T} from
 * @param {T} to
 * @returns {T}
 */
export function applyChange(target, from, to) {
  /** @type {Record<string, any>} */
  const next = { ...target };
  for (const k of new Set([...Object.keys(from), ...Object.keys(to)])) {
    if (from[k] === to[k]) continue;
    if (!(k in to)) delete next[k];
    else next[k] = isObject(next[k]) && isObject(from[k]) && isObject(to[k]) ? applyChange(next[k], from[k], to[k]) : to[k];
  }
  return /** @type {T} */ (next);
}

/**
 * Objet modifié des deux côtés depuis `base` : chaque champ suit le côté qui l'a changé ; changé des deux côtés, il
 * suit `recent`.
 * @template {Record<string, any>} T
 * @param {T} mine
 * @param {T} theirs
 * @param {T} base
 * @param {T} recent L'une des deux versions.
 * @returns {T}
 */
export function mergeChanges(mine, theirs, base, recent) {
  /** @type {Record<string, any>} */
  const next = {};
  for (const k of new Set([...Object.keys(mine), ...Object.keys(theirs)])) {
    const from = sameJson(mine[k], base[k]) ? theirs : sameJson(theirs[k], base[k]) ? mine : recent;
    if (k in from) next[k] = from[k];
  }
  return /** @type {T} */ (next);
}

/**
 * Liste d'éléments repérés par `id` : ajouts, retraits et modifications de `from` à `to`, dans l'ordre de `to`.
 * Ce que `target` a de nouveau est gardé en tête ; un élément qu'elle n'a plus n'y revient pas.
 * @template {{ id: string }} T
 * @param {T[]} target
 * @param {T[]} from
 * @param {T[]} to
 * @param {{ change?: (item: T, from: T, to: T) => T, add?: (item: T) => T }} [how] Élément modifié, élément ajouté.
 * @returns {T[]}
 */
export function applyListChange(target, from, to, { change = applyChange, add = x => x } = {}) {
  const was = new Map(from.map(x => [x.id, x]));
  const is = new Map(target.map(x => [x.id, x]));
  const becomes = new Set();
  const out = [];
  for (const b of to) {
    becomes.add(b.id);
    const a = was.get(b.id);
    const c = is.get(b.id);
    if (!a) out.push(c || add(b));
    else if (c) out.push(a === b ? c : change(c, a, b));
  }
  return [...target.filter(c => !was.has(c.id) && !becomes.has(c.id)), ...out];
}
