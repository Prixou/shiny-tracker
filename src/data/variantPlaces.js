// Formes et genres que le jeu ne met pas partout : leurs lieux et leurs versions, d'après les numéros de forme des tables de PKHeX.
// Écarlate / Violet, Légendes Z-A, Légendes Arceus et DEPS n'ont pas besoin de règle : encounters.json y donne les lieux de chaque
// forme (scripts/data/variants.mjs). La fiche de l'espèce vaut pour toutes ses formes et garde tous ses lieux.

/**
 * Ce qui distingue une forme de son espèce dans un jeu (rien : elle a tous ses lieux).
 * @typedef {object} VariantRule
 * @property {string[]} [only] Les seuls lieux où elle apparaît (vide : aucun).
 * @property {string[]} [except] Les lieux de l'espèce où elle n'apparaît pas.
 * @property {string[]} [exceptModes] Les modes de rencontre qui ne la donnent jamais (genre imposé, forme vue seulement à l'appel).
 * @property {number | Record<string, number>} [version] La seule version qui l'a (son rang dans `versions`), ou une par mode de rencontre.
 * @property {string[]} [both] Les lieux où elle est quand même dans les deux versions.
 */

const LAIR = ['Grand Antre Dynamax'];
const TRIAL_ROAD = 'Route de l\'Épreuve';
const OLD_TEA = ['Cimetière Ancien', 'Repos du Géant', 'Lac Poké Ball'];
/** @type {VariantRule} */
const EVERYWHERE = {};
/** Seulement par l'œuf ou l'évolution. @type {VariantRule} */
const NOWHERE = { only: [] };
/** Alliés appelés à l'aide, jamais la rencontre de départ. @type {VariantRule} */
const CALLED = { exceptModes: ['walk'] };

/** Unys : dans l'eau d'une version, dans les remous de l'autre. @param {number} water @returns {VariantRule} */
const unova = water => ({ version: { surf: water, 'super-rod': water, 'npc-trade': water, 'surf-spots': 1 - water, 'super-rod-spots': 1 - water } });
/** @param {string} garden Le seul endroit d'Alola où vit ce style. @returns {Record<string, VariantRule>} */
const oricorio = garden => ({ sm: { only: [garden] }, usum: { only: [garden] } });
/** La même règle pour plusieurs formes. @param {string} name @param {string[]} forms @param {Record<string, VariantRule | null>} rules */
const same = (name, forms, rules) => Object.fromEntries(forms.map(form => [`v-${name}-${form}`, rules]));

const SEASONS = ['summer', 'autumn', 'winter'];
const SIZES = ['small', 'large', 'super'];
const LETTERS = [...'bcdefghijklmnopqrstuvwxyz', 'exclamation', 'question'];
const CORES = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
// Motifs de Prismillon que donne la région réglée sur une 3DS ; Légendes Z-A n'a que Floraison (l'espèce) et Verdure.
const PATTERNS = ['icy-snow', 'polar', 'tundra', 'continental', 'elegant', 'modern', 'marine', 'archipelago', 'high-plains', 'sandstorm',
  'river', 'monsoon', 'savanna', 'sun', 'ocean', 'jungle'];
const CREAMS = ['vanilla-cream', 'ruby-cream', 'matcha-cream', 'mint-cream', 'lemon-cream', 'salted-cream', 'ruby-swirl', 'caramel-swirl', 'rainbow-swirl'];
const SWEETS = ['strawberry', 'berry', 'love', 'star', 'clover', 'flower', 'ribbon'];

/**
 * Pokémon → jeu → règle. Jeu absent : tous les lieux de l'espèce, faute de savoir (`knowsPlaces`, domain/places.js). `null` : cette
 * forme n'existe pas dans ce jeu.
 * @type {Record<string, Record<string, VariantRule | null>>}
 */
