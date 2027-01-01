import { describe, it, expect, vi } from 'vitest';
import { selectShinies, selectCatchesByKey, selectCaughtCount, selectSnapshot } from '../../src/state/selectors.js';
import { createAppStore } from '../../src/state/store.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { hasDetails, normalizeCatches } from '../../src/domain/catch.js';
import { huntTotal, normalizeHunt, timedCount } from '../../src/domain/hunt.js';

// Horloge contrôlée : chaque appel avance d'une seconde (horodatages distincts et prévisibles).
const clock = (start = Date.parse('2026-10-08T10:00:00Z')) => {
  let t = start;
  const now = () => (t += 1000);
  now.set = v => { t = v; };
  now.peek = () => t;
  return now;
};
const setup = (initial = {}, opts = {}) => {
  const now = clock();
  const store = createAppStore({ settings: { ...DEFAULT_SETTINGS, defaultGame: 'sv' }, ...initial }, { now, ...opts });
  return { store, a: store.getState().actions, get: store.getState, now };
};

describe('store : captures, objectifs et annulation', () => {
  it('ajoute une capture, retire l\'objectif et peut tout annuler en une fois', () => {
    const { a, get } = setup({ wishlist: { 25: true } });
    a.addCatch('25', {}, 'Pikachu capturé');
    expect(get().catches).toHaveLength(1);
    expect(get().catches[0]).toMatchObject({ key: '25', game: 'sv', method: 'sv_wild' });
    expect(get().wishlist['25']).toBeUndefined();
    expect(get().undoStack.at(-1).label).toBe('Pikachu capturé');

    const entry = a.undo();
    expect(entry.label).toBe('Pikachu capturé');
    expect(get().catches).toHaveLength(0);
    expect(get().wishlist['25']).toBe(true);
    expect(get().undoStack).toHaveLength(0);
    expect(a.undo()).toBe(null);
  });

  it('coché par erreur puis décoché : le Pokémon redevient un objectif, s\'il l\'était et s\'il n\'en reste aucun', () => {
    const { a, get, store } = setup({ wishlist: { 25: true } });
    a.addCatch('25');
    expect(hasDetails(get().catches[0])).toBe(false); // se décoche toujours d'un geste, sans confirmation
    // Relue plus tard, ou sur un autre appareil : la capture s'en souvient.
    store.setState({ catches: normalizeCatches(JSON.parse(JSON.stringify(get().catches))) });
    a.removeCatchesOf('25');
    expect(get().catches).toEqual([]);
    expect(get().wishlist).toEqual({ 25: true });
    a.undo();
    expect(get().wishlist).toEqual({});
    // Un autre exemplaire reste : l'objectif est toujours atteint, et cet exemplaire s'en souvient à son tour.
    a.addCatch('25');
    const [second, first] = get().catches;
    a.removeCatch(first.id);
    expect(get().wishlist).toEqual({});
    a.undo();
    expect(get().catches).toMatchObject([{ id: second.id }, { id: first.id, wished: true }]);
    expect(get().catches[0].wished).toBeFalsy();
    a.redo();
    a.removeCatch(second.id);
    expect(get().catches).toEqual([]);
    expect(get().wishlist).toEqual({ 25: true });
    // Ce n'était pas un objectif : il n'en devient pas un.
    a.removeCatch(a.addCatch('133'));
    expect(get().catches).toEqual([]);
    expect(get().wishlist).toEqual({ 25: true });
  });

  it('n\'annule que les éléments touchés (les autres modifications sont conservées)', () => {
    const { a, get } = setup();
    a.addCatch('1');
    a.addCatch('4');
    a.updateCatch(get().catches.find(c => c.key === '1').id, { nickname: 'Bulbi' }); // sans annulation
    a.undo(); // annule l'ajout de Salamèche seulement
    expect(get().catches.map(c => c.key)).toEqual(['1']);
    expect(get().catches[0].nickname).toBe('Bulbi');
  });

  it('limite la pile d\'annulation à 25 entrées', () => {
    const { a, get } = setup();
    for (let i = 1; i <= 30; i++) a.toggleWish(String(i));
    expect(get().undoStack).toHaveLength(25);
  });

  it('horodate les données (synchro) mais pas les réglages ni l\'interface', () => {
    const { a, get } = setup({ stamp: 5 });
    a.setSettings({ haptics: false });
    a.setUiValue('tab', 'stats');
    expect(get().stamp).toBe(5);
    a.toggleWish('25');
    expect(get().stamp).toBeGreaterThan(5);
  });

  it('marque et démarque des captures transférées dans HOME', () => {
    const { a, get } = setup();
    a.addCatch('25', { game: 'xy' });
    const id = get().catches[0].id;
    a.markInHome([id], true);
    expect(get().catches[0].inHome).toBe(true);
    a.markInHome([id], false);
    expect('inHome' in get().catches[0]).toBe(false);
  });

  it('listes : création, ajout avec libellé, bascule, suppression annulable', () => {
    const { a, get } = setup();
    const id = a.createList({ name: '  Avant la Banque  ', emoji: '⏳' });
    expect(get().lists[0]).toMatchObject({ id, name: 'Avant la Banque', emoji: '⏳', keys: {} });
    a.setInList(id, ['25', '133'], true, '2 Pokémon ajoutés');
    expect(get().lists[0].keys).toEqual({ 25: true, 133: true });
    expect(get().undoStack.at(-1).label).toBe('2 Pokémon ajoutés');
    a.toggleInList(id, '25');
    expect(get().lists[0].keys).toEqual({ 133: true });
    a.deleteList(id);
    expect(get().lists).toHaveLength(0);
    a.undo();
    expect(get().lists[0].keys).toEqual({ 133: true });
  });
});

