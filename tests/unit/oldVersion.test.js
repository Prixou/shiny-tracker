// Mise à jour appareil par appareil : la version d'avant la fusion renvoie toute la collection sans ce qu'elle ne
// connaît pas, et laisse une mémoire de synchro sans version commune.
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { BALL_BY_ID } from '../../src/data/constants.js';
import { dataOf, normalizeData } from '../../src/domain/appData.js';
import { huntElapsed } from '../../src/domain/hunt.js';
import { repaired } from '../../src/domain/oldVersion.js';
import { device, fakeDb, fakeStorage } from './cloudLab.js';

const START = Date.parse('2026-12-31T20:00:00Z');
const MIN = 60_000;
beforeEach(() => vi.useFakeTimers({ now: START }));
afterEach(() => vi.useRealTimers());

const json = x => JSON.parse(JSON.stringify(x));
const NEW_METHODS = ['wormhole', 'underground'];
/** Données telles que l'ancienne version les relit. */
const asOld = ({ catches, hunts, wishlist, lists }) => json({
  catches: catches.map(({ customOdds: _, phaseOf: __, wished: ___, ...c }) => ({
    ...c, ball: BALL_BY_ID[c.ball].hisui ? 'pokeball' : c.ball, method: NEW_METHODS.includes(c.method) ? 'wild' : c.method
  })),
  hunts: hunts.map(({ offTimer: _, idleMs: __, wished: ___, ...h }) => ({ ...h, method: NEW_METHODS.includes(h.method) ? 'wild' : h.method })),
  wishlist, lists
});

/** Téléphone à jour : une Ball de Hisui, un taux saisi à la main, une chasse en Ultra-Brèches et le shiny d'une phase. */
async function setup() {
  let t = START;
  const db = fakeDb();
  const clock = () => (t += 1000);
  const phone = device(db, clock);
  phone.a.addCatch('201', { game: 'pla', ball: 'plumeball' });
  phone.a.addCatch('4', { customOdds: 1000, odds: 1000, count: 300 });
  const hunt = phone.a.createHunt({ targetId: '793', game: 'usum', method: 'wormhole', opts: { ring: 2, distance: 5000 }, count: 40 });
  phone.a.addPhase(hunt, { key: '144', keep: true });
  await phone.exchange();
  return {
    db, phone, hunt, wait: ms => { t += ms; },
    /** L'ancienne version envoie ce qu'elle a compris, avec un changement. */
    oldWrites(change) {
      const doc = { v: 3, ...asOld(db.row.doc) };
      change(doc);
      const stamp = clock();
      db.row = { ...db.row, doc: json(doc), client_stamp: stamp };
    },
    /** Appareil où la mise à jour vient d'arriver : ses données, relues par l'ancienne version, et sa mémoire. */
    updated({ dirty = false, change = () => {} } = {}) {
      const data = asOld(db.row.doc);
      change(data);
      const stamp = clock();
      const storage = fakeStorage();
      const memory = { userId: 'u1', remoteStamp: db.row.client_stamp, pushedStamp: dirty ? 0 : stamp, lastSync: stamp };
      storage.setItem('shp:cloud-meta', JSON.stringify(memory));
      return device(db, clock, { storage, initial: { ...data, stamp } });
    }
  };
}
const details = d => ({
  ball: d.get().catches.find(c => c.key === '201').ball,
  odds: d.get().catches.find(c => c.key === '4').customOdds,
  phaseOf: d.get().catches.find(c => c.key === '144').phaseOf,
  method: d.get().hunts[0].method,
  offTimer: d.get().hunts[0].offTimer
});

