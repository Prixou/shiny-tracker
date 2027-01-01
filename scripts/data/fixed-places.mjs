// Rencontres fixes, cadeaux et fossiles chassables que PokéAPI n'a pas (DEPS et Z-A en entier, quelques oublis ailleurs).
// Vérifiés un par un avec les tables de PKHeX ; dans DEPS et Z-A, les rencontres toujours bloquées n'y sont pas.
// Ligne : [Pokémon, lieu, mode, niveau, version (rang, absent : les deux)].
const PURE = 'Parc Rosa Rugosa (Espace Pur)';
const STRANGE = 'Parc Rosa Rugosa (Espace Mystérieux)';

const BDSP = [
  ...[387, 390, 393].map(k => [k, 'Lac Vérité', 'gift', 5]),
  [133, 'Unionpolis', 'gift', 5], [440, 'Unionpolis', 'gift-egg', 1], [447, 'Île de Fer', 'gift-egg', 1],
  ...[138, 140, 142, 345, 347, 408, 410].map(k => [k, 'Charbourg', 'fossil', 1]),
  [425, 'Parc Éolien', 'static', 22], [442, 'Route 209', 'static', 25], [479, 'Vieux Château', 'static', 15],
  [481, 'Sinnoh (errant)', 'roaming-grass', 50], [488, 'Sinnoh (errant)', 'roaming-grass', 50],
  [480, 'Lac Savoir (Caverne Savoir)', 'static', 50], [482, 'Lac Courage (Caverne Courage)', 'static', 50],
  [485, 'Mont Abrupt', 'static', 70], [486, 'Temple de Frimapic', 'static', 70], [487, 'Grotte du Retour', 'static', 70],
  [491, 'Île Nouvellune', 'static', 50], [492, 'Paradis Fleuri', 'static', 30], [493, 'Salle Originelle', 'static', 80],
  ...[377, 378, 379, 380, 381].map(k => [k, PURE, 'static', 70]), ...[150, 382, 383, 384].map(k => [k, STRANGE, 'static', 70]),
  [483, 'Colonnes Lances', 'static', 47, 0], ...[243, 244, 245].map(k => [k, PURE, 'static', 70, 0]), [250, STRANGE, 'static', 70, 0],
  [484, 'Colonnes Lances', 'static', 47, 1], ...[144, 145, 146].map(k => [k, PURE, 'static', 70, 1]), [249, STRANGE, 'static', 70, 1]
];

const ZA = [
  ...[142, 696, 698].map(k => [k, 'Illumis', 'fossil', 20]),
  // Légendaires de l'Hyperespace (Mega Dimension) : seuls à pouvoir être shiny.
  ...[380, 381, 638, 639, 640].map(k => [k, 'Extra Illumis', 'za-hyperspace', 60])
];

// Repos du Géant : Regigigas, une fois les autres Regi capturés. Zygarde (Terres Enneigées) : absent des tables de PokéAPI.
const SWSH = [[486, 'Repos du Géant', 'static', 100], [718, 'Grand Antre Dynamax', 'dynamax-adventure', 70]];

// Fossiles : ranimés à Roche-sur-Gliffe (XY) ou chez Devon à Mérouville (ROSA). Certains n'existent que dans une version.
const XY = [
  ...[142, 408, 410, 564, 566, 696, 698].map(k => [k, 'Roche-sur-Gliffe', 'fossil', 20]),
  ...[345, 347].map(k => [k, 'Roche-sur-Gliffe', 'fossil', 20, 0]), ...[138, 140].map(k => [k, 'Roche-sur-Gliffe', 'fossil', 20, 1])
];
const ORAS = [
  ...[142, 345, 347].map(k => [k, 'Mérouville', 'fossil', 20]),
  ...[140, 410, 566].map(k => [k, 'Mérouville', 'fossil', 20, 0]), ...[138, 408, 564].map(k => [k, 'Mérouville', 'fossil', 20, 1]),
  // Avec le Passe Éon : celui que l'histoire n'offre pas dans cette version.
  [380, 'Île du Sud', 'static', 30, 0], [381, 'Île du Sud', 'static', 30, 1],
  // Vols croisés en plein ciel, sur le dos de Latios ou de Latias.
  ...[276, 278, 279, 333].map(k => [k, 'Grand Envol', 'overworld-flying', 40]), ...[198, 425, 628].map(k => [k, 'Grand Envol', 'overworld-flying', 45])
];

// Giratina : PokéAPI n'a que Platine (niveau 47). Dans Diamant et Perle, la même grotte le donne au niveau 70.
const DPP = [0, 1].map(version => [487, 'Grotte Retour (après 3e pilier)', 'static', 70, version]);

const BW = [[555, 'Désert Délassant', 'static', 35]]; // les Darumacho immobiles
const LETSGO = [[131, 'Safrania · Sylphe SARL', 'gift', 34]]; // le Lokhlass d'un employé

// Concours de Capture d'Insectes de la Gen 2, absent de PokéAPI. Les mêmes dans les trois versions : [Pokémon, niveau min, niveau max, chance].
const CONTEST = [
  [10, 7, 18, 20], [13, 7, 18, 20], [11, 9, 18, 10], [14, 9, 18, 10], [12, 12, 15, 5], [15, 12, 15, 5],
  [48, 10, 16, 10], [46, 10, 17, 10], [123, 13, 14, 5], [127, 13, 14, 5]
];

/** @param {ReturnType<import('./places.mjs').createPlaces>} places */
export function addFixedPlaces(places) {
  // PokéAPI place les deux fossiles de Kalos là où on les trouve, pas là où on les ranime.
  places.drop(r => r.game === 'xy' && r.method === 'fossil');
  // PokéAPI met Latias et Latios du Passe Éon dans les deux versions.
  places.drop(r => r.game === 'oras' && r.method === 'static' && r.name === 'Île du Sud');
  for (const [game, list] of Object.entries({ bdsp: BDSP, za: ZA, swsh: SWSH, xy: XY, oras: ORAS, dpp: DPP, bw: BW, letsgo: LETSGO })) {
    for (const [key, place, method, level, version] of list) places.add(key, game, place, method, level, level, { version });
  }
  for (const [key, min, max, chance] of CONTEST) places.add(key, 'gsc', 'Parc Naturel', 'bug-contest', min, max, { chance });
}
