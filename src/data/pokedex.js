import raw from './pokedex.json';
import { REGIONAL_FORMS } from './forms.js';
import { FORM_PARENTS } from './evolutions.js';
import { REGION_BY_ID, SPRITES, STARTER_IDS, SHINY_LOCKED_IDS, SHINY_LOCKED_KEYS, regionForId, genForId } from './constants.js';
import { GAMES, GAME_BY_ID, MEGA_GAMES, GMAX_GAMES } from './games.js';
import { VARIANT_PLACES } from './variantPlaces.js';
import { frSpaces } from '../lib/format.js';
import { normalize } from '../lib/text.js';

/**
 * Pokémon de l'application : espèce, forme régionale ou variante.
 * @typedef {object} Pokemon
 * @property {string} key Clé de sauvegarde (« 25 », « 37-alola », « v-charizard-mega-x »…), à ne jamais changer.
 * @property {number} id Numéro du Pokédex national.
 * @property {number} baseId Numéro de l'espèce de base.
 * @property {number} pokeId Identifiant PokéAPI (sprites, artworks).
 * @property {string} name Nom français.
 * @property {string} enName
 * @property {string[]} types
 * @property {string} region
 * @property {number} gen
 * @property {boolean} isForm Forme régionale.
 * @property {boolean} isVariant Méga, Gigamax, forme alternative ou femelle.
 * @property {'mega' | 'gmax' | 'form' | 'gender'} [variantKind]
 * @property {string} [spritePath]
 * @property {boolean} [hasArtwork]
 * @property {boolean} isStarter
 * @property {boolean} isLegendary
 * @property {boolean} isMythical
 * @property {boolean} isBaby
 * @property {boolean} canBreed
 * @property {boolean} isShinyLocked
 * @property {string} search Texte de recherche normalisé.
 */

/**
 * Espèce de pokedex.json : `g` femelle différente (son identifiant PokéAPI, ou 1 si elle partage celui de l'espèce), `l` légendaire, `m` fabuleux, `b` bébé, `ne` ne se reproduit pas, `f` pré-évolution.
 * @typedef {{ id: number, n: string, e: string, t: string[], g?: number, l?: number, m?: number, b?: number, ne?: number, f?: number }} RawSpecies
 */
/** @type {Map<number, RawSpecies>} */
const speciesById = new Map(raw.species.map(s => [s.id, s]));

