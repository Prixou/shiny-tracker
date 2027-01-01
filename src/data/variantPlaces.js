// Formes et genres que le jeu ne met pas partout : leurs lieux et leurs versions, d'après les numéros de forme des tables de PKHeX, et
// leur chance d'apparition, d'après les mêmes tables et les chances par emplacement de PokéAPI.
// Écarlate / Violet, Légendes Z-A, Légendes Arceus et DEPS n'ont pas besoin de règle : encounters.json y donne les lieux de chaque
// forme (scripts/data/variants.mjs). La fiche de l'espèce vaut pour toutes ses formes et garde tous ses lieux, sauf là où le jeu n'a
// pas du tout la sienne (WILD_FORM).

/**
 * Ce qui distingue une forme de son espèce dans un jeu (rien : elle a tous ses lieux).
 * @typedef {object} VariantRule
 * @property {string[]} [only] Les seuls lieux où elle apparaît (vide : aucun).
 * @property {string[]} [except] Les lieux de l'espèce où elle n'apparaît pas.
 * @property {string[] | Record<string, string[]>} [exceptModes] Les modes de rencontre qui ne la donnent jamais (genre imposé, forme vue
 *   seulement à l'appel), partout ou lieu par lieu.
 * @property {boolean} [ally] Elle ne vient qu'à l'appel d'un autre Pokémon : ses appels à l'aide sont ceux d'un allié (`sos-ally`).
 * @property {number | Record<string, number>} [version] La seule version qui l'a (son rang dans `versions`), ou une par mode de rencontre.
 * @property {string[]} [both] Les lieux où elle est quand même dans les deux versions.
 * @property {number | Record<string, number>} [chance] Sa propre chance d'apparition (%), partout ou lieu par lieu, là où celle de
 *   l'espèce est connue. 0, ou lieu absent : inconnue, rien ne s'affiche.
 * @property {string} [when] Quand cette chance est vraie, si ce n'est pas au même moment que celle de l'espèce.
 */

const LAIR = ['Grand Antre Dynamax'];
const TRIAL_ROAD = 'Route de l\'Épreuve';
const OLD_TEA = ['Cimetière Ancien', 'Repos du Géant', 'Lac Poké Ball'];
const SIZED_PUMPKINS = ['Route 4', 'Miroir du Géant', 'Plateau de Kickenham', 'Bois de Clairjour'];
/** @type {VariantRule} */
const EVERYWHERE = {};
/** Seulement par l'œuf ou l'évolution. @type {VariantRule} */
const NOWHERE = { only: [] };
/** Alliés appelés à l'aide, jamais la rencontre de départ. @type {VariantRule} */
const CALLED = { exceptModes: ['walk'], ally: true };

/** Unys : dans l'eau d'une version, dans les remous de l'autre. @param {number} water @returns {VariantRule} */
const unova = water => ({ version: { surf: water, 'super-rod': water, 'npc-trade': water, 'surf-spots': 1 - water, 'super-rod-spots': 1 - water } });
/** @param {string} garden Le seul endroit d'Alola où vit ce style. @returns {Record<string, VariantRule>} */
const oricorio = garden => ({ sm: { only: [garden] }, usum: { only: [garden] } });
/** La même règle dans les deux paires de jeux d'Unys. @param {VariantRule} rule @returns {Record<string, VariantRule>} */
const inUnova = rule => ({ bw: rule, b2w2: rule });
// Haydaim n'est dans ces herbes-là qu'en hiver.
const OUT_OF_WINTER = { exceptModes: { 'Tour Dragospire (entrée)': ['dark-grass'] } };
/** La même règle pour plusieurs formes. @param {string} name @param {string[]} forms @param {Record<string, VariantRule | null>} rules */
const same = (name, forms, rules) => Object.fromEntries(forms.map(form => [`v-${name}-${form}`, rules]));

const SIZES = ['small', 'large', 'super'];
/**
 * Zarbi de Rouge Feu / Vert Feuille : les lettres de chaque salle et leur part (%), d'après le code du jeu (pret/pokefirered) et PKHeX.
 * Le A, qui n'a pas sa fiche, est à 99 % dans la première.
 * @type {Record<string, Record<string, number>>}
 */
