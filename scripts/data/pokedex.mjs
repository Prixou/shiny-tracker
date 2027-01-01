// Pokédex : espèces, formes régionales, variantes et Pokédex régionaux, d'après PokéAPI.
import { REGIONAL_FORMS } from '../../src/data/forms.js';
import { ALL_DEX_NAMES } from '../../src/data/games.js';
import { fr, getJson, idFromUrl, nameIn, pool } from './net.mjs';

const TYPES = ['normal', 'fighting', 'flying', 'poison', 'ground', 'rock', 'bug', 'ghost', 'steel',
  'fire', 'water', 'grass', 'electric', 'psychic', 'ice', 'dragon', 'dark', 'fairy'];

// Formes jamais disponibles en shiny ou sans intérêt pour une collection.
const EXCLUDED_FORM = /-(totem|starter|cap|rock-star|belle|pop-star|phd|libre|cosplay|eternamax)(-|$)/;

/** Fautes des noms français de PokéAPI, et « Silvallié (Type : Feu) » écrit comme « Arceus Feu ». */
const FIXED_NAMES = [[/^Diagla\b/, 'Dialga'], [/\bNoyeau\b/, 'Noyau'], [/^Calyrex\b/, 'Sylveroy'], [/ \(Type : (.+)\)$/, ' $1']];
const fixedName = name => FIXED_NAMES.reduce((text, [wrong, right]) => text.replace(wrong, right), name);

/** Types de chaque Pokémon PokéAPI, dans l'ordre : { nom: ['grass', 'poison'] }. */
async function loadTypes() {
  const out = {};
  for (let n = 1; n <= TYPES.length; n++) {
    const t = await getJson(`/type/${n}/`);
    if (!TYPES.includes(t.name)) throw new Error(`Type inattendu : ${t.name}`);
    for (const { slot, pokemon } of t.pokemon) (out[pokemon.name] ||= [])[slot - 1] = t.name;
  }
  return out;
}

function speciesEntry(s, id, types, idByName) {
  const defaultVariety = s.varieties.find(v => v.is_default)?.pokemon.name;
  const entry = { id, n: nameIn(s.names, 'fr') || nameIn(s.names, 'en'), e: nameIn(s.names, 'en') || s.name, t: (types[defaultVariety] || []).filter(Boolean) };
  if (s.is_legendary) entry.l = 1;
  if (s.is_mythical) entry.m = 1;
  if (s.is_baby) entry.b = 1;
  if (s.has_gender_differences) entry.g = 1;
  // Groupe « Inconnu » : ne se reproduit pas (les bébés non plus, mais ils sortent des œufs de leurs évolutions).
  if (s.egg_groups?.some(g => g.name === 'no-eggs')) entry.ne = 1;
  // Pré-évolution directe (Manaphy donne des œufs de Phione, mais Phione n'évolue pas).
  if (s.evolves_from_species && s.name !== 'manaphy') entry.f = idByName[s.evolves_from_species.name];
  return entry;
}

