import { frFields } from '../lib/format.js';
import { GAME_BY_ID } from './games.js';

// Probabilité d'être shiny avec `n` tirages au taux de base 1/base.
const roll = (base, n) => 1 - Math.pow(1 - 1 / base, n);
// Ajoute des tirages à une probabilité déjà calculée.
const addRolls = (p, base, n) => 1 - (1 - p) * Math.pow(1 - 1 / base, n);
const tier = (c, steps) => steps.reduce((bonus, [min, value]) => (c >= min ? value : bonus), 0);

/** @returns {MethodOption} */
const SPARKLING = label => ({ id: 'sparkling', label, short: 'Brillance', type: 'select', values: [[0, 'Aucune'], [1, 'Nv. 1'], [2, 'Nv. 2'], [3, 'Nv. 3']] });
/** @type {MethodOption} */
const SPAWNS = { id: 'spawns', label: 'Pokémon ciblés par cycle', short: 'Pokémon par cycle :', type: 'select', default: 1, values: [[1, '1'], [2, '2'], [3, '3'], [4, '4'], [6, '6'], [8, '8']] };
// Z-A : probabilité qu'au moins une des apparitions ciblées d'un cycle soit shiny (dans la ville : sans donut).
const cycle = x => 1 - Math.pow(1 - roll(x.base, 1 + x.charm), x.o.spawns || 1);
/** @type {MethodOption} */
const LURE = { id: 'lure', label: 'Parfum actif', short: 'Parfum', type: 'toggle' };
/** @type {MethodOption} */
const RESEARCH = { id: 'research', label: 'Recherche Pokédex', short: 'Recherche', type: 'select', values: [[0, 'Incomplète'], [1, 'Niveau 10'], [3, 'Parfaite']] };

// Navi-Dex : chance propre au niveau de recherche (6 points par niveau jusqu'à 100, 2 jusqu'à 200, puis 1), sur 10 000.
const searchChance = level => Math.ceil((6 * Math.min(level, 100) + 2 * Math.min(Math.max(level - 100, 0), 100) + Math.max(level - 200, 0)) / 100) / 10000;
// Tirages en plus, en moyenne : +5 à la 50e rencontre de la chaîne et +10 à la 100e, +4 dans 4 % des cas.
const DEXNAV_BONUS = 15 / 100 + 4 * 0.04;
// Ultra-Brèche : la chance dépend de l'anneau et de la distance (par tranche de 500 années-lumière, au plus 5 000).
const wormhole = (ring, distance) => {
  const step = Math.min(9, Math.max(0, Math.floor(distance / 500) - 1));
  return (ring === 1 ? 1 : ring === 2 ? 1 + step : ring === 3 ? 1 + 2 * step : Math.max(1, 4 * step)) / 100;
};

// `p(ctx)` renvoie la probabilité qu'une rencontre soit shiny. ctx = { base, gen, charm (tirages), c (chaîne en cours), o (options) }.
// `chain` : le taux dépend du compteur (la chaîne repart à 0 à chaque phase).
/**
 * Contexte de calcul d'une méthode.
 * @typedef {object} RollContext
 * @property {number} base Taux de base du jeu (1/x).
 * @property {number} gen
 * @property {number} charm Tirages du Charme Chroma (0 si absent ou non coché).
 * @property {number} c Longueur de la chaîne en cours.
 * @property {Record<string, any>} o Options de la méthode.
 */
/**
 * Option réglable d'une méthode (case à cocher ou choix).
 * @typedef {object} MethodOption
 * @property {string} id
 * @property {string} label
 * @property {string} [short] Libellé court, sur la carte de la chasse.
 * @property {'toggle' | 'select'} type
 * @property {Array<[number, string]>} [values]
 * @property {number} [default]
 * @property {string[]} [games] Seulement dans ces jeux (absent : tous ceux de la méthode).
 */
