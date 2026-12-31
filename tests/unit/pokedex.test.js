import { describe, it, expect } from 'vitest';
import { GAMES } from '../../src/data/games.js';
import { TYPE_BY_ID } from '../../src/data/constants.js';
import { gamesFor, getPokemon, isAvailableIn, MAIN_DEX, parentKeyOf, POKEDEX } from '../../src/data/pokedex.js';

const inGames = key => gamesFor(getPokemon(key)).map(g => g.id);

describe('Pokédex', () => {
  it('complet : 1025 espèces, 57 formes régionales, clés uniques', () => {
    expect(MAIN_DEX.filter(p => !p.isForm).map(p => p.id)).toEqual(Array.from({ length: 1025 }, (_, i) => i + 1));
    expect(MAIN_DEX.filter(p => p.isForm)).toHaveLength(57);
    expect(new Set(POKEDEX.map(p => p.key)).size).toBe(POKEDEX.length);
    for (const p of POKEDEX) {
      expect(p.name, p.key).toBeTruthy();
      expect(p.types.length, p.key).toBeGreaterThan(0);
      // Seule exception : « Arceus ??? », sans type dans les jeux non plus.
      if (p.key !== 'v-arceus-unknown') for (const t of p.types) expect(TYPE_BY_ID[t], `${p.key} ${t}`).toBeTruthy();
    }
  });

  it('formes régionales : génération de leur région et nom anglais officiel', () => {
    expect(getPokemon('26-alola')).toMatchObject({ gen: 7, enName: 'Alolan Raichu', region: 'alola' });
    expect(getPokemon('25').gen).toBe(1);
    expect(getPokemon('128-paldea-blaze')).toMatchObject({ gen: 9, enName: 'Paldean Tauros (Blaze Breed)' });
    expect(getPokemon('58-hisui').enName).toBe('Hisuian Growlithe');
    for (const p of MAIN_DEX) expect(p.enName, p.key).not.toMatch(/undefined|alola$|galar$|hisui$|paldea$/);
  });

  it('pré-évolutions : jamais de boucle, et toujours un Pokémon connu', () => {
    for (const p of MAIN_DEX) {
      let key = p.key;
      for (let steps = 0; key; steps++) {
        expect(steps, p.key).toBeLessThan(4);
        key = parentKeyOf(key);
        if (key) expect(getPokemon(key), `${p.key} ← ${key}`).toBeTruthy();
      }
    }
    expect(parentKeyOf('862')).toBe('264-galar');
    expect(parentKeyOf('147')).toBeNull();
  });
});

describe('disponibilité par jeu', () => {
  it('forme classique ou régionale, selon ce qui existe dans le jeu', () => {
    // Alola : seul le Rattata d'Alola existe.
    expect(isAvailableIn(getPokemon('19'), 'usum')).toBe(false);
    expect(isAvailableIn(getPokemon('19-alola'), 'usum')).toBe(true);
    // Hisui : Caninos et Voltorbe classiques n'existent pas ; Zorua non plus.
    for (const key of ['58', '100', '570']) expect(isAvailableIn(getPokemon(key), 'pla'), key).toBe(false);
    expect(isAvailableIn(getPokemon('155'), 'pla')).toBe(true); // Héricendre, lui, y est
    expect(isAvailableIn(getPokemon('157'), 'pla')).toBe(false); // il devient Typhlosion de Hisui
    // Galar et Paldea : les formes classiques s'y transmettent par œuf (Pierre Stase).
    expect(isAvailableIn(getPokemon('52'), 'swsh')).toBe(true);
    expect(isAvailableIn(getPokemon('194'), 'sv')).toBe(true);
  });

  it('Pokémon obtenus sans figurer au Pokédex du jeu', () => {
    // Scan des îles, Ultra-Dimension, cadeaux…
    expect(inGames('152')).toContain('sm'); // Germignon (scan des îles)
    expect(inGames('1')).toContain('usum'); // Bulbizarre (scan des îles)
    expect(inGames('144')).toEqual(expect.arrayContaining(['usum', 'swsh', 'letsgo', 'xy']));
  });

  it('chaque jeu a de quoi chasser, chaque Pokémon chassable au moins un jeu', () => {
    for (const g of GAMES.filter(x => x.dexes)) expect(MAIN_DEX.filter(p => isAvailableIn(p, g.id)).length, g.id).toBeGreaterThan(100);
    const nowhere = MAIN_DEX.filter(p => !gamesFor(p).length).map(p => p.key);
    expect(nowhere).toEqual([]);
  });
});
