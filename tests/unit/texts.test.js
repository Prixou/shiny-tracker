import { describe, it, expect } from 'vitest';
import { GAMES, gameIdFrom } from '../../src/data/games.js';
import { METHODS } from '../../src/data/methods.js';
import { MAIN_DEX, POKEDEX } from '../../src/data/pokedex.js';
import { BANK_DEADLINE, EXCLUSIVE_NOTES, homeTransfer } from '../../src/domain/bank.js';
import { bestOptions } from '../../src/domain/bestOptions.js';
import { whyNoHunt } from '../../src/domain/tips.js';
import { loadEncounters } from '../../src/services/encounters.js';

// Espace ordinaire devant « : ; ! ? % » » ou après « « » : le signe pourrait passer seul à la ligne.
const BREAKABLE = /( [:;!?%»](?=[\s.,)…]|$))|(« )/;
const wrong = texts => [...new Set(texts.filter(t => t && BREAKABLE.test(t)))];

describe('textes calculés : espaces insécables', () => {
  it('jeux et méthodes', () => {
    expect(wrong(GAMES.flatMap(g => [g.name, g.short, g.tip]))).toEqual([]);
    expect(wrong(METHODS.flatMap(m => [m.name, m.note, ...(m.options || []).flatMap(o => [o.label, o.short])]))).toEqual([]);
  });

  it('un jeu se retrouve par son nom, quelle que soit l\'espace devant « : » (anciennes sauvegardes)', () => {
    expect(gameIdFrom('Légendes Pokémon : Arceus')).toBe('pla');
    expect(gameIdFrom(GAMES.find(g => g.id === 'pla').name)).toBe('pla');
    for (const unknown of ['', null, undefined, 'Rubis', ' ', ':']) expect(gameIdFrom(unknown)).toBe('');
  });

  it('options de chaque Pokémon, raisons de ne pas chasser, transferts vers HOME', async () => {
    const data = await loadEncounters();
    const options = MAIN_DEX.flatMap(p => {
      const { main, others, extra, sure } = bestOptions(p, data);
      return [...main, ...others].flatMap(o => [o, ...o.more]).concat(extra, sure);
    });
    expect(wrong(options.flatMap(o => [o.label, o.note, o.estimate, ...o.locations]))).toEqual([]);
    expect(wrong(POKEDEX.map(whyNoHunt))).toEqual([]);
    expect(wrong(GAMES.flatMap(g => [homeTransfer(g.id, BANK_DEADLINE - 1), homeTransfer(g.id, BANK_DEADLINE + 1)]))).toEqual([]);
    expect(wrong(Object.values(EXCLUSIVE_NOTES))).toEqual([]);
  });
});