describe('un appareil est resté sur l\'ancienne version', () => {
  it('fiches renvoyées sans leurs détails : ils sont remis ici, et dans le cloud', async () => {
    const { db, phone, hunt, oldWrites } = await setup();
    const full = details(phone);
    expect(full).toEqual({ ball: 'plumeball', odds: 1000, phaseOf: hunt, method: 'wormhole', offTimer: 40 });
    oldWrites(doc => { doc.wishlist['150'] = true; });
    expect(db.row.doc.catches.map(c => c.ball)).toEqual(['pokeball', 'pokeball', 'pokeball']);
    expect(await phone.exchange()).toBe('merge');
    expect(details(phone)).toEqual(full);
    expect(phone.get().wishlist).toEqual({ 150: true });
    expect(details({ get: () => db.row.doc })).toEqual(full);
    expect(await phone.exchange()).toBe('none');
  });

  it('fiches modifiées là-bas : le changement arrive, les détails restent', async () => {
    const { phone, oldWrites, wait } = await setup();
    const full = details(phone);
    wait(MIN);
    oldWrites(doc => {
      const at = doc.hunts[0].updatedAt + MIN;
      Object.assign(doc.hunts[0], { count: 12, elapsedMs: 5 * MIN, updatedAt: at });
      Object.assign(doc.catches.find(c => c.key === '201'), { nickname: 'Zarbi', updatedAt: at });
      Object.assign(doc.catches.find(c => c.key === '4'), { ball: 'honorball', updatedAt: at });
    });
    await phone.exchange();
    expect(details(phone)).toEqual(full);
    expect(phone.get().hunts[0]).toMatchObject({ count: 12, elapsedMs: 5 * MIN });
    expect(phone.get().catches.find(c => c.key === '201').nickname).toBe('Zarbi');
    expect(phone.get().catches.find(c => c.key === '4').ball).toBe('honorball');
  });

  it('il écrit, reçoit la mise à jour, puis écrit encore : l\'appareil ouvert après remet les détails partout', async () => {
    const { db, phone, oldWrites, updated } = await setup();
    const full = details(phone);
    oldWrites(doc => { Object.assign(doc.hunts[0], { count: 12, updatedAt: doc.hunts[0].updatedAt + MIN }); });
    const pc = updated();
    pc.a.toggleWish('150');
    await pc.exchange();
    expect(details({ get: () => db.row.doc })).toMatchObject({ ball: 'pokeball', method: 'wild' });
    expect(await phone.exchange()).toBe('merge');
    expect(await pc.exchange()).toBe('apply');
    for (const d of [phone, pc]) {
      expect(details(d)).toEqual(full);
      expect(d.get()).toMatchObject({ hunts: [{ count: 12 }], wishlist: { 150: true } });
      expect(await d.exchange()).toBe('none');
    }
  });

  it('Ball et méthode changées exprès, sur un appareil à jour : elles le restent', async () => {
    const { phone, hunt, updated } = await setup();
    const pc = updated();
    await pc.exchange();
    pc.a.updateCatch(pc.get().catches.find(c => c.key === '201').id, { ball: 'pokeball' });
    pc.a.updateHunt(hunt, { method: 'wild' });
    await pc.exchange();
    expect(await phone.exchange()).toBe('apply');
    expect(details(phone)).toMatchObject({ ball: 'pokeball', method: 'wild' });
  });

  it('appareil passé d\'un compte à un autre : une Ball changée ailleurs le reste', async () => {
    const { phone } = await setup();
    const { client } = fakeDb();
    const pc = device({ client }, Date.now);
    pc.sync.connect(client, 'u2');
    const id = pc.a.addCatch('201', { game: 'pla', ball: 'plumeball' });
    await pc.exchange();
    phone.sync.connect(client, 'u2');
    await phone.exchange({ force: 'cloud' });
    pc.a.updateCatch(id, { ball: 'pokeball' });
    await pc.exchange();
    expect(await phone.exchange()).toBe('apply');
    expect(phone.get().catches).toMatchObject([{ id, ball: 'pokeball' }]);
  });

  it('chrono en marche ici, et elle remet sa copie de la chasse (même date, moins de temps) : aucun temps perdu', async () => {
    const { db, phone, hunt, wait, oldWrites } = await setup();
    phone.a.toggleTimer(hunt);
    await phone.exchange();
    const { hunts } = asOld(db.row.doc);
    wait(10 * MIN);
    phone.a.addCatch('7');
    await phone.exchange();
    const { elapsedMs } = db.row.doc.hunts[0];
    oldWrites(doc => { doc.hunts = hunts; doc.wishlist['150'] = true; });
    await phone.exchange();
    expect(elapsedMs).toBeGreaterThan(10 * MIN);
    expect(db.row.doc.hunts[0].elapsedMs).toBeGreaterThan(elapsedMs);
    // Temps corrigé exprès là-bas (la date change) : il le reste.
    phone.a.pauseAll();
    await phone.exchange();
    oldWrites(doc => { Object.assign(doc.hunts[0], { elapsedMs: 5 * MIN, updatedAt: doc.hunts[0].updatedAt + MIN }); });
    await phone.exchange();
    expect(phone.get().hunts[0].elapsedMs).toBe(5 * MIN);
  });

  it('chasse d\'un objectif terminée ici, puis renvoyée par elle : « Reprendre la chasse » remet encore l\'objectif', async () => {
    const { db, phone, oldWrites } = await setup();
    phone.a.toggleWish('133');
    const id = phone.a.createHunt({ targetId: '133', game: 'sv', method: 'sv_wild' });
    const wished = d => d.get().hunts.find(h => h.id === id).wished;
    phone.a.finishHunt(id);
    await phone.exchange();
    expect(phone.get().wishlist).toEqual({});
    oldWrites(doc => { doc.wishlist['150'] = true; });
    expect(wished({ get: () => db.row.doc })).toBeUndefined();
    await phone.exchange();
    expect(wished(phone)).toBe(true);
    expect(wished({ get: () => db.row.doc })).toBe(true);
    // Sa capture s'en souvient aussi : la retirer rend l'objectif.
    phone.a.removeCatchesOf('133');
    expect(phone.get().wishlist).toEqual({ 133: true, 150: true });
    phone.a.undo();
    phone.a.resumeHunt(id);
    expect(phone.get().wishlist).toEqual({ 133: true, 150: true });
    // Reprise là-bas, puis terminée une autre fois : ce n'est plus la même fin.
    phone.a.undo();
    await phone.exchange();
    oldWrites(doc => { const h = doc.hunts.find(x => x.id === id); Object.assign(h, { finishedAt: h.finishedAt + MIN, updatedAt: h.updatedAt + MIN }); });
    await phone.exchange();
    expect(wished(phone)).toBeUndefined();
  });

  it('rien ne manquait : rien à remettre, donc rien à renvoyer', async () => {
    const { db, phone } = await setup();
    const same = normalizeData(db.row.doc);
    expect(repaired(same, dataOf(phone.get()))).toBe(same);
    // Fiches dont on ne retient que la date (stockage plein) : rien à comparer.
    const damaged = normalizeData(asOld(db.row.doc));
    expect(repaired(damaged, { ...dataOf(phone.get()), catches: { [damaged.catches[0].id]: 1 }, hunts: {} })).toBe(damaged);
    expect(repaired(damaged, null)).toBe(damaged);
  });
});

