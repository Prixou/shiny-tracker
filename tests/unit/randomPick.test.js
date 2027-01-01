import { describe, it, expect } from 'vitest';
import data from '../../src/data/encounters.json';
import { needsLostItem } from '../../src/data/fixed.js';
import { GAMES, GAME_BY_ID, isLockedIn } from '../../src/data/games.js';
import { MAIN_DEX, getPokemon } from '../../src/data/pokedex.js';
import { directOption, huntOptions } from '../../src/domain/bestOptions.js';
import { huntMethodIndex } from '../../src/domain/huntIndex.js';
import { RANDOM_REGIONS, huntableKeys, isRandomGame, randomHunt, randomOptions, randomPool } from '../../src/domain/randomPick.js';

const huntable = (game, hidden) => huntableKeys(huntMethodIndex(data), game, hidden);
const opts = extra => randomOptions({ pool: 'all', ...extra });
const ctx = (game = null, extra = {}) => ({ shinies: {}, wishlist: {}, huntable: huntable(game), ...extra });
const names = list => list.map(p => p.name);

describe('tirage : Pokémon possibles', () => {
  it('avec un jeu choisi, seulement ceux qui ont au moins une option dans ce jeu', () => {
    for (const game of ['xy', 'frlg', 'pla', 'za']) {
      const pool = randomPool(opts({ game }), ctx(game));
      expect(pool.length, game).toBeGreaterThan(50);
      for (const p of pool) expect(huntOptions(p, data, {}, { all: true }).some(o => o.game === game), `${game} ${p.name}`).toBe(true);
    }
  });

  it('sans jeu choisi, aucun Pokémon impossible à chasser (Mew, Jirachi, Zeraora…)', () => {
    const pool = names(randomPool(opts(), ctx()));
    expect(pool).toContain('Évoli');
    expect(pool).toEqual(expect.arrayContaining(['Celebi', 'Deoxys', 'Arceus'])); // Cristal (3DS), Rouge Feu / Vert Feuille (Switch), Diamant Étincelant
    for (const name of ['Mew', 'Jirachi', 'Genesect', 'Magearna', 'Zeraora', 'Melmetal', 'Volcanion']) expect(pool).not.toContain(name);
    // Darkrai et Shaymin : l'objet qui mène à eux n'est plus distribué.
    for (const name of ['Darkrai', 'Shaymin']) {
      expect(pool).not.toContain(name);
      expect(names(randomPool(opts({ game: 'bdsp' }), ctx('bdsp')))).not.toContain(name);
    }
  });

  it('Shiny Lock compris si l\'utilisateur le demande', () => {
    const all = randomPool(opts({ noLock: false }), ctx());
    expect(all).toHaveLength(MAIN_DEX.length);
    expect(names(randomPool(opts({ noLock: false, game: 'za' }), ctx('za')))).toContain('Xerneas');
    expect(names(randomPool(opts({ game: 'za' }), ctx('za')))).not.toContain('Xerneas');
  });

  it('méthodes masquées des Réglages : un Pokémon qui n\'a plus d\'option n\'est plus tiré', () => {
    const visible = huntable('dpp', []);
    const hidden = huntable('dpp', ['masuda', 'egg', 'radar', 'wild', 'reset']);
    expect(visible.size).toBeGreaterThan(100);
    expect(hidden.size).toBe(0);
  });

  it('Masuda masquée : les Pokémon que la fiche propose encore par œufs ordinaires restent tirés', () => {
    for (const game of ['bdsp', 'sv', 'swsh']) {
      const keys = huntable(game, ['masuda']);
      const missing = MAIN_DEX.filter(p => !keys.has(p.key) && !needsLostItem(game, p.key) && directOption(p, data, { hidden: new Set(['masuda']) }, game));
      expect(names(missing), game).toEqual([]);
    }
    expect(huntable('bdsp', ['masuda']).has('6')).toBe(true); // Dracaufeu
    expect(huntable('bdsp', ['masuda', 'egg']).has('6')).toBe(false);
  });

  it('un Pokémon croisé au hasard en expédition Dynamax, sans autre option dans le jeu, n\'est pas tiré', () => {
    const pool = names(randomPool(opts({ game: 'swsh' }), ctx('swsh')));
    for (const name of ['Smogogo', 'M. Mime', 'Raichu d\'Alola', 'Ossatueur d\'Alola']) expect(pool).not.toContain(name);
    expect(pool).toEqual(expect.arrayContaining(['Mewtwo', 'Smogogo de Galar'])); // visés en expédition, ou chassables autrement
    expect(huntMethodIndex(data).byId.get('swsh|dynamax').keys.has('110')).toBe(true); // « Chassable avec » les garde
  });

  it('manquants, objectifs, région et type', () => {
    const eevee = getPokemon('133');
    expect(randomPool(opts({ pool: 'missing' }), ctx(null, { shinies: { 133: {} } }))).not.toContain(eevee);
    expect(randomPool(opts({ pool: 'wish' }), ctx(null, { wishlist: { 133: true } }))).toEqual([eevee]);
    const pool = randomPool(opts({ region: 'johto', type: 'fire' }), ctx());
    expect(pool.length).toBeGreaterThan(3);
    expect(pool.every(p => p.region === 'johto' && p.types.includes('fire'))).toBe(true);
  });

  it('lieux de capture indisponibles : on écarte au moins les Shiny Lock', () => {
    expect(huntableKeys(null, 'za')).toBe(null);
    const pool = randomPool(opts({ game: 'za' }), { shinies: {}, wishlist: {}, huntable: null });
    expect(pool.length).toBeGreaterThan(200);
    expect(pool.every(p => !isLockedIn(p, 'za'))).toBe(true);
  });
});

