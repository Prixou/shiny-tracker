import { describe, it, expect } from 'vitest';
import { filterPokedex, usableFilters, DEFAULT_FILTERS } from '../../src/domain/dexFilter.js';
import { createCatch, groupByKey, latestByKey } from '../../src/domain/catch.js';
import { POKEDEX, isAvailableIn } from '../../src/data/pokedex.js';
import { gamesOnPlatform, isLockedIn } from '../../src/data/games.js';

const MEGA = 'v-charizard-mega-x';
/** Clés affichées pour une collection et des filtres (variantes masquées, comme par défaut). */
const show = ({ catches = [], filters = {}, ...rest } = {}) => filterPokedex({
  filters: { ...DEFAULT_FILTERS, ...filters }, query: '', shinies: latestByKey(catches), catchesByKey: groupByKey(catches),
  wishlist: {}, lists: [], hideLocked: false, showVariants: false, myGames: [], ...rest
}).map(p => p.key);
const list = (id, ...keys) => ({ id, name: id, emoji: '📌', color: '', keys: Object.fromEntries(keys.map(k => [k, true])) });

describe('variantes masquées', () => {
  it('une variante capturée, en objectif ou dans une liste y apparaît toujours', () => {
    const catches = [createCatch(MEGA, { ball: 'loveball', method: 'masuda' }), createCatch('6')];
    expect(show({ catches, filters: { status: 'caught' } })).toEqual(['6', MEGA]);
    expect(show({ wishlist: { [MEGA]: true, 25: true }, filters: { status: 'wish' } })).toEqual([MEGA, '25']);
    expect(show({ lists: [list('l1', MEGA, '1')], filters: { lists: ['l1'] } })).toEqual(['1', MEGA]);
    // Filtres sur tes propres captures : même règle.
    expect(show({ catches, filters: { ball: 'loveball' } })).toEqual([MEGA]);
    expect(show({ catches, filters: { method: 'masuda' } })).toEqual([MEGA]);
  });

  it('elle reste masquée dans « Tous » et « Manquants »', () => {
    const catches = [createCatch(MEGA)];
    expect(show({ catches })).not.toContain(MEGA);
    expect(show({ filters: { status: 'missing' } })).not.toContain(MEGA);
    expect(show({ wishlist: { [MEGA]: true } })).not.toContain(MEGA);
    expect(show({ showVariants: true })).toContain(MEGA);
  });

  it('une recherche qui nomme une variante la trouve, sans étaler celles des autres recherches', () => {
    expect(show({ query: 'mega dracaufeu' })).toEqual([MEGA, 'v-charizard-mega-y']);
    expect(show({ query: 'pikachu gigamax' })).toEqual(['v-pikachu-gmax']);
    expect(show({ query: 'gigamax pikachu', filters: { status: 'missing' } })).toEqual(['v-pikachu-gmax']);
    expect(show({ query: 'dracaufeu' })).toEqual(['6']);
    expect(show({ query: '#6' })).toEqual(['6']);
    // La forme régionale répond déjà : ses propres variantes restent masquées.
    expect(show({ query: 'raichu alola' })).toEqual(['26-alola']);
  });

  it('le nom exact d\'une variante la montre toujours, avec sa lettre ou son signe', () => {
    expect(POKEDEX.filter(p => !show({ query: p.name }).includes(p.key)).map(p => p.name)).toEqual([]);
    expect(show({ query: 'mega meganium' })).toEqual(['154', 'v-meganium-mega']);
    expect(show({ query: 'meganium mega' })).toEqual(['154', 'v-meganium-mega']);
    expect(show({ query: 'zarbi d' })).toEqual(['201', 'v-unown-d']);
    expect(show({ query: 'zarbi?' })).toEqual(['201', 'v-unown-question']);
    expect(show({ query: 'unown z' })).toEqual(['201', 'v-unown-z']);
    expect(show({ query: 'zarbi' })).toEqual(['201']);
    // En anglais aussi : son nom, ou l'ordre des mots de PokéAPI (« raichu mega x », « venusaur gmax »).
    expect(POKEDEX.filter(p => !show({ query: p.enName }).includes(p.key)).map(p => p.enName)).toEqual([]);
    expect(POKEDEX.filter(p => p.key.startsWith('v-') && !show({ query: p.key.slice(2) }).includes(p.key)).map(p => p.key)).toEqual([]);
  });
});

