// Noms français des modes de rencontre PokéAPI (« walk », « old-rod »…) et des modes ajoutés (PKHeX, ÉV, LPA, Z-A).
/** @type {Record<string, string>} */
export const METHOD_NAMES = {
  walk: 'Herbes / grotte', surf: 'Surf', 'old-rod': 'Canne', 'good-rod': 'Super Canne', 'super-rod': 'Méga Canne',
  'rock-smash': 'Éclate-Roc', headbutt: 'Coup d\'Boule', gift: 'Cadeau', 'gift-egg': 'Œuf offert', 'only-one': 'Rencontre unique', fossil: 'Fossile ranimé',
  'dark-grass': 'Herbes sombres', 'grass-spots': 'Herbes qui bougent', 'cave-spots': 'Nuage de poussière', 'bridge-spots': 'Ombre sur un pont',
  'surf-spots': 'Remous (surf)', 'super-rod-spots': 'Remous (pêche)', 'yellow-flowers': 'Fleurs jaunes', 'purple-flowers': 'Fleurs violettes',
  'red-flowers': 'Fleurs rouges', 'rough-terrain': 'Terrain accidenté', pokeflute: 'Poké Flûte',
  'island-scan': 'Scan des îles', 'npc-trade': 'Échange en jeu', seaweed: 'Algues (plongée)', 'roaming-grass': 'Errant (herbes)', 'roaming-water': 'Errant (eau)',
  'devon-scope': 'Devon Scope', 'squirt-bottle': 'Carapuce à O', 'wailmer-pail': 'Wailmerrosoir', 'bug-contest': 'Concours de Capture d\'Insectes',
  'bubbling-spots': 'Bulles', horde: 'Horde', dexnav: 'Navi-Dex (Pokémon caché)', swarm: 'Apparition massive (une par jour)',
  'sv-wild': 'Sauvage', 'pla-wild': 'Sauvage', 'pla-distortion': 'Distorsion spatiale', 'pla-landmark': 'Arbre / minerai',
  'pla-mo': 'Apparition massive', 'pla-mmo': 'Mégapparition', 'honey-tree': 'Arbre à Miel', underground: 'Grands Souterrains',
  'za-wild': 'Sauvage', 'za-hyperspace': 'Dimension sauvage',
  static: 'Rencontre fixe', overworld: 'Visible sur la carte', 'overworld-special': 'Apparition rare', 'overworld-flying': 'En vol',
  'overworld-flying-special': 'En vol (rare)', 'overworld-water': 'Sur l\'eau', 'overworld-water-special': 'Sur l\'eau (rare)',
  'overworld-dirt': 'Terrain (dans le sol)', 'chase-water': 'Te poursuit sur l\'eau', sos: 'Appel à l\'aide', 'sos-ally': 'Allié appelé à l\'aide',
  'max-raid': 'Raid Dynamax', 'dynamax-adventure': 'Expédition Dynamax', wanderer: 'Se promène sur la carte', 'wanderer-water': 'Se promène sur l\'eau',
  'hidden-grotto': 'Trouée Cachée', 'headbutt-low': 'Coup d\'Boule', 'headbutt-normal': 'Coup d\'Boule', 'headbutt-high': 'Coup d\'Boule (rare)',
  'sky-ambush': 'Embuscade (ciel)', 'ground-ambush': 'Embuscade (sol)', 'ceiling-ambush': 'Embuscade (plafond)',
  'trash-can-ambush': 'Poubelle', 'rustling-bush-ambush': 'Buisson qui bouge', 'berry-trees': 'Arbre à baies',
  'feebas-tile-fishing': 'Pêche (Barpau)', 'poke-pelago': 'Poké Loisir (visiteur)', 'pokemon-ranger': 'Pokémon Ranger', 'pokemon-channel-pal': 'Pokémon Channel',
  'colosseum-bonus-disc-jpn': 'Disque bonus de Colosseum (Japon)', 'colosseum-bonus-disc-us': 'Disque bonus de Colosseum (États-Unis)'
};

/**
 * Nom lisible d'un mode de rencontre.
 * @param {string} m
 * @returns {string}
 */
export const encounterMethodName = m => METHOD_NAMES[m] || m.replace(/-/g, ' ');

// Façon de chasser selon le mode ; tous les autres modes sont des rencontres sauvages.
/** Rencontre unique ou qui se relance d'une sauvegarde : Soft Reset. */
export const RESET_MODES = new Set(['static', 'only-one', 'pokeflute', 'roaming-grass', 'roaming-water', 'squirt-bottle', 'wailmer-pail', 'devon-scope', 'island-scan']);
/** Pokémon reçu : Soft Reset, sans Charme Chroma. */
export const GIFT_MODES = new Set(['gift', 'gift-egg', 'fossil']);
/** Jamais un shiny à soi : Pokémon d'un autre Dresseur (échange), visiteurs, Trouées Cachées, autres appareils. */
export const NO_SHINY_MODES = new Set(['npc-trade', 'poke-pelago', 'hidden-grotto', 'pokemon-ranger', 'pokemon-channel-pal',
  'colosseum-bonus-disc-jpn', 'colosseum-bonus-disc-us']);
// Rencontres qui ont leur propre méthode (raids, expéditions, alliés appelés à l'aide).
const OWN_METHOD_MODES = new Set(['max-raid', 'dynamax-adventure', 'sos-ally']);
/** Rencontre sauvage ordinaire ? */
export const isWildMode = m => !RESET_MODES.has(m) && !GIFT_MODES.has(m) && !NO_SHINY_MODES.has(m) && !OWN_METHOD_MODES.has(m);
