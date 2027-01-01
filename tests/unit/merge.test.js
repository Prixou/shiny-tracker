import { describe, it, expect } from 'vitest';
import { applyChange, applyListChange, mergeChanges } from '../../src/lib/merge.js';
import { sameJson } from '../../src/lib/json.js';

describe('applyChange', () => {
  it('reporte ajouts, modifications et suppressions, garde le reste de la cible', () => {
    const from = { a: 1, b: 2, c: 3 };
    const to = { a: 1, b: 20, d: 4 };
    expect(applyChange({ a: 100, b: 2, c: 3, e: 5 }, from, to)).toEqual({ a: 100, b: 20, d: 4, e: 5 });
  });

  it('objet dans un objet : seules ses clés changées sont reportées', () => {
    const from = { keys: { 1: true, 2: true }, name: 'A' };
    const to = { keys: { 2: true, 3: true }, name: 'A' };
    expect(applyChange({ keys: { 1: true, 2: true, 9: true }, name: 'B' }, from, to)).toEqual({ keys: { 2: true, 3: true, 9: true }, name: 'B' });
    expect(applyChange({ keys: null }, from, to)).toEqual({ keys: to.keys });
  });
});

describe('mergeChanges', () => {
  it('chaque champ suit le côté qui l\'a changé ; les deux : le plus récent', () => {
    const base = { a: 1, b: 1, c: 1, d: 1, opts: { x: 1, y: 2 } };
    const mine = { a: 2, b: 1, c: 2, d: 1, opts: { y: 2, x: 1 }, new: 'ici' };
    const theirs = { a: 1, b: 3, c: 3, opts: { x: 1, y: 3 } };
    expect(mergeChanges(mine, theirs, base, theirs)).toEqual({ a: 2, b: 3, c: 3, opts: { x: 1, y: 3 }, new: 'ici' });
    expect(mergeChanges(mine, theirs, base, mine).c).toBe(2);
  });
});

describe('sameJson', () => {
  it('compare le contenu, sans tenir compte de l\'ordre des champs ni des champs vides', () => {
    expect(sameJson({ a: 1, b: { c: [1, 2] } }, { b: { c: [1, 2] }, a: 1 })).toBe(true);
    expect(sameJson({ a: 1, note: '' }, { a: 1 })).toBe(true);
    expect(sameJson({ a: 1 }, { a: 1, note: null })).toBe(true);
    for (const [a, b] of [[{ a: 1 }, { a: 2 }], [{ a: 1 }, { a: 1, b: 0 }], [[1], [1, 2]], [[], {}], [{ a: 1 }, null], [0, ''], [false, null]]) expect(sameJson(a, b)).toBe(false);
  });
});

describe('applyListChange', () => {
  const [a, b, c] = ['a', 'b', 'c'].map(id => ({ id, n: 0 }));

  it('élément ajouté, modifié, retiré', () => {
    const b2 = { ...b, n: 1 };
    const d = { id: 'd', n: 9 };
    expect(applyListChange([a, b, c], [a, b, c], [d, b2, c])).toEqual([d, b2, c]);
  });

  it('la cible garde ses propres changements et ses nouveaux éléments', () => {
    const mine = { id: 'mine', n: 7 };
    const b2 = { ...b, n: 1 };
    expect(applyListChange([mine, { ...a, n: 5 }, { ...b, x: 1 }], [a, b, c], [a, b2, c])).toEqual([mine, { ...a, n: 5 }, { ...b, x: 1, n: 1 }]);
  });

  it('un élément supprimé de la cible n\'y revient pas', () => {
    expect(applyListChange([a], [a, b], [a, { ...b, n: 2 }])).toEqual([a]);
  });
});
