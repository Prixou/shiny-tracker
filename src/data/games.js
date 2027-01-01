import { frFields } from '../lib/format.js';
import { normalize } from '../lib/text.js';
import { femaleShare } from './females.js';
import { isDullUnown } from './variantPlaces.js';

// Jeux suivis. `base` = taux de base (1/x), `charm` = tirages ajoutés par le Charme Chroma (0 = absent),
// `dexes` = Pokédex régionaux PokéAPI définissant les Pokémon disponibles (null = tous),
// `forms` = régions dont les formes régionales sont présentes, `methods` = méthodes proposées.
/**
 * Jeu suivi.
 * @typedef {object} Game
 * @property {string} id
 * @property {'switch' | '3ds' | 'ds' | 'gba' | 'gb' | 'mobile' | 'other'} platform
 * @property {string} name
 * @property {string} short Nom court (puces, listes).
 * @property {string} icon
 * @property {number} gen
 * @property {number} base Taux de base (1/x).
 * @property {number} charm Tirages ajoutés par le Charme Chroma (0 = absent).
 * @property {string[]} [charmOnly] Seules méthodes où le Charme agit (absent : toutes celles qui l'acceptent).
 * @property {boolean} [charmNoReset] Le Charme n'agit pas sur les rencontres fixes.
 * @property {string[]} [versions] Versions du jeu, dans l'ordre des bits de `encounters.json` (absent : une seule).
 * @property {string[] | null} dexes Pokédex régionaux PokéAPI (null = tous les Pokémon).
 * @property {string[]} forms Régions dont les formes régionales sont présentes.
 * @property {string[]} methods Méthodes proposées, la première par défaut.
 * @property {boolean} [vc3ds] Aussi sur 3DS (Console virtuelle).
 * @property {boolean} [onSwitch] Aussi sur Switch, et compatible avec Pokémon HOME depuis cette version.
 * @property {string} [tip]
 */

