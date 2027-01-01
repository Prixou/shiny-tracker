// Filtres et tri du Pokédex shiny.
/** @import { Catch, PokemonList, Wishlist } from './types.js' */
/** @import { Pokemon } from '../data/pokedex.js' */
import { POKEDEX, MAIN_DEX, isAvailableIn } from '../data/pokedex.js';
import { GAME_BY_ID, gamesOnPlatform, isLockedIn } from '../data/games.js';
import { collator, normalize } from '../lib/text.js';
import { pokemonSearch } from './search.js';

export const CATEGORIES = [
  { id: 'legendary', label: 'Légendaires', test: p => p.isLegendary },
  { id: 'mythical', label: 'Fabuleux', test: p => p.isMythical },
  { id: 'starter', label: 'Starters', test: p => p.isStarter },
  { id: 'baby', label: 'Bébés', test: p => p.isBaby },
  { id: 'form', label: 'Formes régionales', test: p => p.isForm },
  { id: 'variant', label: 'Variantes', test: p => p.isVariant && p.variantKind !== 'mega' && p.variantKind !== 'gmax' },
  { id: 'mega', label: 'Méga-Évolutions', test: p => p.variantKind === 'mega' },
  { id: 'gmax', label: 'Gigamax', test: p => p.variantKind === 'gmax' },
  { id: 'locked', label: 'Shiny Lock', test: p => p.isShinyLocked }
];
const VARIANT_CATS = ['variant', 'mega', 'gmax'];

export const SORTS = [
  { id: 'id', label: 'N° du Pokédex' },
  { id: 'name', label: 'Nom (A → Z)' },
  { id: 'recent', label: 'Capture la plus récente' },
  { id: 'encounters', label: 'Nombre de rencontres' },
  { id: 'copies', label: 'Nombre d\'exemplaires' }
];

/**
 * Filtres du Pokédex (mémorisés dans l'interface).
 * @typedef {object} DexFilters
 * @property {'all' | 'caught' | 'missing' | 'wish'} status
 * @property {string[]} regions
 * @property {string[]} types Deux au plus (double type).
 * @property {string} game 'all', 'mine' (mes jeux), 'platform:<console>' ou un identifiant de jeu.
 * @property {string} method Méthode de capture d'un exemplaire obtenu.
 * @property {string} [hunt] Méthode de chasse « jeu|méthode » : Pokémon qu'on peut chasser ainsi dans ce jeu ('all' sinon).
 * @property {string} ball
 * @property {string[]} categories
 * @property {string[]} lists
 * @property {'id' | 'name' | 'recent' | 'encounters' | 'copies'} sort
 */

/** @type {DexFilters} */
export const DEFAULT_FILTERS = { status: 'all', regions: [], types: [], game: 'all', method: 'all', hunt: 'all', ball: 'all', categories: [], lists: [], sort: 'id' };

/**
 * Jeu précis choisi dans le filtre (null pour « tous », « mes jeux » ou une console).
 * @param {string} game
 * @returns {string | null}
 */
export const singleGame = game => (game !== 'all' && game !== 'mine' && !game.startsWith('platform:') ? game : null);

/**
 * Nombre de filtres actifs (hors statut et tri).
 * @param {DexFilters} f
 * @returns {number}
 */
export const countActive = f => f.regions.length + f.types.length + f.categories.length + f.lists.length +
  Number(f.game !== 'all') + Number(f.method !== 'all') + Number(!!f.hunt && f.hunt !== 'all') + Number(f.ball !== 'all');

/**
 * Filtres encore valables : une liste supprimée, « mes jeux » vidé dans les réglages ou un jeu sans Pokédex connu
 * (Pokémon GO) n'a plus d'effet (sans cela, le Pokédex resterait vide ou garderait un filtre fantôme).
 * @param {DexFilters} filters
 * @param {{ lists: PokemonList[], myGames?: string[] }} context
 * @returns {DexFilters}
 */
export function usableFilters(filters, { lists, myGames }) {
  const kept = filters.lists.filter(id => lists.some(l => l.id === id));
  const noDex = id => !!GAME_BY_ID[id] && !GAME_BY_ID[id].dexes;
  const game = (filters.game === 'mine' && !myGames?.length) || noDex(filters.game) ? 'all' : filters.game;
  return kept.length === filters.lists.length && game === filters.game ? filters : { ...filters, lists: kept, game };
}

/**
 * Nom entier, à la casse, aux accents, aux traits d'union et à l'ordre des mots près : la lettre et le signe comptent
 * (« Zarbi D », « Zarbi ! »).
 * @param {string} name
 * @returns {string}
 */
const fullName = name => normalize(name).split(' ').sort().join(' ') + name.replace(/[^!?]/g, '');

