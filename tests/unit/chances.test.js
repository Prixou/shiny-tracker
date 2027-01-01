import { describe, it, expect, beforeAll } from 'vitest';
import { chancesOf } from '../../scripts/data/chances.mjs';
import { conditionName } from '../../scripts/data/conditions.mjs';
import { getPokemon } from '../../src/data/pokedex.js';
import { radarPlaces } from '../../src/domain/options/radar.js';
import { placesOf } from '../../src/domain/places.js';
import { loadEncounters } from '../../src/services/encounters.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const row = (key, game, place, mode) => placesOf(data, getPokemon(key))[game].find(r => r.name === place && r.mode === mode);
const chance = (...where) => row(...where).chance;

describe('chance d\'apparition', () => {
  it('jamais plus de 100 %', () => {
    const over = Object.entries(data.encounters).flatMap(([key, rows]) => rows.filter(r => !(r[5] >= 0 && r[5] <= 100)).map(r => [key, ...r]));
    expect(over.slice(0, 5)).toEqual([]);
  });

  it('la chance de la méthode, au meilleur moment, comme dans les tables des jeux', () => {
    expect(chance('16', 'frlg', 'Route 1', 'walk')).toBe(50); // Roucool
    expect(chance('280', 'rse', 'Route 102', 'walk')).toBe(4); // Tarsal
    expect(chance('193', 'gsc', 'Route 35', 'walk')).toBe(30); // Yanma, en apparition massive
    expect(chance('29', 'dpp', 'Route 201', 'walk')).toBe(20); // Nidoran♀, au Poké Radar (Diamant)
    expect(chance('311', 'hgss', 'Route 29', 'walk')).toBe(20); // Posipi, avec le Son Hoenn
    expect(chance('19', 'gsc', 'Route 38', 'walk')).toBe(40); // Rattata (Or)
    const rods = ['old-rod', 'good-rod', 'super-rod'].map(rod => chance('129', 'hgss', 'Route 30', rod));
    expect(rods).toEqual([85, 40, 20]); // Magicarpe : chaque canne a la sienne
  });

  it('dit quand la chance est vraie, sauf si c\'est tout le temps', () => {
    expect(row('16', 'frlg', 'Route 1', 'walk').when).toBe(''); // Roucool
    expect(row('19', 'gsc', 'Route 38', 'walk').when).toBe('la nuit'); // Rattata
    expect(row('193', 'gsc', 'Route 35', 'walk').when).toBe('apparition massive'); // Yanma
    expect(row('83', 'gsc', 'Route 38', 'walk').when).toBe('sauf la nuit'); // Canarticho, même pendant une apparition massive
    expect(row('29', 'dpp', 'Route 201', 'walk').when).toBe('Poké Radar'); // Nidoran♀
    expect(row('311', 'hgss', 'Route 29', 'walk').when).toBe('Son Hoenn'); // Posipi
    expect(row('37', 'swsh', 'Plaine Verdoyante', 'overworld').when).toBe('plein soleil'); // Goupix
  });

  it('ne demande jamais le Poké Radar là où il ne marche pas (grottes, tours)', () => {
    const asked = Object.entries(data.encounters).flatMap(([key, rows]) => rows
      .filter(r => data.games[r[0]] === 'dpp' && (data.conditions[r[7]] || '').includes('Poké Radar')).map(r => ({ key, name: data.locations[r[1]], mode: 'walk' })));
    expect(asked.length).toBeGreaterThan(50);
    expect(asked.filter(x => !radarPlaces('dpp', [x]).length)).toEqual([]);
    expect(row('92', 'dpp', 'Tour Perdue (2e ét.)', 'walk')).toMatchObject({ chance: 64, when: 'sauf la nuit' }); // Fantominus
  });

  it('rien pour une rencontre fixe, ni quand la source ne donne pas une vraie chance (Let\'s Go)', () => {
    expect(chance('100', 'gsc', 'Repaire Rocket d\'Acajou', 'static')).toBe(0); // Voltorbe
    expect(data.encounters['16'].filter(r => data.games[r[0]] === 'letsgo').map(r => r[5])).toEqual(expect.arrayContaining([0]));
  });

  it('additionne les emplacements d\'un même moment et garde le meilleur', () => {
    const chances = chancesOf([
      { key: '16', chance: 60, conditions: ['time-morning', 'time-day'] },
      { key: '16', chance: 10, conditions: [] },
      { key: '19', chance: 30, conditions: ['time-morning', 'time-day'] },
      { key: '163', chance: 90, conditions: ['time-night'] }
    ]);
    expect(Object.fromEntries(chances)).toEqual({
      16: { chance: 70, when: 'sauf la nuit' }, 19: { chance: 30, when: 'sauf la nuit' }, 163: { chance: 90, when: 'la nuit' }
    });
  });

  it('une condition qui ne change rien n\'est pas citée', () => {
    const slot = (key, chance, ...conditions) => ({ key, chance, conditions });
    const swarm = [slot('19', 60, 'swarm-no'), slot('193', 60, 'swarm-yes')];
    const chances = chancesOf([...swarm, slot('16', 40, 'time-day'), slot('163', 40, 'time-night')]);
    expect(Object.fromEntries(chances)).toEqual({
      19: { chance: 60, when: '' }, 193: { chance: 60, when: 'apparition massive' },
      16: { chance: 40, when: 'en journée' }, 163: { chance: 40, when: 'la nuit' }
    });
  });

  it('une table incomplète ne donne aucune chance', () => {
    const slots = [
      { key: '16', chance: 100, conditions: ['season-spring'] },
      { key: '19', chance: 40, conditions: ['season-winter'] }
    ];
    expect(Object.fromEntries(chancesOf(slots))).toEqual({ 16: { chance: 100, when: 'au printemps' } });
  });
});

describe('conditions en français', () => {
  it('courtes, et rien pour la situation ordinaire', () => {
    const times = ['time-morning', 'time-day', 'time-night'];
    const weather = ['weather-normal', 'weather-raining', 'weather-snowing', 'weather-thunderstorm', 'weather-fog'];
    expect(conditionName(times, times)).toBe('');
    expect(conditionName(['swarm-no'], ['swarm-yes', 'swarm-no'])).toBe('');
    expect(conditionName(['weather-normal', 'weather-raining'], weather)).toBe('');
    expect(conditionName(['time-morning', 'time-day'], times)).toBe('sauf la nuit');
    expect(conditionName(['weather-thunderstorm', 'weather-raining'], weather)).toBe('pluie ou orage');
    expect(conditionName(['weather-thunderstorm', 'weather-raining', 'weather-fog'], weather)).toBe('selon la météo');
  });

  it('une saison absente de la table compte : l\'hiver, des hautes herbes disparaissent sous la neige', () => {
    const seasons = ['season-spring', 'season-summer', 'season-autumn', 'season-winter'];
    const warm = seasons.slice(0, 3);
    expect(conditionName(warm, warm)).toBe('sauf en hiver');
    expect(conditionName(['season-winter'], ['season-winter'])).toBe('en hiver');
    expect(conditionName(seasons, seasons)).toBe('');
  });
});
