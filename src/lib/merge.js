// Appliquer à une version des données ce qui a changé entre deux autres (`from` → `to`) : annulation d'une
// action sans perdre la suite, reprise des données enregistrées par un autre onglet.

/**
 * Objet : seuls les champs changés de `from` à `to` sont reportés.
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
    if (k in to) next[k] = to[k]; else delete next[k];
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
