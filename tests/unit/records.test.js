import { describe, it, expect } from 'vitest';
import { createCatch, normalizeCatch, normalizeCatches } from '../../src/domain/catch.js';
import { createHunt, huntChance, huntTotal, normalizeHunt } from '../../src/domain/hunt.js';
import { createList, normalizeLists } from '../../src/domain/lists.js';
import { normalizeData } from '../../src/domain/appData.js';
import { parseImport } from '../../src/domain/backup.js';
import { mergeData } from '../../src/domain/sync.js';
import { journalCsv, journalEntries } from '../../src/domain/journal.js';
import { POKEDEX } from '../../src/data/pokedex.js';

const T = Date.parse('2026-12-31T20:00:00Z');

describe('fiches venues d\'une version plus récente de l\'app', () => {
  it('champs inconnus gardés : texte, nombre, oui / non, tableau et objet', () => {
    const later = { weight: 'XXL', scale: 255, shinyCharm: true, ribbons: ['Effort', 'Alpha'], size: { height: 1.2, unit: 'm' } };
    expect(normalizeCatch({ ...createCatch('25', {}, {}, T), ...later })).toMatchObject(later);
    expect(normalizeHunt({ ...createHunt({ targetId: '25' }, { now: T }), ...later })).toMatchObject(later);
    expect(normalizeLists([{ ...createList({ name: 'À faire' }, T), ...later }])[0]).toMatchObject(later);
  });

  it('jeu, méthode ou Ball inconnus : remplacés à l\'écran, rendus tels quels à l\'appareil plus à jour', () => {
    const sent = { ...createCatch('25', {}, {}, T), game: 'wiwa', method: 'wiwa_wild', ball: 'windball' };
    const old = normalizeCatch(sent);
    expect(old).toMatchObject({ game: '', method: 'wild', ball: 'pokeball', later: { game: 'wiwa', method: 'wiwa_wild', ball: 'windball' } });
    // L'ancienne version renvoie toute la collection au cloud : rien n'est perdu, même après plusieurs passages.
    expect(normalizeCatch(normalizeCatch(old))).toEqual(old);
    // Jeu choisi à la main ici depuis : c'est lui qui compte.
    expect(normalizeCatch({ ...old, game: 'sv' })).toMatchObject({ game: 'sv', later: { method: 'wiwa_wild', ball: 'windball' } });
    // Une version qui connaît ces valeurs les retrouve.
    const known = normalizeCatch({ ...sent, game: '', method: 'wild', ball: 'pokeball', later: { game: 'za', method: 'za_wild', ball: 'loveball' } });
    expect(known).toMatchObject({ game: 'za', method: 'za_wild', ball: 'loveball' });
    expect('later' in known).toBe(false);
    expect(normalizeHunt({ ...createHunt({ targetId: '25' }, { now: T }), game: 'wiwa' })).toMatchObject({ game: 'sv', later: { game: 'wiwa' } });
  });

  it('anciens champs déjà repris, contenus énormes et noms réservés : écartés', () => {
    const c = normalizeCatch(JSON.parse(`{"key":"25","caught":true,"elapsedSeconds":60,"baseOdds":4096,"photo":"${'x'.repeat(5000)}","__proto__":{"evil":1},"constructor":"x"}`));
    expect(c.elapsedMs).toBe(60_000);
    expect(Object.keys(c)).not.toEqual(expect.arrayContaining(['caught']));
    for (const k of ['caught', 'elapsedSeconds', 'baseOdds', 'photo', 'constructor']) expect(Object.hasOwn(c, k)).toBe(false);
    expect(c.evil).toBeUndefined();
  });

  it('relire une fiche déjà au format actuel ne change rien', () => {
    const c = normalizeCatch({ ...createCatch('25', { nature: 'Timide', boxed: true, phaseOf: 'h1' }, {}, T), extra: 1 });
    expect(normalizeCatch(c)).toEqual(c);
    const h = normalizeHunt({ ...createHunt({ targetId: '25', count: 5 }, { now: T }), idleMs: 5, phases: [{ count: 1, at: T, key: '4', note: 'fui' }] });
    expect(normalizeHunt(h)).toEqual(h);
    const lists = normalizeLists([createList({ name: 'A', keys: { 25: true } }, T)]);
    expect(normalizeLists(lists)).toEqual(lists);
  });
});