describe('store : chasses', () => {
  it('crée une chasse active et la sélectionne', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: 133, game: 'sv', method: 'sv_wild' });
    expect(get().hunts[0]).toMatchObject({ id, targetId: '133', status: 'active', count: 0, step: 1 });
    expect(get().ui.activeHuntId).toBe(id);
  });

  it('compteur : +1 démarre le chrono, pause cumule le temps, -1 ne passe pas sous 0 et ne le relance pas', () => {
    const { a, get, now } = setup();
    const id = a.createHunt({ targetId: '133' });
    a.increment(id, 1);
    const h = () => get().hunts[0];
    expect(h().count).toBe(1);
    expect(h().startedAt).not.toBe(null);
    now.set(now.peek() + 60_000);
    a.toggleTimer(id);
    expect(h().startedAt).toBe(null);
    expect(h().elapsedMs).toBeGreaterThanOrEqual(60_000);
    a.increment(id, -5);
    expect(h()).toMatchObject({ count: 0, startedAt: null });
  });

  it('les +5 / +10 s\'annulent, les +1 non', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133' });
    a.increment(id, 1);
    expect(get().undoStack.at(-1).label).toBe('Chasse créée');
    a.increment(id, 10, '+10 rencontres');
    a.increment(id, 1);
    expect(get().hunts[0].count).toBe(12);
    expect(a.undo().label).toBe('+10 rencontres');
    expect(get().hunts[0].count).toBe(2);
  });

  it('compter sur une chasse arrête le chrono oublié sur une autre, à son dernier appui', () => {
    const { a, get, now } = setup();
    const start = now.peek();
    const forgotten = a.createHunt({ targetId: '133' });
    a.increment(forgotten, 1);
    now.set(start + 10 * 60_000);
    a.increment(forgotten, 1);
    const second = a.createHunt({ targetId: '25' });
    const hunt = id => get().hunts.find(h => h.id === id);
    // Deux consoles à la fois : 5 minutes après, les deux chronos tournent.
    now.set(start + 15 * 60_000);
    a.increment(second, 1);
    expect(hunt(forgotten).startedAt).not.toBe(null);
    // 40 minutes sans y toucher : son chrono s'est arrêté à son dernier appui, pas maintenant.
    now.set(start + 50 * 60_000);
    a.increment(second, 1);
    expect(hunt(forgotten).startedAt).toBe(null);
    expect(hunt(forgotten).elapsedMs / 60_000).toBeCloseTo(10, 0);
    expect(hunt(second).startedAt).not.toBe(null);
  });

  it('chrono oublié : arrêté faute d\'appui, le temps sans rien compter est proposé au retrait', () => {
    const { a, get, now } = setup();
    const id = a.createHunt({ targetId: '133' });
    a.increment(id, 1);
    now.set(now.peek() + 20 * 60_000);
    a.increment(id, 1);
    now.set(now.peek() + 60 * 60_000);
    a.stopIdleTimers();
    const h = () => get().hunts[0];
    expect(h().startedAt).toBe(null);
    expect(h().elapsedMs / 60_000).toBeCloseTo(80, 0);
    expect(h().idleMs / 60_000).toBeCloseTo(60, 0);
    a.settleIdleTime(id, true);
    expect(h().elapsedMs / 60_000).toBeCloseTo(20, 0);
    expect('idleMs' in h()).toBe(false);
    a.undo();
    expect(h().elapsedMs / 60_000).toBeCloseTo(80, 0);
    // Garder ce temps, ou relancer le chrono : la question disparaît.
    a.settleIdleTime(id, false);
    expect(h().elapsedMs / 60_000).toBeCloseTo(80, 0);
    expect('idleMs' in h()).toBe(false);
  });

  it('chrono oublié : celui d\'une chasse où l\'on vient de compter ou de relancer le chrono continue', () => {
    const { a, get, now } = setup();
    const ids = ['133', '25', '4'].map(targetId => a.createHunt({ targetId }));
    const isRunning = () => ids.map(id => !!get().hunts.find(h => h.id === id).startedAt);
    a.increment(ids[0], 1);
    // Une longue pause, puis la partie reprend : ce chrono-là vient de partir.
    now.set(now.peek() + 90 * 60_000);
    a.toggleTimer(ids[1]);
    a.stopIdleTimers();
    expect(isRunning()).toEqual([false, true, false]);
    now.set(now.peek() + 50 * 60_000);
    a.increment(ids[1], 1);
    now.set(now.peek() + 50 * 60_000);
    a.stopIdleTimers();
    expect(isRunning()).toEqual([false, true, false]);
    expect(get().hunts.map(h => 'idleMs' in h)).toEqual([false, false, true]);
  });

  it('chrono oublié deux fois sans répondre : les deux temps sont proposés ensemble', () => {
    const { a, get, now } = setup();
    const id = a.createHunt({ targetId: '133' });
    for (const hours of [1, 2]) {
      a.increment(id, 1);
      now.set(now.peek() + hours * 60 * 60_000);
      a.stopIdleTimers();
    }
    const h = () => get().hunts[0];
    expect(h().elapsedMs / 60_000).toBeCloseTo(180, 0);
    expect(h().idleMs / 60_000).toBeCloseTo(180, 0);
    a.settleIdleTime(id, true);
    expect(h().elapsedMs / 60_000).toBeCloseTo(0, 0);
  });

  it('phase avec un shiny : la capture et la phase s\'annulent ensemble', () => {
    const { a, get } = setup({ wishlist: { 25: true } });
    const id = a.createHunt({ targetId: '133', count: 40 });
    a.addPhase(id, { key: '25', note: 'Zone 2', keep: true }, 'Phase 1 enregistrée à 40, Pikachu ajouté');
    expect(get().catches[0]).toMatchObject({ key: '25', count: 40, phaseOf: id, notes: 'Phase de la chasse Évoli · Zone 2' });
    expect(get().wishlist['25']).toBeUndefined();
    a.undo();
    expect(get().catches).toEqual([]);
    expect(get().hunts[0]).toMatchObject({ count: 40, phases: [] });
    expect(get().wishlist['25']).toBe(true);
    // Retirée plus tard : elle rend aussi l'objectif qu'elle avait atteint.
    a.redo();
    a.removeCatch(get().catches[0].id);
    expect(get().wishlist['25']).toBe(true);
  });

  it('phase avec un shiny : sa chance est celle de cette chaîne, et un taux saisi à la main reste reconnu', () => {
    const { a, get } = setup();
    const radar = a.createHunt({ targetId: '403', game: 'xy', method: 'radar', count: 30 });
    a.addPhase(radar, {});
    a.increment(radar, 41);
    const { luck } = a.finishHunt(a.createHunt({ targetId: '403', game: 'xy', method: 'radar', count: 41 }));
    a.addPhase(radar, { key: '25', keep: true });
    expect(get().catches[0]).toMatchObject({ key: '25', count: 41, odds: 100, luck });
    expect(luck).toBeLessThan(0.1); // et non 41 / 100
    a.addPhase(a.createHunt({ targetId: '403', game: 'xy', method: 'radar', count: 50, customOdds: 700 }), { key: '26', keep: true });
    expect(get().catches[0]).toMatchObject({ key: '26', odds: 700, customOdds: 700 });
  });

  it('reprendre une chasse terminée par erreur remet le Pokémon dans les objectifs, s\'il y était', () => {
    const { a, get, store } = setup({ wishlist: { 133: true, 25: true } });
    const id = a.createHunt({ targetId: '133', count: 40 });
    a.finishHunt(id);
    expect(get().wishlist).toEqual({ 25: true });
    // Relue plus tard, ou sur un autre appareil : la chasse s'en souvient.
    store.setState({ hunts: get().hunts.map(h => normalizeHunt(JSON.parse(JSON.stringify(h)))) });
    a.resumeHunt(id, { dropCatch: true });
    expect(get().wishlist).toEqual({ 25: true, 133: true });
    a.undo();
    expect(get().wishlist).toEqual({ 25: true });
    // Objectif retiré à la main avant de la terminer de nouveau : il ne revient plus.
    a.resumeHunt(id, { dropCatch: true });
    a.toggleWish('133');
    a.finishHunt(id);
    a.resumeHunt(id, { dropCatch: true });
    expect(get().wishlist).toEqual({ 25: true });
    // Capture déjà supprimée du Journal avant la reprise : pareil.
    a.toggleWish('133');
    a.removeCatch(a.finishHunt(id).id);
    expect(get().wishlist).toEqual({ 25: true, 133: true }); // supprimer la capture suffit
    a.resumeHunt(id);
    expect(get().wishlist).toEqual({ 25: true, 133: true });
    // Objectif atteint pendant une phase, capture retirée depuis : celle de la chasse s'en souvient à sa place.
    a.addPhase(id, { key: '133', keep: true });
    a.finishHunt(id);
    a.removeCatch(get().catches[1].id);
    expect(get().wishlist).toEqual({ 25: true });
    a.resumeHunt(id, { dropCatch: true });
    expect(get().catches).toEqual([]);
    expect(get().wishlist).toEqual({ 25: true, 133: true });
  });

  it('reprendre une chasse terminée : la capture est retirée, ou une nouvelle chasse part de 0', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', game: 'xy', method: 'masuda', charm: true, step: 5, count: 300 });
    a.finishHunt(id);
    expect(get().catches).toHaveLength(1);
    a.resumeHunt(id, { dropCatch: true });
    expect(get().catches).toEqual([]);
    expect(get().hunts[0]).toMatchObject({ id, status: 'active', count: 300, finishedAt: null });
    a.undo();
    expect(get().catches).toHaveLength(1);
    expect(get().hunts[0].status).toBe('done');

    const next = a.repeatHunt(id);
    expect(get().catches).toHaveLength(1);
    expect(get().hunts.find(h => h.id === next)).toMatchObject({ targetId: '133', game: 'xy', method: 'masuda', charm: true, step: 5, count: 0, phases: [], status: 'active' });
    expect(get().ui.activeHuntId).toBe(next);
  });

  it('phases : le compteur repart à 0, le total est conservé', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', count: 40 });
    a.addPhase(id, { key: '25' }, 'Phase 1 enregistrée à 40');
    a.increment(id, 10);
    expect(get().hunts[0].count).toBe(10);
    expect(huntTotal(get().hunts[0])).toBe(50);
    expect(get().undoStack.at(-1).label).toBe('Phase 1 enregistrée à 40');
    a.removePhase(id, 0);
    expect(huntTotal(get().hunts[0])).toBe(10);
  });

  it('phase supprimée : le rythme reste celui des rencontres faites chrono en marche', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', count: 500 }); // comptées ailleurs, sans chrono
    a.addPhase(id);
    a.increment(id, 40);
    expect(timedCount(get().hunts[0])).toBe(40);
    a.removePhase(id, 0);
    expect(huntTotal(get().hunts[0])).toBe(40);
    expect(timedCount(get().hunts[0])).toBe(40);
    a.undo();
    expect(get().hunts[0]).toMatchObject({ count: 40, offTimer: 500, phases: [{ count: 500 }] });
  });

  it('chasse modifiée : la même que relue d\'une sauvegarde, sans compteur à zéro en trop (deux appareils se la renverraient)', () => {
    const { a, get } = setup();
    const same = () => expect(get().hunts[0]).toStrictEqual(normalizeHunt(JSON.parse(JSON.stringify(get().hunts[0]))));
    const id = a.createHunt({ targetId: '133', count: 500 });
    a.addPhase(id);
    a.removePhase(id, 0);
    same();
    a.updateHunt(id, { count: 0, phases: [], elapsedMs: 0, offTimer: 0, idleMs: 0 }, 'Chasse remise à zéro');
    same();
  });

  it('shiny trouvé après une phase : la capture compte toutes les rencontres de la chasse', () => {
    const { a } = setup();
    const id = a.createHunt({ targetId: '133', count: 700 });
    a.addPhase(id, { key: '25' });
    a.increment(id, 40);
    expect(a.finishHunt(id)).toMatchObject({ count: 740, phases: 1 });
  });

  it('shiny trouvé : capture enregistrée, chasse terminée, objectif retiré ; annulable en une fois', () => {
    const { a, get } = setup({ wishlist: { 133: true } });
    const id = a.createHunt({ targetId: '133', game: 'sv', method: 'masuda', charm: true, count: 300 });
    a.toggleTimer(id);
    const c = a.finishHunt(id, { ball: 'loveball', date: '2026-10-01', timestamp: Date.parse('2026-10-01T12:00:00') });
    expect(c).toMatchObject({ key: '133', ball: 'loveball', count: 300, odds: 512, huntId: id, date: '2026-10-01' });
    expect(c.timestamp).toBe(Date.parse('2026-10-01T12:00:00')); // date choisie conservée
    expect(c.luck).toBeGreaterThan(0);
    expect(get().hunts[0]).toMatchObject({ status: 'done', startedAt: null });
    expect(get().wishlist['133']).toBeUndefined();

    a.undo();
    expect(get().catches).toHaveLength(0);
    expect(get().hunts[0].status).toBe('active');
    expect(get().wishlist['133']).toBe(true);
  });

  it('shiny trouvé : jeu ou méthode corrigés au moment d\'enregistrer, le taux et la chance suivent', () => {
    const { a } = setup();
    const hunt = extra => a.createHunt({ targetId: '133', game: 'sv', method: 'masuda', charm: true, count: 300, ...extra });
    // La fiche envoie toujours jeu et méthode : inchangés, ceux de la chasse et sa chance restent.
    expect(a.finishHunt(hunt(), { game: 'sv', method: 'masuda' })).toMatchObject({ method: 'masuda', odds: 512, luck: expect.any(Number) });
    expect(a.finishHunt(hunt(), { game: 'sv', method: 'sv_wild' })).toMatchObject({ game: 'sv', method: 'sv_wild', odds: 4096, luck: null, count: 300 });
    // Chaînes rompues : la chance reste celle de chacune.
    const broken = { targetId: '133', game: 'xy', method: 'radar' };
    const [started, other] = [a.createHunt({ ...broken, count: 40 }), a.createHunt({ ...broken, method: 'masuda', count: 40 })];
    for (const id of [started, other]) { a.addPhase(id); a.increment(id, 60); }
    expect(a.finishHunt(other, { game: 'xy', method: 'radar' })).toMatchObject({ odds: 100, count: 100, luck: a.finishHunt(started).luck });
    // Méthode impossible dans le nouveau jeu : la première de ce jeu.
    expect(a.finishHunt(hunt(), { game: 'pla' }).method).toMatch(/^pla_/);
    // Taux saisi à la main : gardé, et reconnu comme tel dans la fiche.
    expect(a.finishHunt(hunt({ customOdds: 300 }), { game: 'swsh' })).toMatchObject({ game: 'swsh', odds: 300, customOdds: 300 });
    // Méthode que l'app ne propose plus : la capture la garde, avec son taux.
    expect(a.finishHunt(a.createHunt({ targetId: '133', game: 'gsc', method: 'gsc_breed', count: 30 }), { game: 'gsc', method: 'gsc_breed' }))
      .toMatchObject({ method: 'gsc_breed', odds: 64 });
  });

  it('pause automatique : au démarrage et à la mise en arrière-plan', () => {
    const startedAt = Date.parse('2026-10-08T09:00:00Z');
    const hunt = { id: 'h1', targetId: '133', game: 'sv', method: 'wild', opts: {}, count: 3, step: 1, phases: [], elapsedMs: 1000, startedAt, updatedAt: startedAt + 5000, status: 'active' };
    const { get } = setup({ hunts: [hunt] });
    // Temps compté jusqu'à la dernière modification enregistrée.
    expect(get().hunts[0]).toMatchObject({ startedAt: null, elapsedMs: 6000 });

    const off = setup({ hunts: [hunt], settings: { ...DEFAULT_SETTINGS, autoPause: false } });
    expect(off.get().hunts[0].startedAt).toBe(startedAt);
    off.a.pauseAll();
    expect(off.get().hunts[0].startedAt).toBe(null);
  });

  it('la pause en arrière-plan est une modification : le temps compté part vers les autres appareils', () => {
    const { a, get, now } = setup();
    const id = a.createHunt({ targetId: '133' });
    const other = a.createHunt({ targetId: '4' });
    a.toggleTimer(id);
    const { stamp } = get();
    const before = Object.fromEntries(get().hunts.map(h => [h.id, h.updatedAt]));
    now.set(now.peek() + 60 * 60_000);
    a.pauseAll();
    const hunt = x => get().hunts.find(h => h.id === x);
    expect(hunt(id).elapsedMs / 60_000).toBeCloseTo(60, 0);
    expect(hunt(id).updatedAt).toBeGreaterThan(before[id]);
    expect(hunt(other).updatedAt).toBe(before[other]);
    expect(get().stamp).toBeGreaterThan(stamp);
  });

  it('horloge du téléphone reculée : une modification reste plus récente que la précédente', () => {
    const { a, get, now } = setup();
    a.toggleWish('25');
    const { stamp } = get();
    now.set(now.peek() - 24 * 60 * 60_000);
    a.toggleWish('4');
    expect(get().stamp).toBeGreaterThan(stamp);
    a.undo();
    expect(get().stamp).toBeGreaterThan(stamp + 1);
  });
});