export const TANOBY = {
  'Chambre Anemune': { question: 1 },
  'Chambre Deulipe': { c: 50, d: 30, h: 14, u: 5, o: 1 },
  'Chambre Prois': { n: 60, s: 30, i: 8, e: 2 },
  'Chambre Jonquatre': { p: 40, l: 20, j: 20, r: 14, q: 6 },
  'Chambre Hibicinq': { y: 40, g: 25, t: 20, f: 13, k: 2 },
  'Chambre Irix': { v: 50, w: 30, x: 10, m: 8, b: 2 },
  'Chambre Poinsept': { z: 99, exclamation: 1 }
};
const CORES = ['red', 'orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];
// Motifs de Prismillon que donne la région réglée sur une 3DS ; Légendes Z-A n'a que Floraison (l'espèce) et Verdure.
const PATTERNS = ['icy-snow', 'polar', 'tundra', 'continental', 'elegant', 'modern', 'marine', 'archipelago', 'high-plains', 'sandstorm',
  'river', 'monsoon', 'savanna', 'sun', 'ocean', 'jungle'];
const CREAMS = ['vanilla-cream', 'ruby-cream', 'matcha-cream', 'mint-cream', 'lemon-cream', 'salted-cream', 'ruby-swirl', 'caramel-swirl', 'rainbow-swirl'];
const SWEETS = ['strawberry', 'berry', 'love', 'star', 'clover', 'flower', 'ribbon'];

/**
 * Pokémon → jeu → règle. Jeu absent : tous les lieux de l'espèce, faute de savoir (`knowsPlaces`, domain/places.js), et pour une forme,
 * sans leur chance, qui est celle de toute l'espèce. `null` : cette forme n'existe pas dans ce jeu.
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
  // Zarbi : toutes les lettres à la Grotte Mirage, le I et le V dans toutes les ruines en 2G (`isDullUnown`), où les deux signes
  // n'existaient pas encore ; dans celles des autres jeux, elles changent selon la salle.
  ...Object.fromEntries(Object.entries(TANOBY).flatMap(([room, letters]) => Object.entries(letters).map(([letter, chance]) => [
    `v-unown-${letter}`, { oras: EVERYWHERE, frlg: { only: [room], chance }, ...('iv'.includes(letter) && { gsc: { chance: 0 } }), ...(letter.length > 1 && { gsc: null }) }
  ]))),
  // Deoxys : sa forme dépend de la version.
  'v-deoxys-attack': { frlg: { version: 0 }, rse: null }, 'v-deoxys-defense': { frlg: { version: 1 }, rse: null }, 'v-deoxys-speed': { frlg: null },
  422: { swsh: NOWHERE },
  'v-shellos-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 224', 'Verchamps'] }, oras: { version: 1 }, usum: NOWHERE, swsh: EVERYWHERE
  },
  423: { sm: NOWHERE, usum: NOWHERE, swsh: NOWHERE },
  'v-gastrodon-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 222', 'Route 224', 'Chenal 230', 'Verchamps'] }, xy: NOWHERE,
    sm: EVERYWHERE, usum: EVERYWHERE, swsh: EVERYWHERE
  },
  // Bargantua : la fiche de l'espèce a les versions du motif rouge, celui de son image.
  550: {
    bw: unova(0), b2w2: unova(0), xy: { version: { 'super-rod': 0, 'good-rod': 1 }, both: ['Route 21'] }, usum: { version: 0 },
    swsh: { version: 0, both: LAIR }, pla: NOWHERE
  },
  'v-basculin-blue-striped': {
    bw: unova(1), b2w2: unova(1), xy: { version: { 'super-rod': 1, 'good-rod': 0 }, except: ['Route 21'] }, usum: { version: 1 },
    swsh: { version: 1, both: LAIR }, pla: null
  },
  'v-basculin-white-striped': { bw: null, b2w2: null, xy: null, usum: null, swsh: null },
  // Vivaldaim et Haydaim : à Unys, la forme de la saison en cours ; seulement la forme Printemps ensuite.
  'v-deerling-summer': { ...inUnova({ when: 'en été' }), oras: NOWHERE },
  'v-deerling-autumn': { ...inUnova({ when: 'en automne' }), oras: NOWHERE },
  'v-deerling-winter': { ...inUnova({ when: 'en hiver' }), oras: NOWHERE },
  'v-sawsbuck-summer': { ...inUnova({ ...OUT_OF_WINTER, when: 'en été' }), xy: NOWHERE },
  'v-sawsbuck-autumn': { ...inUnova({ ...OUT_OF_WINTER, when: 'en automne' }), xy: NOWHERE },
  'v-sawsbuck-winter': { ...inUnova({ chance: 30, when: 'en hiver' }), xy: NOWHERE },
  ...same('vivillon', PATTERNS, { xy: EVERYWHERE, za: null }),
  'v-vivillon-garden': { xy: EVERYWHERE },
  'v-vivillon-fancy': { xy: null, usum: null, za: null },
  // Flabébé : dans les fleurs de sa couleur ; les rares Orange et Blanc partout.
  669: { usum: NOWHERE },
  'v-flabebe-orange': { xy: { chance: 4 }, usum: CALLED }, 'v-flabebe-white': { xy: { chance: 1 }, usum: CALLED },
  'v-flabebe-yellow': { xy: { exceptModes: ['walk', 'red-flowers', 'purple-flowers'], chance: 30 }, usum: EVERYWHERE },
  'v-flabebe-blue': { xy: { exceptModes: ['walk', 'red-flowers', 'yellow-flowers'], chance: 30 }, usum: NOWHERE },
  ...same('floette', ['orange', 'white'], { xy: NOWHERE, usum: CALLED }),
  'v-floette-yellow': { xy: EVERYWHERE, usum: NOWHERE }, 'v-floette-blue': { xy: EVERYWHERE, usum: { only: ['Jardin de Poni'] } },
  // Pitrouille et Banshitrouye : au Safari des Amis et dans la plupart des raids, toujours la taille moyenne.
  'v-pumpkaboo-small': {
    xy: { only: ['Route 16'], chance: 20 },
    swsh: { only: SIZED_PUMPKINS, chance: { 'Route 4': 5, 'Miroir du Géant': 10, 'Plateau de Kickenham': 10 } }
  },
  'v-pumpkaboo-large': { xy: { only: ['Route 16'], chance: 10 }, swsh: { only: SIZED_PUMPKINS, chance: 5 } },
  'v-pumpkaboo-super': { xy: { only: ['Route 16'], chance: 1 }, swsh: { only: SIZED_PUMPKINS, chance: 1, when: '' } },
  ...same('gourgeist', SIZES, { swsh: { only: ['Plage de l\'Épreuve', 'Caverne Pugnacité', 'Mer Align\'Îlots'] } }),
  'v-oricorio-pom-pom': oricorio('Jardin de Mele-Mele'), 'v-oricorio-pau': oricorio('Route 6'), 'v-oricorio-sensu': oricorio('Jardin de Poni'),
  // Rocabot Tempo Perso et Lougaroc Crépusculaire : inconnus de Soleil / Lune, offerts ou nés d'un œuf ensuite, en raid dans Épée / Bouclier.
  'v-rockruff-own-tempo': { sm: null, usum: NOWHERE, swsh: { only: [TRIAL_ROAD], exceptModes: ['overworld', 'wanderer'] } },
  'v-lycanroc-dusk': { sm: null, usum: NOWHERE, swsh: { only: [TRIAL_ROAD], exceptModes: ['wanderer'] } },
  'v-lycanroc-midnight': { sm: EVERYWHERE, usum: EVERYWHERE, swsh: { version: { 'max-raid': 1 }, both: [TRIAL_ROAD] } },
  ...same('minior', [...CORES, ...CORES.slice(1).map(c => `${c}-meteor`)], { sm: EVERYWHERE, usum: EVERYWHERE }),
  'v-toxtricity-low-key': { swsh: { version: 1, only: ['Plaine Granfroy', 'Repos du Géant', 'Mer Banquise', 'Croisée Trois-Voies', 'Lac Poké Ball'] } },
  'v-sinistea-antique': { swsh: { only: ['Forêt de Lumirinth', ...OLD_TEA], chance: 1, when: '' } },
  'v-polteageist-antique': { swsh: { only: OLD_TEA, exceptModes: ['wanderer'] } },
  // Charmilly : les raids n'ont que « Lait Vanille, Sucre Fraise », la fiche de l'espèce ; l'évolution de Crèmy donne les autres.
  ...same('alcremie', CREAMS.flatMap(c => SWEETS.map(s => `${c}-${s}-sweet`)).slice(1), { swsh: NOWHERE, sv: NOWHERE }),
  // Formes distribuées ou offertes une seule fois, jamais shiny : elles n'ont pas les lieux de leur espèce.
  'v-pichu-spiky-eared': Object.fromEntries(['za', 'sv', 'pla', 'bdsp', 'swsh', 'usum', 'sm', 'oras', 'xy', 'dpp', 'rse', 'frlg', 'gsc'].map(g => [g, null])),
  'v-greninja-battle-bond': { za: NOWHERE, usum: NOWHERE, xy: null }, 'v-vivillon-poke-ball': { xy: NOWHERE },
  'v-floette-eternal': { sv: null, usum: null, xy: null }, 'v-magearna-original': { usum: null, sm: null }, 'v-ursaluna-bloodmoon': { pla: null },
  'v-gimmighoul-roaming': { za: null }
};

/**
 * Espèce dont la forme de la fiche ne vit pas dans un jeu → celle qu'on y rencontre à sa place. D'après PKHeX.
 * @type {Record<string, Record<string, string>>}
 */
export const WILD_FORM = {
  422: { swsh: 'v-shellos-east' }, 423: { sm: 'v-gastrodon-east', usum: 'v-gastrodon-east', swsh: 'v-gastrodon-east' },
  550: { pla: 'v-basculin-white-striped' }, 669: { usum: 'v-flabebe-yellow' }
};

/** Espèce dont la fiche n'a que les lieux d'une version (VARIANT_PLACES) → la forme que l'autre version a à sa place. */
export const OTHER_VERSION_FORM = { 550: 'v-basculin-blue-striped', 678: '678-f', 876: '876-f' };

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
