import { describe, it, expect } from 'vitest';
import { syncCycle } from '../../src/services/cloud.js';
import { createAppStore } from '../../src/state/store.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';

// Base Supabase simulée : une ligne par utilisateur, mise à jour conditionnelle comprise.
function fakeDb() {
  const db = { row: null, writes: 0, beforeWrite: null };
  const from = () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => ({ data: db.row && structuredClone(db.row), error: null }) }) }),
    upsert: async row => { db.writes++; db.row = structuredClone(row); return { data: null, error: null }; },
    update: row => {
      const where = [];
      const q = {
        eq(field, value) { where.push([field, value]); return q; },
        async select() {
          const { beforeWrite } = db;
          db.beforeWrite = null;
          await beforeWrite?.();
          if (!db.row || !where.every(([f, v]) => String(db.row[f]) === String(v))) return { data: [], error: null };
          db.writes++;
          db.row = structuredClone(row);
          return { data: [{ client_stamp: row.client_stamp }], error: null };
        }
      };
      return q;
    }
  });
  return Object.assign(db, { client: { from } });
}

/** Un appareil : son store, sa mémoire de synchro et un cycle comme dans CloudProvider. */
function device(db, clock) {
  const store = createAppStore({ settings: { ...DEFAULT_SETTINGS } }, { now: clock });
  let meta = {};
  const d = {
    a: store.getState().actions,
    get: store.getState,
    /** `during` : ce que l'utilisateur fait pendant l'échange réseau. */
    async sync({ during = null, force = null } = {}) {
      const { catches, hunts, wishlist, lists, stamp } = store.getState();
      const local = { catches, hunts, wishlist, lists };
      const wait = syncCycle({ client: db.client, userId: 'u1', local, dirty: stamp > (meta.pushedStamp || 0), meta, force });
      during?.();
      const res = await wait;
      if (res.action === 'conflict') return res.action;
      const applied = res.doc ? d.a.replaceData(res.doc, local) : null;
      meta = { ...meta, userId: 'u1', remoteStamp: res.stamp, pushedStamp: applied ?? stamp, ...(res.base ? { base: res.base } : {}) };
      return res.action;
    }
  };
  return d;
}

function setup({ skew = 0 } = {}) {
  let t = Date.parse('2026-12-31T20:00:00Z');
  const db = fakeDb();
  const phone = device(db, () => (t += 1000));
  const pc = device(db, () => (t += 1000) + skew);
  return { db, phone, pc };
}
const keys = d => d.get().catches.map(c => c.key).sort();

describe('synchronisation entre deux appareils', () => {
  it('chaque appareil reçoit ce que l\'autre a fait, puis plus rien ne s\'échange', async () => {
    const { db, phone, pc } = setup();
    phone.a.addCatch('25');
    expect(await phone.sync()).toBe('push');
    expect(await pc.sync()).toBe('apply');
    pc.a.addCatch('133');
    await pc.sync();
    await phone.sync();
    expect([keys(phone), keys(pc)]).toEqual([['133', '25'], ['133', '25']]);
    const writes = db.writes;
    expect([await phone.sync(), await pc.sync()]).toEqual(['none', 'none']);
    expect(db.writes).toBe(writes);
  });

  it('premier lien avec des données des deux côtés : on demande', async () => {
    const { phone, pc } = setup();
    phone.a.addCatch('25');
    await phone.sync();
    pc.a.addCatch('133');
    expect(await pc.sync()).toBe('conflict');
    expect(await pc.sync({ force: 'merge' })).toBe('merge');
    expect(keys(pc)).toEqual(['133', '25']);
  });

  it('une suppression n\'est pas annulée par l\'autre appareil, même s\'il a des changements en attente', async () => {
    const { phone, pc } = setup();
    phone.a.addCatch('25');
    phone.a.addCatch('133');
    phone.a.setWishes(['1', '4'], true);
    const list = phone.a.createList({ name: 'À faire' });
    await phone.sync();
    await pc.sync();
    // Téléphone : un shiny, un objectif et la liste supprimés. PC, pendant ce temps : un shiny et un objectif de plus.
    phone.a.removeCatch(phone.get().catches.find(c => c.key === '25').id);
    phone.a.toggleWish('1');
    phone.a.deleteList(list);
    await phone.sync();
    pc.a.addCatch('7');
    pc.a.toggleWish('150');
    expect(await pc.sync()).toBe('merge');
    await phone.sync();
    for (const d of [phone, pc]) {
      expect(keys(d)).toEqual(['133', '7']);
      expect(Object.keys(d.get().wishlist).sort()).toEqual(['150', '4']);
      expect(d.get().lists).toEqual([]);
    }
  });

  it('supprimé d\'un côté mais modifié depuis de l\'autre : la modification est gardée', async () => {
    const { phone, pc } = setup();
    const id = phone.a.addCatch('25');
    await phone.sync();
    await pc.sync();
    phone.a.removeCatch(id);
    await phone.sync();
    pc.a.updateCatch(id, { nickname: 'Étincelle' });
    await pc.sync();
    await phone.sync();
    expect(phone.get().catches).toMatchObject([{ id, nickname: 'Étincelle' }]);
  });

  it('rencontres comptées pendant l\'échange : gardées, puis envoyées', async () => {
    const { phone, pc } = setup();
    const id = phone.a.createHunt({ targetId: '133', count: 100 });
    await phone.sync();
    await pc.sync();
    pc.a.addCatch('25');
    await pc.sync();
    // Le téléphone reçoit le shiny du PC pendant qu'on continue à compter.
    expect(await phone.sync({ during: () => { phone.a.increment(id, 1); phone.a.increment(id, 1); phone.a.addCatch('7'); } })).toBe('apply');
    expect(phone.get().hunts[0].count).toBe(102);
    expect(keys(phone)).toEqual(['25', '7']);
    expect(await phone.sync()).toBe('push');
    await pc.sync();
    expect(pc.get().hunts[0].count).toBe(102);
    expect(keys(pc)).toEqual(['25', '7']);
  });

  it('écritures simultanées : celle de l\'autre appareil n\'est jamais écrasée', async () => {
    const { db, phone, pc } = setup();
    phone.a.addCatch('25');
    await phone.sync();
    await pc.sync();
    phone.a.addCatch('133');
    pc.a.addCatch('7');
    // Le PC écrit entre la lecture et l'écriture du téléphone.
    db.beforeWrite = () => pc.sync();
    await phone.sync();
    await pc.sync();
    await phone.sync();
    expect(keys(phone)).toEqual(['133', '25', '7']);
    expect(keys(pc)).toEqual(['133', '25', '7']);
  });

  it('horloge d\'un appareil en retard d\'une heure : ses changements arrivent quand même', async () => {
    const { phone, pc } = setup({ skew: -3600_000 });
    phone.a.addCatch('25');
    await phone.sync();
    await pc.sync();
    pc.a.addCatch('133');
    await pc.sync();
    expect(await phone.sync()).toBe('apply');
    expect(keys(phone)).toEqual(['133', '25']);
  });
});