async function buildVariants({ species, types, idByName, maxId }) {
  const regionalNames = new Set(REGIONAL_FORMS.map(f => f.apiName));
  const formIndex = await getJson('/pokemon-form/');
  const formsRaw = await pool(formIndex.results.map(r => idFromUrl(r.url)), 24, id => getJson(`/pokemon-form/${id}/`), 'formes');
  const pokemonCache = new Map();
  const variants = [];
  for (const f of formsRaw) {
    if (!f) continue;
    const pokemonName = f.pokemon.name;
    const pokemonId = idFromUrl(f.pokemon.url);
    if (regionalNames.has(f.name) || regionalNames.has(pokemonName)) continue;
    if (EXCLUDED_FORM.test(f.name)) continue;
    const isGmax = f.name.includes('-gmax');
    if (f.is_battle_only && !f.is_mega && !isGmax) continue;
    // Forme par défaut d'une espèce : déjà dans le Pokédex principal.
    if (f.is_default && pokemonId <= maxId) continue;
    if (!pokemonCache.has(pokemonId)) pokemonCache.set(pokemonId, await getJson(`/pokemon/${pokemonId}/`));
    const pokemon = pokemonCache.get(pokemonId);
    // Les variétés (Méga, Gigamax, Motisma…) ont leur sprite sur le Pokémon, pas sur la forme.
    const sprite = f.sprites?.front_shiny || (f.is_default ? pokemon?.sprites?.front_shiny : null);
    if (!sprite) continue;
    const spId = idByName[pokemon?.species.name];
    if (!spId) continue;
    // Femelle différente : l'app la montre déjà avec toutes les autres (« Mistigrix ♀ ») ; on garde seulement ses images à elle.
    if (species[spId - 1].g && f.form_name === 'female') {
      if (pokemonId > maxId) species[spId - 1].g = pokemonId;
      continue;
    }
    const baseFr = species[spId - 1].n;
    const formFr = fr(f.form_names);
    const name = fixedName(fr(f.names) || (formFr ? `${baseFr} (${formFr})` : `${baseFr} (${f.form_name || f.name})`));
    const slots = f.types?.length ? [...f.types].sort((a, b) => a.slot - b.slot).map(t => t.type.name) : (types[pokemonName] || species[spId - 1].t);
    variants.push({
      k: `v-${f.name}`,
      b: spId,
      n: name,
      e: f.name,
      t: slots.filter(Boolean),
      s: sprite.split('/sprites/pokemon/')[1],
      p: pokemonId > maxId ? pokemonId : 0,
      c: f.is_mega ? 'mega' : isGmax ? 'gmax' : 'form'
    });
  }
  variants.sort((a, b) => a.b - b.b || a.k.localeCompare(b.k));
  // Certaines formes n'existent qu'en interne (ex. Zygarde « Rassemblement ») : un seul exemplaire par nom affiché.
  const seenNames = new Set();
  for (let i = variants.length - 1; i >= 0; i--) {
    if (seenNames.has(variants[i].n)) variants.splice(i, 1); else seenNames.add(variants[i].n);
  }
  return variants;
}

async function buildDexes() {
  const dexIndex = await getJson('/pokedex/');
  const dexes = {};
  for (const r of dexIndex.results) {
    if (!ALL_DEX_NAMES.includes(r.name)) continue;
    const d = await getJson(`/pokedex/${idFromUrl(r.url)}/`);
    dexes[r.name] = [...new Set(d.pokemon_entries.map(e => idFromUrl(e.pokemon_species.url)))].sort((a, b) => a - b);
  }
  const missing = ALL_DEX_NAMES.filter(n => !dexes[n]);
  if (missing.length) throw new Error(`Pokédex manquants : ${missing.join(', ')}`);
  return dexes;
}

/**
 * Tout le Pokédex. `formIds` : identifiant PokéAPI de chaque forme régionale, pour lire ses lieux.
 */
export async function buildPokedex() {
  console.log('Types et index…');
  const types = await loadTypes();
  const index = await getJson('/pokemon/');
  const pokemonIdByName = Object.fromEntries(index.results.map(r => [r.name, idFromUrl(r.url)]));
  const maxId = (await getJson('/pokemon-species/')).count;

  console.log(`Espèces (${maxId})…`);
  const raw = await pool(Array.from({ length: maxId }, (_, i) => i + 1), 24, id => getJson(`/pokemon-species/${id}/`), 'espèces');
  const idByName = Object.fromEntries(raw.map((s, i) => [s.name, i + 1]));
  const species = raw.map((s, i) => speciesEntry(s, i + 1, types, idByName));

  console.log('Formes régionales et variantes…');
  const forms = REGIONAL_FORMS.map(f => {
    const p = pokemonIdByName[f.apiName];
    if (!p) throw new Error(`Forme introuvable : ${f.apiName}`);
    return { id: f.id, p, t: (types[f.apiName] || []).filter(Boolean) };
  });
  const variants = await buildVariants({ species, types, idByName, maxId });

  console.log('Pokédex régionaux…');
  const dexes = await buildDexes();
  return { species, forms, variants, dexes, maxId };
}
