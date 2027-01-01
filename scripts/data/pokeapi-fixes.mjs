// Erreurs de PokéAPI, relevées en comparant ses tables à celles des jeux d'origine (projets pret) et de PKHeX.

/**
 * @typedef {{ key: string, area: string, edition: string, place: string, method: string, min: number, max: number, chance: number, conditions: string[] }} Row
 *   Rencontre lue dans PokéAPI ; `edition` : sa version, au sens de PokéAPI.
 * @typedef {{ key?: string, method?: string, when?: string, level?: number, chance?: number[], twin?: boolean }} Match
 *   Lignes visées : hautes herbes par défaut, tous les modes avec « * ». `twin` : ligne en double dont seule la seconde est fausse.
 */

const DAY = 'time-day';
const MORNING = 'time-morning';
const NIGHT = 'time-night';
const SWARM = 'swarm-yes';
const NO_BLOCK = 'johto-safari-blocks-inactive';
const GS = 'gold silver';
const HGSS = 'heartgold soulsilver';
const SM = 'sun moon';
const USUM = 'ultra-sun ultra-moon';
const LETS_GO = 'lets-go-pikachu lets-go-eevee';
const SWSH = 'sword shield';
const ARMOR = 'the-isle-of-armor-sword the-isle-of-armor-shield';
const TUNDRA = 'the-crown-tundra-sword the-crown-tundra-shield';
const FISHING = 'super-rod bubbling-spots';
/**
 * Antres qu'on n'atteint qu'avec le vélo sur l'eau, obtenu trop tard pour y trouver encore un raid à 1 ou 2 étoiles. D'après PKHeX
 * (Encounters8Nest, GetInaccessibleRank12Nests), dont les nids ont été reconnus à leurs Pokémon.
 */
const WATER_DENS = [
  [SWSH, {
    'axews-eye': 'a', 'bridge-field': 'g', 'dusty-bowl': 'e', 'east-lake-axewell': 'e', 'giants-mirror': 'b', 'lake-of-outrage': 'abcd',
    'north-lake-miloch': 'ef', 'south-lake-miloch': 'cde', 'west-lake-axewell': 'ef'
  }],
  [ARMOR, {
    'challenge-beach': 'd', 'courageous-cavern': 'e', 'fields-of-honor': 'j', 'forest-of-focus': 'ade', 'honeycalm-island': 'abcdef',
    'honeycalm-sea': 'abcde', 'insular-sea': 'abcde', 'loop-lagoon': 'abcd', 'stepping-stone-sea': 'abcdefghi', 'training-lowlands': 'g', 'workout-sea': 'abcdefg'
  }],
  [TUNDRA, {
    'ballimere-lake': 'abcdefghijklmnopq', 'dyna-tree-hill': 'a', 'frigid-sea': 'abcdefghijklmn', 'giants-bed': 'goq', 'giants-foot': 'ce', 'three-point-pass': 'ab'
  }]
];
/** En apparition massive, un autre Pokémon prend la place la nuit ; la source l'oublie. */
const atNight = key => [{ conditions: [SWARM, MORNING, DAY] }, { key, conditions: [SWARM, NIGHT] }];

/**
 * Versions, zones, lignes visées, puis ce qui change (`null` : cette rencontre n'existe pas ; une liste : la ligne se partage).
 * @type {Array<[string, string, Match, Partial<Row> | Partial<Row>[] | null]>}
 */