export const VARIANT_PLACES = {
  // Mistigrix et Wimessir : le mâle dans Épée, la femelle dans Bouclier.
  678: { swsh: { version: 0 } },
  '678-f': { swsh: { version: 1 } },
  876: { swsh: { version: 0, both: LAIR } },
  '876-f': { swsh: { version: 1, exceptModes: ['dynamax-adventure'] } },
  // Genre imposé : Léviator rouge et Griknot offert toujours mâles, Moyade du jeudi mâle dans Noir 2 et femelle dans Blanc 2.
  '130-f': { gsc: { exceptModes: ['static'] } },
  '443-f': { b2w2: { exceptModes: ['gift'] } },
  '593-f': { b2w2: { version: { static: 1 } } },
  // Zarbi : toutes les lettres à la Grotte Mirage ; dans les ruines des autres jeux, elles changent selon la salle.
  ...same('unown', LETTERS, { oras: EVERYWHERE }),
  ...same('unown', ['i', 'v'], { oras: EVERYWHERE, gsc: EVERYWHERE }),
  // Deoxys : sa forme dépend de la version.
  'v-deoxys-attack': { frlg: { version: 0 }, rse: null }, 'v-deoxys-defense': { frlg: { version: 1 }, rse: null }, 'v-deoxys-speed': { frlg: null },
  'v-shellos-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 224', 'Verchamps'] }, oras: { version: 1 }, usum: NOWHERE, swsh: EVERYWHERE
  },
  'v-gastrodon-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 222', 'Route 224', 'Chenal 230', 'Verchamps'] }, xy: NOWHERE,
    sm: EVERYWHERE, usum: EVERYWHERE, swsh: EVERYWHERE
  },
  // Bargantua : la fiche de l'espèce a les versions du motif rouge, celui de son image.
  550: {
    bw: unova(0), b2w2: unova(0), xy: { version: { 'super-rod': 0, 'good-rod': 1 }, both: ['Route 21'] }, usum: { version: 0 },
    swsh: { version: 0, both: LAIR }
  },
  'v-basculin-blue-striped': {
    bw: unova(1), b2w2: unova(1), xy: { version: { 'super-rod': 1, 'good-rod': 0 }, except: ['Route 21'] }, usum: { version: 1 },
    swsh: { version: 1, both: LAIR }, pla: null
  },
  'v-basculin-white-striped': { bw: null, b2w2: null, xy: null, usum: null, swsh: null },
  // Vivaldaim et Haydaim : les quatre saisons à Unys, seulement la forme Printemps ensuite.
  ...same('deerling', SEASONS, { bw: EVERYWHERE, b2w2: EVERYWHERE, oras: NOWHERE }),
  ...same('sawsbuck', SEASONS, { bw: EVERYWHERE, b2w2: EVERYWHERE, xy: NOWHERE }),
  ...same('vivillon', PATTERNS, { xy: EVERYWHERE, za: null }),
  'v-vivillon-garden': { xy: EVERYWHERE },
  'v-vivillon-fancy': { xy: null, usum: null, za: null },
  ...same('flabebe', ['orange', 'white'], { xy: EVERYWHERE, usum: CALLED }),
  'v-flabebe-yellow': { xy: EVERYWHERE, usum: EVERYWHERE }, 'v-flabebe-blue': { xy: { only: ['Route 7'] }, usum: NOWHERE },
  ...same('floette', ['orange', 'white'], { xy: NOWHERE, usum: CALLED }),
  'v-floette-yellow': { xy: EVERYWHERE, usum: NOWHERE }, 'v-floette-blue': { xy: EVERYWHERE, usum: { only: ['Jardin de Poni'] } },
  // Pitrouille et Banshitrouye : au Safari des Amis et dans la plupart des raids, toujours la taille moyenne.
  ...same('pumpkaboo', SIZES, { xy: { only: ['Route 16'] }, swsh: { only: ['Route 4', 'Miroir du Géant', 'Plateau de Kickenham', 'Bois de Clairjour'] } }),
  ...same('gourgeist', SIZES, { swsh: { only: ['Plage de l\'Épreuve', 'Caverne Pugnacité', 'Mer Align\'Îlots'] } }),
  'v-oricorio-pom-pom': oricorio('Jardin de Mele-Mele'), 'v-oricorio-pau': oricorio('Route 6'), 'v-oricorio-sensu': oricorio('Jardin de Poni'),
  // Rocabot Tempo Perso et Lougaroc Crépusculaire : inconnus de Soleil / Lune, offerts ou nés d'un œuf ensuite, en raid dans Épée / Bouclier.
  'v-rockruff-own-tempo': { sm: null, usum: NOWHERE, swsh: { only: [TRIAL_ROAD], exceptModes: ['overworld', 'wanderer'] } },
  'v-lycanroc-dusk': { sm: null, usum: NOWHERE, swsh: { only: [TRIAL_ROAD], exceptModes: ['wanderer'] } },
  'v-lycanroc-midnight': { sm: EVERYWHERE, usum: EVERYWHERE, swsh: { version: { 'max-raid': 1 }, both: [TRIAL_ROAD] } },
  ...same('minior', [...CORES, ...CORES.slice(1).map(c => `${c}-meteor`)], { sm: EVERYWHERE, usum: EVERYWHERE }),
  'v-toxtricity-low-key': { swsh: { version: 1, only: ['Plaine Granfroy', 'Repos du Géant', 'Mer Banquise', 'Croisée Trois-Voies', 'Lac Poké Ball'] } },
  'v-sinistea-antique': { swsh: { only: ['Forêt de Lumirinth', ...OLD_TEA] } },
  'v-polteageist-antique': { swsh: { only: OLD_TEA, exceptModes: ['wanderer'] } },
  // Charmilly : les raids n'ont que « Lait Vanille, Sucre Fraise », la fiche de l'espèce ; l'évolution de Crèmy donne les autres.
  ...same('alcremie', CREAMS.flatMap(c => SWEETS.map(s => `${c}-${s}-sweet`)).slice(1), { swsh: NOWHERE, sv: NOWHERE }),
  // Formes distribuées ou offertes une seule fois, jamais shiny : elles n'ont pas les lieux de leur espèce.
  'v-pichu-spiky-eared': Object.fromEntries(['za', 'sv', 'pla', 'bdsp', 'swsh', 'usum', 'sm', 'oras', 'xy', 'dpp', 'rse', 'frlg', 'gsc'].map(g => [g, null])),
  'v-greninja-battle-bond': { za: NOWHERE, usum: NOWHERE, xy: null }, 'v-vivillon-poke-ball': { xy: NOWHERE },
  'v-floette-eternal': { sv: null, usum: null, xy: null }, 'v-magearna-original': { usum: null, sm: null }, 'v-ursaluna-bloodmoon': { pla: null }
};

