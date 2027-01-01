// Laboratoire de synchro : un faux Supabase (une ligne par utilisateur, écriture conditionnelle comprise) et des
// appareils complets, avec le vrai store, la vraie mémoire et le vrai pilote de synchro.
import { vi } from 'vitest';
import { createCloudMemory } from '../../src/services/cloudMemory.js';
import { createCloudSync } from '../../src/state/cloudSync.js';
import { createAppStore } from '../../src/state/store.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';

const json = x => JSON.parse(JSON.stringify(x));
const UNREACHABLE = { data: null, error: { message: 'TypeError: Failed to fetch' } };

/**
 * `beforeWrite`, `afterWrite` : ce qui se passe juste avant l'écriture suivante, ou juste après, avant la réponse ;
 * `down` : serveur injoignable ; `loseReply` : la prochaine écriture est faite, mais la réponse n'arrive jamais.
 */
export function fakeDb() {
  const db = { row: null, reads: 0, writes: 0, beforeWrite: null, afterWrite: null, down: false, loseReply: false };
  const write = async (row, isAllowed, refused) => {
    const { beforeWrite, afterWrite } = db;
    db.beforeWrite = db.afterWrite = null;
    await beforeWrite?.();
    if (db.down) return UNREACHABLE;
    if (!isAllowed()) return refused;
    db.writes++;
    db.row = json(row);
    await afterWrite?.();
    if (db.loseReply) { db.loseReply = false; return UNREACHABLE; }
    return { data: [{ client_stamp: row.client_stamp }], error: null };
  };
  const from = () => ({
    select: () => ({ eq: () => ({ maybeSingle: async () => {
      db.reads++;
      return db.down ? UNREACHABLE : { data: db.row && json(db.row), error: null };
    } }) }),
    insert: row => ({ select: () => write(row, () => !db.row, { data: null, error: { code: '23505', message: 'duplicate key value' } }) }),
    update: row => {
      const where = [];
      const q = {
        eq(field, value) { where.push([field, value]); return q; },
        select: () => write(row, () => db.row && where.every(([f, v]) => String(db.row[f]) === String(v)), { data: [], error: null })
      };
      return q;
    }
  });
  return Object.assign(db, { client: { from } });
}

/** Stockage d'un appareil. `full` : plus de place pour les textes plus longs que ce nombre. */
export function fakeStorage() {
  const map = new Map();
  return {
    map,
    full: Infinity,
    getItem: k => (map.has(k) ? map.get(k) : null),
    setItem(k, v) { if (v.length > this.full) throw new Error('QuotaExceededError'); map.set(k, v); },
    removeItem: k => map.delete(k)
  };
}

/** Un appareil : son store, sa mémoire et ses échanges. */
export function device(db, clock, { storage = fakeStorage(), initial = {} } = {}) {
  const keepPoint = vi.fn();
  const store = createAppStore({ settings: { ...DEFAULT_SETTINGS }, ...initial }, { now: clock, beforeLoss: keepPoint });
  const env = { online: true };
  const sync = createCloudSync(store, {
    memory: createCloudMemory(storage), disk: { flush() {}, refresh() {} }, keepPoint, now: clock, isOnline: () => env.online, alone: work => work()
  });
  sync.connect(db.client, 'u1');
  return {
    a: store.getState().actions, get: store.getState, store, sync, storage, keepPoint, env,
    status: () => sync.view.getState().status,
    /** Un échange ; `during` : ce que l'utilisateur fait pendant qu'il attend la réponse. */
    exchange({ during = null, force = null } = {}) {
      const wait = sync.run(force);
      during?.();
      return wait;
    }
  };
}

/** Un téléphone et un PC sur le même compte ; `skew` : décalage de l'horloge du PC. */
export function setup({ skew = 0 } = {}) {
  let t = Date.parse('2026-12-31T20:00:00Z');
  const db = fakeDb();
  const clock = () => (t += 1000);
  const phone = device(db, clock);
  const pc = device(db, () => clock() + skew);
  /** L'app fermée puis rouverte : il ne reste que ce qui était enregistré sur l'appareil. */
  const reopen = ({ storage, get }) => {
    const { catches, hunts, lists, wishlist, stamp } = JSON.parse(JSON.stringify(get()));
    return device(db, clock, { storage, initial: { catches, hunts, lists, wishlist, stamp } });
  };
  return { db, phone, pc, reopen, wait: ms => { t += ms; } };
}
/** Deux appareils déjà synchronisés, avec les mêmes données. */
export async function linked(fill, options) {
  const lab = setup(options);
  const made = fill(lab.phone.a);
  await lab.phone.exchange();
  await lab.pc.exchange();
  return { ...lab, made };
}
