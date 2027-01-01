import { describe, it, expect } from 'vitest';
import { evolvesByTrade } from '../../src/data/evolutions.js';
import { getPokemon } from '../../src/data/pokedex.js';
import { ancestorsOf, eggOf, evolutionPath, needsEverstone } from '../../src/domain/family.js';

const ancestors = key => ancestorsOf(getPokemon(key)).map(p => p.key);
const egg = (key, game) => eggOf(getPokemon(key), game)?.key ?? null;
const path = (from, to, game) => evolutionPath(getPokemon(from), getPokemon(to), game);

describe('lignées', () => {
  it('pré-évolutions, formes régionales comprises', () => {
    expect(ancestors('149')).toEqual(['148', '147']); // Dracolosse
    expect(ancestors('862')).toEqual(['264-galar', '263-galar']); // Ixon vient des formes de Galar
    expect(ancestors('157-hisui')).toEqual(['156', '155']); // Typhlosion de Hisui vient de l'Héricendre classique
    expect(ancestors('147')).toEqual([]);
  });

  it('Pokémon qui sort de l\'œuf, selon le jeu', () => {
    expect(egg('149', 'sv')).toBe('147');
    expect(egg('25', 'gsc')).toBe('172'); // bébé dès la Gen 2
    expect(egg('862', 'swsh')).toBe('263-galar');
    expect(egg('195', 'sv')).toBe('194'); // Maraiste : l'Axoloto classique, pas celui de Paldea
    expect(egg('980', 'sv')).toBe('194-paldea');
    expect(egg('20-alola', 'usum')).toBe('19-alola');
    expect(egg('489', 'bdsp')).toBe('489'); // Phione : œuf de Manaphy
  });

  it('pas d\'œuf : Métamorph, légendaires, asexués sans lignée, évolution impossible dans le jeu', () => {
    for (const [key, game] of [['132', 'sv'], ['150', 'sv'], ['1000', 'sv'], ['26-alola', 'sv']]) expect(egg(key, game), `${key} ${game}`).toBeNull();
    expect(egg('26-alola', 'usum')).toBe('172'); // en Alola, Pikachu évolue bien en Raichu d'Alola
  });

  it('Pierre Stase pour garder une forme d\'une autre région', () => {
    expect(needsEverstone(getPokemon('52'), 'swsh')).toBe(true); // Miaouss classique en Galar
    expect(needsEverstone(getPokemon('52-galar'), 'sv')).toBe(true);
    expect(needsEverstone(getPokemon('194'), 'sv')).toBe(true); // Axoloto classique en Paldea
    expect(needsEverstone(getPokemon('194-paldea'), 'sv')).toBe(false);
    expect(needsEverstone(getPokemon('19-alola'), 'sm')).toBe(false);
    expect(needsEverstone(getPokemon('133'), 'sv')).toBe(false);
  });

  it('chemin d\'évolution : échange, genre, forme sauvage qui n\'évolue pas, impossibilités', () => {
    expect(path('147', '149', 'sv')).toEqual({ trade: false, wild: true, share: 1, notes: [], rare: [] });
    expect(path('93', '94', 'swsh').trade).toBe(true);
    expect(path('93', '94', 'pla').trade).toBe(false); // Fil de Liaison
    expect(path('93', '94', 'za').trade).toBe(true); // que Légendes Z-A n'a pas
    // Milobellus : par échange avec une Bel'Écaille, sauf dans les jeux où l'on monte sa Beauté.
    for (const game of ['bw', 'b2w2', 'usum', 'swsh', 'sv', 'za']) expect(path('349', '350', game).trade, game).toBe(true);
    for (const game of ['rse', 'dpp', 'oras', 'bdsp']) expect(path('349', '350', game).trade, game).toBe(false);
    expect(evolvesByTrade('350', 'hgss')).toBe(false); // Barpau n'y vit pas, mais un Barpau transféré peut y évoluer
    expect(path('415', '416', 'sv')).toMatchObject({ share: 8, rare: [expect.stringMatching(/femelle/)] }); // Apitrini : femelles seulement
    expect(path('848', 'v-toxtricity-low-key', 'swsh')).toMatchObject({ share: 1, notes: [expect.stringMatching(/nature/)], rare: [] });
    expect(path('550', '902', 'pla').wild).toBe(true);
    expect(path('550', '902', 'sv').wild).toBe(false); // Motif Rouge ou Bleu : n'évolue pas
    expect(path('133', '196', 'frlg')).toBeNull(); // pas de jour / nuit
    expect(path('25', '26', 'sm')).toBeNull(); // devient Raichu d'Alola
    expect(path('25', '26-alola', 'sm')).not.toBeNull();
    // Ultra-Soleil / Ultra-Lune : les deux, selon l'endroit.
    expect(path('25', '26', 'usum').notes).toEqual(['Fais évoluer Pikachu dans l\'Ultra-Dimension : ailleurs dans ce jeu, il devient Raichu d\'Alola.']);
    expect(path('25', '26-alola', 'usum').notes).toEqual([]);
    expect([egg('26', 'sm'), egg('26', 'usum')]).toEqual([null, '172']);
  });
});