/** Espèces dont la forme se change après la capture (objet, attaque, coupe, nectar…) : on chasse l'espèce. D'après PKHeX (FormInfo). */
export const CHANGES_FORM = new Set([412, 479, 483, 484, 487, 492, 493, 641, 642, 645, 646, 647, 649, 676, 718, 720, 741, 773, 800, 898, 905, 1017]);

/** En 2G, les mêmes valeurs cachées donnent la lettre et le chromatisme d'un Zarbi : un shiny est un I ou un V. @param {string} key */
export const isDullUnown = key => key.startsWith('v-unown-') && !['v-unown-i', 'v-unown-v'].includes(key);

/** Formes authentiques de Théffroi, Poltchageist et de leurs évolutions : l'œuf redonne la forme ordinaire. D'après PKHeX (Breeding). */
const NEVER_HATCH = new Set(['v-sinistea-antique', 'v-polteageist-antique', 'v-poltchageist-artisan', 'v-sinistcha-masterpiece']);
/**
 * Un œuf peut-il donner cette forme dans ce jeu ? (Écarlate / Violet : d'un œuf, Prismillon a toujours le Motif Fantaisie.)
 * @param {string} key
 * @param {string} gameId
 * @returns {boolean}
 */
export const formHatchesIn = (key, gameId) => !NEVER_HATCH.has(key) && !(gameId === 'sv' && key.startsWith('v-vivillon-') && key !== 'v-vivillon-fancy');

/**
 * Ce qui décide de la forme d'une espèce dans un jeu, à savoir avant de chasser (`except` : formes déjà expliquées par leurs versions).
 * @type {Array<{ species: number[], games: string[], note: string, except?: string[] }>}
 */
const FORM_NOTES = [
  { species: [201], games: ['gsc'], note: 'Dans ce jeu, un Zarbi shiny est toujours un I ou un V, autant l\'un que l\'autre.' },
  { species: [201], games: ['oras'], note: 'La lettre est tirée au hasard parmi les 28.' },
  { species: [386], games: ['frlg'], except: ['v-deoxys-attack', 'v-deoxys-defense'], note: 'Forme Attaque dans Rouge Feu, Forme Défense dans Vert Feuille.' },
  { species: [585, 586], games: ['bw', 'b2w2'], note: 'Sa forme suit la saison du jeu, qui change chaque mois.' },
  {
    species: [585, 586], games: ['sv'],
    note: 'Dans ton équipe, il prend la saison de la province où tu es quand tu lances le jeu : garde-le dans une Boîte pour qu\'il n\'en change pas.'
  },
  {
    species: [666], games: ['sv'], except: ['v-vivillon-fancy'],
    note: 'Toujours le Motif Fantaisie, sauf pendant les 24 heures qui suivent une carte postale de Pokémon GO : le motif est alors celui de la carte.'
  },
  { species: [666], games: ['xy', 'usum'], note: 'Le motif est celui de la région réglée sur la console.' }
];

/**
 * @param {{ key: string, baseId: number }} p
 * @param {string} gameId
 * @returns {string | null}
 */
export const formNoteIn = ({ key, baseId }, gameId) =>
  FORM_NOTES.find(x => x.species.includes(baseId) && x.games.includes(gameId) && !x.except?.includes(key))?.note || null;
