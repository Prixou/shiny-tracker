import { describe, it, expect } from 'vitest';
import { createAppStore } from '../../src/state/store.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { huntElapsed, huntTotal } from '../../src/domain/hunt.js';

const MIN = 60_000;
const setup = (initial = {}) => {
  let t = Date.parse('2026-12-31T20:00:00Z');
  const store = createAppStore({ settings: { ...DEFAULT_SETTINGS }, ...initial }, { now: () => t });
  return { a: store.getState().actions, get: store.getState, wait: ms => { t += ms; }, now: () => t };
};
const times = (n, fn) => { for (let i = 0; i < n; i++) fn(); };

describe('annulation : rien de ce qui est compté depuis ne se perd', () => {
  it('phase annulée par erreur : le compteur reprend avec les rencontres faites depuis', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', count: 120 });
    a.addPhase(id, { key: '25' }, 'Phase 1 enregistrée à 120');
    times(30, () => a.increment(id, 1));
    a.undo();
    expect(get().hunts[0]).toMatchObject({ count: 150, phases: [] });
  });

  it('resets ajoutés par durée : seul l\'ajout est retiré, pas les +1 suivants', () => {
    const { a, get, wait } = setup();
    const id = a.createHunt({ targetId: '133', count: 100 });
    a.toggleTimer(id);
    wait(10 * MIN);
    a.addHuntTime(id, { count: 96, ms: 60 * MIN }, '96 resets ajoutés');
    times(10, () => a.increment(id, 1));
    wait(5 * MIN);
    a.undo();
    expect(get().hunts[0].count).toBe(110);
    expect(get().hunts[0].startedAt).not.toBe(null); // le chrono continue
    expect(huntElapsed(get().hunts[0], get().hunts[0].startedAt)).toBe(15 * MIN);
  });

  it('« +5 » annulé sur une chasse en pause : le chrono qu\'il avait lancé s\'arrête, sauf si on a compté depuis', () => {
    const { a, get, wait, now } = setup();
    const id = a.createHunt({ targetId: '133', count: 12 });
    a.updateHunt(id, { elapsedMs: 30 * MIN });
    a.increment(id, 5, '+5');
    wait(3000);
    a.undo();
    expect(get().hunts[0]).toMatchObject({ count: 12, startedAt: null, elapsedMs: 30 * MIN });

    a.increment(id, 5, '+5');
    wait(2 * MIN);
    a.increment(id, 1);
    wait(MIN);
    a.undo();
    expect(get().hunts[0].count).toBe(13);
    expect(get().hunts[0].startedAt).toBe(now());
    expect(get().hunts[0].elapsedMs).toBe(33 * MIN);
  });

  it('« +5 » par erreur, corrigé à la main puis annulé : les phases déjà terminées ne changent pas', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', count: 100 });
    a.addPhase(id);
    a.increment(id, 5, '+5');
    times(5, () => a.increment(id, -1));
    a.undo();
    expect(get().hunts[0]).toMatchObject({ count: 0, phases: [{ count: 100 }] });
  });

  it('phases d\'anciennes sauvegardes, toutes à la même date : la supprimée revient à sa place', () => {
    const phases = [5, 7, 9].map(count => ({ count, at: 0, key: '', note: '' }));
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133' });
    a.updateHunt(id, { phases });
    a.removePhase(id, 1);
    times(3, () => a.increment(id, 1));
    a.undo();
    expect(get().hunts[0]).toMatchObject({ count: 3, phases });
  });

  it('remise à zéro annulée : compteur, phases et temps reviennent, plus ce qui a été fait depuis', () => {
    const { a, get, wait } = setup();
    const id = a.createHunt({ targetId: '133', count: 500 });
    a.toggleTimer(id);
    wait(30 * MIN);
    a.updateHunt(id, { count: 0, phases: [], elapsedMs: 0, startedAt: null }, 'Chasse remise à zéro');
    times(20, () => a.increment(id, 1));
    wait(2 * MIN);
    a.undo();
    expect(get().hunts[0].count).toBe(520);
    expect(huntElapsed(get().hunts[0], get().hunts[0].startedAt)).toBe(32 * MIN);
  });

  it('shiny trouvé puis annulé : la chasse reprend avec tout son temps, sans compter l\'attente', () => {
    const { a, get, wait } = setup();
    const id = a.createHunt({ targetId: '133', count: 42 });
    a.toggleTimer(id);
    wait(20 * MIN);
    a.finishHunt(id);
    wait(180 * MIN);
    a.undo();
    expect(get().catches).toEqual([]);
    expect(get().hunts[0]).toMatchObject({ status: 'active', count: 42, elapsedMs: 20 * MIN, startedAt: null, finishedAt: null });
  });

  it('édition en lot annulée : un surnom donné ensuite est conservé', () => {
    const { a, get } = setup();
    const id = a.addCatch('25', { game: 'sv' });
    a.editCatches([id], { game: 'xy' });
    a.updateCatch(id, { nickname: 'Étincelle' });
    a.undo();
    expect(get().catches[0]).toMatchObject({ game: 'sv', nickname: 'Étincelle' });
  });

  it('une capture reçue entre-temps par la synchro n\'est pas retirée', () => {
    const { a, get } = setup();
    a.addCatch('25');
    a.replaceData({ catches: [...get().catches, { ...get().catches[0], id: 'pc', key: '133' }], hunts: [], wishlist: {}, lists: [] });
    a.undo();
    expect(get().catches.map(c => c.id)).toEqual(['pc']);
  });
});

