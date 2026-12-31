import raw from './pokedex.json';
import { REGIONAL_FORMS } from './forms.js';
import { FORM_PARENTS } from './evolutions.js';
import { REGION_BY_ID, SPRITES, STARTER_IDS, SHINY_LOCKED_IDS, SHINY_LOCKED_KEYS, regionForId, genForId } from './constants.js';
import { GAMES, GAME_BY_ID, MEGA_GAMES, GMAX_GAMES } from './games.js';
import { normalize } from '../lib/text.js';

/**
 * Pokémon de l'application : espèce, forme régionale ou variante.
 * @typedef {object} Pokemon
 * @property {string} key Clé de sauvegarde (« 25 », « 37-alola », « 6-mega-x »…), à ne jamais changer.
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
 * Espèce de pokedex.json : `g` femelle différente, `l` légendaire, `m` fabuleux, `b` bébé, `ne` ne se reproduit pas, `f` pré-évolution.
 * @typedef {{ id: number, n: string, e: string, t: string[], g?: number, l?: number, m?: number, b?: number, ne?: number, f?: number }} RawSpecies
 */
/** @type {Map<number, RawSpecies>} */
const speciesById = new Map(raw.species.map(s => [s.id, s]));

const PUNCTUATED = /[-.:'’]/;
/** Nom, nom anglais et numéro ; les noms à ponctuation se cherchent aussi d'un bloc (« hooh », « porygonz »). */
const searchText = p => normalize([p.name, p.enName, p.baseId].join(' ')) +
  [p.name, p.enName].filter(n => PUNCTUATED.test(n)).map(n => ` ${normalize(n).replace(/ /g, '')}`).join('');

/** @returns {Pokemon} */
const build = (base, extra) => {
  const p = {
    ...base,
    isStarter: STARTER_IDS.has(base.baseId),
    isLegendary: !!extra.l,
    isMythical: !!extra.m,
    isBaby: !!extra.b,
    canBreed: !extra.ne && !extra.l && !extra.m,
    isShinyLocked: SHINY_LOCKED_IDS.has(base.baseId) || SHINY_LOCKED_KEYS.has(base.key)
  };
  p.search = searchText(p);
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

// Variantes : formes alternatives, Méga-Évolutions, Gigamax et différences mâle/femelle.
const VARIANT_LABELS = { mega: 'Méga', gmax: 'Gigamax', form: 'Forme', gender: 'Femelle' };
const variants = [
  ...(raw.variants || []).map(v => {
    /** @type {Partial<RawSpecies>} */
    const base = speciesById.get(v.b) || {};
    return build({
      key: v.k, id: v.b, baseId: v.b, pokeId: v.p || v.b, spritePath: v.s,
      name: v.n, enName: v.e.replace(/-/g, ' '), types: v.t.length ? v.t : base.t,
      region: regionForId(v.b), gen: genForId(v.b),
      isForm: false, isVariant: true, variantKind: v.c, hasArtwork: !!v.p
    }, base);
  }),
  ...raw.species.filter(s => s.g).map(s => build({
    key: `${s.id}-f`, id: s.id, baseId: s.id, pokeId: s.id, spritePath: `shiny/female/${s.id}.png`,
    name: `${s.n} ♀`, enName: `${s.e} female`, types: s.t,
    region: regionForId(s.id), gen: genForId(s.id),
    isForm: false, isVariant: true, variantKind: 'gender', hasArtwork: false
  }, s))
];
export { VARIANT_LABELS };

const order = p => (p.isVariant ? 2 : p.isForm ? 1 : 0);
/** @type {Pokemon[]} */
export const POKEDEX = [...species, ...forms, ...variants].sort((a, b) => a.id - b.id || order(a) - order(b) || a.key.localeCompare(b.key));
export const MAIN_DEX = POKEDEX.filter(p => !p.isVariant);
export const POKEMON_BY_KEY = new Map(POKEDEX.map(p => [p.key, p]));
/** @returns {Pokemon | undefined} */
export const getPokemon = key => POKEMON_BY_KEY.get(String(key));

/**
 * Clé de la pré-évolution directe (null : aucune).
 * @param {string} key Espèce ou forme régionale.
 * @returns {string | null}
 */
export function parentKeyOf(key) {
  if (FORM_PARENTS[key]) return FORM_PARENTS[key];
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
  return true;
}

export const gamesFor = p => GAMES.filter(g => g.dexes && isAvailableIn(p, g.id));

export const spriteUrl = p => (p?.spritePath ? `${SPRITES}/pokemon/${p.spritePath}` : `${SPRITES}/pokemon/shiny/${p?.pokeId ?? 0}.png`);
export const normalSpriteUrl = p => (p?.spritePath ? `${SPRITES}/pokemon/${p.spritePath.replace(/^shiny\//, '')}` : `${SPRITES}/pokemon/${p?.pokeId ?? 0}.png`);
export const animatedUrl = (p, shiny = true) => `${SPRITES}/pokemon/other/showdown/${shiny ? 'shiny/' : ''}${p?.pokeId ?? 0}.gif`;
export function artworkUrl(p, shiny = true) {
  if (p?.variantKind === 'gender') return `${SPRITES}/pokemon/other/home/${shiny ? 'shiny/' : ''}female/${p.baseId}.png`;
  if (p?.isVariant && !p.hasArtwork) return shiny ? spriteUrl(p) : normalSpriteUrl(p);
  return `${SPRITES}/pokemon/other/official-artwork/${shiny ? 'shiny/' : ''}${p?.pokeId ?? 0}.png`;
}
// Les sprites « pixel art » n'existent qu'en petite taille : on les agrandit sans lissage.
export const isPixelArtwork = p => !!(p?.isVariant && !p.hasArtwork && p.variantKind !== 'gender');
