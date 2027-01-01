// Noms de lieux : une seule écriture par endroit, quelle que soit la source.
const plain = s => s.toLowerCase().normalize('NFD').replace(/[^a-z0-9]/g, '');
const digits = s => (s.match(/\d+/g) || []).join();

// Lieux dont PokéAPI n'a pas (ou mal) le nom français.
const FIXED = {
  'Champ de Baies d\'Alola': 'Champ de Baies',
  'Ecole Dresseurs · École des Dresseurs': 'École des Dresseurs',
  'Route 7 · Route 6': 'Route 7',
  'Max Dens in the Galar Wild Area · Tous les Antres Dynamax des Terres Sauvages': 'Terres Sauvages (tous les antres)',
  'Meetup Spot · Sentier de la Gare': 'Gare Terres Sauvages',
  'Energy Plant · Sommet de la Tour': 'Sommet de la tour',
  'Lagune Circulaire · Lagun Circulaire': 'Lagune Circulaire',
  'Caverne Pugnacité · Route de l\'Épreuve': 'Route de l\'Épreuve',
  'Forêt de Sleepwood (Deuxime partie)': 'Forêt de Sleepwood (Deuxième partie)',
  'Grand Ciel · Grand Envol': 'Grand Envol',
  'Grotte Métamo (A)': 'Grotte Métamo',
  'Grotte Zénith (-3)': 'Grotte Zénith (3e s-sol)',
  'Kalos (Sillonnant) · Erre dans Kalos': 'Kalos (errant)',
  'Sillonnant Kanto': 'Kanto (errant)',
  'Sillonnant Hoenn': 'Hoenn (errant)',
  'Sillonnant Johto': 'Johto (errant)',
  'Sillonnant Sinnoh': 'Sinnoh (errant)',
  'Mont Argenté · Mon Argenté (sommet)': 'Mont Argenté (sommet)',
  'Pré Floraville · Pré de Floraville': 'Pré Floraville',
  'Portail Safari · Porte du Parc Safari': 'Portail Safari',
  'Tunnel Runiem. · Tunnel Ruinemaniac (+ de 26 Zarbi différents attrapés)': 'Tunnel Ruinemaniac (plus de 26 Zarbi différents capturés)',
  'Ile Nouvellelune': 'Île Nouvellune',
  'Chemin Enfoui (entrée des égoûts de Volucité)': 'Chemin Enfoui (entrée des Égouts de Volucité)',
  'kalos-berry-fields-area': 'Champ de Baies',
  'hoenn-pokecenter-area': 'Centres Pokémon de Hoenn',
  'johto-pokemart-area': 'Boutiques Pokémon de Johto',
  'sinnoh-pokemart-area': 'Boutiques Pokémon de Sinnoh'
};

// Vieux jeux : capitales sans accent, noms de Pokémon en majuscules.
const SPELLING = [
  [/\bIle(s?)\b/g, 'Île$1'], [/\bEcume\b/g, 'Écume'], [/\bEcorcia\b/g, 'Écorcia'], [/\bEb[eè]nelle\b/g, 'Ébènelle'], [/\bEoliennes\b/g, 'Éoliennes'],
  [/\bCelestia\b/g, 'Célestia'], [/\bCHETIFLOR\b/g, 'Chétiflor'], [/\bTAUPIQUEUR\b/g, 'Taupiqueur'], [/\bRAMOLOSS\b/g, 'Ramoloss']
];

/** Apostrophes droites, accents, sans zone inconnue, sans parenthèse oubliée. */
export function cleanPlace(name) {
  let s = name.replace(/’/g, '\'').replace(/\s+/g, ' ').trim();
  for (const [wrong, right] of SPELLING) s = s.replace(wrong, right);
  s = s.replace(/\s*\(zone inconnue ?\d*\)/gi, '');
  // « Plaine Verdoyante (Antre E) », « (Zone principale) », « (Zone 2) » : le lieu suffit.
  s = s.replace(/\s*\((?:Antre [A-Z]|Zone principale|Principale|Zone \d+)\)/g, '');
  if ((s.match(/\(/g) || []).length > (s.match(/\)/g) || []).length) s += ')';
  return s;
}

/**
 * Nom d'un lieu PokéAPI : le lieu (`base`), précisé par sa zone (`sub`) quand elle apporte quelque chose.
 * @param {string} base
 * @param {string | undefined} sub
 */
export function placeName(base, sub) {
  const raw = sub && sub !== base ? `${base} · ${sub}` : sub || base;
  const known = FIXED[raw.replace(/’/g, '\'')];
  if (known) return known;
  const b = cleanPlace(base);
  const s = sub ? cleanPlace(sub) : '';
  if (!s || plain(s) === plain(b)) return FIXED[b] || b;
  if (plain(s).includes(plain(b))) return FIXED[s] || s;
  // « Chenal 19 · Route 19 » : le nom du jeu est Chenal.
  if (/^Chenal \d/.test(b) && digits(b) === digits(s) && /^Route \d+$/.test(s)) return b;
  if (/^Chenal \d/.test(b) && /^Route \d/.test(s)) return s.replace(/^Route \d+/, b);
  return FIXED[`${b} · ${s}`] || `${b} · ${s}`;
}

// Zones de données jamais utilisées dans le jeu.
export const isGhostPlace = name => !name || /^Inconnu/.test(name) || name.startsWith('－');