/**
 * Méthode de chasse.
 * @typedef {object} Method
 * @property {string} id
 * @property {string} name
 * @property {string} icon
 * @property {string} unit Ce qu'on compte (« rencontres », « œufs »…).
 * @property {(x: RollContext) => number} p Probabilité qu'une rencontre soit shiny.
 * @property {number} [chain] Le taux progresse jusqu'à cette chaîne.
 * @property {string} [chainName] Nom de la chaîne (« chaîne », « combo », « KO »).
 * @property {number[]} [tiers] Longueurs de chaîne où le taux s'améliore d'un coup (sinon il progresse à chaque fois).
 * @property {number} [step] Pas par défaut du compteur.
 * @property {boolean} [eggs]
 * @property {false} [charm] false : le Charme Chroma ne s'applique pas.
 * @property {MethodOption[]} [options]
 * @property {string} [note]
 */

/** @type {Method[]} */
const TABLE = [
  {
    id: 'wild', name: 'Rencontre sauvage', icon: '🌿', unit: 'rencontres',
    options: [{ ...LURE, games: ['letsgo'] }],
    p: x => roll(x.base, 1 + x.charm + (x.o.lure ? 1 : 0))
  },
  {
    id: 'reset', name: 'Soft Reset', icon: '🔄', unit: 'resets',
    // Le Charme n'agit pas sur un Pokémon offert (starter, cadeau, fossile ranimé) : voir charmAvailable.
    options: [{ id: 'gift', label: 'Cadeau, starter ou fossile', short: 'Cadeau', type: 'toggle' }],
    p: x => roll(x.base, 1 + x.charm)
  },
  { id: 'egg', name: 'Œufs (sans Masuda)', icon: '🐣', unit: 'œufs', eggs: true, p: x => roll(x.base, 1 + x.charm) },
  { id: 'masuda', name: 'Méthode Masuda', icon: '🥚', unit: 'œufs', eggs: true, p: x => roll(x.base, (x.gen === 4 ? 5 : 6) + x.charm) },
  // Plus proposé dans aucun jeu ; conservé pour les chasses et captures déjà enregistrées.
  // Plus proposé dans aucun jeu ; conservé pour les chasses et captures déjà enregistrées.
  { id: 'gsc_breed', name: 'Parent shiny (Gen 2)', icon: '🥚', unit: 'œufs', eggs: true, charm: false, p: () => 1 / 64 },
  { id: 'horde', name: 'Hordes', icon: '🐝', unit: 'rencontres', step: 5, p: x => roll(x.base, 1 + x.charm), note: 'Chaque horde compte 5 rencontres.' },
  {
    id: 'radar', name: 'Poké Radar', icon: '📡', unit: 'rencontres', chain: 40, chainName: 'chaîne',
    p: x => {
      const p4 = 1 / (8200 - 200 * Math.min(x.c, 40));
      return addRolls(x.gen === 4 ? p4 : Math.min(1, 2 * p4), x.base, x.charm);
    },
    note: 'Le taux augmente jusqu\'à une chaîne de 40 (1/200 en Gen 4, environ 1/99 ensuite).'
  },
  { id: 'chain_fishing', name: 'Pêche à la chaîne', icon: '🎣', unit: 'prises', chain: 20, chainName: 'chaîne', p: x => roll(x.base, 1 + 2 * Math.min(x.c, 20) + x.charm), note: '+2 tirages par prise consécutive, jusqu\'à 20.' },
  { id: 'friend_safari', name: 'Safari des Amis', icon: '🌳', unit: 'rencontres', p: x => roll(x.base, 5 + x.charm) },
  {
    id: 'dexnav', name: 'Navi-Dex', icon: '🔍', unit: 'rencontres',
    options: [{ id: 'level', label: 'Niveau de recherche', short: 'Recherche Nv.', type: 'select', default: 100, values: [[25, '25'], [50, '50'], [100, '100'], [200, '200'], [500, '500'], [999, '999']] }],
    p: x => addRolls(1 - Math.pow(1 - searchChance(x.o.level || 100), 1 + x.charm + DEXNAV_BONUS), x.base, 1 + x.charm),
    note: 'Le niveau de recherche monte de 1 à chaque rencontre de l\'espèce. Moyenne qui compte les bonus des rencontres n° 50 et 100 de la chaîne.'
  },
  { id: 'sos', name: 'Appels à l\'aide (SOS)', icon: '📣', unit: 'appels', chain: 31, chainName: 'chaîne', tiers: [11, 21, 31], p: x => roll(x.base, 1 + x.charm + tier(x.c, [[11, 4], [21, 8], [31, 12]])), note: 'Bonus à 11, 21 et 31 appels consécutifs.' },
  {
    id: 'catch_combo', name: 'Combo Capture', icon: '🎯', unit: 'captures', chain: 31, chainName: 'combo', tiers: [11, 21, 31],
    options: [LURE],
    p: x => roll(x.base, 1 + x.charm + (x.o.lure ? 1 : 0) + tier(x.c, [[11, 3], [21, 7], [31, 11]])),
    note: 'Bonus à 11, 21 et 31 captures consécutives de la même espèce.'
  },
  { id: 'dynamax', name: 'Expédition Dynamax', icon: '🌀', unit: 'expéditions', p: x => (x.charm ? 1 / 100 : 1 / 300) },
  {
    id: 'wormhole', name: 'Ultra-Brèche', icon: '🕳️', unit: 'rencontres', charm: false,
    options: [
      { id: 'ring', label: 'Brèche', short: 'Brèche', type: 'select', default: 4, values: [[1, 'Sans anneau'], [2, '1 anneau'], [3, '2 anneaux'], [4, '2, motif vif']] },
      { id: 'distance', label: 'Distance (années-lumière)', short: 'Distance', type: 'select', default: 5000, values: [[1000, '1 000'], [2500, '2 500'], [3500, '3 500'], [5000, '5 000 +']] }
    ],
    p: x => wormhole(x.o.ring || 4, x.o.distance || 5000),
    note: 'Seulement pour les Pokémon ordinaires des brèches (5 par couleur, tirés au hasard). Le motif vif n\'apparaît qu\'à partir de 2 500 années-lumière. Le Charme Chroma n\'agit pas.'
  },
  {
    id: 'underground', name: 'Grands Souterrains', icon: '⛏️', unit: 'rencontres',
    options: [{ id: 'diglett', label: 'Bonus Taupiqueur (40 ramassés, 4 min)', short: 'Bonus Taupiqueur', type: 'toggle' }],
    p: x => roll(x.base, (x.o.diglett ? 2 : 1) + x.charm),
    note: 'Ramasse 40 Taupiqueur (un Triopikeur en vaut 3) : la chance shiny double pendant 4 minutes.'
  },
  { id: 'raid', name: 'Raids (Téracristal / Dynamax)', icon: '💎', unit: 'raids', charm: false, p: () => 1 / 4096, note: 'Le Charme Chroma n\'a pas d\'effet sur les raids.' },
  { id: 'pla_wild', name: 'Rencontre sauvage (LPA)', icon: '🌿', unit: 'rencontres', options: [RESEARCH], p: x => roll(x.base, 1 + x.charm + (x.o.research || 0)) },
  { id: 'pla_mo', name: 'Apparition massive (LPA)', icon: '✨', unit: 'rencontres', options: [RESEARCH], p: x => roll(x.base, 26 + x.charm + (x.o.research || 0)) },
  { id: 'pla_mmo', name: 'Mégapparition (LPA)', icon: '📜', unit: 'rencontres', options: [RESEARCH], p: x => roll(x.base, 13 + x.charm + (x.o.research || 0)) },
  {
    id: 'sv_wild', name: 'Sauvage / Apparition massive (ÉV)', icon: '🥪', unit: 'rencontres',
    options: [
      SPARKLING('Sandwich Brillance'),
      { id: 'outbreak', label: 'Apparition massive (compter les KO)', short: 'Apparition massive', type: 'toggle' },
      { id: 'eventBoost', label: 'Évènement shiny boosté (+0,5 %)', short: 'Évènement +0,5 %', type: 'toggle' }
    ],
    chain: 60,
    chainName: 'KO',
    tiers: [30, 60],
    // Évènements boostés : une chance fixe de 0,5 % est tirée avant le sandwich et le Charme.
    p: x => addRolls(roll(x.base, 1 + x.charm + (x.o.sparkling || 0) + (x.o.outbreak ? tier(x.c, [[30, 1], [60, 2]]) : 0)), 200, x.o.eventBoost ? 1 : 0),
    note: 'En apparition massive : +1 tirage à 30 KO, +2 à 60 KO. Certaines apparitions massives évènementielles ajoutent 0,5 % de chance shiny.'
  },
  { id: 'za_wild', name: 'Rencontre sauvage (Z-A)', icon: '🍩', unit: 'rencontres', options: [SPARKLING('Donut Brillance (Extra Illumis)')], p: x => roll(x.base, 1 + x.charm + (x.o.sparkling || 0)), note: 'Le donut Brillance n\'agit que dans Extra Illumis (Méga-Dimension), sur les Pokémon de son type. Avec Brillance Nv. 3, le premier Pokémon de ce type qui apparaît dans une dimension sauvage est forcément shiny.' },
  // Resets d'apparitions : chaque cycle relance toutes les apparitions proches (jusqu'à 50 m).
  { id: 'za_fasttravel', name: 'Téléportation en boucle (Z-A)', icon: '🧭', unit: 'téléportations', options: [SPAWNS], p: x => cycle(x), note: 'Téléporte-toi vers un point à moins de 50 m des apparitions : chaque voyage relance les Pokémon. La méthode la plus rapide.' },
  { id: 'za_bench', name: 'Banc jour / nuit (Z-A)', icon: '🪑', unit: 'bancs', options: [SPAWNS], p: x => cycle(x), note: 'S\'asseoir sur un banc fait passer du jour à la nuit et relance les apparitions dans un rayon de 50 m. Un peu plus lent (cinématique).' },
  { id: 'za_stairs', name: 'Escalier de la Zone sauvage nº 3 (Z-A)', icon: '🪜', unit: 'passages', options: [SPAWNS], p: x => cycle(x), note: 'Monter/descendre l\'escalier du pilier relance les apparitions : bloque le joystick pour chasser sans jouer. Pense à revenir compter.' },
  { id: 'za_fossil', name: 'Fossiles (Z-A)', icon: '🦴', unit: 'fossiles', charm: false, p: x => roll(x.base, 1), note: 'Le Charme Chroma ne s\'applique pas aux fossiles.' },
  { id: 'go_standard', name: 'Pokémon GO (standard)', icon: '📱', unit: 'rencontres', charm: false, p: () => 1 / 512 },
  { id: 'go_boosted', name: 'Pokémon GO (taux boosté)', icon: '⭐', unit: 'rencontres', charm: false, p: () => 1 / 64 },
  { id: 'go_cday', name: 'Journée Communauté (GO)', icon: '🎉', unit: 'rencontres', charm: false, p: () => 1 / 25 },
  { id: 'go_raid', name: 'Raid légendaire (GO)', icon: '⚔️', unit: 'raids', charm: false, p: () => 1 / 20 },
  { id: 'event', name: 'Distribution / Évènement', icon: '🎁', unit: 'tentatives', charm: false, p: () => 1 },
  { id: 'other', name: 'Autre / taux personnalisé', icon: '❔', unit: 'rencontres', p: x => roll(x.base, 1 + x.charm) }
];
/** @type {Method[]} */
export const METHODS = TABLE.map(m => ({
  ...frFields(m, 'name', 'note'), ...(m.options ? { options: m.options.map(o => frFields(o, 'label', 'short')) } : {})
}));
export const METHOD_BY_ID = Object.fromEntries(METHODS.map(m => [m.id, m]));