/**
 * Pokémon affichés pour des filtres, une recherche et l'état de la collection.
 * Les réglages « variantes masquées » et « masquer les Shiny Lock » allègent la liste, mais ne cachent jamais ce que
 * l'utilisateur a capturé, mis en objectif ou rangé dans la liste choisie.
 * `huntKeys` : Pokémon de la méthode choisie dans `filters.hunt` (vide tant que les lieux ne sont pas chargés).
 * @param {{ filters: DexFilters, query?: string, shinies: Record<string, Catch>, catchesByKey: Record<string, Catch[]>, wishlist: Wishlist, lists: PokemonList[], hideLocked?: boolean, showVariants?: boolean, myGames?: string[], huntKeys?: Set<string> | null }} input
 * @returns {Pokemon[]}
 */
export function filterPokedex({ filters, query = '', shinies, catchesByKey, wishlist, lists, hideLocked, showVariants, myGames, huntKeys = null }) {
  const hunt = filters.hunt && filters.hunt !== 'all';
  const platform = filters.game.startsWith('platform:') ? filters.game.slice(9) : null;
  const game = singleGame(filters.game);
  // Pokémon GO et « Autre » n'ont pas de Pokédex connu : ils ne disent rien de ce qu'on peut y obtenir, donc ne comptent pas.
  const myKnownGames = filters.game === 'mine' ? (myGames || []).filter(id => GAME_BY_ID[id]?.dexes) : [];
  const platformGames = platform ? gamesOnPlatform(platform).map(g => g.id) : myKnownGames.length ? myKnownGames : null;
  const cats = CATEGORIES.filter(c => filters.categories.includes(c.id));
  const selectedLists = lists.filter(l => filters.lists.includes(l.id));
  /** @param {Pokemon} p */
  const inLists = p => selectedLists.some(l => l.keys[p.key]);
  const showLocked = !hideLocked || filters.categories.includes('locked');
  const withVariants = showVariants || filters.categories.some(c => VARIANT_CATS.includes(c)) || showsOwnPokemon(filters, selectedLists);
  const matches = pokemonSearch(query);
  // Variantes masquées : une recherche qui nomme une variante (« mega dracaufeu ») la montre, si l'espèce n'y répond pas
  // déjà ou si c'est son nom exact.
  const found = withVariants || !query.trim() ? null : new Set(MAIN_DEX.filter(p => matches(p)).map(p => p.baseId));
  const asked = fullName(query);
  /** @param {Pokemon} p */
  const isNamed = p => fullName(p.name) === asked || fullName(p.enName) === asked;

  const out = POKEDEX.filter(p => {
    const rec = shinies[p.key];
    // Méthode choisie : la forme qu'un jeu a à la place de l'espèce (Bargantua Blanc) s'affiche, variantes masquées ou non.
    const inHunt = hunt && huntKeys?.has(p.key);
    if (p.isVariant && !withVariants && !inHunt && (!found || (found.has(p.baseId) && !isNamed(p)))) return false;
    if (filters.status === 'caught' && !rec) return false;
    if (filters.status === 'missing' && rec) return false;
    if (filters.status === 'wish' && !wishlist[p.key]) return false;
    if (!showLocked && !rec && !wishlist[p.key] && !inLists(p) && isLockedIn(p, game)) return false;
    if (filters.regions.length && !filters.regions.includes(p.region)) return false;
    if (filters.types.length && !filters.types.every(t => p.types.includes(t))) return false;
    if (game && !isAvailableIn(p, game)) return false;
    if (platformGames && !platformGames.some(g => isAvailableIn(p, g) && (rec || !isLockedIn(p, g)))) return false;
    if (filters.method !== 'all' && !(catchesByKey[p.key] || []).some(c => c.method === filters.method)) return false;
    if (hunt && !inHunt) return false;
    if (filters.ball !== 'all' && !(catchesByKey[p.key] || []).some(c => c.ball === filters.ball)) return false;
    if (selectedLists.length && !inLists(p)) return false;
    if (cats.length && !cats.some(c => c.test(p))) return false;
    return matches(p);
  });
  if (filters.sort === 'name') out.sort((a, b) => collator.compare(a.name, b.name));
  // Sans date : après les shiny datés, avant les Pokémon non capturés.
  if (filters.sort === 'recent') out.sort((a, b) => (shinies[b.key]?.timestamp ?? -1) - (shinies[a.key]?.timestamp ?? -1));
  if (filters.sort === 'encounters') out.sort((a, b) => (shinies[b.key]?.count || 0) - (shinies[a.key]?.count || 0));
  if (filters.sort === 'copies') out.sort((a, b) => (catchesByKey[b.key]?.length || 0) - (catchesByKey[a.key]?.length || 0));
  return out;
}

/**
 * Ces filtres portent-ils sur les Pokémon de l'utilisateur : captures, objectifs ou liste choisie ?
 * @param {DexFilters} filters
 * @param {PokemonList[]} selectedLists
 * @returns {boolean}
 */
function showsOwnPokemon(filters, selectedLists) {
  return filters.status === 'caught' || filters.status === 'wish' || filters.method !== 'all' || filters.ball !== 'all' || selectedLists.length > 0;
}