/** @type {Game[]} */
const TABLE = [
  { id: 'za', platform: 'switch', name: 'Légendes Pokémon : Z-A (+ Méga-Dimension)', short: 'Z-A', icon: '🗼', gen: 9, base: 4096, charm: 3, charmNoReset: true,
    dexes: ['lumiose-city', 'hyperspace'], forms: ['alola', 'galar', 'hisui', 'paldea'],
    methods: ['za_wild', 'za_fasttravel', 'za_bench', 'za_stairs', 'za_fossil', 'reset', 'other'],
    tip: 'Charme Chroma : 1/1024. Dans Extra Illumis, avec un donut Brillance Nv. 3 : 1/586, et un shiny assuré du type du donut.' },
  { id: 'sv', platform: 'switch', name: 'Écarlate / Violet', short: 'ÉV', icon: '🍇', gen: 9, base: 4096, charm: 2, charmNoReset: true,
    versions: ['Écarlate', 'Violet'],
    dexes: ['paldea', 'kitakami', 'blueberry'], forms: ['alola', 'galar', 'hisui', 'paldea'],
    methods: ['sv_wild', 'masuda', 'egg', 'raid', 'reset', 'other'],
    tip: 'Apparition massive (60 KO) + sandwich Brillance Nv. 3 + Charme : 1/512.' },
  { id: 'champions', platform: 'switch', name: 'Pokémon Champions', short: 'Champ.', icon: '🏆', gen: 9, base: 4096, charm: 0,
    dexes: ['champions'], forms: ['alola', 'galar', 'hisui', 'paldea'], methods: ['other'],
    tip: 'Des shiny peuvent apparaître au recrutement du Ranch ; les taux ne sont pas documentés.' },
  { id: 'pla', platform: 'switch', name: 'Légendes Pokémon : Arceus', short: 'LPA', icon: '📜', gen: 8, base: 4096, charm: 3,
    dexes: ['hisui'], forms: ['hisui'], methods: ['pla_wild', 'pla_mo', 'pla_mmo', 'other'],
    tip: 'Apparition massive + recherche parfaite + Charme : 1/128.' },
  { id: 'bdsp', platform: 'switch', name: 'Diamant Étincelant / Perle Scintillante', short: 'DEPS', icon: '💎', gen: 8, base: 4096, charm: 2, charmOnly: ['masuda', 'egg'],
    versions: ['Diamant Étincelant', 'Perle Scintillante'],
    dexes: ['extended-sinnoh'], forms: [],
    methods: ['radar', 'underground', 'wild', 'masuda', 'egg', 'reset', 'other'],
    tip: 'Poké Radar chaîne 40 : 1/99. Le Charme Chroma n\'agit que sur les œufs.' },
  { id: 'swsh', platform: 'switch', name: 'Épée / Bouclier', short: 'EB', icon: '⚔️', gen: 8, base: 4096, charm: 2, charmNoReset: true,
    versions: ['Épée', 'Bouclier'],
    dexes: ['galar', 'isle-of-armor', 'crown-tundra'], forms: ['alola', 'galar'],
    methods: ['dynamax', 'masuda', 'wild', 'egg', 'raid', 'reset', 'other'],
    tip: 'Expéditions Dynamax : 1/100 avec le Charme.' },
  { id: 'letsgo', platform: 'switch', name: 'Let\'s Go Pikachu / Évoli', short: 'LGPE', icon: '⚡', gen: 7, base: 4096, charm: 2,
    versions: ['Let\'s Go Pikachu', 'Let\'s Go Évoli'],
    dexes: ['letsgo-kanto'], forms: ['alola'], methods: ['catch_combo', 'wild', 'reset', 'other'],
    tip: 'Combo Capture 31+ avec Parfum et Charme : 1/274.' },
  { id: 'usum', platform: '3ds', name: 'Ultra-Soleil / Ultra-Lune', short: 'USUL', icon: '☀️', gen: 7, base: 4096, charm: 2,
    versions: ['Ultra-Soleil', 'Ultra-Lune'],
    dexes: ['updated-alola'], forms: ['alola'], methods: ['sos', 'wormhole', 'masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Ultra-Brèches lointaines : jusqu\'à 36 %. Appels à l\'aide 31+ avec Charme : 1/274.' },
  { id: 'sm', platform: '3ds', name: 'Soleil / Lune', short: 'SL', icon: '🌺', gen: 7, base: 4096, charm: 2,
    versions: ['Soleil', 'Lune'],
    dexes: ['original-alola'], forms: ['alola'], methods: ['sos', 'masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Chaîne d\'appels à l\'aide 31+ avec Charme : 1/274.' },
  { id: 'oras', platform: '3ds', name: 'Rubis Oméga / Saphir Alpha', short: 'ROSA', icon: '🌋', gen: 6, base: 4096, charm: 2,
    versions: ['Rubis Oméga', 'Saphir Alpha'],
    dexes: ['updated-hoenn'], forms: [], methods: ['chain_fishing', 'dexnav', 'horde', 'masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Pêche à la chaîne (20+) : environ 1/100.' },
  { id: 'xy', platform: '3ds', name: 'X / Y', short: 'XY', icon: '🏰', gen: 6, base: 4096, charm: 2,
    versions: ['X', 'Y'],
    dexes: ['kalos-central', 'kalos-coastal', 'kalos-mountain'], forms: [],
    methods: ['chain_fishing', 'radar', 'friend_safari', 'horde', 'masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Pêche à la chaîne ou Poké Radar : environ 1/100.' },
  { id: 'b2w2', platform: 'ds', name: 'Noir 2 / Blanc 2', short: 'N2B2', icon: '🏙️', gen: 5, base: 8192, charm: 2,
    versions: ['Noir 2', 'Blanc 2'],
    dexes: ['updated-unova'], forms: [], methods: ['masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Masuda + Charme Chroma : 1/1024.' },
  { id: 'bw', platform: 'ds', name: 'Noir / Blanc', short: 'NB', icon: '⬛', gen: 5, base: 8192, charm: 0,
    versions: ['Noir', 'Blanc'],
    dexes: ['original-unova'], forms: [], methods: ['masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Méthode Masuda : 1/1366.' },
  { id: 'hgss', platform: 'ds', name: 'HeartGold / SoulSilver', short: 'HGSS', icon: '🌙', gen: 4, base: 8192, charm: 0,
    versions: ['HeartGold', 'SoulSilver'],
    dexes: ['updated-johto'], forms: [], methods: ['masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Méthode Masuda : 1/1639.' },
  { id: 'dpp', platform: 'ds', name: 'Diamant / Perle / Platine', short: 'DPPt', icon: '❄️', gen: 4, base: 8192, charm: 0,
    versions: ['Diamant', 'Perle', 'Platine'],
    dexes: ['extended-sinnoh'], forms: [], methods: ['radar', 'masuda', 'wild', 'egg', 'reset', 'other'],
    tip: 'Poké Radar chaîne 40 : 1/200.' },
  { id: 'rse', platform: 'gba', name: 'Rubis / Saphir / Émeraude', short: 'RSE', icon: '🌊', gen: 3, base: 8192, charm: 0,
    versions: ['Rubis', 'Saphir', 'Émeraude'],
    dexes: ['hoenn'], forms: [], methods: ['wild', 'reset', 'egg', 'other'],
    tip: 'Pleine chance uniquement : 1/8192.' },
  { id: 'frlg', platform: 'gba', onSwitch: true, name: 'Rouge Feu / Vert Feuille (GBA · Switch 2026)', short: 'RFVF', icon: '🔥', gen: 3, base: 8192, charm: 0,
    versions: ['Rouge Feu', 'Vert Feuille'],
    dexes: ['kanto'], forms: [], methods: ['reset', 'wild', 'egg', 'other'],
    tip: '1/8192 fixe, sans Charme ni Masuda (y compris sur Switch).' },
  { id: 'gsc', platform: 'gb', vc3ds: true, name: 'Or / Argent / Cristal (GB · Console virtuelle 3DS)', short: 'OAC', icon: '📀', gen: 2, base: 8192, charm: 0,
    versions: ['Or', 'Argent', 'Cristal'],
    dexes: ['original-johto'], forms: [], methods: ['wild', 'reset', 'egg', 'other'],
    tip: '1/8192 en pleine chance. Sur 3DS (Console virtuelle), transférable vers la Banque Pokémon puis HOME.' },
  { id: 'rbj', platform: 'gb', vc3ds: true, name: 'Rouge / Bleu / Jaune (GB · Console virtuelle 3DS)', short: 'RBJ', icon: '🔴', gen: 1, base: 8192, charm: 0,
    versions: ['Rouge', 'Bleu', 'Jaune'],
    dexes: ['kanto'], forms: [], methods: ['other'],
    tip: 'Pas de shiny en Gen 1. Sur 3DS (Console virtuelle), le transfert par la Banque Pokémon vers Soleil / Lune rend shiny les Pokémon aux bons DV.' },
  { id: 'pogo', platform: 'mobile', name: 'Pokémon GO', short: 'GO', icon: '📱', gen: 9, base: 512, charm: 0,
    dexes: null, forms: ['alola', 'galar', 'hisui', 'paldea'], methods: ['go_standard', 'go_boosted', 'go_cday', 'go_raid', 'other'],
    tip: 'Journée Communauté : environ 1/25 ; raids légendaires : environ 1/20.' },
  { id: 'other', platform: 'other', name: 'Autre / Évènement', short: 'Autre', icon: '🎁', gen: 9, base: 4096, charm: 0,
    dexes: null, forms: ['alola', 'galar', 'hisui', 'paldea'], methods: ['event', 'other'] }
];
export const GAMES = TABLE.map(g => frFields(g, 'name', 'tip'));

export const GAME_BY_ID = Object.fromEntries(GAMES.map(g => [g.id, g]));
/** Identifiant de jeu à partir d'un identifiant ou d'un nom complet (anciennes sauvegardes) ; '' si inconnu. */
export const gameIdFrom = g => (GAME_BY_ID[g] ? g : ((normalize(g) && GAMES.find(x => normalize(x.name) === normalize(g))?.id) || ''));

// Consoles, dans l'ordre d'affichage des menus. Les jeux GB sont aussi sur 3DS (Console virtuelle).
export const PLATFORMS = [
  { id: 'switch', name: 'Nintendo Switch' },
  { id: '3ds', name: 'Nintendo 3DS' },
  { id: 'ds', name: 'Nintendo DS' },
  { id: 'gba', name: 'Game Boy Advance' },
  { id: 'gb', name: 'Game Boy (Console virtuelle 3DS)' },
  { id: 'mobile', name: 'Mobile' },
  { id: 'other', name: 'Autre' }
];
export const gamesOnPlatform = platform => GAMES.filter(g => g.platform === platform || (platform === '3ds' && g.vc3ds));

export const ALL_DEX_NAMES = [...new Set(GAMES.flatMap(g => g.dexes || []))];

/**
 * Shiny Lock propres à un jeu. Les Fabuleux sont bloqués partout, sauf `mythicals`.
 * @typedef {object} LockRule
 * @property {boolean} [legends] Tous les légendaires du jeu.
 * @property {number[]} [allow] Légendaires qui font exception.
 * @property {number[]} [ids] Espèces bloquées (pas leurs formes régionales).
 * @property {string[]} [forms] Formes régionales bloquées.
 * @property {number[]} [mythicals] Fabuleux qui peuvent y être shiny.
 */

const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => from + i);

// D'après les tables de PKHeX (rencontres dont le chromatisme est interdit).
/** @type {Record<string, LockRule>} */
const GAME_LOCKS = {
  // Mordudor et Gromago : shiny seulement pendant d'anciens raids évènementiels.
  sv: { legends: true, ids: [999, 1000] },
  pla: { legends: true },
  za: { legends: true, allow: [380, 381, 638, 639, 640] },
  swsh: { ids: [772, 773, 803, 804, ...range(888, 893), 896, 897, 898], forms: ['144-galar', '145-galar', '146-galar'] },
  bdsp: { mythicals: [489, 491, 492, 493] },
  usum: { ids: [718, ...range(785, 792), 800] },
  sm: { ids: [718, ...range(785, 801)] },
  oras: { ids: [382, 383, 384] },
  xy: { ids: [144, 145, 146, 150, 716, 717, 718] },
  b2w2: { ids: [641, 642, 643, 644, 645] },
  bw: { ids: [643, 644] },
  hgss: { mythicals: [489] },
  // Darkrai et Shaymin dans Platine, Mew et Deoxys dans Émeraude : il fallait un cadeau de l'époque (`oldGift`, fixed.js).
  dpp: { mythicals: [489, 491, 492] },
  // Deoxys : Ticketaurora, offert dans la version Switch.
  frlg: { mythicals: [386] },
  rse: { mythicals: [151, 386] },
  // Celebi : Cristal de la Console virtuelle.
  gsc: { mythicals: [251] }
};

/**
 * Le Pokémon est-il Shiny Lock (impossible à obtenir chromatique) dans ce jeu ?
 * @param {import('./pokedex.js').Pokemon} p
 * @param {string | null} [gameId] null ou 'all' : partout.
 * @returns {boolean}
 */
export function isLockedIn(p, gameId) {
  if (!gameId || gameId === 'all') return p.isShinyLocked;
  if (gameId === 'pogo' || gameId === 'other') return false;
  const rule = GAME_LOCKS[gameId];
  if (p.isShinyLocked) return true;
  // En 2G, les mêmes valeurs cachées donnent le genre, la lettre de Zarbi et le chromatisme : une femelle à 1 sur 8 n'est jamais shiny.
  if (gameId === 'gsc' && (femaleShare(p) === 8 || isDullUnown(p.key))) return true;
  if (p.isMythical) return !rule?.mythicals?.includes(p.baseId);
  if (!rule) return false;
  if (rule.legends && p.isLegendary && !rule.allow?.includes(p.baseId)) return true;
  return p.isForm ? !!rule.forms?.includes(p.key) : !!rule.ids?.includes(p.baseId);
}

// Jeux où les Méga-Évolutions / formes Gigamax existent.
export const MEGA_GAMES = ['xy', 'oras', 'sm', 'usum', 'letsgo', 'za', 'pogo', 'other'];
export const GMAX_GAMES = ['swsh', 'pogo', 'other'];
