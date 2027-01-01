// Formes et genres que le jeu ne met pas partout : leurs lieux et leurs versions, d'après les numéros de forme des tables de PKHeX.
// « Plumeline », « Sancoki » et « Tritosor » valent pour toute l'espèce et gardent tous ses lieux.

/**
 * Ce qui distingue une forme de son espèce dans un jeu.
 * @typedef {object} VariantRule
 * @property {string[]} [only] Les seuls lieux où elle apparaît (vide : aucun).
 * @property {string[]} [except] Les lieux de l'espèce où elle n'apparaît pas.
 * @property {string[]} [exceptModes] Les modes de rencontre qui ne la donnent jamais (genre imposé).
 * @property {number | Record<string, number>} [version] La seule version qui l'a (son rang dans `versions`), ou une par mode de rencontre.
 * @property {string[]} [both] Les lieux où elle est quand même dans les deux versions.
 */

const LAIR = ['Grand Antre Dynamax'];
const CAVE = 'Grands Souterrains (Grotte des Eaux Souterraines)';
const SEPTENTRIA = ['Terres Vierges de Septentria', 'Forêt Ternelle'];
// Hisui : les Sancoki et Tritosor de la Côte Lazuli sont de la mer Orient, tous les autres de la mer Occident.
const LAZULI = [
  'Côte Lazuli', 'Baie Sérénité', 'Havre des Algues', 'Passage des Marées', 'Cap du Voile', 'Coteau du Passage', 'Plage Ginkgo',
  'Rive des Revenants', 'Crique Paisible', 'Presqu\'île Tombolo', 'Île Crache-Feu', 'Chemin de la Source', 'Arche Poissigrand',
  'Plage Long-des-Îles', 'Bois Brise-Vent', 'Bivouac Côtier', 'Plage de l\'Errance', 'Main de Sable', 'Arène de la Lave',
  'Mont des Capumain', 'Lagune des Bains'
];

/** Unys : dans l'eau d'une version, dans les remous de l'autre. @param {number} water @returns {VariantRule} */
const unova = water => ({ version: { surf: water, 'super-rod': water, 'npc-trade': water, 'surf-spots': 1 - water, 'super-rod-spots': 1 - water } });
/** @param {string} garden Le seul endroit d'Alola où vit ce style. @param {string[]} paldea @returns {Record<string, VariantRule>} */
const oricorio = (garden, paldea) => ({ sm: { only: [garden] }, usum: { only: [garden] }, sv: { only: paldea } });

/**
 * Pokémon → jeu → règle. Jeu absent : tous les lieux de l'espèce. `null` : cette forme n'existe pas dans ce jeu.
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
  // Bargantua : la fiche de l'espèce a les versions du motif rouge, celui de son image.
  550: {
    bw: unova(0), b2w2: unova(0), xy: { version: { 'super-rod': 0, 'good-rod': 1 }, both: ['Route 21'] }, usum: { version: 0 },
    swsh: { version: 0, both: LAIR }
  },
  'v-basculin-blue-striped': {
    bw: unova(1), b2w2: unova(1), xy: { version: { 'super-rod': 1, 'good-rod': 0 }, except: ['Route 21'] }, usum: { version: 1 },
    swsh: { version: 1, both: LAIR }, pla: null, sv: { except: SEPTENTRIA }
  },
  'v-basculin-white-striped': { bw: null, b2w2: null, xy: null, usum: null, swsh: null, sv: { only: SEPTENTRIA } },
  'v-oricorio-pom-pom': oricorio('Jardin de Mele-Mele', ['Route de Cuchalaga', 'Caverne de la Crique', 'Zone Sud nº 5', 'Zone Sud nº 1']),
  'v-oricorio-pau': oricorio('Route 6', ['Zone Côtière', 'Dédale des Torches']),
  'v-oricorio-sensu': oricorio('Jardin de Poni', ['Plaine des Glycines']),
  'v-shellos-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 224', 'Verchamps'] }, oras: { version: 1 }, usum: { only: [] },
    bdsp: { only: ['Route 213', 'Route 224', CAVE] }, pla: { only: LAZULI }, sv: { except: ['Lac Asrol', 'Zone Ouest nº 2'] }
  },
  'v-gastrodon-east': {
    dpp: { only: ['Route 212 (est, vers Verchamps)', 'Route 213', 'Route 222', 'Route 224', 'Chenal 230', 'Verchamps'] }, xy: { only: [] },
    bdsp: { only: ['Route 222', 'Route 224', 'Chenal 230', CAVE] }, pla: { only: LAZULI }, sv: { except: ['Lac Asrol', 'Zone Ouest nº 2'] }
  }
};