// Anciennes méthodes (v1/v2) → nouvelle méthode + options
export const LEGACY_METHODS = {
  outbreak: { method: 'sv_wild', opts: { outbreak: true } },
  sandwich: { method: 'sv_wild', opts: { sparkling: 3 } },
  outbreak_sandwich: { method: 'sv_wild', opts: { outbreak: true, sparkling: 3 } },
  mmo: { method: 'pla_mmo', opts: {} },
  pokeradar: { method: 'radar', opts: {} },
  chaining: { method: 'catch_combo', opts: {} },
  navidex: { method: 'dexnav', opts: {} },
  pogo: { method: 'go_standard', opts: {} },
  cday: { method: 'go_cday', opts: {} }
};
export const migrateMethod = id => (METHOD_BY_ID[id] ? { method: id, opts: {} } : LEGACY_METHODS[id] || { method: 'wild', opts: {} });

export const gameMethods = gameId => (GAME_BY_ID[gameId]?.methods || ['wild', 'other']).map(id => METHOD_BY_ID[id]).filter(Boolean);

/**
 * Options réglables d'une méthode dans un jeu.
 * @param {string} gameId
 * @param {string} methodId
 * @returns {MethodOption[]}
 */
export const methodOptions = (gameId, methodId) => (METHOD_BY_ID[methodId]?.options || []).filter(o => !o.games || o.games.includes(gameId));

