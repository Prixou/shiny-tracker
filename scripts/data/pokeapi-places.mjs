// Lieux de capture de PokéAPI : jeux Game Boy à 3DS, Let's Go et Épée / Bouclier (DLC compris), forme par forme.
import { REGIONAL_FORMS } from '../../src/data/forms.js';
import { chancesOf, hasTable } from './chances.mjs';
import { apiPath, fr, getJson, nameIn, pool } from './net.mjs';
import { placeName } from './placeNames.mjs';

// Version PokéAPI → jeu de l'application et rang de la version (ordre de `versions` dans data/games.js).
const VERSIONS = {
  red: ['rbj', 0], blue: ['rbj', 1], yellow: ['rbj', 2], gold: ['gsc', 0], silver: ['gsc', 1], crystal: ['gsc', 2],
  ruby: ['rse', 0], sapphire: ['rse', 1], emerald: ['rse', 2], firered: ['frlg', 0], leafgreen: ['frlg', 1],
  diamond: ['dpp', 0], pearl: ['dpp', 1], platinum: ['dpp', 2], heartgold: ['hgss', 0], soulsilver: ['hgss', 1],
  black: ['bw', 0], white: ['bw', 1], 'black-2': ['b2w2', 0], 'white-2': ['b2w2', 1], x: ['xy', 0], y: ['xy', 1],
  'omega-ruby': ['oras', 0], 'alpha-sapphire': ['oras', 1], sun: ['sm', 0], moon: ['sm', 1],
  'ultra-sun': ['usum', 0], 'ultra-moon': ['usum', 1], 'lets-go-pikachu': ['letsgo', 0], 'lets-go-eevee': ['letsgo', 1],
  sword: ['swsh', 0], shield: ['swsh', 1], 'the-isle-of-armor-sword': ['swsh', 0], 'the-isle-of-armor-shield': ['swsh', 1],
  'the-crown-tundra-sword': ['swsh', 0], 'the-crown-tundra-shield': ['swsh', 1]
};

// Zones mal nommées à la source, par jeu.
const AREA_FIXES = {
  // Boréas (Noir) et Fulguris (Blanc) parcourent Unys ; la zone indiquée par PokéAPI est un lieu de Kalos.
  'team-flare-secret-hq-area|bw': { place: 'Unys (errant)', method: 'roaming-grass' },
  'unova-route-23-area|b2w2': { place: 'Route 23' }
};
// Rencontres rangées par erreur dans un autre jeu (New Lavandia est à Hoenn), ou jamais distribuées (Grotte Métamo de RFVF).
const WRONG_ROWS = new Set(['sm|New Lavandia', ...[...'BCDEFGHI'].map(zone => `frlg|Grotte Métamo (${zone})`)]);

// Alola : ces espèces n'y existent que dans leur forme régionale, parfois rangée à la source sous l'espèce de base.
const ALOLA_GAMES = new Set(['sm', 'usum']);
const ALOLA_KEYS = new Set(REGIONAL_FORMS.filter(f => f.region === 'alola').map(f => f.id));
const keyIn = (key, game) => (ALOLA_GAMES.has(game) && ALOLA_KEYS.has(`${key}-alola`) ? `${key}-alola` : key);
// L'heure y manque à la source : les premiers sortent le jour, les autres prennent leur place la nuit.
const ALOLA_HOURS = {
  ...Object.fromEntries(['165', '166', '734', '735', '751'].map(k => [k, 'time-day'])),
  ...Object.fromEntries(['167', '168', '19-alola', '20-alola', '283'].map(k => [k, 'time-night']))
};

// Visiteurs du Poké Loisir : ni un cadeau ni une rencontre.
const POKE_PELAGO = 'Poké Loisir';
// Fossiles ranimés, rangés à la source avec les cadeaux (le Ptéra du Village Flottant, lui, est bien un cadeau).
const FOSSILS = new Set(['138', '140', '142', '345', '347', '408', '410', '564', '566', '696', '698', '880', '881', '882', '883']);
const modeOf = (method, key, game, place) => {
  if (method !== 'gift') return method;
  if (place === POKE_PELAGO) return 'poke-pelago';
  return FOSSILS.has(key) && !(key === '142' && ALOLA_GAMES.has(game)) ? 'fossil' : method;
};

/**
 * @param {ReturnType<import('./places.mjs').createPlaces>} places
 * @param {Array<{ key: string, pokeId: number }>} list Espèces et formes régionales.
 */
export async function addPokeApiPlaces(places, list) {
  const raw = await pool(list, 24, p => getJson(`/pokemon/${p.pokeId}/encounters/`), 'rencontres');
  // Seules les zones des jeux suivis comptent (Colosseum et XD exclus).
  const used = raw.map(l => (l || []).filter(e => e.version_details.some(v => VERSIONS[v.version.name])));
  const areaUrls = [...new Set(used.flat().map(e => e.location_area.url))];
  const areas = await pool(areaUrls, 24, url => getJson(apiPath(url)), 'zones');
  const locationUrls = [...new Set(areas.filter(Boolean).map(a => a.location.url))];
  const locations = await pool(locationUrls, 24, url => getJson(apiPath(url)), 'lieux');
  const locationByUrl = new Map(locationUrls.map((u, i) => [u, locations[i]]));
  const nameByArea = new Map(areaUrls.map((u, i) => {
    const a = areas[i];
    if (!a) return [u, null];
    const l = locationByUrl.get(a.location.url);
    const sub = nameIn(a.names, 'fr');
    const base = nameIn(l?.names, 'fr');
    // Lieu sans nom français : la zone traduite suffit.
    if (!base && sub) return [u, placeName(sub)];
    return [u, placeName(base || fr(l?.names, nameIn(l?.names, 'en') || a.name), sub)];
  }));

  const rows = used.flatMap((encounters, i) => encounters.flatMap(e => e.version_details.flatMap(vd => {
    const [game, version] = VERSIONS[vd.version.name] || [];
    const place = nameByArea.get(e.location_area.url);
    if (!game || !place || WRONG_ROWS.has(`${game}|${place}`)) return [];
    const fix = AREA_FIXES[`${e.location_area.name}|${game}`];
    const key = keyIn(list[i].key, game);
    return vd.encounter_details.map(d => ({
      key, game, version, place: fix?.place || place, method: modeOf(fix?.method || d.method.name, key, game, place),
      min: d.min_level, max: d.max_level, chance: d.chance,
      conditions: [...d.condition_values.map(c => c.name), ...(ALOLA_GAMES.has(game) && ALOLA_HOURS[key] ? [ALOLA_HOURS[key]] : [])],
      table: `${e.location_area.name}|${vd.version.name}|${d.method.name}`
    }));
  })));
  const chances = new Map(); // table → chance de chaque Pokémon et son moment
  for (const [table, slots] of Map.groupBy(rows, r => r.table)) {
    if (hasTable(slots[0].game, slots[0].method)) chances.set(table, chancesOf(slots));
  }
  for (const { key, game, place, method, min, max, table, version } of rows) {
    places.add(key, game, place, method, min, max, { ...chances.get(table)?.get(key), version });
  }
}
