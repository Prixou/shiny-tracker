// Formes que les tables des jeux récents distinguent et qui ne changent pas après la capture (Vivaldaim Hiver, Flabébé Bleu…) :
// leurs lieux et leurs raids, à part de ceux de l'espèce, qui garde ceux de toutes ses formes.

const form = (name, ...list) => list.map(x => x && `v-${name}-${x}`);
const COLORS = ['yellow', 'orange', 'blue', 'white'];
const SEASONS = ['summer', 'autumn', 'winter'];
const SIZES = ['small', 'large', 'super'];
const CORES = ['orange', 'yellow', 'green', 'blue', 'indigo', 'violet'];

/** Espèce → clé de chaque numéro de forme, dans l'ordre de PKHeX (text_Forms) ; null : la forme de la fiche de l'espèce. */
const FORMS = {
  201: form('unown', null, ...'bcdefghijklmnopqrstuvwxyz', 'exclamation', 'question'),
  413: form('wormadam', null, 'sandy', 'trash'),
  422: form('shellos', null, 'east'), 423: form('gastrodon', null, 'east'),
  550: form('basculin', null, 'blue-striped', 'white-striped'),
  585: form('deerling', null, ...SEASONS), 586: form('sawsbuck', null, ...SEASONS),
  666: form('vivillon', 'icy-snow', 'polar', 'tundra', 'continental', 'garden', 'elegant', null, 'modern', 'marine', 'archipelago',
    'high-plains', 'sandstorm', 'river', 'monsoon', 'savanna', 'sun', 'ocean', 'jungle', 'fancy', 'poke-ball'),
  669: form('flabebe', null, ...COLORS), 670: form('floette', null, ...COLORS, 'eternal'), 671: form('florges', null, ...COLORS),
  710: form('pumpkaboo', null, ...SIZES), 711: form('gourgeist', null, ...SIZES),
  741: form('oricorio', null, 'pom-pom', 'pau', 'sensu'),
  744: form('rockruff', null, 'own-tempo'), 745: form('lycanroc', null, 'midnight', 'dusk'),
  774: form('minior', null, ...CORES.map(c => `${c}-meteor`), 'red', ...CORES),
  849: form('toxtricity', null, 'low-key'),
  854: form('sinistea', null, 'antique'), 855: form('polteageist', null, 'antique'),
  925: form('maushold', 'family-of-three', null),
  931: form('squawkabilly', null, 'blue-plumage', 'yellow-plumage', 'white-plumage'), 978: form('tatsugiri', null, 'droopy', 'stretchy'),
  982: form('dudunsparce', null, 'three-segment'), 999: form('gimmighoul', null, 'roaming'),
  1012: form('poltchageist', null, 'artisan'), 1013: form('sinistcha', null, 'masterpiece')
};
// Espèces dont la forme 1 est la femelle : la fiche de l'espèce est celle du mâle.
const FEMALES = new Set([678, 876, 902, 916]);
// À partir de ce numéro, la forme est tirée au hasard (ou vient d'une carte postale de Pokémon GO) : toutes conviennent, sauf
// le motif Poké Ball de Prismillon, seulement distribué.
const ANY_FORM = 30;
const GIVEN = 'v-vivillon-poke-ball';
/** Jeux dont les tables donnent la forme de chaque Pokémon sauvage. */
const EXACT_GAMES = ['bdsp', 'pla', 'sv', 'za'];

/** Formes à part que donne ce numéro. @param {number} species @param {number} form @returns {string[]} */
const variantKeys = (species, form) => (form >= ANY_FORM ? FORMS[species]?.filter(k => k !== GIVEN) : [FORMS[species]?.[form]])?.filter(Boolean) || [];

/**
 * Ajoute un lieu à chaque forme concernée.
 * @param {ReturnType<import('./places.mjs').createPlaces>} places
 * @param {number} species
 * @param {number} form Numéro de forme du jeu.
 * @param {[string, string, string, number, number, object?]} where
 */
export function addVariantPlace(places, species, form, ...where) {
  for (const key of variantKeys(species, form)) places.add(key, ...where);
}

/**
 * Versions des raids (bits), forme par forme : l'espèce a celles de toutes ses formes, le mâle et la femelle chacun les leurs.
 * @param {Array<{ species: number, form: number, bits: number }>} list
 * @param {(species: number, form: number) => string} formKey
 * @returns {Record<string, number>}
 */
export function raidVersions(list, formKey) {
  const raids = {};
  for (const { species, form, bits } of list) {
    const own = FEMALES.has(species) && form === 1 ? `${species}-f` : formKey(species, form);
    for (const key of [own, ...variantKeys(species, form)]) raids[key] = (raids[key] || 0) | bits;
  }
  return raids;
}

/**
 * Sépare les lieux des formes de ceux des espèces.
 * @param {ReturnType<ReturnType<import('./places.mjs').createPlaces>['build']>} built
 * @param {Record<string, number>} raids
 * @returns {{ encounters: Record<string, any[]>, forms: Record<string, Record<string, any[]>> }}
 *   `forms` : forme → jeu → ses lieux. Liste vide : l'espèce est dans ce jeu, mais pas sous cette forme.
 */
export function splitVariants(built, raids) {
  const encounters = Object.fromEntries(Object.entries(built.encounters).filter(([key]) => !key.startsWith('v-')));
  const forms = {};
  for (const [species, keys] of Object.entries(FORMS)) {
    for (const game of EXACT_GAMES) {
      const inGame = rows => (rows || []).filter(r => built.games[r[0]] === game);
      if (!inGame(encounters[species]).length && !(game === 'sv' && species in raids)) continue;
      for (const key of keys.filter(Boolean)) (forms[key] ||= {})[game] = inGame(built.encounters[key]);
    }
  }
  return { encounters, forms };
}
