// Objectifs (⭐) : ce que rend le retrait d'une capture, et ce qu'en garde une fusion.
import { describe, expect, it } from 'vitest';
import { dropCatches } from '../../src/domain/goals.js';
import { mergeData, mergeImport } from '../../src/domain/sync.js';

const T = Date.UTC(2026, 11, 1);
const pikachu = (id, more = {}) => ({ id, key: '25', timestamp: T, date: '2026-12-01', updatedAt: T, ...more });
const data = (catches, wishlist = {}) => ({ catches, hunts: [], wishlist, lists: [] });
const first = pikachu('a', { wished: true });
const second = pikachu('b');

describe('retirer une capture rend son objectif', () => {
  const drop = (from, ...ids) => ids.reduce((d, id) => dropCatches(d, c => c.id === id, T + 1), from);

  it('deux exemplaires : il revient avec le dernier retiré, dans un ordre comme dans l\'autre', () => {
    for (const ids of [['a', 'b'], ['b', 'a']]) {
      expect(drop(data([second, first]), ids[0]).wishlist, ids[0]).toEqual({});
      expect(drop(data([second, first]), ...ids), ids.join()).toEqual({ catches: [], wishlist: { 25: true } });
    }
    expect(dropCatches(data([second, first]), c => c.key === '25', T + 1)).toEqual({ catches: [], wishlist: { 25: true } });
  });

  it('l\'exemplaire qui reste s\'en souvient, sans toucher aux autres ; sans objectif, rien ne bouge', () => {
    const other = { ...second, id: 'c', key: '133' };
    const before = data([other, second, first]);
    const after = drop(before, 'a');
    expect(after.catches).toEqual([other, { ...second, wished: true, updatedAt: T + 1 }]);
    expect(after.catches[0]).toBe(other);
    expect(drop(before, 'b')).toEqual({ catches: [other, first], wishlist: {} });
    expect(drop(before, 'c').wishlist).toBe(before.wishlist);
  });
});

describe('objectifs après une fusion', () => {
  const captured = data([first]);
  const unticked = data([], { 25: true });

  it('capture décochée puis retrouvée dans une sauvegarde : elle n\'est plus un objectif', () => {
    expect(mergeImport(unticked, captured)).toEqual(captured);
    expect(mergeImport(captured, unticked)).toEqual(captured); // sauvegarde d'avant la capture
  });

  it('retirée sur un appareil, modifiée sur l\'autre : gardée, et sans son étoile ; seulement retirée : l\'étoile reste', () => {
    const renamed = data([{ ...first, nickname: 'Volt', updatedAt: T + 5 }]);
    for (const sides of [[unticked, renamed], [renamed, unticked]]) expect(mergeData(...sides, captured)).toEqual(renamed);
    for (const sides of [[unticked, captured], [captured, unticked]]) expect(mergeData(...sides, captured)).toEqual(unticked);
  });

  it('étoile remise à la main sur un Pokémon déjà capturé : elle reste', () => {
    const again = data([first], { 25: true });
    for (const sides of [[again, captured], [captured, again]]) {
      expect(mergeData(...sides, captured)).toEqual(again);
      expect(mergeImport(...sides)).toEqual(again);
    }
    expect(mergeImport(data([], {}), again)).toEqual(again);
  });
});
