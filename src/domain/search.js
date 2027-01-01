// Recherche d'un Pokémon par son nom ou son numéro : une seule règle pour le Pokédex, le Journal et le choix d'un Pokémon.
/** @import { Pokemon } from '../data/pokedex.js' */
import { getPokemon } from '../data/pokedex.js';
import { normalize } from '../lib/text.js';

// Mots qu'on tape pour une forme sans qu'ils soient écrits dans son nom.
const MALE = '♂ male';
const OTHER_WORDS = /** @type {Array<[RegExp, string]>} */ ([
  [/\balola\b/, 'alolan'],
  [/\bgalar\b/, 'galarian'],
  [/\bhisui\b/, 'hisuian'],
  [/\bpaldea\b/, 'paldean'],
  [/\bgmax\b/, 'gigantamax'],
  [/♀/, '♀ femelle female'],
  [/♂/, MALE]
]);

// La forme de base n'a pas de nom de forme : « Zarbi » est la lettre A, « Flabébé » a une fleur rouge.
const BASE_FORMS = /** @type {Record<string, string>} */ ({
  201: 'a', 386: 'normale', 412: 'plante', 413: 'plante', 422: 'occident', 423: 'occident', 493: 'normal', 550: 'rouge', 585: 'printemps',
  586: 'printemps', 666: 'floraison', 669: 'rouge', 670: 'rouge', 671: 'rouge', 741: 'flamenco', 745: 'diurne', 773: 'normal', 931: 'vert'
});

/** @type {WeakMap<Pokemon, string>} */
const texts = new WeakMap();

/**
 * Texte où chercher un Pokémon : noms français et anglais, numéro et mots équivalents.
 * @param {Pokemon} p
 * @returns {string}
 */
function searchableText(p) {
  let text = texts.get(p);
  if (text === undefined) {
    const words = OTHER_WORDS.filter(([when]) => when.test(p.search)).map(([, w]) => w);
    // Quand la femelle a sa fiche, celle de l'espèce est la fiche du mâle.
    if (getPokemon(`${p.key}-f`)) words.push(MALE);
    if (BASE_FORMS[p.key]) words.push(BASE_FORMS[p.key]);
    text = [p.search, ...words].join(' ');
    texts.set(p, text);
  }
  return text;
}

// « #25 », « n° 25 » et « 0025 » désignent un seul numéro ; « 25 » trouve aussi 125 ou 250, comme un morceau de nom.
const EXACT_NUMBER = /(?:#|n°)\s*0*([1-9]\d*)|\b0+([1-9]\d*)\b/gi;
// Petits mots qu'on tape ou non : « goupix alola », « goupix de alola ».
const LINK_WORDS = new Set(['d', 'de', 'du', 'des', 'l', 'la', 'le', 'les']);

/**
 * Prépare une recherche. Chaque mot tapé doit se trouver dans le nom, le numéro ou les textes ajoutés (surnom,
 * notes d'une capture), dans n'importe quel ordre. Une recherche vide garde tout le monde.
 * @param {string} [query]
 * @returns {(p: Pokemon, ...extra: Array<string | undefined>) => boolean}
 */
export function pokemonSearch(query = '') {
  /** @type {Array<{ id: number, text: string }>} */
  const numbers = [];
  const rest = String(query).replace(EXACT_NUMBER, (typed, afterSign, afterZeros) => {
    numbers.push({ id: Number(afterSign || afterZeros), text: afterZeros ? typed : '' });
    return ' ';
  });
  const typed = normalize(rest).split(' ').filter(Boolean);
  const useful = typed.filter(w => !LINK_WORDS.has(w));
  const words = useful.length ? useful : typed;
  // Parmi plusieurs mots, un mot d'une ou deux lettres (« zarbi b », « ho oh ») doit commencer un mot : ailleurs, il se
  // trouverait presque partout. « male » aussi, sinon « female » le contient.
  const several = words.length + numbers.length > 1;
  const parts = words.map(w => ((several && w.length < 3) || w === 'male' ? ` ${w}` : w));
  return (p, ...extra) => {
    const own = extra.map(normalize).join(' ');
    const text = ` ${searchableText(p)} ${own}`;
    return numbers.every(n => p.id === n.id || (!!n.text && own.includes(n.text))) && parts.every(w => text.includes(w));
  };
}

/**
 * Pokémon trouvés, les plus probables d'abord : le nom exact, puis les noms qui commencent par la recherche, puis
 * ceux qui ont chaque mot en entier (« méganium méga »), puis les autres, dans l'ordre de `list`.
 * @param {Pokemon[]} list
 * @param {string} query
 * @returns {Pokemon[]}
 */
export function searchPokemon(list, query) {
  const matches = pokemonSearch(query);
  const q = normalize(query);
  const typed = q.split(' ');
  /** @param {string} name */
  const hasWords = name => { const words = name.split(' '); return typed.every(w => words.includes(w)); };
  /** @param {Pokemon} p */
  const rank = p => {
    const names = [normalize(p.name), normalize(p.enName)];
    return names.includes(q) ? 0 : names[0].startsWith(q) ? 1 : names[1].startsWith(q) ? 2 : names.some(hasWords) ? 3 : 4;
  };
  return list.filter(p => matches(p))
    .map(p => ({ p, rank: rank(p) }))
    .sort((a, b) => a.rank - b.rank)
    .map(r => r.p);
}

/**
 * Lettres à changer, ajouter ou retirer pour passer d'un texte à l'autre.
 * @param {string} a
 * @param {string} b
 */
function distance(a, b) {
  let previous = Array.from({ length: b.length + 1 }, (_, j) => j);
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1));
    previous = row;
  }
  return previous[b.length];
}

/** Lettres fausses acceptées : deux, une seule dans un nom court (sinon, tout se ressemblerait). @param {string} name */
const typosIn = name => (name.length > 5 ? 2 : name.length > 2 ? 1 : 0);

/**
 * Pokémon dont le nom, français ou anglais, ressemble à un nom mal écrit (« dracofeu ») : trois espèces au plus, les plus
 * proches d'abord.
 * @param {Pokemon[]} list
 * @param {string} query
 * @returns {Pokemon[]}
 */
export function closestNames(list, query) {
  const q = normalize(query);
  const close = list
    .map(p => ({ p, gap: Math.min(distance(q, normalize(p.name)), distance(q, normalize(p.enName))) }))
    .filter(c => c.gap <= typosIn(q))
    .sort((a, b) => a.gap - b.gap);
  return close.filter((c, i) => close.findIndex(o => o.p.id === c.p.id) === i).slice(0, 3).map(c => c.p);
}
