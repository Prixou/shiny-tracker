// Lignées : pré-évolutions, œuf à faire éclore, évolution possible ou non dans un jeu, espèce à chasser pour une transformation.
/** @import { Pokemon } from '../data/pokedex.js' */
import { SHINY_LOCKED_KEYS } from '../data/constants.js';
import { evolutionNote, evolutionShare, evolvesAs, evolvesByTrade, evolvesIn, EVOLVING_FORM, wildEvolvesIn } from '../data/evolutions.js';
import { NATIVE_FORM_REGION, REGIONAL_FORMS } from '../data/forms.js';
import { getPokemon, isAvailableIn, parentKeyOf, POKEDEX } from '../data/pokedex.js';
import { CHANGES_FORM, formHatchesIn } from '../data/variantPlaces.js';
import { placeKey } from './places.js';

const PHIONE = '489';
const MANAPHY = '490';

/**
 * Autres fiches de la même espèce : formes, Méga-Évolutions, Gigamax, femelle.
 * @param {Pokemon} p
 * @returns {Pokemon[]}
 */
export const otherForms = p => POKEDEX.filter(o => o.baseId === p.baseId && o.key !== p.key);

/**
 * Méga et Gigamax : on chasse l'espèce de base, puis on la transforme.
 * @param {Pokemon} p
 * @returns {Pokemon}
 */
export const huntedSpecies = p => (p.variantKind === 'mega' || p.variantKind === 'gmax' ? getPokemon(p.baseId) || p : p);

/**
 * Méga et Gigamax : parmi les options de l'espèce de base, celles des jeux où la transformation existe.
 * @template {{ game: string }} T
 * @param {Pokemon} p
 * @param {T[]} options
 * @returns {T[]}
 */
export const whereItTransforms = (p, options) => (huntedSpecies(p) === p ? options : options.filter(o => isAvailableIn(p, o.game)));

/**
 * Forme que rien n'annonce avant l'évolution (motif de Prismillon, crème de Charmilly…) : elle vient de la pré-évolution de son espèce.
 * Pas celles qu'un objet change ensuite (Silvallié), ni les individus à part, jamais shiny (Floette Éternel).
 * @param {Pokemon} p
 */
const decidedLate = p => p.variantKind === 'form' && !CHANGES_FORM.has(p.baseId) && !SHINY_LOCKED_KEYS.has(p.key);

/** Évolutions directes par clé, sans les femelles (evolutionsOf). @type {Map<string, string[]>} */
const CHILDREN = new Map(Object.entries(EVOLVING_FORM).map(([key, form]) => [form, [key]]));
for (const p of POKEDEX) {
  const parent = p.variantKind !== 'gender' && (parentKeyOf(p.key) || (decidedLate(p) && parentKeyOf(placeKey(p))));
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

/** Évolutions de l'espèce qui n'ont pas la forme de `p` : Papilord pour Cheniti Sable. @param {Pokemon} p @param {Pokemon[]} next Celles de sa forme. */
const plainEvolutions = (p, next) => (CHILDREN.get(placeKey(p)) || []).map(getPokemon)
  .filter(q => !q.isVariant && !EVOLVING_FORM[q.key] && !next.some(x => x.baseId === q.baseId));

/**
 * Évolutions directes d'un Pokémon. Une forme donne la même forme. Une femelle au physique différent donne la femelle de son
 * évolution ; si seule l'évolution se distingue, les deux sont possibles, sauf genre connu.
 * @param {Pokemon | null | undefined} p
 * @param {'' | 'm' | 'f'} [gender] Genre de l'exemplaire.
 * @returns {Pokemon[]}
 */
export function evolutionsOf(p, gender = '') {
  if (!p || SHINY_LOCKED_KEYS.has(p.key)) return [];
  const isFemale = p.variantKind === 'gender';
  const own = (CHILDREN.get(p.isVariant && !isFemale ? p.key : placeKey(p)) || []).map(getPokemon);
  return (p.variantKind === 'form' ? [...own, ...plainEvolutions(p, own)] : own).filter(q => evolvesAs(q.key, gender)).flatMap(q => {
    const female = getPokemon(`${q.key}-f`);
    if (!female) return [q];
    if (isFemale || gender === 'f') return [female];
    return gender === 'm' || getPokemon(`${placeKey(p)}-f`) ? [q] : [q, female];
  });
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
 * @returns {{ trade: boolean, wild: boolean, share: number, notes: string[], rare: string[] } | null}
 *   `trade` : une étape demande un échange ; `wild` : un `from` sauvage de ce jeu convient ;
 *   `share` : un individu sur combien convient ; `notes` : conditions à connaître ; `rare` : celles qui expliquent `share`.
 */
export function evolutionPath(from, p, gameId) {
  const path = { trade: false, wild: true, share: 1, notes: [], rare: [] };
  for (let key = placeKey(p), form = p.key; key !== placeKey(from); key = parentKeyOf(key), form = key) {
    if (!key || !evolvesIn(key, gameId) || !isAvailableIn(getPokemon(form), gameId)) return null;
    path.trade ||= evolvesByTrade(key, gameId);
    path.wild &&= wildEvolvesIn(key, gameId) || from.key === EVOLVING_FORM[key];
    const share = evolutionShare(key, form);
    const note = evolutionNote(key, gameId, form);
    path.share *= share;
    if (note) path.notes.push(note);
    if (note && share > 1) path.rare.push(note);
  }
  return path;
}