const FIXES = [
  // Un Pokémon noté à la place d'un autre.
  [GS, 'kanto-route-8-area', { key: '19' }, { key: '17' }],
  [GS, 'kanto-route-18-area', { key: '198' }, { key: '89' }],
  [GS, 'burned-tower-b1f', { key: '126', when: DAY, level: 14 }, { key: '19' }],
  [GS, 'mt-mortar-b1f', { key: '19' }, { key: '66' }],
  [GS, 'mt-mortar-b1f', { key: '66' }, { key: '19' }],
  ['gold', 'kanto-route-4-area', { key: '19', when: NIGHT, chance: [30] }, { key: '21' }],
  ['silver', 'kanto-route-9-area', { key: '19', when: `${MORNING} ${DAY}`, level: 15 }, { key: '21' }],
  ['silver', 'johto-route-38-area johto-route-39-area', { key: '19', when: NIGHT }, { key: '52' }],
  ['silver', 'johto-route-38-area', { key: '20', when: SWARM }, { key: '52' }],
  ['silver', 'johto-route-38-area', { key: '83', when: SWARM }, atNight('52')],
  ['gold', 'johto-route-38-area', { key: '83', when: SWARM }, atNight('19')],
  [GS, 'johto-route-35-area', { key: '16', when: SWARM }, atNight('163')],
  [GS, 'whirl-islands-b3f', { key: '116', method: 'surf', level: 15 }, { min: 20, max: 24 }],
  [GS, 'whirl-islands-b3f', { key: '116', method: 'surf', level: 20 }, { key: '73' }],
  [GS, 'whirl-islands-b3f', { key: '73', method: 'surf' }, { key: '117' }],
  ['crystal', 'johto-route-31-area', { key: '10', level: 5 }, { key: '69' }],
  ['crystal', 'johto-route-35-area', { key: '52' }, { key: '54' }],
  ['crystal', 'johto-route-37-area', { key: '163', when: MORNING }, { key: '165' }],
  ['crystal', 'johto-route-37-area', { key: '164', when: MORNING }, { key: '166' }],
  ['crystal', 'johto-route-43-area', { key: '163' }, { key: '164' }],
  ['crystal', 'kanto-route-3-area kanto-route-4-area', { key: '20', chance: [4, 1] }, { key: '27' }],
  ['crystal', 'ice-path-1f ice-path-b1f ice-path-b2f ice-path-b3f', { key: '42', chance: [30] }, { key: '41' }],
  ['crystal', 'mt-silver-1f', { key: '217', when: NIGHT }, { key: '42' }],
  ['crystal', 'mt-silver-1f', { key: '126', when: NIGHT }, { key: '42' }],
  ['crystal', 'mt-silver-1f', { key: '42', when: NIGHT, chance: [5] }, { key: '55' }],
  ['crystal', 'mt-silver-2f', { key: '195' }, { key: '42' }],
  ['crystal', 'ruins-of-alph-outside', { key: '194', when: MORNING }, { key: '235' }],
  ['crystal', 'ruins-of-alph-outside', { key: '195', when: MORNING }, { key: '235' }],
  ['crystal', 'whirl-islands-1f', { key: '86', when: NIGHT, chance: [10] }, { key: '98' }],
  ['crystal', 'whirl-islands-1f', { key: '86', when: NIGHT, chance: [4, 1] }, { key: '42' }],
  [HGSS, 'johto-safari-zone-plains johto-safari-zone-mountain', { key: '17', when: NO_BLOCK }, { key: '19' }],
  [HGSS, 'johto-safari-zone-mountain', { key: '98', when: NO_BLOCK }, { key: '82' }],
  [HGSS, 'johto-safari-zone-mountain', { key: '364', when: NO_BLOCK }, { key: '41' }],
  [HGSS, 'johto-safari-zone-peak', { key: '76', when: NO_BLOCK }, { key: '75' }],
  [HGSS, 'johto-safari-zone-wasteland', { key: '67', when: `${DAY} ${NIGHT}` }, { key: '95' }],
  [HGSS, 'johto-safari-zone-savannah', { key: '29', when: NO_BLOCK, twin: true }, { key: '32' }],
  ['sun', 'verdant-cavern-trial-site', { key: '19-alola', method: 'bubbling-spots' }, { key: '734' }],
  ['shield', 'rolling-fields-main', { key: '271' }, { key: '270' }],
  ['the-isle-of-armor-sword', 'forest-of-focus-area', { key: '765', method: 'overworld' }, { key: '766' }],
  ['the-isle-of-armor-shield', 'forest-of-focus-area', { key: '766', method: 'overworld' }, { key: '765' }],
  ['the-isle-of-armor-shield', 'forest-of-focus-area', { key: '704', method: 'overworld' }, { key: '341' }],
  [ARMOR, 'stepping-stone-sea-main', { key: '278', method: 'overworld' }, { key: '819' }],

  // Zone ou mode mal noté.
  ['black white', 'team-flare-secret-hq-area', { method: 'static' }, { place: 'Unys (errant)', method: 'roaming-grass' }], // Boréas, Fulguris
  ['black-2 white-2', 'unova-route-23-area', { method: '*' }, { place: 'Route 23' }],
  [SM, 'alola-route-12-area', { key: '739', method: 'berry-trees' }, { place: 'Plage d\'Ula-Ula' }],
  [SWSH, 'glimwood-tangle-area', { method: 'overworld' }, { method: 'walk' }],
  [SWSH, 'galar-route-3-west', { method: 'overworld' }, { method: 'overworld-dirt' }],
  [SWSH, 'giants-mirror-main', { key: '420', method: 'overworld' }, { method: 'berry-trees' }],
  [SWSH, 'giants-mirror-main', { key: '820', method: 'overworld' }, { method: 'berry-trees' }],
  // Niveau mal noté (Porygon offert, Électrode de la Centrale).
  [LETS_GO, 'saffron-city-silph-co', { key: '137', method: 'gift' }, { min: 34, max: 34 }],
  [LETS_GO, 'kanto-power-plant-area', { key: '101', method: 'static' }, { min: 42, max: 42 }],

  // Table recopiée d'une zone voisine (Village Toko, Route 14, Récif de Poni, mer de Mele-Mele, Bassin Désertique, Cavernes Gronde-Mer).
  [`${SM} ${USUM}`, 'alola-route-14-area', {}, null],
  [`${SM} ${USUM}`, 'tapu-village-area', { method: FISHING }, null],
  [USUM, 'ancient-poni-path-area', { method: `surf ${FISHING}` }, null],
  [USUM, 'hauoli-city-beachfront', { method: FISHING }, null],
  [SWSH, 'giants-mirror-area-2', { method: 'overworld' }, null],
  [SWSH, 'giants-mirror-main', { method: 'overworld-water' }, null],
  [TUNDRA, 'giants-foot-area', { method: 'overworld-water' }, null],

  // Rencontre qui n'existe pas dans ce jeu.
  ['emerald', 'cave-of-origin-b1f cave-of-origin-b2f cave-of-origin-b3f', {}, null], // étages absents d'Émeraude
  ['ruby sapphire emerald firered leafgreen', 'hoenn-pokecenter-area kanto-pokecenter-area', { method: 'colosseum-bonus-disc-jpn' }, null], // don fait au Japon
  [SM, 'new-mauville-area', { method: '*' }, null], // à Hoenn
  ['firered leafgreen', [...'bcdefghi'].map(zone => `kanto-altering-cave-${zone}`).join(' '), {}, null], // jamais distribuées
  [HGSS, 'vermilion-city-ss-anne-dock', { key: '129', method: 'good-rod super-rod', when: SWARM }, null],
  [SM, 'alola-route-15-main', { key: '739', method: 'berry-trees' }, null],
  [ARMOR, 'honeycalm-sea-area', { key: '72' }, null], // pas d'herbe en pleine mer
  [ARMOR, 'brawlers-cave-area', { key: '54', method: 'overworld' }, null], // toujours le même temps dans une grotte
  [ARMOR, 'brawlers-cave-area courageous-cavern-area', { key: '242', method: 'overworld' }, null],
  [TUNDRA, 'roaring-sea-caves-area', { key: '583', method: 'overworld-water' }, null],
  ...WATER_DENS.map(([editions, dens]) => [
    editions, Object.entries(dens).flatMap(([area, letters]) => [...letters].map(x => `${area}-max-den-${x}`)).join(' '),
    { method: 'max-raid', when: 'max-den-rating-1-star max-den-rating-2-star' }, null
  ])
];

const words = s => s.split(' ');
const byArea = Map.groupBy(FIXES.flatMap(([editions, areas, match, change]) =>
  words(areas).map(area => ({ area, editions: words(editions), match, change }))), fix => fix.area);

/** @param {Row} row @param {Match} match */
const fits = (row, { key, method = 'walk', when, level, chance }) => (!key || key === row.key)
  && (method === '*' || words(method).includes(row.method))
  && (!when || words(when).some(c => row.conditions.includes(c)))
  && (!level || level === row.min) && (!chance || chance.includes(row.chance));

/**
 * Rencontres corrigées, sans celles qui n'existent pas.
 * @template {Row} T
 * @param {T[]} rows
 * @returns {T[]}
 */
export function fixRows(rows) {
  const twins = new Set();
  return rows.flatMap(row => {
    const fix = byArea.get(row.area)?.find(f => f.editions.includes(row.edition) && fits(row, f.match));
    if (!fix) return [row];
    if (fix.match.twin) {
      const id = [row.area, row.edition, row.min, ...row.conditions].join();
      if (!twins.delete(id)) { twins.add(id); return [row]; }
    }
    return [fix.change ?? []].flat().map(change => ({ ...row, ...change }));
  });
}