describe('rétablir', () => {
  it('chasse annulée par erreur : elle revient avec ses 300 rencontres', () => {
    const { a, get } = setup();
    const first = a.createHunt({ targetId: '1' });
    const id = a.createHunt({ targetId: '133' });
    times(300, () => a.increment(id, 1));
    expect(a.undo().label).toBe('Chasse créée');
    expect(get().hunts.map(h => h.id)).toEqual([first]);
    expect(get().ui.activeHuntId).toBe(first);
    expect(a.redo().label).toBe('Chasse créée');
    expect(huntTotal(get().hunts.find(h => h.id === id))).toBe(300);
    expect(get().ui.activeHuntId).toBe(id);
    // Et l'annulation reste possible après avoir rétabli.
    expect(get().undoStack.at(-1).label).toBe('Chasse créée');
    a.undo();
    expect(get().hunts.map(h => h.id)).toEqual([first]);
  });

  it('plusieurs annulations se rétablissent dans l\'ordre ; une nouvelle action vide la pile', () => {
    const { a, get } = setup();
    a.toggleWish('1');
    a.toggleWish('4');
    a.toggleWish('7');
    a.undo();
    a.undo();
    expect(Object.keys(get().wishlist)).toEqual(['1']);
    a.redo();
    expect(Object.keys(get().wishlist)).toEqual(['1', '4']);
    a.toggleWish('25');
    expect(get().redoStack).toEqual([]);
    expect(a.redo()).toBe(null);
    expect(Object.keys(get().wishlist).sort()).toEqual(['1', '25', '4']);
  });

  it('compter sur une autre chasse n\'empêche pas de rétablir', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '1' });
    a.toggleWish('25');
    a.undo();
    a.increment(id, 1);
    a.redo();
    expect(get().wishlist).toEqual({ 25: true });
    expect(get().hunts[0].count).toBe(1);
  });
});

describe('tout effacer, importer, supprimer : retour complet', () => {
  it('« Tout effacer » annulé : données, réglages, « Mes jeux » et check-list Banque reviennent', () => {
    const settings = { ...DEFAULT_SETTINGS, myGames: ['sv', 'xy'], charmGames: { sv: true }, defaultGame: 'xy' };
    const { a, get } = setup({ settings, ui: { bankChecklist: { app: true }, tab: 'tools' } });
    a.addCatch('25');
    a.resetAll();
    expect(get().settings).toEqual(DEFAULT_SETTINGS);
    a.undo();
    expect(get().catches.map(c => c.key)).toEqual(['25']);
    expect(get().settings).toEqual(settings);
    expect(get().ui.bankChecklist).toEqual({ app: true });
  });

  it('import « remplacer » annulé : les réglages d\'avant reviennent aussi', () => {
    const { a, get } = setup();
    a.setSettings({ defaultGame: 'za' });
    a.importData({ catches: [], hunts: [], wishlist: {}, lists: [], settings: { defaultGame: 'xy', haptics: false } }, 'replace');
    expect(get().settings).toMatchObject({ defaultGame: 'xy', haptics: false });
    a.undo();
    expect(get().settings).toMatchObject({ defaultGame: 'za', haptics: true });
  });

  it('liste supprimée puis rétablie par l\'annulation : elle retrouve sa place', () => {
    const { a, get } = setup();
    a.createList({ name: 'A' });
    const b = a.createList({ name: 'B' });
    a.createList({ name: 'C' });
    a.deleteList(b);
    a.undo();
    expect(get().lists.map(l => l.name)).toEqual(['A', 'B', 'C']);
  });

  it('une annulation est horodatée comme une modification (synchro entre appareils)', () => {
    const { a, get, wait, now } = setup();
    const id = a.addCatch('25', { game: 'sv' });
    wait(1000);
    a.editCatches([id], { game: 'xy' });
    wait(1000);
    a.undo();
    expect(get().catches[0]).toMatchObject({ game: 'sv', updatedAt: now() });
    expect(get().stamp).toBe(now());
  });
});
