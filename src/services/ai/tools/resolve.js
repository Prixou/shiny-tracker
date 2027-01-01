// Jeux, régions, types, méthodes, Balls et consoles cités par le modèle : par identifiant, nom français ou anglais,
// abrégé ou version (« Violet »). Un nom inconnu lève une erreur qui donne les valeurs possibles, pour que le modèle se corrige.
/** @import { Game } from '../../../data/games.js' */
/** @import { Method } from '../../../data/methods.js' */
import { GAMES } from '../../../data/games.js';
import { METHODS, gameMethods } from '../../../data/methods.js';
import { POKE_BALLS, POKEMON_TYPES, REGIONS } from '../../../data/constants.js';
import { captureMethods } from '../../../domain/catchOrigin.js';
import { withPoint } from '../../../lib/format.js';
import { normalize } from '../../../lib/text.js';

/**
 * @template T
 * @typedef {{ item: T, id: string, label: string, names: string[] }} Choice `names` : tout ce qui désigne la valeur.
 */

// Mots sans intérêt pour reconnaître un nom : « Pokémon Écarlate et Violet », « région de Kanto », « type Feu ».
const STOP = new Set(['pokemon', 'version', 'versions', 'et', 'and', 'the', 'de', 'du', 'des', 'la', 'le', 'les', 'l', 'd', 'region', 'type', 'jeu', 'jeux', 'console', 'nintendo', 'new']);
const words = text => normalize(text).split(' ').filter(w => w && !STOP.has(w));
const compact = text => words(text).join('');
/** Nom sans sa précision entre parenthèses. @param {string} name */
export const bare = name => name.replace(/\s*\(.*\)$/, '');

/** Mots proches : identiques, abrégé d'au moins 3 lettres (« ami » → « amis »), ou même début (« électrique » → « Électrik »). */
const similar = (a, b) => a === b || (a.length >= 3 && b.startsWith(a)) || (a.length >= 5 && a.slice(0, 5) === b.slice(0, 5));

/** Le texte n'est-il fait que de ces noms ? (« Diamant et Perle », « sv (ÉV) ») */
const madeOf = (text, names) => [...names].sort((a, b) => b.length - a.length).reduce((rest, n) => (n ? rest.replaceAll(n, '') : rest), text) === '';

/**
 * Nom exact, sinon plusieurs noms à la suite, sinon mots proches.
 * @template T
 * @param {string} query
 * @param {Array<Choice<T>>} choices
 * @returns {Array<Choice<T>>}
 */
function search(query, choices) {
  const text = compact(query);
  if (!text) return [];
  const exact = choices.filter(c => c.names.some(n => compact(n) === text));
  if (exact.length) return exact;
  const composed = choices.filter(c => madeOf(text, c.names.map(compact)));
  if (composed.length || text.length < 3) return composed;
  return choices.filter(c => {
    const known = c.names.flatMap(n => words(bare(n)));
    return words(query).every(w => known.some(k => similar(w, k)));
  });
}

/**
 * Valeurs désignées par un texte (une précision entre parenthèses est ignorée si elle ne dit rien : « Violet (Switch) »).
 * @template T
 * @param {string} query
 * @param {Array<Choice<T>>} choices
 * @returns {Array<Choice<T>>}
 */
export function matching(query, choices) {
  const found = search(query, choices);
  return found.length || bare(query) === query ? found : search(bare(query), choices);
}

const listed = choices => choices.map(c => `${c.id} (${c.label})`).join(', ');

/**
 * @template T
 * @param {string} query
 * @param {Array<Choice<T>>} choices
 * @param {{ unknown: string, vague: string }} text Débuts des messages d'erreur : « Jeu inconnu », « Jeu à préciser ».
 * @returns {T}
 */
export function pick(query, choices, { unknown, vague }) {
  const found = matching(String(query ?? ''), choices);
  if (found.length === 1) return found[0].item;
  throw new Error(found.length
    ? `${vague} : « ${query} » peut être ${listed(found)}.`
    : `${unknown} : « ${query} ». Valeurs possibles : ${listed(choices)}.`);
}

/* ---------- Jeux ---------- */
// Autres noms ; pour un jeu à plusieurs versions, dans l'ordre de `versions`.
const GAME_ALIASES = {
  za: ['Legends Z-A', 'Mega Dimension'],
  sv: ['Scarlet', 'Violet'],
  pla: ['Arceus', 'Legends Arceus'],
  bdsp: ['Brilliant Diamond', 'Shining Pearl'],
  swsh: ['Sword', 'Shield'],
  letsgo: ['Let\'s Go Pikachu', 'Let\'s Go Eevee'],
  usum: ['Ultra Sun', 'Ultra Moon'],
  sm: ['Sun', 'Moon'],
  oras: ['Omega Ruby', 'Alpha Sapphire'],
  b2w2: ['Black 2', 'White 2'],
  bw: ['Black', 'White'],
  hgss: ['Or HeartGold', 'Argent SoulSilver'],
  dpp: ['Diamond', 'Pearl', 'Platinum'],
  rse: ['Ruby', 'Sapphire', 'Emerald'],
  frlg: ['FireRed', 'LeafGreen'],
  gsc: ['Gold', 'Silver', 'Crystal'],
  rbj: ['Red', 'Blue', 'Yellow']
};
/** @type {Array<Choice<Game>>} */
const GAME_CHOICES = GAMES.map(g => ({ item: g, id: g.id, label: g.short, names: [g.id, g.short, g.name, bare(g.name), ...(g.versions || []), ...bare(g.name).split(' / '), ...(GAME_ALIASES[g.id] || [])] }));

