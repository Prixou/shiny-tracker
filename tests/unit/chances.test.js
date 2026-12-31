import { describe, it, expect, beforeAll } from 'vitest';
import { chancesOf } from '../../scripts/data/chances.mjs';
import { getPokemon } from '../../src/data/pokedex.js';
import { placesOf } from '../../src/domain/places.js';
import { loadEncounters } from '../../src/services/encounters.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });
const chance = (key, game, place, mode) => placesOf(data, getPokemon(key))[game].find(r => r.name === place && r.mode === mode).chance;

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
    expect(Object.fromEntries(chances)).toEqual({ 16: 70, 19: 30, 163: 90 });
  });

  it('une table incomplète ne donne aucune chance', () => {
    const slots = [
      { key: '16', chance: 100, conditions: ['season-spring'] },
      { key: '19', chance: 40, conditions: ['season-winter'] }
    ];
    expect(Object.fromEntries(chancesOf(slots))).toEqual({ 16: 100 });
  });
});
