import { describe, it, expect } from 'vitest';
import { applyChange, applyListChange } from '../../src/lib/merge.js';

describe('applyChange', () => {
  it('reporte ajouts, modifications et suppressions, garde le reste de la cible', () => {
    const from = { a: 1, b: 2, c: 3 };
    const to = { a: 1, b: 20, d: 4 };
    expect(applyChange({ a: 100, b: 2, c: 3, e: 5 }, from, to)).toEqual({ a: 100, b: 20, d: 4, e: 5 });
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