/**
 * Le Charme Chroma agit-il sur cette méthode, dans ce jeu ?
 * @param {string} gameId
 * @param {string} methodId
 * @param {Record<string, any>} [opts] Options de la méthode (Soft Reset d'un cadeau : jamais de Charme).
 * @returns {boolean}
 */
export function charmAvailable(gameId, methodId, opts = {}) {
  const game = GAME_BY_ID[gameId];
  if (!game?.charm || METHOD_BY_ID[methodId]?.charm === false) return false;
  if (methodId === 'reset' && (opts.gift || game.charmNoReset)) return false;
  return !game.charmOnly || game.charmOnly.includes(methodId);
}

/**
 * Contexte de calcul pour une configuration de taux.
 * @param {import('../domain/types.js').OddsConfig} cfg
 */
export function oddsContext(cfg) {
  const game = GAME_BY_ID[cfg.game] || GAME_BY_ID.other;
  const method = METHOD_BY_ID[cfg.method] || METHOD_BY_ID.wild;
  const charm = cfg.charm && charmAvailable(game.id, method.id, cfg.opts) ? game.charm : 0;
  return { game, method, custom: Number(cfg.customOdds) > 0 ? Number(cfg.customOdds) : null, x: { base: game.base, gen: game.gen, charm, o: cfg.opts || {} } };
}

