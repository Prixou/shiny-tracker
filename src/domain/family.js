// Lignées : pré-évolutions, œuf à faire éclore, évolution possible ou non dans un jeu.
/** @import { Pokemon } from '../data/pokedex.js' */
import { evolutionNote, evolutionShare, evolvesByTrade, evolvesIn, EVOLVING_FORM, wildEvolvesIn } from '../data/evolutions.js';
import { NATIVE_FORM_REGION, REGIONAL_FORMS } from '../data/forms.js';
import { getPokemon, isAvailableIn, parentKeyOf, POKEDEX } from '../data/pokedex.js';
import { formHatchesIn } from '../data/variantPlaces.js';
import { placeKey } from './places.js';

const PHIONE = '489';
const MANAPHY = '490';

/** @type {Map<string, string[]>} */
const CHILDREN = new Map(Object.entries(EVOLVING_FORM).map(([key, form]) => [form, [key]]));
for (const p of POKEDEX) {
  const parent = p.variantKind !== 'gender' && parentKeyOf(p.key);
  if (parent) CHILDREN.set(parent, [...(CHILDREN.get(parent) || []), p.key]);
}

/**
 * Pré-évolutions, de la plus proche au premier stade. Une forme vient de la même forme (Haydaim Hiver : Vivaldaim Hiver).
 * @param {Pokemon} p
 * @returns {Pokemon[]}
 */
export function ancestorsOf(p) {
  const evolving = EVOLVING_FORM[placeKey(p)];
  const out = evolving ? [getPokemon(evolving)] : [];
  for (let key = parentKeyOf(p.key) || parentKeyOf(placeKey(p)); key; key = parentKeyOf(key)) out.push(getPokemon(key));
  return out;
}

/**
 * Évolutions directes d'un Pokémon. Une femelle au physique différent donne la femelle de son évolution, une forme la même forme.
 * @param {Pokemon | null | undefined} p
 * @returns {Pokemon[]}
 */
export function evolutionsOf(p) {
  if (!p) return [];
  if (p.isVariant && p.variantKind !== 'gender') return (CHILDREN.get(p.key) || []).map(getPokemon);
  return (CHILDREN.get(placeKey(p)) || []).map(key => (p.isVariant && getPokemon(`${key}-f`)) || getPokemon(key));
}

/** Un membre de la lignée, à partir de ce stade, se reproduit-il dans ce jeu ? */
const breedsIn = (key, gameId) => {
  const p = getPokemon(key);
  return (p.canBreed && isAvailableIn(p, gameId)) || (CHILDREN.get(key) || []).some(k => breedsIn(k, gameId));
};

/**
 * Pokémon qui sort de l'œuf quand on cherche `p` dans ce jeu (null : impossible par reproduction).
 * On remonte la lignée tant que la pré-évolution existe dans le jeu ; il faut pouvoir y refaire chaque évolution.
 * @param {Pokemon} p
 * @param {string} gameId
 * @returns {Pokemon | null}
 */
export function eggOf(p, gameId) {
  let key = placeKey(p);
  if (!isAvailableIn(getPokemon(key), gameId) || !formHatchesIn(p.key, gameId)) return null;
  if (key === PHIONE) return isAvailableIn(getPokemon(MANAPHY), gameId) ? getPokemon(PHIONE) : null;
  for (let parent = parentKeyOf(key); parent && isAvailableIn(getPokemon(parent), gameId); parent = parentKeyOf(key)) {
    if (!evolvesIn(key, gameId)) return null;
    key = parent;
  }
  return breedsIn(key, gameId) ? getPokemon(key) : null;
}

/**
 * Faut-il donner une Pierre Stase au parent pour que l'œuf garde cette forme ? (Forme d'une autre région que le jeu,
 * ou forme classique d'une espèce qui a une forme locale.)
 * @param {Pokemon} egg
 * @param {string} gameId
 * @returns {boolean}
 */
export function needsEverstone(egg, gameId) {
  const native = NATIVE_FORM_REGION[gameId];
  if (egg.isForm) return !!native && egg.region !== native;
  return REGIONAL_FORMS.some(f => f.baseId === egg.baseId && f.region === native && isAvailableIn(getPokemon(f.id), gameId));
}

/**
 * Étapes d'évolution de `from` à `p` si elles sont toutes possibles dans ce jeu (null sinon).
 * @param {Pokemon} from Une pré-évolution de `p`.
 * @param {Pokemon} p
 * @param {string} gameId
 * @returns {{ trade: boolean, wild: boolean, share: number, notes: string[] } | null}
 *   `trade` : une étape demande un échange ; `wild` : un `from` sauvage de ce jeu convient ;
 *   `share` : un individu sur combien convient ; `notes` : conditions à connaître.
 */
export function evolutionPath(from, p, gameId) {
  const path = { trade: false, wild: true, share: 1, notes: [] };
  for (let key = placeKey(p), form = p.key; key !== placeKey(from); key = parentKeyOf(key), form = key) {
    if (!key || !evolvesIn(key, gameId) || !isAvailableIn(getPokemon(form), gameId)) return null;
    path.trade ||= evolvesByTrade(key, gameId);
    path.wild &&= wildEvolvesIn(key, gameId) || from.key === EVOLVING_FORM[key];
    path.share *= evolutionShare(key, form);
    const note = evolutionNote(key, gameId, form);
    if (note) path.notes.push(note);
  }
  return path;
}
