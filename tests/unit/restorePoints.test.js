import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { KEEP, placePoint, pointDate, readPointData, restorePoint } from '../../src/domain/restorePoints.js';
import { normalizeCatch } from '../../src/domain/catch.js';
import { normalizeHunt } from '../../src/domain/hunt.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';
import { watchDays } from '../../src/state/restorePoints.js';
import { createAppStore } from '../../src/state/store.js';

const DAY = 86_400_000;
/** Midi à l'heure de l'appareil : une heure plus tard, c'est le même jour partout. */
const NOON = new Date(2026, 9, 8, 12).getTime();
const state = (over = {}) => ({
  catches: [normalizeCatch({ key: '25', id: 'c1' })], hunts: [], wishlist: {}, lists: [], stamp: 12, ...over
});
const info = (id, at, reason = 'day', stamp = at) => ({ id, at, reason, stamp, catches: 1, hunts: 0 });

describe('contenu d\'un point de restauration', () => {
  it('données, réglages et check-list ; ni l\'onglet ouvert, ni la clé de l\'assistant ; rien pour une app vide', () => {
    const settings = { ...DEFAULT_SETTINGS, myGames: ['sv'], apiKey: 'AIza-secret' };
    const point = restorePoint(state({ settings, ui: { tab: 'tools', toolsSection: 'data', lastBackup: 5, bankChecklist: { a: true } } }), 'reset', NOON);
    expect(point.info).toMatchObject({ at: NOON, reason: 'reset', stamp: 12, catches: 1, hunts: 0 });
    expect(point.data.catches).toHaveLength(1);
    expect(point.data.settings.myGames).toEqual(['sv']);
    expect(point.data.ui).toEqual({ bankChecklist: { a: true } });
    expect(JSON.stringify(point)).not.toContain('AIza-secret');
    expect(restorePoint(state({ catches: [] }), 'day', NOON)).toBe(null);
  });

  it('chrono en marche : arrêté à la date du point, pour ne pas compter les jours écoulés depuis', () => {
    const hunt = { ...normalizeHunt({ id: 'h1', targetId: '133', count: 10, elapsedMs: 60_000 }), startedAt: NOON - 30_000 };
    const { data } = restorePoint(state({ hunts: [hunt] }), 'day', NOON);
    expect(data.hunts[0]).toMatchObject({ elapsedMs: 90_000, startedAt: null });
  });

  it('relu au format actuel, même écrit par une autre version ou abîmé', () => {
    const data = readPointData({ catches: [{ key: '25', id: 'c1' }, null], hunts: [{ targetId: '4', phases: [null] }], wishlist: { constructor: true, 7: true }, settings: { density: 'x', haptics: false }, ui: 'dex' });
    expect(data.catches).toHaveLength(1);
    expect(data.hunts[0].phases).toEqual([]);
    expect(data.wishlist).toEqual({ 7: true });
    expect(data.lists).toEqual([]);
    expect(data.settings).toEqual({ haptics: false });
    expect(data.ui).toBeUndefined();
  });
});

describe('place d\'un nouveau point', () => {
  it('un seul par jour pour les changements courants', () => {
    const points = [info('a', NOON)];
    expect(placePoint(points, info('b', NOON + 3600_000))).toBe(null);
    expect(placePoint(points, info('b', NOON + DAY))).toEqual({ remove: [] });
    // Un effacement garde son propre point, même le même jour.
    expect(placePoint(points, info('b', NOON + 3600_000, 'reset'))).toEqual({ remove: [] });
  });

  it('date en clair, avec l\'année si ce n\'est pas la nôtre', () => {
    const at = new Date(2026, 9, 12, 8, 42).getTime();
    expect(pointDate(at, at)).toBe('12 octobre à 8\u00a0h\u00a042');
    expect(pointDate(at, new Date(2027, 0, 1).getTime())).toBe('12 octobre 2026 à 8\u00a0h\u00a042');
  });

  it('jamais deux fois le même contenu', () => {
    const points = [info('a', NOON, 'day', 7)];
    expect(placePoint(points, info('b', NOON + 1000, 'reset', 7))).toEqual({ remove: ['a'] });
    expect(placePoint([info('a', NOON, 'reset', 7)], info('b', NOON + DAY, 'day', 7))).toBe(null);
    // Données d'avant les versions : le point du jour n'ajoute rien à celui de l'import.
    expect(placePoint([info('a', NOON, 'import', 0)], info('b', NOON, 'day', 0))).toBe(null);
    // Copie du cloud : sans version, toujours gardée.
    const copy = restorePoint(state({ stamp: undefined }), 'replaced', NOON).info;
    expect(placePoint([copy], { ...copy, id: 'b' })).toEqual({ remove: [] });
  });

  it('les plus anciens laissent leur place', () => {
    const points = Array.from({ length: KEEP }, (_, i) => info(`p${i}`, NOON + i * DAY));
    expect(placePoint(points, info('n', NOON + 20 * DAY))).toEqual({ remove: ['p0'] });
  });
});

describe('point du jour', () => {
  beforeEach(() => { vi.useFakeTimers({ now: NOON }); });
  afterEach(() => { vi.useRealTimers(); });

  it('l\'état d\'avant le premier changement de la journée ; ni les réglages ni les onglets ne comptent', () => {
    const keep = vi.fn();
    const store = createAppStore({ catches: state().catches });
    const { actions } = store.getState();
    const stop = watchDays(store, keep);
    actions.setUiValue('tab', 'hunts');
    actions.setSettings({ sound: true });
    expect(keep).not.toHaveBeenCalled();
    actions.addCatch('4');
    actions.addCatch('7');
    expect(keep).toHaveBeenCalledTimes(1);
    expect(keep.mock.lastCall[0]).toBe('day');
    expect(keep.mock.lastCall[1].catches).toHaveLength(1);
    vi.setSystemTime(NOON + DAY);
    actions.toggleWish('150');
    expect(keep).toHaveBeenCalledTimes(2);
    expect(keep.mock.lastCall[1].catches).toHaveLength(3);
    stop();
    vi.setSystemTime(NOON + 2 * DAY);
    actions.toggleWish('150');
    expect(keep).toHaveBeenCalledTimes(2);
  });
});