/** Probabilité shiny de la rencontre suivante, pour une chaîne en cours de longueur `c`. */
export function probAt(ctx, c = 0) {
  if (ctx.custom) return 1 / ctx.custom;
  return Math.min(1, Math.max(0, ctx.method.p({ ...ctx.x, c })));
}

export const isDynamic = ctx => !ctx.custom && !!ctx.method.chain && (ctx.method.id !== 'sv_wild' || !!ctx.x.o.outbreak);

/**
 * Ce qu'on compte : « rencontres », « œufs », « resets »… (des K.-O. dans une apparition massive d'ÉV).
 * @param {Partial<import('../domain/types.js').OddsConfig>} cfg
 * @returns {string}
 */
export const unitOf = cfg => (cfg.method === 'sv_wild' && cfg.opts?.outbreak ? 'KO' : METHOD_BY_ID[cfg.method]?.unit || 'rencontres');

/**
 * Longueur de la chaîne en cours, en toutes lettres : « chaîne 12 », « combo 31 », « 247 KO ».
 * @param {Partial<import('../domain/types.js').OddsConfig>} cfg
 * @param {number} count
 * @returns {string}
 */
export function chainText(cfg, count) {
  const name = METHOD_BY_ID[cfg.method]?.chainName || 'chaîne';
  return name === 'KO' ? `${count} KO` : `${name} ${count}`;
}

/**
 * Prochain palier de la chaîne (null : taux constant ou déjà au maximum).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number} count
 * @returns {number | null}
 */
export function nextTier(cfg, count) {
  const ctx = oddsContext(cfg);
  if (!isDynamic(ctx)) return null;
  return (ctx.method.tiers || [ctx.method.chain]).find(t => t > count) ?? null;
}

/**
 * Options actives d'une chasse, en court : « Brillance Nv. 3 », « Apparition massive »…
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @returns {string[]}
 */
export function activeOptions(cfg) {
  return methodOptions(cfg.game, cfg.method).flatMap(o => {
    const v = cfg.opts?.[o.id];
    if (!v || v === o.default) return [];
    const label = o.short || o.label;
    return [o.type === 'toggle' ? label : `${label} ${o.values.find(([x]) => x === v)?.[1] ?? v}`];
  });
}