describe('« Masquer les Shiny Lock »', () => {
  const VICTINI = '494';
  it('ne masque ni les captures, ni les objectifs, ni les Pokémon d\'une liste choisie', () => {
    expect(show({ hideLocked: true })).not.toContain(VICTINI);
    expect(show({ hideLocked: true, catches: [createCatch(VICTINI)] })).toContain(VICTINI);
    expect(show({ hideLocked: true, wishlist: { [VICTINI]: true } })).toContain(VICTINI);
    expect(show({ hideLocked: true, wishlist: { [VICTINI]: true }, filters: { status: 'wish' } })).toEqual([VICTINI]);
    const lists = [list('l1', VICTINI, '1')];
    expect(show({ hideLocked: true, lists, filters: { lists: ['l1'] } })).toEqual(['1', VICTINI]);
    expect(show({ hideLocked: true, lists })).not.toContain(VICTINI);
  });
});

describe('« Disponible sur » et « Dans mes jeux »', () => {
  const games = platform => gamesOnPlatform(platform).map(g => g.id);

  it('un Pokémon capturé n\'apparaît que s\'il existe dans ces jeux', () => {
    const catches = [createCatch('1023'), createCatch('387')]; // Chef-de-Fer (9G) et Tortipouss (4G)
    const ds = show({ catches, filters: { game: 'platform:ds' } });
    expect(ds).toContain('387');
    expect(ds).not.toContain('1023');
    const mine = show({ catches, filters: { game: 'mine' }, myGames: ['dpp', 'hgss'] });
    expect(mine).toContain('387');
    expect(mine).not.toContain('1023');
  });

  it('tout ce qui s\'affiche est présent dans un des jeux, quelle que soit la collection', () => {
    const catches = POKEDEX.map(p => createCatch(p.key));
    for (const platform of ['switch', '3ds', 'ds', 'gba', 'gb']) {
      const shown = filterPokedex({
        filters: { ...DEFAULT_FILTERS, game: `platform:${platform}` }, shinies: latestByKey(catches), catchesByKey: groupByKey(catches),
        wishlist: {}, lists: [], showVariants: true
      });
      expect(shown.filter(p => !games(platform).some(g => isAvailableIn(p, g))).map(p => p.name), platform).toEqual([]);
    }
  });

  it('Pokémon GO coché : « Dans mes jeux » ne montre que ce qui existe dans les autres', () => {
    const mine = show({ filters: { game: 'mine' }, myGames: ['pogo', 'pla'] });
    expect(mine).toEqual(show({ filters: { game: 'mine' }, myGames: ['pla'] }));
    expect(mine).not.toContain('1');
    // Seulement GO : son Pokédex n'est pas connu, le filtre ne retire rien.
    expect(show({ filters: { game: 'mine' }, myGames: ['pogo'] })).toHaveLength(show().length);
    // Ancien filtre « Pokémon GO » enregistré : ignoré.
    expect(usableFilters({ ...DEFAULT_FILTERS, game: 'pogo' }, { lists: [] }).game).toBe('all');
    expect(usableFilters({ ...DEFAULT_FILTERS, game: 'pla' }, { lists: [] }).game).toBe('pla');
  });

  it('Shiny Lock dans tous ces jeux : affiché seulement s\'il est déjà capturé', () => {
    const ZACIAN = '888';
    expect(isLockedIn({ ...POKEDEX.find(p => p.key === ZACIAN) }, 'swsh')).toBe(true);
    expect(show({ filters: { game: 'mine' }, myGames: ['swsh'] })).not.toContain(ZACIAN);
    expect(show({ catches: [createCatch(ZACIAN)], filters: { game: 'mine' }, myGames: ['swsh'] })).toContain(ZACIAN);
  });
});

describe('tri « Capture la plus récente »', () => {
  it('les shiny sans date passent après les datés, mais avant les Pokémon non capturés', () => {
    const catches = [createCatch('700', { date: '', timestamp: 0 }), createCatch('25', { date: '2026-01-02', timestamp: 10 }), createCatch('4', { date: '2026-01-03', timestamp: 20 })];
    expect(show({ catches, filters: { sort: 'recent' } }).slice(0, 4)).toEqual(['4', '25', '700', '1']);
  });
});
