import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { GAME_BY_ID } from '../../src/data/games.js';
import { getPokemon, POKEDEX } from '../../src/data/pokedex.js';
import { CHANGES_FORM, TANOBY } from '../../src/data/variantPlaces.js';
import { huntOptions } from '../../src/domain/bestOptions.js';
import { optionPlaces } from '../../src/domain/options/places.js';
import { placesOf } from '../../src/domain/places.js';

// Chance d'apparition d'une forme : la sienne quand une table la donne, jamais celle de toute l'espèce.

let data;
beforeAll(async () => { data = await loadEncounters(); });
const places = (key, game) => placesOf(data, getPokemon(key))[game] || [];
/** Lieux dont la chance est connue : « lieu, mode, chance, moment ». */
const chances = (key, game) => places(key, game).filter(x => x.chance).map(x => [x.name, x.mode, x.chance, ...(x.when ? [x.when] : [])]).sort();

describe('chance d\'apparition d\'une forme', () => {
  it('Flabébé (X / Y) : dans les fleurs de sa couleur, sauf les rares Orange et Blanc, partout', () => {
    expect(chances('v-flabebe-blue', 'xy')).toEqual([['Route 7', 'purple-flowers', 30]]);
    expect(chances('v-flabebe-yellow', 'xy')).toEqual([['Route 4', 'yellow-flowers', 30], ['Route 7', 'yellow-flowers', 30]]);
    for (const [key, chance] of [['v-flabebe-orange', 4], ['v-flabebe-white', 1]]) {
      expect(chances(key, 'xy').map(x => x[2]), key).toEqual([chance, chance, chance, chance, chance]);
      expect(places(key, 'xy').map(x => `${x.name} ${x.mode}`), key).toEqual(places('669', 'xy').map(x => `${x.name} ${x.mode}`));
    }
    expect(chances('v-flabebe-yellow', 'usum')).toEqual([['Jardin de Mele-Mele', 'walk', 20]]); // à Alola, le Jaune seulement
    // Le Poké Radar suit : le Bleu se chasse dans les fleurs violettes.
    const radar = huntOptions(getPokemon('v-flabebe-blue'), data).find(o => o.game === 'xy' && o.cfg.method === 'radar');
    expect(radar).toMatchObject({ locations: ['Route 7'] });
  });

  it('Pitrouille : plus elle est grande, plus elle est rare', () => {
    const at16 = ['small', 'large', 'super'].map(size => chances(`v-pumpkaboo-${size}`, 'xy'));
    expect(at16).toEqual([20, 10, 1].map(chance => [['Route 16', 'rough-terrain', chance]]));
    const galar = (...list) => [['Miroir du Géant', 'overworld', list[0]], ['Plateau de Kickenham', 'overworld', ...list[1]], ['Route 4', 'overworld', list[2]]];
    expect(chances('v-pumpkaboo-small', 'swsh')).toEqual(galar(10, [10, 'orage'], 5));
    expect(chances('v-pumpkaboo-large', 'swsh')).toEqual(galar(5, [5, 'orage'], 5));
    expect(chances('v-pumpkaboo-super', 'swsh')).toEqual(galar(1, [1], 1)); // par tous les temps
  });

  it('Théffroi Authentique : 1 %, quel que soit le temps', () => {
    expect(chances('v-sinistea-antique', 'swsh')).toEqual([['Cimetière Ancien', 'overworld', 1], ['Cimetière Ancien', 'walk', 1], ['Forêt de Lumirinth', 'walk', 1]]);
  });

  it('Vivaldaim et Haydaim à Unys : la chance de leur saison, et seulement là où ils sont alors', () => {
    const entrance = 'Tour Dragospire (entrée)', outside = 'Tour Dragospire (extérieur)';
    for (const [season, when] of [['summer', 'en été'], ['autumn', 'en automne'], ['winter', 'en hiver']]) {
      for (const game of ['bw', 'b2w2']) {
        for (const key of [`v-deerling-${season}`, `v-sawsbuck-${season}`]) expect(new Set(chances(key, game).map(x => x[3])), `${key} ${game}`).toEqual(new Set([when]));
        expect(chances(`v-deerling-${season}`, game).map(x => x.slice(0, 3)), season).toEqual(chances('585', game)); // la même toute l'année
      }
    }
    expect(chances('v-sawsbuck-summer', 'bw')).toEqual([[outside, 'dark-grass', 30, 'en été']]);
    expect(chances('v-sawsbuck-autumn', 'b2w2')).toEqual([[entrance, 'walk'], [outside, 'dark-grass'], [outside, 'walk']].map(x => [...x, 35, 'en automne']));
    expect(chances('v-sawsbuck-winter', 'b2w2')).toEqual([[entrance, 'dark-grass'], [entrance, 'walk'], [outside, 'dark-grass'], [outside, 'walk']].map(x => [...x, 30, 'en hiver']));
    // La fiche et l'assistant disent le moment, puisque la forme n'est pas là le reste de l'année.
    const winter = getPokemon('v-sawsbuck-winter');
    const wild = huntOptions(winter, data, {}, { all: true }).find(o => o.game === 'bw' && o.cfg.method === 'wild');
    expect(optionPlaces(wild, winter, data)).toEqual([entrance, outside].map(name => `${name}\u00a0: 30\u00a0% (en hiver)`));
  });

  it('Zarbi : Rouge Feu / Vert Feuille, chaque lettre dans sa salle ; ailleurs, la chance de la lettre est inconnue', () => {
    expect(chances('v-unown-c', 'frlg')).toEqual([['Chambre Deulipe', 'walk', 50]]);
    expect(chances('v-unown-b', 'frlg')).toEqual([['Chambre Irix', 'walk', 2]]);
    expect(chances('v-unown-question', 'frlg')).toEqual([['Chambre Anemune', 'walk', 1]]);
    const totals = Object.values(TANOBY).map(room => Object.values(room).reduce((a, b) => a + b));
    expect(totals).toEqual([1, 100, 100, 100, 100, 100, 100]); // le reste de la première : des A
    for (const game of ['hgss', 'dpp', 'gsc']) {
      expect(places('v-unown-i', game).map(x => x.name), game).toEqual(places('201', game).map(x => x.name));
      expect(chances('v-unown-i', game), game).toEqual([]);
      expect(chances('201', game).every(x => x[2] === 100), game).toBe(true);
    }
  });

  it('la fiche de l\'espèce vaut pour toutes ses formes : ses chances ne changent pas', () => {
    expect(chances('669', 'xy').map(x => x[2])).toEqual([35, 35, 35, 5, 35]);
    expect(chances('710', 'xy')).toEqual([['Route 16', 'rough-terrain', 61]]);
    expect(chances('586', 'b2w2')).toContainEqual(['Tour Dragospire (extérieur)', 'walk', 35, 'sauf en hiver']);
    expect(chances('854', 'swsh')).toContainEqual(['Forêt de Lumirinth', 'walk', 11]);
  });

  it('formes d\'une même rencontre : jamais plus, ensemble, que leur espèce', () => {
    const inVersion = (bits, v) => !bits || !!(bits & (1 << v));
    /** Ce que les formes prennent, par espèce, jeu, lieu, mode, version et moment. @type {Map<string, { total: number, species: number }>} */
    const taken = new Map();
    for (const p of POKEDEX.filter(x => x.variantKind === 'form' && !CHANGES_FORM.has(x.baseId))) {
      for (const [game, rows] of Object.entries(placesOf(data, p))) {
        for (const r of rows.filter(x => x.chance)) {
          for (const v of (GAME_BY_ID[game].versions || ['']).keys()) {
            if (!inVersion(r.versions, v)) continue;
            const id = [p.baseId, game, r.name, r.mode, v, r.when].join(' | ');
            const all = data.encounters[p.baseId].filter(([g, loc, mode, , , , bits]) =>
              data.games[g] === game && data.locations[loc] === r.name && data.methods[mode] === r.mode && inVersion(bits, v));
            taken.set(id, { total: (taken.get(id)?.total || 0) + r.chance, species: Math.max(...all.map(x => x[5])) });
          }
        }
      }
    }
    expect(taken.size).toBeGreaterThan(200);
    expect([...taken].filter(([, x]) => x.total > x.species)).toEqual([]);
  });
});