describe('femelles autrefois en double dans le Pokédex', () => {
  const OLD = 'v-pyroar-female';
  const NEW = '668-f';

  it('captures, chasses, phases, objectifs et listes : l\'ancienne clé devient celle gardée', () => {
    const old = {
      catches: [createCatch(OLD, { id: 'c1', nickname: 'Reine' }, {}, T), createCatch(NEW, { id: 'c2' }, {}, T)],
      hunts: [{ ...createHunt({ targetId: OLD, count: 12 }, { now: T }), phases: [{ count: 3, at: T, key: OLD, note: '' }] }],
      wishlist: { [OLD]: true, 25: true },
      lists: [createList({ name: 'Femelles', keys: { [OLD]: true, [NEW]: true, 4: true } }, T)]
    };
    const data = normalizeData(old);
    expect(data.catches.map(c => [c.id, c.key, c.nickname])).toEqual([['c1', NEW, 'Reine'], ['c2', NEW, '']]);
    expect(data.hunts[0]).toMatchObject({ targetId: NEW, count: 12, phases: [{ key: NEW, count: 3 }] });
    expect(data.wishlist).toEqual({ [NEW]: true, 25: true });
    expect(data.lists[0].keys).toEqual({ [NEW]: true, 4: true });
    expect(normalizeData(data)).toEqual(data);
  });

  it('synchro avec un appareil pas encore à jour : rien en double, rien de perdu', () => {
    const cloud = { catches: [createCatch(OLD, { id: 'c1' }, {}, T)], hunts: [], wishlist: { [OLD]: true }, lists: [] };
    const here = normalizeData(cloud);
    const base = normalizeData(cloud);
    // L'autre appareil, resté à l'ancienne version, ajoute un surnom et renvoie tout avec l'ancienne clé.
    const back = normalizeData({ ...cloud, catches: [{ ...cloud.catches[0], nickname: 'Reine', updatedAt: T + 5 }] });
    const merged = mergeData(here, back, base, T + 10);
    expect(merged.catches).toEqual([expect.objectContaining({ id: 'c1', key: NEW, nickname: 'Reine' })]);
    expect(merged.wishlist).toEqual({ [NEW]: true });
  });
});

describe('données abîmées : elles s\'affichent, ou sont laissées de côté', () => {
  it('chasse : phases, dates et textes illisibles', () => {
    const h = normalizeHunt({
      id: 7, targetId: 25, game: { id: 'sv' }, method: 'constructor', opts: { sparkling: 3, bad: { x: 1 } }, count: '12', step: 'x', notes: ['a'],
      phases: [null, 'x', { count: 'abc', at: 'hier', key: { a: 1 }, note: { b: 2 } }, { count: 40, at: T, key: '4', note: 'fui', mark: 'x' }],
      elapsedMs: -5, startedAt: Infinity, createdAt: 9e99, updatedAt: 'hier', finishedAt: {}
    });
    expect(h).toMatchObject({
      id: '7', targetId: '25', game: 'sv', method: 'wild', opts: { sparkling: 3 }, count: 12, step: 1, notes: '', elapsedMs: 0, startedAt: null, finishedAt: null,
      phases: [{ count: 0, at: 0, key: '', note: '' }, { count: 40, at: T, key: '4', note: 'fui', mark: 'x' }]
    });
    expect(h.opts).toEqual({ sparkling: 3 });
    expect(huntTotal(h)).toBe(52);
    expect(huntChance(h)).toBeGreaterThan(0);
    // Sans date de modification, elle ne remplace pas celle d'un autre appareil.
    expect(h.updatedAt).toBe(1);
  });

  it('capture : surnom, notes et détails qui ne sont pas du texte', () => {
    const c = normalizeCatch({
      id: {}, key: 25, nickname: { a: 1 }, notes: ['x'], gender: 'x', nature: { a: 1 }, level: 50, ball: 'constructor', game: 'constructor', method: 'toString',
      date: '2026-99-99', timestamp: 'abc', luck: 'x', count: -3, huntId: {}, phaseOf: {}, opts: 'sparkling'
    });
    expect(c).toMatchObject({ key: '25', nickname: '', notes: '', gender: '', level: 50, ball: 'pokeball', game: '', method: 'wild', date: '', timestamp: 0, luck: null, count: 0, huntId: null, opts: {} });
    expect('nature' in c || 'phaseOf' in c).toBe(false);
    expect(c.id).toMatch(/\w/);
    expect(journalCsv(journalEntries([c]))).toContain('Pikachu');
  });

  it('clés de Pokémon : bien formées seulement, y compris dans les objectifs et les listes', () => {
    expect(['constructor', '__proto__', '', 'Pikachu', '25 ', '[object Object]'].map(key => normalizeCatch({ key }))).toEqual(Array(6).fill(null));
    expect(normalizeCatches([null, 'x', 5, { key: '25' }])).toHaveLength(1);
    // Clé inconnue mais bien formée : un Pokémon d'une version plus récente, gardé.
    expect(['1100', 'v-nouveau-mega'].map(key => normalizeCatch({ key }).key)).toEqual(['1100', 'v-nouveau-mega']);
    expect(normalizeCatches(POKEDEX.map(p => ({ key: p.key }))).map(c => c.key)).toEqual(POKEDEX.map(p => p.key));
    const data = parseImport({ wishlist: { 25: true, 4: false, constructor: true }, lists: [
      { id: 'l1', name: { a: 1 }, emoji: { a: 1 }, keys: ['25', 'x'] }, { id: 'l2', name: 'Bien', emoji: '👨‍👩‍👧', keys: { 133: true, toString: true } }, null, 'x'
    ] });
    expect(data.wishlist).toEqual({ 25: true });
    expect(data.lists).toMatchObject([{ id: 'l1', name: 'Nouvelle liste', emoji: '📌', keys: { 25: true } }, { id: 'l2', name: 'Bien', emoji: '👨‍👩‍👧', keys: { 133: true } }]);
  });
});