const PUNCTUATED = /[-.:'’]/;
/** Noms, numéro et identifiant PokéAPI (« venusaur-gmax ») ; les noms à ponctuation se cherchent aussi d'un bloc (« hooh », « porygonz »). */
const searchText = (p, slug = '') => normalize([p.name, p.enName, slug, p.baseId].join(' ')) +
  [p.name, p.enName].filter(n => PUNCTUATED.test(n)).map(n => ` ${normalize(n).replace(/ /g, '')}`).join('');

/** Métamorph fait pondre les autres, mais aucun œuf ne donne un Métamorph. */
const DITTO = 132;

/** @returns {Pokemon} */
const build = (base, extra, slug) => {
  const p = {
    ...base,
    isStarter: STARTER_IDS.has(base.baseId),
    isLegendary: !!extra.l,
    isMythical: !!extra.m,
    isBaby: !!extra.b,
    canBreed: !extra.ne && !extra.l && !extra.m && base.baseId !== DITTO,
    isShinyLocked: SHINY_LOCKED_IDS.has(base.baseId) || SHINY_LOCKED_KEYS.has(base.key)
  };
  p.search = searchText(p, slug);
  return p;
};

const species = raw.species.map(s => build({
  key: String(s.id), id: s.id, baseId: s.id, pokeId: s.id,
  name: s.n, enName: s.e, types: s.t,
  region: regionForId(s.id), gen: genForId(s.id),
  isForm: false, isVariant: false
}, s));

// Nom officiel anglais des formes régionales : « Alolan Raichu », « Paldean Tauros (Blaze Breed) ».
const ENGLISH_REGION = { alola: 'Alolan', galar: 'Galarian', hisui: 'Hisuian', paldea: 'Paldean' };
const ENGLISH_BREED = { combat: 'Combat Breed', blaze: 'Blaze Breed', aqua: 'Aqua Breed' };
const englishForm = (f, base) => {
  const breed = ENGLISH_BREED[f.id.split('-')[2]];
  return `${ENGLISH_REGION[f.region]} ${base.e || ''}${breed ? ` (${breed})` : ''}`;
};

/** @type {Map<string, { id: string, p?: number, t?: string[], g?: string[] }>} */
const formData = new Map(raw.forms.map(f => [f.id, f]));
const forms = REGIONAL_FORMS.map(f => {
  const data = formData.get(f.id) || { id: f.id };
  /** @type {Partial<RawSpecies>} */
  const base = speciesById.get(f.baseId) || {};
  return build({
    key: f.id, id: f.baseId, baseId: f.baseId, pokeId: data.p || f.baseId,
    name: f.name, enName: englishForm(f, base), types: data.t || base.t || [],
    region: f.region, gen: REGION_BY_ID[f.region].gen,
    isForm: true, isVariant: false
  }, base);
});

// Formes dont le nom anglais ne se déduit pas mot à mot de l'identifiant.
const ENGLISH_LOOKS = {
  exclamation: '!', question: '?', 'poke-ball': 'Poké Ball', pau: 'Pa\'u', 'pom-pom': 'Pom-Pom', 'family-of-three': 'Family of Three',
  '10-power-construct': '10% Power Construct', '50-power-construct': '50% Power Construct'
};
const ENGLISH_KINDS = { mega: 'Mega ', gmax: 'Gigantamax ' };
/**
 * Nom anglais d'une variante, d'après son identifiant PokéAPI : « raichu-mega-x » → « Mega Raichu X »,
 * « urshifu-rapid-strike-gmax » → « Gigantamax Urshifu (Rapid Strike) », « deerling-autumn » → « Deerling (Autumn) ».
 * @param {{ e: string, c: string }} v
 * @param {Partial<RawSpecies>} base
 * @returns {string}
 */
const englishVariant = (v, base) => {
  const words = v.e.split('-').slice(base.e.split(/[ -]/).length);
  const at = words.indexOf(v.c); // « mega » ou « gmax », suivi de X, Y ou Z s'il y en a plusieurs
  const [look, letter] = at < 0 ? [words, []] : [words.slice(0, at), words.slice(at + 1)];
  const label = ENGLISH_LOOKS[look.join('-')] || look.map(w => w[0].toUpperCase() + w.slice(1)).join(' ');
  return [(ENGLISH_KINDS[v.c] || '') + base.e, ...letter.map(l => l.toUpperCase()), label.length > 1 ? `(${label})` : label].filter(Boolean).join(' ');
};

// Variantes : formes alternatives, Méga-Évolutions, Gigamax et différences mâle/femelle.
const VARIANT_LABELS = { mega: 'Méga', gmax: 'Gigamax', form: 'Forme', gender: 'Femelle' };
const variants = [
  ...(raw.variants || []).map(v => {
    /** @type {Partial<RawSpecies>} */
    const base = speciesById.get(v.b) || {};
    return build({
      key: v.k, id: v.b, baseId: v.b, pokeId: v.p || v.b, spritePath: v.s,
      name: frSpaces(v.n), enName: englishVariant(v, base), types: v.t.length ? v.t : base.t,
      region: regionForId(v.b), gen: genForId(v.b),
      isForm: false, isVariant: true, variantKind: v.c, hasArtwork: !!v.p
    }, base, v.e);
  }),
  ...raw.species.filter(s => s.g).map(s => build({
    key: `${s.id}-f`, id: s.id, baseId: s.id, pokeId: s.g > 1 ? s.g : s.id,
    spritePath: s.g > 1 ? `shiny/${s.g}.png` : `shiny/female/${s.id}.png`,
    name: `${s.n} ♀`, enName: `${s.e} (Female)`, types: s.t,
    region: regionForId(s.id), gen: genForId(s.id),
    isForm: false, isVariant: true, variantKind: 'gender', hasArtwork: s.g > 1
  }, s))
];
export { VARIANT_LABELS };

const order = p => (p.isVariant ? 2 : p.isForm ? 1 : 0);
/** @type {Pokemon[]} */
export const POKEDEX = [...species, ...forms, ...variants].sort((a, b) => a.id - b.id || order(a) - order(b) || a.key.localeCompare(b.key));
export const MAIN_DEX = POKEDEX.filter(p => !p.isVariant);
export const POKEMON_BY_KEY = new Map(POKEDEX.map(p => [p.key, p]));

/** Femelles autrefois présentes deux fois (« Mistigrix Femelle » et « Mistigrix ♀ ») : la clé retirée mène à celle gardée. */
const RENAMED_KEYS = new Map([
  ['v-frillish-female', '592-f'], ['v-jellicent-female', '593-f'], ['v-pyroar-female', '668-f'], ['v-meowstic-female', '678-f'],
  ['v-indeedee-female', '876-f'], ['v-basculegion-female', '902-f'], ['v-oinkologne-female', '916-f']
]);
/**
 * Clé actuelle d'un Pokémon, d'après celle d'une donnée enregistrée par n'importe quelle version de l'app.
 * @param {string | number} key
 * @returns {string}
 */
export const currentKey = key => RENAMED_KEYS.get(String(key)) || String(key);

/** @returns {Pokemon | undefined} */
export const getPokemon = key => POKEMON_BY_KEY.get(currentKey(key));

// La même forme chez la pré-évolution : Florges Bleu → Floette Bleu → Flabébé Bleu.
const alternate = raw.variants.filter(v => v.c === 'form');
const lookOf = v => v.e.split('-').slice(speciesById.get(v.b).e.split(/[ -]/).length).join('-');
const keyByLook = new Map(alternate.map(v => [`${v.b} ${lookOf(v)}`, v.k]));
/** @type {Map<string, string | undefined>} */
const sameFormParents = new Map(alternate.map(v => [v.k, keyByLook.get(`${speciesById.get(v.b).f} ${lookOf(v)}`)]));

/**
 * Clé de la pré-évolution directe (null : aucune).
 * @param {string} key Espèce, forme régionale, ou forme qui a la sienne (les autres viennent de l'espèce).
 * @returns {string | null}
 */
export function parentKeyOf(key) {
  const form = FORM_PARENTS[key] || sameFormParents.get(key);
  if (form) return form;
  const parent = speciesById.get(Number(key))?.f;
  return parent ? String(parent) : null;
}

// Pokémon de chaque jeu : son Pokédex, plus ceux qu'on y obtient sans qu'ils y figurent (pokedex.json, `extra`).
const extra = /** @type {Record<string, number[]>} */ (raw.extra);
const DEX_SETS = Object.fromEntries(GAMES.map(g => [g.id, g.dexes
  ? new Set([...g.dexes.flatMap(d => raw.dexes?.[d] || []), ...(extra[g.id] || [])])
  : null]));
// Espèces dont seule la forme régionale existe dans le jeu.
const REPLACED_SETS = Object.fromEntries(Object.entries(raw.replaced).map(([g, ids]) => [g, new Set(ids)]));

/**
 * Le Pokémon peut-il s'obtenir dans ce jeu (capture, œuf, évolution ou cadeau), sans transfert ?
 * @param {Pokemon} p
 * @param {string | null} [gameId] null ou 'all' : vrai.
 * @returns {boolean}
 */
export function isAvailableIn(p, gameId) {
  if (!gameId || gameId === 'all') return true;
  const game = GAME_BY_ID[gameId];
  if (!game) return true;
  const set = DEX_SETS[gameId];
  if (set && !set.has(p.baseId)) return false;
  // Champions, GO : pas de lieux connus, on se fie à la région de la forme.
  if (p.isForm) return !set || gameId === 'champions' ? game.forms.includes(p.region) : !!formData.get(p.key)?.g?.includes(gameId);
  if (REPLACED_SETS[gameId]?.has(p.baseId)) return false;
  if (p.variantKind === 'mega') return MEGA_GAMES.includes(gameId);
  if (p.variantKind === 'gmax') return GMAX_GAMES.includes(gameId);
  return VARIANT_PLACES[p.key]?.[gameId] !== null; // null : forme absente de ce jeu
}

export const gamesFor = p => GAMES.filter(g => g.dexes && isAvailableIn(p, g.id));

/** Fichier d'un Pokémon chez PokéAPI, le même dans chaque dossier d'images : « shiny/25.png », « female/25.png », « 201-b.png ». */
const imageFile = (p, shiny) => (p?.spritePath || `shiny/${p?.pokeId ?? 0}.png`).slice(shiny ? 0 : 'shiny/'.length);
/** Animations « shiny » restées dans les couleurs normales : Manglouton et les Arceus d'un autre type. */
const MISCOLORED_ANIMATION = /^shiny\/(734|493-\w+)\.png$/;
/** Formes que Pokémon HOME n'a pas en image : Pichu Troizépi et les formes rares des Pokémon thé. */
const NOT_IN_HOME = /(^|\/)(172-spiky-eared|85[45]-antique|1012-artisan|1013-masterpiece)\.png$/;
/**
 * Illustrations officielles à ne jamais montrer : l'image de Pokémon HOME les remplace, en shiny comme en normal (pour
 * que les deux se comparent). Comparées une à une à Pokémon HOME et au petit sprite, qui s'accordent contre elles.
 */
const WRONG_ARTWORK = new Set([
  201, // Zarbi : le dessin est la lettre F, le sprite et la fiche sont le A
  774, 10130, 10131, 10132, 10133, 10134, 10135, // Météno en forme Météore : grisé, alors que son shiny ne change pas
  // Méga-Évolutions de Légendes : Z-A : shiny resté en partie aux couleurs normales, ou d'une autre couleur
  10280, 10288, 10293, 10304, 10305, 10306, 10307, 10310, 10319, 10321, 10325,
  10309, 10318, 10322, 10323 // Méga-Évolutions de Légendes : Z-A sans illustration shiny
].map(String));
/** L'illustration officielle de ce numéro montre-t-elle le bon Pokémon, aux bonnes couleurs ? @param {string} id */
export const hasRightArtwork = id => !WRONG_ARTWORK.has(id);

/** Petit sprite shiny. */
export const spriteUrl = p => `${SPRITES}/pokemon/${imageFile(p, true)}`;
/**
 * Sprite animé, ou null quand il ne montrerait pas les bonnes couleurs. Quelques Pokémon n'en ont pas : voir `imageSources`.
 * @param {Pokemon} p
 * @param {boolean} [shiny]
 * @returns {string | null}
 */
export function animatedUrl(p, shiny = true) {
  const file = imageFile(p, shiny);
  return MISCOLORED_ANIMATION.test(file) ? null : `${SPRITES}/pokemon/other/showdown/${file.replace(/png$/, 'gif')}`;
}
/**
 * Grande image : illustration officielle, ou celle de Pokémon HOME pour les formes et les femelles sans numéro à elles,
 * et quand l'illustration officielle est fausse.
 */
export function artworkUrl(p, shiny = true) {
  const file = imageFile(p, shiny);
  const official = p?.isVariant && !p.hasArtwork ? NOT_IN_HOME.test(file) : hasRightArtwork(String(p?.pokeId));
  return `${SPRITES}/pokemon/other/${official ? 'official-artwork' : 'home'}/${file}`;
}
