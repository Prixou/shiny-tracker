import { describe, it, expect } from 'vitest';
import { dataOf } from '../../src/domain/appData.js';
import { huntElapsed, huntTotal } from '../../src/domain/hunt.js';
import { sameJson } from '../../src/lib/json.js';
import { device, fakeDb } from './cloudLab.js';

// Trois appareils, un réseau capricieux et des gestes au hasard : à la fin, tous ont les mêmes données ; chaque
// rencontre, chaque minute de chrono et chaque capture est là, une seule fois, et rien de ce qui a été supprimé ne
// revient. Le tirage est rejouable : le numéro du scénario, donné en cas d'échec, suffit.

/** Hasard rejouable (mulberry32). */
function dice(seed) {
  let a = seed;
  return () => {
    a = (a + 0x6D2B79F5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GESTURES = ['count', 'count', 'count', 'timer', 'timer', 'phase', 'phase', 'unphase', 'finish', 'hunt', 'drop', 'catch', 'remove', 'wish', 'list', 'undo', 'undo', 'redo'];
const NETWORK = ['sync', 'sync', 'sync', 'lost', 'lost', 'down', 'upload', 'race'];
const DEVICE = ['close', 'clock'];
const byId = items => Object.fromEntries(items.map(x => [x.id, x]));

async function scenario(seed, steps = 60) {
  const random = dice(seed);
  const pick = list => list[Math.floor(random() * list.length)];
  let t = Date.parse('2026-12-31T20:00:00Z');
  const db = fakeDb();
  // Horloges : à l'heure, en avance, en retard.
  const skews = [0, pick([0, 5_003, 3_600_007]), pick([0, -5_011, -3_600_013])];
  const clocks = skews.map((_, n) => () => t + skews[n]);
  const devices = clocks.map(clock => device(db, clock));

  /** Ce que chacun doit retrouver à la fin. */
  const total = {};
  const elapsed = {};
  const kept = { catches: new Set(), wishes: new Set(), listed: new Set(['1']) };
  /**
   * Chasses supprimées ; chasses supprimées, puis gardées par qui comptait dessus (leur temps n'est plus vérifiable) ;
   * et celles où l'on n'a fait qu'annuler : reste-t-il un changement à garder ? Les deux réponses se valent.
   */
  const gone = new Set();
  const untimed = new Set();
  const unsure = new Set();
  /** Chronos en marche : début, par appareil et par chasse. */
  const running = devices.map(() => new Map());
  /** Ce que chaque entrée d'annulation change à ce qui est attendu, quand c'est certain. */
  const effects = new Map();
  let next = 200; // aucune de ces clés n'est la cible d'une chasse
  const newKey = () => String(next++);

  const createHunt = (d, count) => {
    const id = d.a.createHunt({ targetId: pick(['25', '92', '133']), count });
    total[id] = count;
    elapsed[id] = 0;
  };
  const caught = (d, before) => { for (const c of d.get().catches) if (!before.has(c.id)) kept.catches.add(c.id); };
  const huntOf = (d, id) => d.get().hunts.find(h => h.id === id);
  const isRunning = (d, id) => !!huntOf(d, id)?.startedAt;
  /** Même version d'un élément sur tous les appareils qui l'ont : y toucher ne contredit personne. */
  const isSettled = (slice, id, { everywhere = true } = {}) => {
    const versions = devices.map(d => d.get()[slice].find(x => x.id === id)).filter(Boolean);
    return (versions.length === devices.length || !everywhere) && versions.every(x => sameJson({ ...x, startedAt: null }, { ...versions[0], startedAt: null }));
  };
  /** Une chasse supprimée ailleurs, mais qui avance encore ici, reste. */
  const touch = id => { if (gone.delete(id)) untimed.add(id); };
  const undoTouch = id => { if (gone.has(id) || untimed.has(id)) unsure.add(id); };
  /** Aucun appareil n'a modifié ces captures sans que les autres le sachent : les supprimer ne contredit personne. */
  const isClear = ids => ids.every(id => isSettled('catches', id, { everywhere: false }));

  for (let i = 0; i < 2; i++) createHunt(devices[0], 100);
  const list = devices[0].a.createList({ name: 'Z-A', keys: { 1: true } });
  for (const key of ['1', '4', '7']) kept.catches.add(devices[0].a.addCatch(key));
  // Un appareil peut arriver avec ses propres données : il choisira « Fusionner ».
  if (random() < 0.3) { createHunt(devices[2], 20); kept.catches.add(devices[2].a.addCatch(newKey())); }
  for (const d of devices) await d.exchange();
  const send = d => d.exchange({ force: d.status() === 'conflict' ? 'merge' : null });

  const log = [];
  for (let i = 0; i < steps; i++) {
    t += pick([1, 700, 9_000]); // moins d'un quart d'heure en tout : aucun chrono « oublié »
    const n = Math.floor(random() * devices.length);
    const d = devices[n];
    const chance = random();
    const what = pick(chance < 0.6 ? GESTURES : chance < 0.95 ? NETWORK : DEVICE);
    log.push(`${n}:${what}`);
    const hunt = pick(d.get().hunts.filter(h => h.status === 'active'));
    const had = new Set(d.get().catches.map(c => c.id));
    /** L'action qui vient d'être faite est annulable : `undone` et `redone` disent ce que ça change ; `removed` : captures retirées alors. */
    const undoable = (undone, redone, removed = {}) => effects.set(d.get().undoStack.at(-1).id, { undo: undone, redo: redone, removed });
    if (hunt && what === 'count') {
      const step = 1 + Math.floor(random() * 9);
      d.a.increment(hunt.id, step);
      total[hunt.id] += step;
      touch(hunt.id);
    }
    if (hunt && what === 'timer') d.a.toggleTimer(hunt.id);
    if (hunt && ((what === 'phase') || (what === 'finish' && random() < 0.4))) {
      if (what === 'phase') d.a.addPhase(hunt.id, { key: newKey(), keep: random() < 0.5 }); else d.a.finishHunt(hunt.id);
      caught(d, had);
      touch(hunt.id);
      const fresh = d.get().catches.filter(c => !had.has(c.id)).map(c => c.id);
      // Supprimée entre-temps d'un autre appareil, la capture n'est plus retirée ici : rétablir ne la ramène pas.
      let taken = [];
      undoable(
        here => { taken = fresh.filter(id => here.has(id)); for (const id of taken) kept.catches.delete(id); undoTouch(hunt.id); },
        () => { for (const id of taken) kept.catches.add(id); undoTouch(hunt.id); },
        { undo: fresh }
      );
    }
    if (hunt && what === 'unphase') {
      // Une phase que tous les appareils connaissent, et dont personne ne peut plus annuler l'ajout : sinon, ce qu'il
      // doit en rester est discutable.
      const versions = devices.map(x => huntOf(x, hunt.id)?.phases || []);
      const isPending = p => devices.some(x => [...x.get().undoStack, ...x.get().redoStack].some(e => [e.before, e.after].some(s => s.hunts?.some(h => h.id === hunt.id && h.phases.some(y => y.at === p.at)))));
      const index = hunt.phases.findIndex(p => !isPending(p) && versions.every(phases => phases.some(x => x.at === p.at && x.count === p.count)));
      if (index >= 0) { d.a.removePhase(hunt.id, index); total[hunt.id] -= hunt.phases[index].count; touch(hunt.id); }
    }
    if (what === 'hunt') createHunt(d, 5);
    if (what === 'drop') {
      const target = pick(d.get().hunts);
      if (target && !target.startedAt && isSettled('hunts', target.id)) { d.a.deleteHunt(target.id); gone.add(target.id); }
    }
    if (what === 'catch') {
      const id = d.a.addCatch(newKey());
      kept.catches.add(id);
      let isTaken = false;
      undoable(here => { isTaken = here.has(id); kept.catches.delete(id); }, () => { if (isTaken) kept.catches.add(id); }, { undo: [id] });
    }
    if (what === 'remove' && d.get().catches.length > 1) { // vidé, l'appareil poserait la question
      const { id } = pick(d.get().catches);
      if (isClear([id])) {
        d.a.removeCatch(id);
        kept.catches.delete(id);
        undoable(() => kept.catches.add(id), () => kept.catches.delete(id), { redo: [id] });
      }
    }
    if (what === 'wish') {
      const key = newKey();
      d.a.toggleWish(key);
      kept.wishes.add(key);
      undoable(() => kept.wishes.delete(key), () => kept.wishes.add(key));
    }
    if (what === 'list' && d.get().lists.length) {
      const key = newKey();
      d.a.setInList(list, [key], true);
      kept.listed.add(key);
      undoable(() => kept.listed.delete(key), () => kept.listed.add(key));
    }
    if (what === 'undo' || what === 'redo') {
      const [from, to] = what === 'undo' ? ['undoStack', 'redoStack'] : ['redoStack', 'undoStack'];
      const effect = effects.get(d.get()[from].at(-1)?.id);
      if (effect && isClear(effect.removed[what] || [])) {
        d.a[what]();
        effect[what](had);
        effects.set(d.get()[to].at(-1).id, effect);
      }
    }

    // Échange réussi ; réponse perdue après l'écriture ; serveur injoignable ; lecture possible mais pas l'envoi ;
    // un autre appareil écrit au même moment.
    if (what === 'lost') db.loseReply = true;
    if (what === 'down') db.down = true;
    if (what === 'upload') db.beforeWrite = () => { db.down = true; };
    if (what === 'race') db.beforeWrite = () => send(pick(devices.filter(x => x !== d)));
    if (NETWORK.includes(what)) await send(d);
    Object.assign(db, { loseReply: false, down: false, beforeWrite: null });
    if (DEVICE.includes(what)) d.a.pauseAll();
    // Heure changée d'un jour ou deux dans les réglages du téléphone.
    if (what === 'clock') skews[n] += pick([-2, -1, 1, 2]) * 86_400_000;
    if (what === 'close') {
      // Fermée puis rouverte : il ne reste que ce qui est enregistré sur l'appareil.
      const { catches, hunts, lists, wishlist, stamp } = JSON.parse(JSON.stringify(d.get()));
      devices[n] = device(db, clocks[n], { storage: d.storage, initial: { catches, hunts, lists, wishlist, stamp } });
    }
    // Chronos lancés ou arrêtés à cette étape, par l'utilisateur ou par la synchro.
    devices.forEach((x, m) => {
      for (const id of new Set([...x.get().hunts.map(h => h.id), ...running[m].keys()])) {
        if (isRunning(x, id) && !running[m].has(id)) running[m].set(id, t);
        if (!isRunning(x, id) && running[m].has(id)) { elapsed[id] += t - running[m].get(id); running[m].delete(id); }
      }
    });
  }
  devices.forEach((d, m) => {
    t += 977;
    d.a.pauseAll();
    for (const [id, since] of running[m]) elapsed[id] += t - since;
  });
  for (let round = 0; round < 4; round++) for (const d of devices) { t += 1; await send(d); }

  const only = (map, isWanted) => Object.fromEntries(Object.entries(map).filter(([id]) => isWanted(id)));
  const sure = map => only(map, id => !unsure.has(id));
  const timed = map => only(map, id => ![gone, untimed, unsure].some(ids => ids.has(id)));
  return {
    log: log.join(' '),
    expected: { total: only(sure(total), id => !gone.has(id)), elapsed: timed(elapsed), catches: [...kept.catches].sort(), wishes: [...kept.wishes].sort(), listed: [...kept.listed].sort() },
    seen: devices.map(({ get }) => ({
      total: sure(Object.fromEntries(get().hunts.map(h => [h.id, huntTotal(h)]))),
      elapsed: timed(Object.fromEntries(get().hunts.map(h => [h.id, huntElapsed(h, t)]))),
      catches: get().catches.map(c => c.id).sort(),
      wishes: Object.keys(get().wishlist).sort(),
      listed: Object.keys(get().lists[0].keys).sort()
    })),
    // Tout le reste (notes, dates, réglages de chasse…) : au moins identique partout.
    details: devices.map(({ get }) => ({ catches: byId(get().catches), hunts: byId(get().hunts), lists: byId(get().lists) })),
    cloud: (({ catches, hunts, lists }) => ({ catches: byId(catches), hunts: byId(hunts), lists: byId(lists) }))(dataOf(db.row.doc))
  };
}

const PARTS = 5;
const PER_PART = Number(process.env.SYNC_SCENARIOS || 200) / PARTS;

describe('synchro au hasard : rien n\'est perdu, ni compté deux fois', () => {
  it.each(Array.from({ length: PARTS }, (_, i) => i))('partie %i', async part => {
    for (let seed = part * PER_PART; seed < (part + 1) * PER_PART; seed++) {
      const { log, expected, seen, details, cloud } = await scenario(seed);
      for (const device of seen) expect(device, `scénario ${seed} : ${log}`).toEqual(expected);
      for (const device of details) expect(device, `scénario ${seed}, appareil et cloud : ${log}`).toEqual(cloud);
    }
  });
});
