// Conditions d'apparition de PokéAPI (« time-night », « swarm-yes »…), en quelques mots français.

// À la source, l'avant-Panthéon de la Plaine Verdoyante porte le nom d'une rareté d'Antre.
/** « time-night » → « time » : les valeurs d'une même sorte de condition s'excluent. */
export const kindOf = condition => (condition === 'max-den-rarity-special' ? 'story' : condition.split('-')[0]);

// Absente d'ici : situation ordinaire (« swarm-no »…) ou avancement du jeu, rien à préciser.
const NAMES = {
  'swarm-yes': 'apparition massive', 'radar-on': 'Poké Radar', 'radio-hoenn': 'Son Hoenn', 'radio-sinnoh': 'Son Sinnoh',
  'bug-catching-contest-yes': 'Concours de Capture', 'headbutt-tree-rare': 'arbre rare', 'headbutt-tree-secret': 'arbre secret',
  'time-morning': 'le matin', 'time-day': 'en journée', 'time-night': 'la nuit',
  'weekday-tuesday': 'le mardi', 'weekday-thursday': 'le jeudi', 'weekday-saturday': 'le samedi', 'trash-can-type-thursday': 'le jeudi',
  'season-spring': 'au printemps', 'season-summer': 'en été', 'season-autumn': 'en automne', 'season-winter': 'en hiver',
  'weather-intense-sun': 'plein soleil', 'weather-overcast': 'temps couvert', 'weather-fog': 'brouillard', 'weather-raining': 'pluie',
  'weather-thunderstorm': 'orage', 'weather-snowing': 'neige', 'weather-snowstorm': 'tempête de neige', 'weather-sandstorm': 'tempête de sable',
  'slot2-ruby': 'cartouche Rubis', 'slot2-sapphire': 'cartouche Saphir', 'slot2-emerald': 'cartouche Émeraude',
  'slot2-firered': 'cartouche Rouge Feu', 'slot2-leafgreen': 'cartouche Vert Feuille',
  'berry-tree-type-red': 'Baies rouges', 'berry-tree-type-blue': 'Baies bleues', 'berry-tree-type-purple': 'Baies violettes',
  'berry-tree-type-green': 'Baies vertes', 'berry-tree-type-yellow': 'Baies jaunes', 'berry-tree-type-pink': 'Baies roses',
  'great-marsh-daily-slot': 'certains jours'
};
const nameOf = condition => NAMES[condition.replace(/-\d+-of-\d+$/, '')];
const ORDER = Object.values(NAMES);
// Trop de valeurs pour les citer toutes.
const MANY = { weather: 'selon la météo', slot2: 'cartouche GBA' };
/** Une saison absente de la table compte : l'hiver, les herbes de Flocombe disparaissent sous la neige. */
const SEASONS = ['season-spring', 'season-summer', 'season-autumn', 'season-winter'];

/**
 * Nom d'une condition remplie par n'importe laquelle de ces valeurs ; vide s'il n'y a rien à préciser.
 * @param {string[]} values
 * @param {string[]} known Toutes les valeurs de la table, celles-ci comprises.
 * @returns {string}
 */
export function conditionName(values, known) {
  const all = values.length && kindOf(values[0]) === 'season' ? SEASONS : known;
  if (values.length === all.length || !values.every(nameOf)) return '';
  const others = all.filter(v => !values.includes(v));
  if (values.length > 1 && others.length === 1 && nameOf(others[0])) return `sauf ${nameOf(others[0])}`;
  if (values.length > 2) return MANY[kindOf(values[0])];
  return values.map(nameOf).sort((a, b) => ORDER.indexOf(a) - ORDER.indexOf(b)).join(' ou ');
}
