// Génère src/data/pokedex.json (Pokédex, Pokédex régionaux, variantes, évolutions) et src/data/encounters.json
// (lieux de capture, forme par forme et version par version) à partir de PokéAPI (miroir PokeAPI/api-data) et des
// tables de rencontres de PKHeX. Étapes : scripts/data/.
// Usage : npm run data   (derrière un proxy, Node >= 22.21 : NODE_USE_ENV_PROXY=1 npm run data ;
// DATA_CACHE=dossier garde les téléchargements pour relancer sans rien redemander)
import { writeFile, mkdir } from 'node:fs/promises';
import { REGIONAL_FORMS } from '../src/data/forms.js';
import { availability } from './data/availability.mjs';
import { addFixedPlaces } from './data/fixed-places.mjs';
import { addPkhexPlaces } from './data/pkhex-places.mjs';
import { createPlaces } from './data/places.mjs';
import { addPokeApiPlaces } from './data/pokeapi-places.mjs';
import { buildPokedex } from './data/pokedex.mjs';
import { splitVariants } from './data/variants.mjs';

const { species, forms, variants, dexes, maxId } = await buildPokedex();

console.log('Lieux de capture (PokéAPI)…');
const places = createPlaces();
const pokeIds = new Map(forms.map(f => [f.id, f.p]));
await addPokeApiPlaces(places, [
  ...Array.from({ length: maxId }, (_, i) => ({ key: String(i + 1), pokeId: i + 1 })),
  ...REGIONAL_FORMS.map(f => ({ key: f.id, pokeId: pokeIds.get(f.id) })),
  // Formes et femelles que PokéAPI range à part (Bargantua Bleu, Wimessir ♀…) : leurs lieux sont aussi ceux de l'espèce.
  ...variants.filter(v => v.c === 'form' && v.p).map(v => ({ key: String(v.b), pokeId: v.p })),
  ...species.filter(s => s.g > 1).map(s => ({ key: String(s.id), pokeId: s.g }))
]);
// Sources incomplètes, remplacées par les tables du jeu : rencontres sauvages de ROSA (un tiers seulement des espèces)
// et appels à l'aide (alliés exclusifs seulement).
const ORAS_FIXED = new Set(['gift', 'gift-egg', 'static', 'devon-scope', 'npc-trade']);
places.drop(r => r.game === 'oras' && !ORAS_FIXED.has(r.method));
places.drop(r => r.method.startsWith('sos'));

console.log('Lieux de capture (tables des jeux, PKHeX)…');
const sv = await addPkhexPlaces(places);
addFixedPlaces(places);
const built = places.build();
const encounters = { ...built, ...splitVariants(built, sv.svRaids), ...sv };

// Présence de chaque Pokémon jeu par jeu : espèces hors Pokédex régional, formes régionales, formes classiques absentes.
const { extra, formGames, replaced } = availability({ species, dexes }, encounters.encounters, encounters.games, sv.svRaids);
for (const f of forms) f.g = formGames[f.id];

const data = new URL('../src/data/', import.meta.url);
await mkdir(data, { recursive: true });
await writeFile(new URL('pokedex.json', data), JSON.stringify({ species, forms, variants, dexes, extra, replaced }));
await writeFile(new URL('encounters.json', data), JSON.stringify(encounters));
console.log(`OK : ${species.length} espèces, ${forms.length} formes régionales, ${variants.length} variantes, ${Object.keys(dexes).length} Pokédex, ${Object.keys(encounters.encounters).length} Pokémon avec lieux.`);
