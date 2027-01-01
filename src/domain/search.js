// Recherche d'un Pokémon par son nom ou son numéro : une seule règle pour le Pokédex, le Journal et le choix d'un Pokémon.
/** @import { Pokemon } from '../data/pokedex.js' */
import { BASE_FORMS, FORM_WORDS, fullName } from '../data/formNames.js';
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
  [/♂/, MALE],
  // Accord du nom officiel : « Flabébé Bleu » a la Fleur Bleue, « Giratina Originel » est la Forme Originelle.
  [/\bbleu\b/, 'bleue'],
  [/\bblanc\b/, 'blanche'],
  [/\boriginel\b/, 'originelle'],
  [/\beternel\b/, 'eternelle'],
  [/\balternative\b/, 'alternatif']
]);

/**
 * Mots d'un Pokémon, sans accents ni majuscules.
 * @typedef {object} Wording
 * @property {string} text Noms, numéro et mots équivalents, entre deux espaces.
 * @property {string} look Mots de sa forme que sa fiche n'affiche pas (« rouge » pour Flabébé), entre deux espaces.
 * @property {string[]} kinds Mots qui ne disent pas laquelle des formes : « forme », « motif », « fleur »…
 * @property {string[]} begun Ceux de ses noms officiels, reconnus dès leur première lettre (« deoxys f » : Deoxys Forme Normale ; « goupix f » :
 *   Goupix Forme d'Alola).
 * @property {string[]} names Noms entiers : anglais, français, puis français avec la forme de base (« Salarsen Forme Aigüe »).
 */
/** @type {WeakMap<Pokemon, Wording>} */
const wordings = new WeakMap();

/**
 * @param {Pokemon} p
 * @returns {Wording}
 */
function wordingOf(p) {
  let known = wordings.get(p);
  if (!known) {
    // « Motif Rouge » : chaque forme de l'espèce a un motif, mais seule celle de base est rouge.
    const base = normalize(BASE_FORMS[p.baseId]).split(' ');
    const common = FORM_WORDS[p.baseId] ?? (base.length > 1 ? base[0] : '');
    const kinds = ['forme', common];
    const look = normalize(BASE_FORMS[p.key]).split(' ').filter(w => !kinds.includes(w)).join(' ');
    const words = OTHER_WORDS.filter(([when]) => when.test(`${p.search} ${look}`)).map(([, w]) => w);
    // Quand la femelle a sa fiche, celle de l'espèce est la fiche du mâle.
    if (getPokemon(`${p.key}-f`)) words.push(MALE);
    known = {
      text: ` ${[p.search, ...words].join(' ')} `,
      look: ` ${look} `,
      kinds,
      begun: [p.isForm || base.includes('forme') ? 'forme' : '', common],
      names: [p.enName, p.name, fullName(p)].map(normalize)
    };
    wordings.set(p, known);
  }
  return known;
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
  const parts = words.map(w => ({ w, part: (several && w.length < 3) || w === 'male' ? ` ${w}` : w }));
  return (p, ...extra) => {
    const own = extra.map(normalize).join(' ');
    const { text, look, kinds, begun } = wordingOf(p);
    // Un mot que la fiche n'affiche pas se tape depuis son début : « trèf » n'est pas « contrefaçon ».
    const missing = parts.filter(({ w, part }) => !`${text}${own}`.includes(part) && !look.includes(` ${w}`));
    // « Flabébé fleur bleue » : « fleur » ne compte que si un autre mot, en entier, désigne déjà ce Pokémon.
    return numbers.every(n => p.id === n.id || (!!n.text && own.includes(n.text)))
      && missing.every(({ w }) => (w.length > 1 ? kinds : begun).some(k => k.startsWith(w)))
      && (!missing.length || words.some(w => w.length > 2 && `${text}${look}`.includes(` ${w} `)));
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
    // Un mot seul (« rouge ») : les fiches qui l'affichent passent avant la forme de base, qui ne le dit pas.
    const names = wordingOf(p).names.slice(0, typed.length > 1 ? undefined : 2);
    const [english, ...french] = names;
    return q === french[0] || q === english ? 0 : french.some(n => n.startsWith(q)) ? 1 : english.startsWith(q) ? 2 : names.some(hasWords) ? 3 : 4;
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
    .map(p => ({ p, gap: Math.min(...wordingOf(p).names.map(n => distance(q, n))) }))
    .filter(c => c.gap <= typosIn(q))
    .sort((a, b) => a.gap - b.gap);
  return close.filter((c, i) => close.findIndex(o => o.p.id === c.p.id) === i).slice(0, 3).map(c => c.p);
}