describe('la mise à jour vient d\'arriver sur un appareil', () => {
  it('ses fiches reprennent les détails gardés par le cloud, sans rien renvoyer', async () => {
    const { db, phone, updated } = await setup();
    const pc = updated();
    expect(details(pc)).toMatchObject({ ball: 'pokeball', method: 'wild' });
    const { writes } = db;
    expect(await pc.exchange()).toBe('apply');
    expect(details(pc)).toEqual(details(phone));
    expect(db.writes).toBe(writes);
    expect(await pc.exchange()).toBe('none');
  });

  it('des modifications attendaient : elles partent, les détails restent partout', async () => {
    const { phone, updated } = await setup();
    const full = details(phone);
    const pc = updated({ dirty: true, change: data => {
      data.wishlist['150'] = true;
      data.catches.unshift({ ...data.catches[0], id: 'ici', key: '7', ball: 'honorball' });
    } });
    expect(await pc.exchange()).toBe('merge');
    expect(details(pc)).toEqual(full);
    expect(await phone.exchange()).toBe('apply');
    expect(details(phone)).toEqual(full);
    expect(phone.get().catches.map(c => c.key)).toContain('7');
    expect(phone.get().wishlist).toEqual({ 150: true });
  });

  it('fiches modifiées juste avant, pas encore envoyées : elles partent avec les détails gardés par le cloud', async () => {
    const { db, phone, updated } = await setup();
    const full = details(phone);
    const pc = updated({ dirty: true, change: data => {
      for (const x of [...data.catches, ...data.hunts]) Object.assign(x, { notes: 'vu sur le PC', updatedAt: x.updatedAt + MIN });
    } });
    expect(await pc.exchange()).toBe('merge');
    for (const d of [pc, { get: () => db.row.doc }]) {
      expect(details(d)).toEqual(full);
      expect(d.get().hunts[0].notes).toBe('vu sur le PC');
      expect(d.get().catches.map(c => c.notes)).toEqual(Array(3).fill('vu sur le PC'));
    }
  });

  it('temps de chrono pas encore envoyé (l\'ancienne version ne changeait pas la date) : gardé', async () => {
    for (const dirty of [true, false]) {
      const { updated } = await setup();
      const pc = updated({ dirty, change: data => { data.hunts[0].elapsedMs = 90 * MIN; } });
      await pc.exchange();
      expect(details(pc).method).toBe('wormhole');
      expect(huntElapsed(pc.get().hunts[0])).toBe(90 * MIN);
    }
  });

  it('temps compté ailleurs, chrono resté en marche (même date) ou compteur avancé : repris, une seule fois', async () => {
    for (const dirty of [true, false]) for (const change of [a => a.addCatch('7'), (a, hunt) => a.increment(hunt, 1)]) {
      const { db, phone, hunt, wait, updated } = await setup();
      // Arrêté faute d'appui puis relancé : l'ancienne version ne garde pas le temps d'inactivité à retirer.
      phone.a.toggleTimer(hunt);
      wait(20 * MIN);
      phone.a.stopIdleTimers();
      phone.a.increment(hunt, 1);
      await phone.exchange();
      const pc = updated({ dirty });
      wait(10 * MIN);
      change(phone.a, hunt);
      await phone.exchange();
      const { elapsedMs } = db.row.doc.hunts[0];
      expect(elapsedMs).toBeGreaterThan(30 * MIN);
      await pc.exchange();
      expect(huntElapsed(pc.get().hunts[0])).toBe(elapsedMs);
    }
  });
});
