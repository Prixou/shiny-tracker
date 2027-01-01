// Qui s'obtient dans quel jeu ? Déduit des lieux de capture, du Pokédex du jeu, puis des évolutions et de la
// reproduction possibles : espèces hors du Pokédex régional, formes régionales, formes classiques absentes.
import { EVOLVES_ONLY_IN, FORM_PARENTS, evolvesIn } from '../../src/data/evolutions.js';
import { REGIONAL_FORMS } from '../../src/data/forms.js';
import { GAMES } from '../../src/data/games.js';

const baseOf = key => Number(String(key).split('-')[0]);

// Jusqu'en Gen 7 et dans DEPS, tous les Pokémon connus à l'époque existent dans le jeu ; ensuite, seulement ceux du jeu.
const NATIONAL = { 1: 151, 2: 251, 3: 386, 4: 493, 5: 649, 6: 721, 7: 807 };
const nationalLimit = g => (g.id === 'bdsp' ? 493 : g.id === 'letsgo' ? 0 : NATIONAL[g.gen] || 0);
// Reçus en jeu, sans lieu de capture parce qu'ils sont toujours bloqués (ou distribués).
const RECEIVED = { bdsp: [151, 385, 490] };
const MANAPHY = '490';
const PHIONE = '489';

/**
 * @param {{ species: Array<{ id: number, f?: number, ne?: number, b?: number, l?: number, m?: number }>, dexes: Record<string, number[]> }} pokedex
 * @param {Record<string, any[]>} encounters Lignes par clé (createPlaces().build()).
 * @param {string[]} gameIds
 * @param {Record<string, number>} raids Raids classiques d'ÉV.
 * @returns {{ extra: Record<string, number[]>, formGames: Record<string, string[]>, replaced: Record<string, number[]> }}
 *   `extra` : espèces du jeu hors de son Pokédex ; `formGames` : jeux de chaque forme régionale ;
 *   `replaced` : espèces dont la forme classique n'existe pas dans le jeu.
 */
export function availability({ species, dexes }, encounters, gameIds, raids) {
  const parentOf = key => FORM_PARENTS[key] ?? (String(key).includes('-') ? null : species[key - 1]?.f != null ? String(species[key - 1].f) : null);
  const keys = [...species.map(s => String(s.id)), ...REGIONAL_FORMS.map(f => f.id)];
  const children = new Map();
  for (const k of keys) { const p = parentOf(k); if (p) children.set(p, [...(children.get(p) || []), k]); }
  const canBreed = k => { const s = species[baseOf(k) - 1]; return !s.ne && !s.l && !s.m; };
  const formSpecies = new Set(REGIONAL_FORMS.map(f => f.baseId));
  const formGames = Object.fromEntries(REGIONAL_FORMS.map(f => [f.id, []]));
  const extra = {};
  const replaced = {};
  for (const g of GAMES) {
    // Champions : seulement des Pokémon venus d'ailleurs, son Pokédex suffit.
    if (!g.dexes || g.id === 'champions') continue;
    const gi = gameIds.indexOf(g.id);
    const inDex = new Set(g.dexes.flatMap(d => dexes[d]));
    const found = new Set(Object.entries(encounters).filter(([, rows]) => rows.some(r => r[0] === gi)).map(([k]) => k));
    if (g.id === 'sv') for (const k of keys) if (k in raids) found.add(k);
    for (const id of RECEIVED[g.id] || []) found.add(String(id));
    const caught = new Set(found);
    const limit = nationalLimit(g);
    const exists = k => baseOf(k) <= limit || inDex.has(baseOf(k)) || caught.has(k);
    // Espèces sans forme régionale : le Pokédex du jeu fait foi.
    for (const id of inDex) if (!formSpecies.has(id)) found.add(String(id));
    for (let grew = true; grew;) {
      grew = false;
      for (const k of [...found]) {
        for (const c of children.get(k) || []) if (!found.has(c) && exists(c) && evolvesIn(c, g.id)) { found.add(c); grew = true; }
        if (!g.methods.includes('egg')) continue;
        // Dans les jeux récents, l'œuf d'un Pokémon présent existe toujours ; avant, son espèce peut ne pas être encore connue.
        const egg = k === MANAPHY ? PHIONE : canBreed(k) ? parentOf(k) : null;
        if (egg && !found.has(egg) && (!limit || exists(egg)) && !(k in EVOLVES_ONLY_IN && !evolvesIn(k, g.id))) { found.add(egg); grew = true; }
      }
    }
    for (const f of REGIONAL_FORMS) if (found.has(f.id)) formGames[f.id].push(g.id);
    const known = new Set([...found].map(baseOf));
    const more = [...known].filter(id => !inDex.has(id)).sort((a, b) => a - b);
    if (more.length) extra[g.id] = more;
    const gone = [...formSpecies].filter(id => (inDex.has(id) || known.has(id)) && !found.has(String(id))).sort((a, b) => a - b);
    if (gone.length) replaced[g.id] = gone;
  }
  return { extra, formGames, replaced };
}
