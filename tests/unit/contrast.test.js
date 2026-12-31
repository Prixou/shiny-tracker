import { describe, it, expect } from 'vitest';
import { contrast, prefersDarkText } from '../../src/lib/contrast.js';
import { POKEMON_TYPES, REGIONS } from '../../src/data/constants.js';

const DARK = '#020617';
const LIGHT = '#ffffff';

describe('texte lisible sur une couleur', () => {
  it('rapport de contraste', () => {
    expect(contrast('#000000', LIGHT)).toBeCloseTo(21, 5);
    expect(contrast(LIGHT, LIGHT)).toBe(1);
    expect(contrast('#F7D02C', LIGHT)).toBeCloseTo(1.5, 1); // blanc sur jaune : illisible
  });

  it.each([...POKEMON_TYPES, ...REGIONS].map(c => [c.name, c.color]))('%s : au moins 4,5 pour 1', (_, color) => {
    expect(contrast(color, prefersDarkText(color) ? DARK : LIGHT)).toBeGreaterThanOrEqual(4.5);
  });

  it('foncé sur les couleurs claires, blanc sur les autres', () => {
    const color = id => POKEMON_TYPES.find(t => t.id === id).color;
    expect(['electric', 'ice', 'steel', 'ground', 'grass', 'water'].every(id => prefersDarkText(color(id)))).toBe(true);
    expect(['fighting', 'poison', 'ghost', 'dragon', 'dark'].some(id => prefersDarkText(color(id)))).toBe(false);
  });
});