describe('tirage : filtres proposés', () => {
  it('régions vides retirées (Génération 10)', () => {
    expect(RANDOM_REGIONS.map(r => r.id)).toEqual(['kanto', 'johto', 'hoenn', 'sinnoh', 'unova', 'kalos', 'alola', 'galar', 'hisui', 'paldea']);
  });
  it('seulement les jeux où une chasse est possible', () => {
    const list = GAMES.filter(isRandomGame).map(g => g.id);
    expect(list).toContain('xy');
    for (const id of ['champions', 'rbj', 'pogo', 'other']) expect(list).not.toContain(id);
    for (const id of list) expect(huntable(id).size, GAME_BY_ID[id].short).toBeGreaterThan(0);
  });
  it('filtre enregistré qui n\'existe plus : ignoré', () => {
    expect(randomOptions({ region: 'gen10', game: 'champions', type: 'inconnu', pool: 'wish', noLock: false }))
      .toEqual({ pool: 'wish', region: 'all', type: 'all', game: 'all', noLock: false });
    expect(randomOptions(undefined)).toEqual({ pool: 'missing', region: 'all', type: 'all', game: 'all', noLock: true });
  });
});

describe('tirage : chasse à lancer', () => {
  const chingling = getPokemon('433'); // Korillon
  it('dans le jeu choisi, avec sa meilleure méthode et le Charme de l\'utilisateur', () => {
    const swsh = randomHunt(getPokemon('133'), 'swsh', data, {});
    expect(swsh).toMatchObject({ game: 'swsh', method: 'masuda', charm: false });
    expect(randomHunt(getPokemon('133'), 'swsh', data, { charmGames: { swsh: true } }).charm).toBe(true);
    expect(randomHunt(chingling, 'hgss', data, {}).game).toBe('hgss');
  });
  it('jamais une méthode masquée quand il en reste une autre', () => {
    const cfg = randomHunt(getPokemon('133'), 'xy', data, { hiddenMethods: ['masuda', 'radar'] });
    expect(cfg.game).toBe('xy');
    expect(['masuda', 'radar']).not.toContain(cfg.method);
  });
  it('sans jeu choisi : la meilleure option des jeux possédés', () => {
    expect(randomHunt(getPokemon('133'), null, data, { myGames: ['swsh'] })).toMatchObject({ game: 'swsh', method: 'masuda' });
    expect(randomHunt(getPokemon('151'), null, data, {})).toBeUndefined();
  });
});