describe('store : imports, synchro et remise à zéro', () => {
  it('import : fusion par défaut, remplacement avec réglages ; annulable', () => {
    const { a, get } = setup();
    a.addCatch('1');
    const incoming = { catches: [{ id: 'x', key: '4', date: '2026-01-01', ball: 'pokeball', count: 0, updatedAt: 1 }], hunts: [], wishlist: { 7: true }, lists: [], settings: { haptics: false } };
    a.importData(incoming);
    expect(get().catches.map(c => c.key).sort()).toEqual(['1', '4']);
    expect(get().wishlist['7']).toBe(true);
    a.undo();
    expect(get().catches.map(c => c.key)).toEqual(['1']);

    a.importData(incoming, 'replace');
    expect(get().catches.map(c => c.key)).toEqual(['4']);
    expect(get().settings.haptics).toBe(false);
  });

  it('import « Fusionner » : reprend les réglages encore à leur valeur par défaut, et eux seuls', () => {
    const file = { catches: [], hunts: [], wishlist: { 7: true }, lists: [], settings: {
      myGames: ['sv', 'xy'], charmGames: { sv: true }, hiddenMethods: ['radar'], defaultGame: 'xy', haptics: false, density: 5, apiKey: 'sk-secret', boxFirst: 'x'
    } };
    // Appareil neuf : tout ce que l'app connaît est repris.
    const fresh = setup({ settings: { ...DEFAULT_SETTINGS } });
    fresh.a.importData(file);
    expect(fresh.get().settings).toEqual({ ...DEFAULT_SETTINGS, myGames: ['sv', 'xy'], charmGames: { sv: true }, hiddenMethods: ['radar'], defaultGame: 'xy', haptics: false, density: 5 });
    fresh.a.undo();
    expect(fresh.get().settings).toEqual(DEFAULT_SETTINGS);
    // Appareil déjà réglé : ses choix restent, ses vibrations et son affichage aussi.
    const { a, get } = setup({ settings: { ...DEFAULT_SETTINGS, myGames: ['za'] }, wishlist: { 1: true } });
    a.importData(file);
    expect(get().settings).toMatchObject({ myGames: ['za'], charmGames: { sv: true }, hiddenMethods: ['radar'], defaultGame: 'xy', haptics: true, density: 4 });
  });

  it('copie demandée avant chaque remplacement de données, avec l\'état d\'avant', () => {
    const beforeLoss = vi.fn();
    const { a, get } = setup({}, { beforeLoss });
    const saved = () => beforeLoss.mock.lastCall;
    const file = { catches: [], hunts: [], wishlist: { 7: true }, lists: [] };
    a.addCatch('25');
    a.importData(file);
    expect(beforeLoss).not.toHaveBeenCalled();
    a.importData(file, 'replace');
    expect([saved()[0], saved()[1].catches.length]).toEqual(['import', 1]);
    a.undo();
    a.resetAll();
    expect([saved()[0], saved()[1].catches.length]).toEqual(['reset', 1]);
    a.undo();
    a.replaceData(file, undefined, { label: 'Données du cloud reprises', reason: 'cloud' });
    expect([saved()[0], saved()[1].catches.length]).toEqual(['cloud', 1]);
    expect(get().catches).toEqual([]);
    a.undo();
    expect(get().catches.map(c => c.key)).toEqual(['25']);
  });

  it('retour à un point de restauration : données, réglages et check-list ; annulable', () => {
    const beforeLoss = vi.fn();
    const { a, get } = setup({ ui: { tab: 'tools', bankChecklist: { app: true } } }, { beforeLoss });
    a.addCatch('25');
    const point = { catches: [], hunts: [], wishlist: { 7: true }, lists: [], settings: { defaultGame: 'xy' }, ui: { bankChecklist: { cable: true } } };
    a.restore(point, 'Retour au 12 octobre');
    expect(get()).toMatchObject({ catches: [], wishlist: { 7: true }, settings: { ...DEFAULT_SETTINGS, defaultGame: 'xy' }, ui: { tab: 'tools', bankChecklist: { cable: true } } });
    expect(beforeLoss.mock.lastCall[0]).toBe('restore');
    expect(a.undo().label).toBe('Retour au 12 octobre');
    expect(get()).toMatchObject({ wishlist: {}, settings: { defaultGame: 'sv' }, ui: { bankChecklist: { app: true } } });
    expect(get().catches.map(c => c.key)).toEqual(['25']);
  });

  it('synchro : ce qui a été compté pendant l\'échange s\'ajoute à ce qui arrive', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133', count: 100 });
    const list = a.createList({ name: 'À faire', keys: { 1: true } });
    const sent = { ...get() };
    a.increment(id, 3);
    a.setInList(list, ['4'], true);
    const stamp = a.replaceData({ ...sent, hunts: [{ ...sent.hunts[0], count: 120 }], lists: [{ ...sent.lists[0], keys: { 1: true, 7: true } }] }, sent);
    expect(get().hunts[0].count).toBe(123);
    expect(get().lists[0].keys).toEqual({ 1: true, 4: true, 7: true });
    expect(stamp).toBe(get().stamp - 1); // reste à envoyer
  });

  it('synchro : remplace les données sans annulation, garde un chrono en cours, renvoie l\'horodatage', () => {
    const { a, get } = setup();
    const id = a.createHunt({ targetId: '133' });
    a.toggleTimer(id);
    const running = get().hunts[0].startedAt;
    const undoBefore = get().undoStack.length;
    const stamp = a.replaceData({ catches: [], hunts: [{ ...get().hunts[0], startedAt: null, count: 99 }], wishlist: {}, lists: [] });
    expect(stamp).toBe(get().stamp);
    expect(get().hunts[0]).toMatchObject({ count: 99, startedAt: running });
    expect(get().undoStack).toHaveLength(undoBefore);
  });

  it('tout effacer : vide les données, appelle onReset, annulable', () => {
    const onReset = vi.fn();
    const { a, get } = setup({}, { onReset });
    a.addCatch('25');
    a.setSettings({ defaultGame: 'za' });
    a.resetAll();
    expect(onReset).toHaveBeenCalledOnce();
    expect(get().catches).toEqual([]);
    expect(get().settings.defaultGame).toBe(DEFAULT_SETTINGS.defaultGame);
    a.undo();
    expect(get().catches.map(c => c.key)).toEqual(['25']);
  });
});

describe('store : sélecteurs', () => {
  it('dernière capture et exemplaires par espèce, mémorisés tant que les captures ne changent pas', () => {
    const { a, get } = setup();
    a.addCatch('25', { timestamp: 1 });
    a.addCatch('25', { timestamp: 2, nickname: 'Récent' });
    a.addCatch('133');
    const shinies = selectShinies(get());
    expect(shinies['25'].nickname).toBe('Récent');
    expect(selectCatchesByKey(get())['25']).toHaveLength(2);
    expect(selectCaughtCount(get())).toBe(2);
    a.setUiValue('tab', 'dex');
    expect(selectShinies(get())).toBe(shinies); // même référence : pas de nouveau rendu
    expect(selectSnapshot(get())).toMatchObject({ shinies, catches: get().catches });
  });
});
