// Recherche d'un Pokémon par son nom ou son numéro : une seule règle pour le Pokédex, le Journal et le choix d'un Pokémon.
/** @import { Pokemon } from '../data/pokedex.js' */
import { normalize } from '../lib/text.js';

// Mots qu'on tape pour une forme sans qu'ils soient écrits dans son nom.
const OTHER_WORDS = /** @type {Array<[RegExp, string]>} */ ([
  [/\balola\b/, 'alolan'],
  [/\bgalar\b/, 'galarian'],
  [/\bhisui\b/, 'hisuian'],
  [/\bpaldea\b/, 'paldean'],
  [/\bgmax\b/, 'gigantamax'],
  [/♀/, '♀ femelle female'],
  [/♂/, '♂ male']
]);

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
    text = [p.search, ...OTHER_WORDS.filter(([when]) => when.test(p.search)).map(([, words]) => words)].join(' ');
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
  // trouverait presque partout.
  const several = words.length + numbers.length > 1;
  const parts = words.map(w => (several && w.length < 3 ? ` ${w}` : w));
  return (p, ...extra) => {
    const own = extra.map(normalize).join(' ');
    const text = ` ${searchableText(p)} ${own}`;
    return numbers.every(n => p.id === n.id || (!!n.text && own.includes(n.text))) && parts.every(w => text.includes(w));
  };
}

/**
 * Pokémon trouvés, les plus probables d'abord : le nom exact, puis les noms qui commencent par la recherche, puis
 * les autres, dans l'ordre de `list`.
 * @param {Pokemon[]} list
 * @param {string} query
 * @returns {Pokemon[]}
 */
export function searchPokemon(list, query) {
  const matches = pokemonSearch(query);
  const q = normalize(query);
  /** @param {Pokemon} p */
  const rank = p => {
    const names = [normalize(p.name), normalize(p.enName)];
    return names.includes(q) ? 0 : names[0].startsWith(q) ? 1 : names[1].startsWith(q) ? 2 : 3;
  };
  return list.filter(p => matches(p))
    .map(p => ({ p, rank: rank(p) }))
    .sort((a, b) => a.rank - b.rank)
    .map(r => r.p);
}
