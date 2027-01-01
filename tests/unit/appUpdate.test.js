import { describe, expect, it, vi } from 'vitest';
import { canReload, createAppUpdate, holdReload, isHeld } from '../../src/lib/appUpdate.js';

const HOUR = 60 * 60_000;

/** App ouverte à 0 h, avec son service worker ; `back()` : retour au premier plan. */
function open({ update = vi.fn(async () => {}) } = {}) {
  const page = Object.assign(new EventTarget(), { visibilityState: 'visible' });
  const registration = { update, installing: null, waiting: null };
  const clock = { now: 0 };
  const app = createAppUpdate({ page, now: () => clock.now });
  app.attach(registration);
  const go = state => { page.visibilityState = state; page.dispatchEvent(new Event('visibilitychange')); };
  return { app, registration, clock, back: () => { go('hidden'); go('visible'); } };
}
/** Nouvelle version en cours d'installation. */
const worker = () => Object.assign(new EventTarget(), { state: 'installing', become(state) { this.state = state; this.dispatchEvent(new Event('statechange')); } });
const settle = () => new Promise(done => { setTimeout(done); });

describe('recherche d\'une nouvelle version', () => {
  it('au retour au premier plan, au plus une fois par heure', async () => {
    const { registration, clock, back } = open();
    clock.now = HOUR - 1;
    back(); // le navigateur a déjà regardé à l'ouverture
    expect(registration.update).not.toHaveBeenCalled();
    clock.now = HOUR;
    back();
    back();
    expect(registration.update).toHaveBeenCalledTimes(1);
    await settle();
    clock.now = 2 * HOUR - 1;
    back();
    expect(registration.update).toHaveBeenCalledTimes(1);
    clock.now = 2 * HOUR;
    back();
    expect(registration.update).toHaveBeenCalledTimes(2);
  });

  it('sans réseau : dit, et réessayé dès le prochain retour', async () => {
    const { app, clock, back } = open({ update: vi.fn().mockRejectedValueOnce(new TypeError('hors ligne')).mockResolvedValue() });
    await app.check();
    expect(app.getStatus()).toBe('failed');
    clock.now = HOUR;
    back();
    expect(app.getStatus()).toBe('checking');
    await settle();
    expect(app.getStatus()).toBe('current');
  });

  it('sur demande : « à jour », ou la nouvelle version une fois installée', async () => {
    const { app, registration } = open();
    const seen = [];
    app.subscribe(() => seen.push(app.getStatus()));
    expect(app.getStatus()).toBe('idle');
    await app.check();
    expect(seen).toEqual(['checking', 'current']);
    registration.installing = worker();
    await app.check();
    expect(app.getStatus()).toBe('checking');
    app.setReady();
    registration.installing.become('activated');
    expect(app.getStatus()).toBe('ready');
    // Plus rien à chercher avant le rechargement.
    await app.check();
    expect(registration.update).toHaveBeenCalledTimes(2);
    expect(app.getStatus()).toBe('ready');
  });

  it('installation interrompue : la recherche peut recommencer', async () => {
    const { app, registration } = open();
    const failing = worker();
    registration.installing = failing;
    await app.check();
    failing.become('redundant');
    expect(app.getStatus()).toBe('failed');
    registration.installing = null;
    await app.check();
    expect(app.getStatus()).toBe('current');
  });

  it('sans service worker (navigateur ancien, développement) : rien à proposer', async () => {
    const app = createAppUpdate({ page: Object.assign(new EventTarget(), { visibilityState: 'visible' }) });
    app.attach(undefined);
    await app.check();
    expect(app.getStatus()).toBeNull();
  });
});

it('écran disparu : on recharge si la nouvelle version est à portée, en ligne ou déjà installée, et une seule fois', () => {
  const page = { isOnline: true, status: 'current', reloadedAt: 0, now: HOUR };
  expect(canReload(page)).toBe(true);
  expect(canReload({ ...page, reloadedAt: HOUR - 5000 })).toBe(false); // le fichier manque aussi dans la nouvelle version
  for (const status of [null, 'idle', 'checking', 'current', 'failed']) expect(canReload({ ...page, isOnline: false, status }), status).toBe(false);
  expect(canReload({ ...page, isOnline: false, status: 'ready' })).toBe(true);
  expect(canReload({ ...page, isOnline: false, status: 'ready', reloadedAt: HOUR - 5000 })).toBe(false);
});

describe('rechargement automatique retenu', () => {
  it('tant qu\'une action est en cours, quel que soit l\'ordre où elles finissent', () => {
    expect(isHeld()).toBe(false);
    const [code, images] = [holdReload(), holdReload()];
    images();
    images(); // libérée deux fois : ne libère pas l'autre
    expect(isHeld()).toBe(true);
    code();
    expect(isHeld()).toBe(false);
  });
});