/**
 * @param {string} query
 * @returns {Game}
 */
export const resolveGame = query => pick(query, GAME_CHOICES, { unknown: 'Jeu inconnu', vague: 'Jeu à préciser' });

/**
 * Version nommée (« Violet », « Pokémon Sword »), undefined si c'est le jeu entier.
 * @param {string} query
 * @param {Game} game
 * @returns {string | undefined}
 */
export function resolveVersion(query, game) {
  const text = compact(bare(query));
  return game.versions?.find((v, i) => [v, GAME_ALIASES[game.id]?.[i]].some(name => compact(name) === text));
}

/* ---------- Régions et types ---------- */
const REGION_CHOICES = REGIONS.map(r => ({ item: r, id: r.id, label: r.name, names: [r.id, r.name, `génération ${r.gen}`, `${r.gen}e génération`, `gen ${r.gen}`, `${r.gen}G`] }));
/** @param {string} query */
export const resolveRegion = query => pick(query, REGION_CHOICES, { unknown: 'Région inconnue', vague: 'Région à préciser' });

const TYPE_ALIASES = { psychic: ['Psychique'], flying: ['Volant'], ghost: ['Fantôme'] };
const TYPE_CHOICES = POKEMON_TYPES.map(t => ({ item: t, id: t.id, label: t.name, names: [t.id, t.name, ...(TYPE_ALIASES[t.id] || [])] }));
/** @param {string} query */
export const resolveType = query => pick(query, TYPE_CHOICES, { unknown: 'Type inconnu', vague: 'Type à préciser' });

/* ---------- Méthodes ---------- */
const METHOD_ALIASES = {
  masuda: ['Œufs Masuda'],
  egg: ['Œuf', 'Reproduction', 'Élevage'],
  wild: ['Pleine chance', 'Full odds'],
  reset: ['SR'],
  sos: ['Appel à l\'aide', 'Chaîne SOS'],
  raid: ['Raid Téracristal', 'Raid Dynamax'],
  dynamax: ['Dynamax Adventures', 'Aventure Dynamax'],
  sv_wild: ['Sandwich'],
  za_fasttravel: ['Fast travel', 'Voyage rapide'],
  go_standard: ['Standard', 'Sauvage'],
  go_boosted: ['Boosté'],
  go_cday: ['Journée Communauté'],
  go_raid: ['Raid'],
  other: ['Autre', 'Échange', 'Inconnue']
};
const methodChoice = m => ({ item: m, id: m.id, label: m.name, names: [m.id, m.name, bare(m.name), ...(METHOD_ALIASES[m.id] || [])] });
// « Autre / taux personnalisé » : aucun taux connu, donc jamais proposée comme chasse.
const huntable = methods => methods.filter(m => m.id !== 'other').map(methodChoice);
const ALL_METHODS = huntable(METHODS);

/**
 * Méthodes de chasse d'un jeu, pour un message : « radar (Poké Radar), masuda (Méthode Masuda) ».
 * @param {Game} game
 * @returns {string}
 */
export const methodsText = game => listed(huntable(gameMethods(game.id)));

/**
 * @param {string} query
 * @param {Game} game Seules ses méthodes sont acceptées.
 * @param {{ other?: boolean }} [options] `other` : pour une capture, accepte aussi « Distribution » et « Autre » (échange…).
 * @returns {Method}
 */
export function resolveMethod(query, game, { other: withOther = false } = {}) {
  const choices = withOther ? captureMethods(game.id).map(methodChoice) : huntable(gameMethods(game.id));
  if (!choices.length) throw new Error(withPoint(`L'app ne connaît aucune méthode de chasse dans ${game.short}`));
  if (!matching(String(query ?? ''), choices).length) {
    const [other] = matching(String(query ?? ''), ALL_METHODS);
    if (other) throw new Error(`${withPoint(`« ${other.label} » n'existe pas dans ${game.short}`)} Méthodes de ce jeu : ${listed(choices)}.`);
  }
  return pick(query, choices, { unknown: 'Méthode inconnue', vague: 'Méthode à préciser' });
}

/* ---------- Balls et consoles ---------- */
const BALL_CHOICES = POKE_BALLS.map(b => ({ item: b, id: b.id, label: b.name, names: [b.id, b.name, bare(b.name)] }));
// Légendes Arceus a ses propres Balls (`hisui`), absentes des autres jeux : « Hyper Ball » y désigne la sienne.
const ballsOf = game => BALL_CHOICES.filter(c => ('hisui' in c.item) === (game?.id === 'pla'));
/**
 * @param {string} query
 * @param {Game} [game] Jeu de la capture : ses Balls passent d'abord.
 */
export function resolveBall(query, game) {
  const own = ballsOf(game);
  return pick(query, search(String(query ?? ''), own).length ? own : BALL_CHOICES, { unknown: 'Ball inconnue', vague: 'Ball à préciser' });
}

const PLATFORM_CHOICES = [
  { id: 'switch', label: 'Switch', names: ['Switch', 'Switch 2', 'Switch Lite'] },
  { id: '3ds', label: '3DS', names: ['3DS', '2DS', '3DS XL', '2DS XL'] },
  { id: 'ds', label: 'DS', names: ['DS', 'DSi', 'DS Lite'] },
  { id: 'gba', label: 'GBA', names: ['GBA', 'Game Boy Advance', 'Game Boy Advance SP'] }
].map(c => ({ item: c, ...c }));
/**
 * @param {string} query
 * @returns {{ id: string, label: string }}
 */
export const resolvePlatform = query => pick(query, PLATFORM_CHOICES, { unknown: 'Console inconnue', vague: 'Console à préciser' });