/** Nom de la méthode sans le jeu entre parenthèses, quand le jeu est affiché à côté. */
export const shortMethodName = id => (METHOD_BY_ID[id] || METHOD_BY_ID.other).name.replace(/ \((LPA|ÉV|Z-A|GO)\)$/, '');

/** Taux actuel (1/x) pour une configuration et une chaîne. */
export const oddsAt = (cfg, c = 0) => 1 / probAt(oddsContext(cfg), c);

// Au-delà de ce seuil, toutes les méthodes ont un taux constant.
const STABLE = 200;

/** Log de la probabilité de n'avoir aucun shiny après `n` tentatives (chaîne partant de 0). */
function logMiss(ctx, n) {
  if (n <= 0) return 0;
  if (!isDynamic(ctx)) return n * Math.log1p(-probAt(ctx, 0));
  let sum = 0;
  const upto = Math.min(n, STABLE);
  for (let c = 0; c < upto; c++) sum += Math.log1p(-probAt(ctx, c));
  if (n > STABLE) sum += (n - STABLE) * Math.log1p(-probAt(ctx, STABLE));
  return sum;
}

/** Probabilité cumulée d'avoir obtenu au moins un shiny sur plusieurs segments (phases / chaînes). */
export function cumulativeChance(cfg, segments) {
  const ctx = oddsContext(cfg);
  if (probAt(ctx, 0) >= 1) return segments.some(n => n > 0) ? 1 : 0;
  const lm = segments.reduce((s, n) => s + logMiss(ctx, n), 0);
  return 1 - Math.exp(lm);
}

/**
 * Tentatives à faire encore pour que la probabilité cumulée atteigne `target`, après des segments déjà faits
 * (phases, puis chaîne en cours, qui continue).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number[]} segments
 * @param {number} target
 * @returns {number}
 */
export function encountersLeft(cfg, segments, target) {
  const ctx = oddsContext(cfg);
  if (probAt(ctx, 0) >= 1) return segments.some(n => n > 0) ? 0 : 1;
  const chain = segments.at(-1) || 0;
  // Reste à parcourir, en logarithme (négatif) de la probabilité de n'avoir encore rien eu.
  let goal = Math.log1p(-target) - segments.reduce((s, n) => s + logMiss(ctx, n), 0);
  if (goal >= 0) return 0;
  let done = 0;
  if (isDynamic(ctx)) {
    for (let c = chain; c < STABLE; c++) {
      goal -= Math.log1p(-probAt(ctx, c));
      done++;
      if (goal >= 0) return done;
    }
  }
  return done + Math.ceil(goal / Math.log1p(-probAt(ctx, chain + done)));
}

/** Nombre de tentatives (en une seule chaîne) pour atteindre une probabilité cible. */
export const encountersFor = (cfg, target) => encountersLeft(cfg, [0], target);

/**
 * Nombre moyen de tentatives jusqu'au premier shiny, en une seule chaîne partant de 0.
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @returns {number}
 */
export function averageEncounters(cfg) {
  const ctx = oddsContext(cfg);
  if (!isDynamic(ctx)) return 1 / probAt(ctx, 0);
  let missed = 1; // probabilité de n'avoir encore rien eu
  let sum = 0;
  for (let c = 0; c < STABLE; c++) {
    sum += missed;
    missed *= 1 - probAt(ctx, c);
  }
  return sum + missed / probAt(ctx, STABLE);
}

/**
 * « Ratio de chance » équivalent à rencontres / taux, valable aussi pour les taux dynamiques.
 * null : rien à mesurer (shiny assuré).
 * @param {import('../domain/types.js').OddsConfig} cfg
 * @param {number[]} segments Phases, puis chaîne en cours.
 * @returns {number | null}
 */
export function luckRatio(cfg, segments) {
  const ctx = oddsContext(cfg);
  return probAt(ctx, 0) >= 1 ? null : segments.reduce((s, n) => s - logMiss(ctx, n), 0);
}
