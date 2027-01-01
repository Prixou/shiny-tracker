import { describe, it, expect } from 'vitest';
import { createCatch, groupByKey } from '../../src/domain/catch.js';
import { evolutionsOf } from '../../src/domain/family.js';
import { evolvableSpares, spareFor } from '../../src/domain/spares.js';
import { getPokemon, MAIN_DEX, POKEDEX } from '../../src/data/pokedex.js';
import { createAppStore } from '../../src/state/store.js';

const next = key => evolutionsOf(getPokemon(key)).map(p => p.key);
const have = (...list) => groupByKey(list.map(x => createCatch(...[x].flat())));
const pairs = byKey => evolvableSpares(byKey).map(x => `${x.from.key}>${x.p.key}`);

describe('évolutions directes', () => {
  it('toutes les branches, formes régionales comprises', () => {
    expect(next('133').sort()).toEqual(['134', '135', '136', '196', '197', '470', '471', '700']);
    expect(next('25')).toEqual(['26', '26-alola']);
    expect(next('37-alola')).toEqual(['38-alola']);
    expect(next('52-galar')).toEqual(['863']);
    expect(next('149')).toEqual([]);
    expect(evolutionsOf(null)).toEqual([]);
  });

  it('une femelle différente devient la femelle de son évolution ; une Méga-Évolution n\'évolue pas', () => {
    expect(next('592-f')).toEqual(['593-f']);
    expect(next('v-charizard-mega-x')).toEqual([]);
    for (const p of POKEDEX) for (const e of evolutionsOf(p)) expect(e, p.key).toBeTruthy();
  });
});

describe('doublons à faire évoluer', () => {
  it('un exemplaire reste toujours dans la collection', () => {
    expect(pairs(have('148'))).toEqual([]);
    expect(pairs(have('148', '148'))).toEqual(['148>149']);
    expect(pairs(have('148', '148', '149'))).toEqual([]);
  });

  it('un doublon ne sert qu\'une fois, et la pré-évolution la plus proche passe d\'abord', () => {
    expect(pairs(have('147', '147'))).toEqual(['147>148']);
    expect(pairs(have('147', '147', '147'))).toEqual(['147>148', '147>149']);
    expect(pairs(have('147', '147', '148', '148'))).toEqual(['148>149']);
    expect(pairs(have('133', '133', '133'))).toHaveLength(2);
  });

  it('un exemplaire provisoire ne compte ni comme doublon, ni comme shiny obtenu', () => {
    expect(pairs(have('148', ['148', { provisional: true }]))).toEqual([]);
    expect(pairs(have('148', '148', ['149', { provisional: true }]))).toEqual(['148>149']);
  });

  it('seulement si l\'évolution est possible depuis ce jeu ou un jeu Switch', () => {
    // Noadkoko d'Alola n'évolue ainsi qu'en Alola : un Noeunoeuf de 3DS le peut, pas un Noeunoeuf d'Écarlate.
    expect(spareFor(getPokemon('103-alola'), have(['102', { game: 'usum' }], ['102', { game: 'usum' }]))?.from.key).toBe('102');
    expect(spareFor(getPokemon('103-alola'), have(['102', { game: 'sv' }], ['102', { game: 'sv' }]))).toBeNull();
    // Paragruel : il faut un Bargantua à Motif Blanc, celui de Hisui.
    expect(spareFor(getPokemon('902'), have(['550', { game: 'sv' }], ['550', { game: 'sv' }]))).toBeNull();
    expect(spareFor(getPokemon('902'), have(['550', { game: 'pla' }], ['550', { game: 'pla' }]))).not.toBeNull();
    // Gallame : seulement un mâle, on ne le propose pas d'office.
    expect(spareFor(getPokemon('475'), have('281', '281'))).toBeNull();
    expect(spareFor(getPokemon('282'), have('281', '281'))).toMatchObject({ copies: 2 });
    // Armulys ou Blindalys : un Chenipotte sur deux chacun, fixé dès sa rencontre. Pareil pour Charmillon, tant qu'on ne sait pas.
    for (const key of ['266', '268', '267', '269']) expect(spareFor(getPokemon(key), have('265', '265')), key).toBeNull();
    expect(spareFor(getPokemon('267'), have('266', '266'))).toMatchObject({ copies: 2 });
  });

  it('collection avec tout en double : chaque évolution manquante est trouvée une seule fois, sans boucle', () => {
    const bases = MAIN_DEX.filter(p => p.id <= 151).flatMap(p => [createCatch(p.key), createCatch(p.key)]);
    const found = evolvableSpares(groupByKey(bases)).map(x => x.p.key);
    expect(new Set(found).size).toBe(found.length);
    expect(found).toContain('169'); // Nostenfer
  });
});

describe('« il a évolué »', () => {
  it('l\'exemplaire garde ses détails, quitte sa place dans les boîtes, et l\'action s\'annule', () => {
    const store = createAppStore({ catches: [createCatch('148', { id: 'a', nickname: 'Azur', count: 812, boxed: true, wished: true })], wishlist: { 149: true, 25: true } });
    store.getState().actions.evolveCatch('a', '149');
    const [copy] = store.getState().catches;
    expect(copy).toMatchObject({ id: 'a', key: '149', nickname: 'Azur', count: 812 });
    expect(copy.boxed).toBeUndefined();
    expect(store.getState().wishlist).toEqual({ 25: true });
    expect(store.getState().undoStack.at(-1).label).toBe('Draco a évolué en Dracolosse ✨');
    store.getState().actions.undo();
    expect(store.getState().catches[0]).toMatchObject({ key: '148', boxed: true, wished: true });
    expect(store.getState().wishlist).toEqual({ 149: true, 25: true });
    store.getState().actions.evolveCatch('inconnu', '149');
    store.getState().actions.evolveCatch('a', 'inconnu');
    expect(store.getState().catches[0].key).toBe('148');
  });

  it('retirer l\'évolution rend l\'objectif qu\'elle avait atteint : le sien, pas celui de Draco', () => {
    for (const wishlist of [{ 149: true, 25: true }, { 25: true }]) {
      const store = createAppStore({ catches: [createCatch('148', { id: 'a', wished: true })], wishlist });
      store.getState().actions.evolveCatch('a', '149');
      expect(store.getState().wishlist).toEqual({ 25: true });
      store.getState().actions.removeCatchesOf('149');
      expect(store.getState().catches).toEqual([]);
      expect(store.getState().wishlist).toEqual(wishlist);
    }
  });

  it('un autre exemplaire reste : c\'est lui qui se souvient de l\'objectif atteint', () => {
    const store = createAppStore({ catches: [createCatch('148', { id: 'b' }), createCatch('148', { id: 'a', wished: true })], wishlist: {} });
    store.getState().actions.evolveCatch('a', '149');
    expect(store.getState().catches).toMatchObject([{ id: 'b', key: '148', wished: true }, { id: 'a', key: '149' }]);
    expect(store.getState().catches[1].wished).toBeUndefined();
    store.getState().actions.removeCatch('b');
    expect(store.getState().wishlist).toEqual({ 148: true });
    store.getState().actions.undo();
    store.getState().actions.undo();
    expect(store.getState().catches).toMatchObject([{ id: 'b', key: '148' }, { id: 'a', key: '148', wished: true }]);
    expect(store.getState().catches[0].wished).toBeUndefined();
  });
});
