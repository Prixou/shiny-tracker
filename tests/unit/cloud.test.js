import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { toDoc } from '../../src/services/cloud.js';
import { createCloudMemory } from '../../src/services/cloudMemory.js';
import { huntElapsed } from '../../src/domain/hunt.js';
import { NO_DATA } from '../../src/domain/appData.js';
import { device, fakeDb, fakeStorage, linked, setup } from './cloudLab.js';

const MIN = 60_000;

const keys = d => d.get().catches.map(c => c.key).sort();
const cloud = db => db.row.doc;

describe('synchronisation entre deux appareils', () => {
  it('chaque appareil reçoit ce que l\'autre a fait, puis plus rien ne s\'échange', async () => {
    const { db, phone, pc } = setup();
    phone.a.addCatch('25');
    expect(await phone.exchange()).toBe('push');
    expect(await pc.exchange()).toBe('apply');
    pc.a.addCatch('133');
    await pc.exchange();
    await phone.exchange();
    expect([keys(phone), keys(pc)]).toEqual([['133', '25'], ['133', '25']]);
    const writes = db.writes;
    expect([await phone.exchange(), await pc.exchange()]).toEqual(['none', 'none']);
    expect(db.writes).toBe(writes);
  });

  it('premier lien avec des données des deux côtés : on demande', async () => {
    const { phone, pc } = setup();
    phone.a.addCatch('25');
    await phone.exchange();
    pc.a.addCatch('133');
    expect(await pc.exchange()).toBe('conflict');
    expect(await pc.exchange({ force: 'merge' })).toBe('merge');
    expect(keys(pc)).toEqual(['133', '25']);
  });

  it('une suppression n\'est pas annulée par l\'autre appareil, même s\'il a des changements en attente', async () => {
    const { phone, pc } = setup();
    phone.a.addCatch('25');
    phone.a.addCatch('133');
    phone.a.setWishes(['1', '4'], true);
    const list = phone.a.createList({ name: 'À faire' });
    await phone.exchange();
    await pc.exchange();
    // Téléphone : un shiny, un objectif et la liste supprimés. PC, pendant ce temps : un shiny et un objectif de plus.
    phone.a.removeCatch(phone.get().catches.find(c => c.key === '25').id);
    phone.a.toggleWish('1');
    phone.a.deleteList(list);
    await phone.exchange();
    pc.a.addCatch('7');
    pc.a.toggleWish('150');
    expect(await pc.exchange()).toBe('merge');
    await phone.exchange();
    for (const d of [phone, pc]) {
      expect(keys(d)).toEqual(['133', '7']);
      expect(Object.keys(d.get().wishlist).sort()).toEqual(['150', '4']);
      expect(d.get().lists).toEqual([]);
    }
  });

  it('supprimé d\'un côté mais modifié depuis de l\'autre : la modification est gardée', async () => {
    const { phone, pc } = setup();
    const id = phone.a.addCatch('25');
    phone.a.addCatch('4');
    await phone.exchange();
    await pc.exchange();
    phone.a.removeCatch(id);
    expect(await phone.exchange()).toBe('push');
    pc.a.updateCatch(id, { nickname: 'Étincelle' });
    await pc.exchange();
    await phone.exchange();
    expect(keys(phone)).toEqual(['25', '4']);
    expect(phone.get().catches).toContainEqual(expect.objectContaining({ id, nickname: 'Étincelle' }));
  });

  it('rencontres comptées pendant l\'échange : gardées, puis envoyées', async () => {
    const { db, phone, pc } = setup();
    const id = phone.a.createHunt({ targetId: '133', count: 100 });
    await phone.exchange();
    await pc.exchange();
    pc.a.addCatch('25');
    await pc.exchange();
    // Le téléphone attend le shiny du PC pendant qu'on continue à compter : tout part dans le même échange.
    expect(await phone.exchange({ during: () => { phone.a.increment(id, 1); phone.a.increment(id, 1); phone.a.addCatch('7'); } })).toBe('merge');
    expect(phone.get().hunts[0].count).toBe(102);
    expect(keys(phone)).toEqual(['25', '7']);
    // Compté pendant l'écriture elle-même : envoyé à l'échange suivant.
    pc.a.addCatch('150');
    await pc.exchange();
    phone.a.increment(id, 1);
    db.beforeWrite = () => { phone.a.increment(id, 1); phone.a.addCatch('151'); };
    expect(await phone.exchange()).toBe('merge');
    expect(phone.get().hunts[0].count).toBe(104);
    expect(await phone.exchange()).toBe('push');
    await pc.exchange();
    for (const d of [phone, pc]) {
      expect(d.get().hunts[0].count).toBe(104);
      expect(keys(d)).toEqual(['150', '151', '25', '7']);
    }
  });

  it('écritures simultanées : celle de l\'autre appareil n\'est jamais écrasée', async () => {
    const { db, phone, pc } = setup();
    phone.a.addCatch('25');
    await phone.exchange();
    await pc.exchange();
    phone.a.addCatch('133');
    pc.a.addCatch('7');
    // Le PC écrit entre la lecture et l'écriture du téléphone.
    db.beforeWrite = () => pc.exchange();
    await phone.exchange();
    await pc.exchange();
    await phone.exchange();
    expect(keys(phone)).toEqual(['133', '25', '7']);
    expect(keys(pc)).toEqual(['133', '25', '7']);
  });

  it('données illisibles à l\'ouverture (stockage abîmé) : elles reviennent du cloud, rien n\'y est supprimé', async () => {
    const lab = await linked(a => { a.addCatch('25'); a.addCatch('133'); return a.createHunt({ targetId: '4', count: 50 }); });
    lab.pc.a.increment(lab.made, 5);
    await lab.pc.exchange();
    // Ce que fait l'ouverture de l'app : la version commune est oubliée, ce qui était illisible est vide.
    const damaged = lost => {
      const memory = createCloudMemory(lab.phone.storage);
      memory.save(memory.load(), { isAhead: true });
      return lab.reopen({ storage: lab.phone.storage, get: () => ({ ...lab.phone.get(), ...lost }) });
    };
    // Aucune question : l'appareil n'a rien décidé.
    for (const lost of [{ catches: [] }, NO_DATA]) {
      const phone = damaged(lost);
      expect(await phone.exchange()).toBe('apply');
      expect(keys(phone)).toEqual(['133', '25']);
      expect(phone.get().hunts).toMatchObject([{ id: lab.made, count: 55 }]);
    }
    // Même après une nouvelle capture, faite avant la première synchro.
    const phone = damaged({ catches: [] });
    phone.a.addCatch('7');
    await phone.exchange();
    await lab.pc.exchange();
    expect(keys(lab.pc)).toEqual(['133', '25', '7']);
  });

  it('grande collection illisible alors qu\'un changement attendait : elle revient aussi sans question', async () => {
    const lab = await linked(a => { for (let i = 1; i <= 12; i++) a.addCatch(String(i)); return a.createHunt({ targetId: '150', count: 50 }); });
    lab.phone.a.increment(lab.made, 5);
    const memory = createCloudMemory(lab.phone.storage);
    memory.save(memory.load(), { isAhead: true });
    const phone = lab.reopen({ storage: lab.phone.storage, get: () => ({ ...lab.phone.get(), catches: [] }) });
    expect(await phone.exchange()).toBe('merge');
    for (const { catches, hunts } of [phone.get(), cloud(lab.db)]) expect([catches.length, hunts[0].count]).toEqual([12, 55]);
  });

  it('horloge d\'un appareil en retard d\'une heure : ses changements arrivent quand même', async () => {
    const { phone, pc } = setup({ skew: -3600_000 });
    phone.a.addCatch('25');
    await phone.exchange();
    await pc.exchange();
    pc.a.addCatch('133');
    await pc.exchange();
    expect(await phone.exchange()).toBe('apply');
    expect(keys(phone)).toEqual(['133', '25']);
  });
});

describe('ce que chacun a compté s\'additionne', () => {
  it('300 rencontres et une heure de chrono hors ligne, une note et 20 rencontres sur le PC : tout y est', async () => {
    const { phone, pc, wait, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.toggleTimer(id);
    for (let i = 0; i < 300; i++) phone.a.increment(id, 1);
    wait(60 * MIN);
    phone.a.pauseAll(); // l'app passe en arrière-plan
    pc.a.updateHunt(id, { notes: 'penser au Charme' });
    pc.a.increment(id, 20);
    pc.a.pauseAll();
    await pc.exchange();
    await phone.exchange();
    await pc.exchange();
    for (const d of [phone, pc]) {
      expect(d.get().hunts[0]).toMatchObject({ count: 420, notes: 'penser au Charme', startedAt: null });
      expect(d.get().hunts[0].elapsedMs).toBeGreaterThan(60 * MIN);
    }
    expect(phone.get().hunts[0].elapsedMs).toBe(pc.get().hunts[0].elapsedMs);
  });

  it('chrono en marche : son temps part vers le cloud, et il continue ici quand l\'autre appareil change la chasse', async () => {
    const { db, phone, pc, wait, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.toggleTimer(id);
    wait(120 * MIN);
    phone.a.increment(id, 1);
    await phone.exchange();
    expect(cloud(db).hunts[0].startedAt).toBe(null);
    expect(cloud(db).hunts[0].elapsedMs / MIN).toBeCloseTo(120, 0);
    await pc.exchange();
    pc.a.updateHunt(id, { notes: 'PC' });
    await pc.exchange();
    wait(30 * MIN);
    expect(await phone.exchange()).toBe('apply');
    const h = phone.get().hunts[0];
    expect(h).toMatchObject({ notes: 'PC', count: 101 });
    expect(h.startedAt).not.toBe(null);
    expect(huntElapsed(h, h.startedAt + 150 * MIN) / MIN).toBeCloseTo(150, 0);
  });

  it('liste remplie des deux côtés : tous les Pokémon y sont', async () => {
    const { phone, pc, made: list } = await linked(a => a.createList({ name: 'Z-A', keys: { 1: true } }));
    phone.a.setInList(list, ['2', '3', '4', '5'], true);
    pc.a.setInList(list, ['7'], true);
    await phone.exchange();
    await pc.exchange();
    await phone.exchange();
    for (const d of [phone, pc]) expect(Object.keys(d.get().lists[0].keys)).toEqual(['1', '2', '3', '4', '5', '7']);
  });

  it('réponse perdue après un envoi : rien n\'est compté deux fois', async () => {
    const { db, phone, pc, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.increment(id, 20);
    db.loseReply = true;
    expect(await phone.exchange()).toBe(null);
    expect(phone.status()).toBe('error');
    expect(cloud(db).hunts[0].count).toBe(120); // pourtant bien arrivé
    phone.a.increment(id, 5);
    await phone.exchange();
    expect(phone.get().hunts[0].count).toBe(125);
    // Même chose si le PC a compté entre-temps à partir de cet envoi.
    phone.a.increment(id, 10);
    db.loseReply = true;
    await phone.exchange();
    await pc.exchange();
    pc.a.increment(id, 100);
    await pc.exchange();
    phone.a.increment(id, 1);
    await phone.exchange();
    await pc.exchange();
    for (const d of [phone, pc]) expect(d.get().hunts[0].count).toBe(236);
  });

  it('app fermée juste après l\'envoi d\'une fusion : ce que l\'autre avait ajouté n\'est pas pris pour une suppression', async () => {
    const { db, phone, pc, reopen, made } = await linked(a => ({
      hunt: a.createHunt({ targetId: '133', count: 100 }), list: a.createList({ name: 'Z-A', keys: { 1: true } }), old: a.addCatch('4')
    }));
    pc.a.addCatch('7');
    pc.a.createHunt({ targetId: '92', count: 3 });
    pc.a.createList({ name: 'Ce week-end', keys: { 92: true } });
    pc.a.setInList(made.list, ['4'], true);
    pc.a.toggleWish('150');
    pc.a.increment(made.hunt, 20);
    await pc.exchange();
    const wrong = phone.a.addCatch('25');
    phone.a.increment(made.hunt, 10);
    db.loseReply = true;
    expect(await phone.exchange()).toBe(null);
    expect(cloud(db).hunts).toHaveLength(2); // pourtant bien arrivé
    // Rouverte plus tard : une capture enregistrée par erreur est retirée, une autre corrigée.
    const again = reopen(phone);
    again.a.removeCatch(wrong);
    again.a.updateCatch(made.old, { nickname: 'Rex' });
    again.a.increment(made.hunt, 5);
    await again.exchange();
    await pc.exchange();
    for (const d of [again, pc]) {
      expect(d.get().catches.map(c => [c.key, c.nickname]).sort()).toEqual([['4', 'Rex'], ['7', '']]);
      expect(d.get().hunts.map(h => [h.targetId, h.count]).sort()).toEqual([['133', 135], ['92', 3]]);
      expect(d.get().lists.map(l => [l.name, Object.keys(l.keys)])).toEqual([['Z-A', ['1', '4']], ['Ce week-end', ['92']]]);
      expect(d.get().wishlist).toEqual({ 150: true });
    }
  });

  it('réponse perdue, puis plusieurs envois ratés : l\'envoi arrivé reste reconnu', async () => {
    const { db, phone, pc, reopen, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.increment(id, 20);
    db.loseReply = true;
    await phone.exchange();
    for (let i = 0; i < 6; i++) {
      phone.a.increment(id, 1);
      // Réseau faible : la lecture passe, pas l'envoi.
      db.beforeWrite = () => { db.down = true; };
      expect(await phone.exchange()).toBe(null);
      db.down = false;
    }
    const again = reopen(phone);
    await again.exchange();
    await pc.exchange();
    for (const d of [again, pc]) expect(d.get().hunts[0].count).toBe(126);
  });

  it('réponse perdue, puis une soirée entière sur l\'autre appareil : l\'envoi reste reconnu', async () => {
    const { db, phone, pc, reopen, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.increment(id, 40);
    db.loseReply = true;
    await phone.exchange();
    for (let i = 0; i < 60; i++) {
      pc.a.increment(id, 1);
      await pc.exchange();
    }
    const again = reopen(phone);
    await again.exchange();
    expect(again.get().hunts[0].count).toBe(200);
  });

  it('chasse finie sur l\'autre appareil : le temps du chrono d\'ici arrive jusqu\'à lui', async () => {
    const { db, phone, pc, made: id, wait } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.toggleTimer(id);
    await phone.exchange();
    await pc.exchange();
    wait(10 * MIN);
    pc.a.finishHunt(id);
    await pc.exchange();
    // Rien d'autre n'a changé ici : c'est la fusion qui arrête le chrono.
    expect(await phone.exchange()).toBe('merge');
    expect(phone.get().hunts[0]).toMatchObject({ status: 'done', startedAt: null });
    expect(await pc.exchange()).toBe('apply');
    const { elapsedMs } = phone.get().hunts[0];
    expect(elapsedMs).toBeGreaterThanOrEqual(10 * MIN);
    expect([pc.get().hunts[0].elapsedMs, cloud(db).hunts[0].elapsedMs]).toEqual([elapsedMs, elapsedMs]);
    expect(await phone.exchange()).toBe('none');
  });

  it('deux horloges en retard sur le cloud : la version de l\'autre appareil n\'est pas prise pour la sienne', async () => {
    const { db, phone, pc, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    // Version écrite par un troisième appareil, dont l'horloge avance d'une heure.
    db.row.client_stamp += 3600_000;
    await phone.exchange();
    await pc.exchange();
    phone.a.increment(id, 10);
    phone.a.addCatch('25');
    pc.a.increment(id, 20);
    pc.a.addCatch('7');
    // Le PC écrit juste avant le téléphone : les deux numérotent leur version pareil.
    db.beforeWrite = () => pc.exchange();
    await phone.exchange();
    await pc.exchange();
    for (const d of [phone, pc]) {
      expect(d.get().hunts[0].count).toBe(130);
      expect(keys(d)).toEqual(['25', '7']);
    }
  });

  it('première écriture des deux appareils au même moment : aucune n\'est écrasée', async () => {
    const { db, phone, pc } = setup();
    phone.a.addCatch('25');
    pc.a.addCatch('133');
    db.beforeWrite = () => pc.exchange();
    expect(await phone.exchange()).toBe('conflict');
    expect(cloud(db).catches.map(c => c.key)).toEqual(['133']);
    await phone.exchange({ force: 'merge' });
    expect(cloud(db).catches).toHaveLength(2);
  });
});

describe('un appareil vidé n\'efface jamais le cloud sans qu\'on l\'ait décidé', () => {
  const fill = a => { a.addCatch('25'); a.addCatch('4'); a.toggleWish('7'); };

  it('« Tout effacer » ici : le cloud et l\'autre appareil gardent tout ; on peut récupérer le cloud', async () => {
    const { db, phone, pc } = await linked(fill);
    phone.a.resetAll();
    expect(await phone.exchange()).toBe('conflict');
    expect(phone.sync.view.getState()).toMatchObject({ status: 'conflict', conflict: { reason: 'empty', remote: { catches: [{ key: '4' }, { key: '25' }] } } });
    await pc.exchange();
    expect(keys(pc)).toEqual(['25', '4']);
    expect(cloud(db).catches).toHaveLength(2);
    // Une modification depuis n'y change rien : tant que rien n'est décidé, rien ne part.
    phone.a.toggleWish('150');
    phone.a.toggleWish('150');
    expect(await phone.exchange()).toBe('conflict');
    expect(await phone.sync.resolve('merge')).toBe('merge');
    expect(keys(phone)).toEqual(['25', '4']);
    expect(phone.status()).toBe('idle');
  });

  it('collection disparue, mais une chasse encore là : même question', async () => {
    const { phone } = await linked(a => { for (let i = 1; i <= 12; i++) a.addCatch(String(i)); a.createHunt({ targetId: '133' }); });
    for (const c of phone.get().catches) phone.a.removeCatch(c.id);
    expect(await phone.exchange()).toBe('conflict');
  });

  it('« Effacer aussi le cloud » : une copie du cloud est gardée ; l\'autre appareil peut annuler', async () => {
    const { db, phone, pc } = await linked(fill);
    phone.a.resetAll();
    await phone.exchange();
    await phone.sync.resolve('local');
    expect(cloud(db)).toMatchObject(NO_DATA);
    expect(phone.keepPoint.mock.lastCall[0]).toBe('replaced');
    expect(phone.keepPoint.mock.lastCall[1].catches).toHaveLength(2);
    await pc.exchange();
    expect(keys(pc)).toEqual([]);
    expect([pc.keepPoint.mock.lastCall[0], pc.keepPoint.mock.lastCall[1].catches.length]).toEqual(['remote', 2]);
    expect(pc.a.undo().label).toBe('Données retirées depuis un autre appareil');
    await pc.exchange();
    await phone.exchange();
    expect(keys(phone)).toEqual(['25', '4']);
  });

  it('« Cet appareil seulement » : déconnecté d\'abord, plus rien ne part ; à la prochaine connexion, le cloud revient', async () => {
    const { db, phone } = await linked(fill);
    const { writes } = db;
    phone.sync.disconnect({ forget: true });
    phone.a.resetAll();
    expect(await phone.exchange()).toBe(null);
    expect(db.writes).toBe(writes);
    phone.sync.connect(db.client, 'u1');
    expect(await phone.exchange()).toBe('apply');
    expect(keys(phone)).toEqual(['25', '4']);
    expect(db.writes).toBe(writes);
  });

  it('déconnexion pendant un échange : la réponse est ignorée', async () => {
    const { db, phone, pc } = await linked(fill);
    pc.a.addCatch('150');
    await pc.exchange();
    phone.a.toggleWish('1');
    const { writes } = db;
    await phone.exchange({ during: () => { phone.sync.disconnect({ forget: true }); phone.a.resetAll(); } });
    expect(db.writes).toBe(writes);
    expect(phone.get().catches).toEqual([]);
  });

  it('effacer partout : le cloud, cet appareil et les autres ; annulable ; rien n\'est touché sans réponse du cloud', async () => {
    const { db, phone, pc } = await linked(fill);
    db.down = true;
    const erasing = phone.sync.eraseEverywhere();
    // Échange demandé au même moment (retour dans l'app) : il attend son tour, sans prendre l'erreur pour lui.
    const asked = phone.sync.run();
    await expect(erasing).rejects.toThrow('Le serveur ne répond pas');
    await expect(asked).resolves.toBeFalsy();
    phone.env.online = false;
    await expect(phone.sync.eraseEverywhere()).rejects.toThrow('connexion');
    expect(keys(phone)).toEqual(['25', '4']);
    db.down = false;
    phone.env.online = true;
    await phone.sync.eraseEverywhere();
    expect(phone.get()).toMatchObject(NO_DATA);
    expect(cloud(db)).toMatchObject(NO_DATA);
    expect(await phone.exchange()).toBe('none');
    await pc.exchange();
    expect(pc.get()).toMatchObject(NO_DATA);
    // « Annuler » sur le téléphone : tout revient partout.
    phone.a.undo();
    await phone.exchange();
    await pc.exchange();
    for (const d of [phone, pc]) expect(keys(d)).toEqual(['25', '4']);
  });

  it('effacer partout, réponse perdue : tout est effacé quand même, ou l\'échange suivant s\'en charge', async () => {
    const all = a => { fill(a); a.createHunt({ targetId: '133', count: 12 }); a.toggleWish('150'); a.createList({ name: 'Équipe' }); };
    const answered = await linked(all);
    answered.db.loseReply = true;
    await answered.phone.sync.eraseEverywhere();
    expect(answered.phone.get()).toMatchObject(NO_DATA);
    expect(cloud(answered.db)).toMatchObject(NO_DATA);

    // Plus rien ne répond ensuite : l'app ne sait pas si le cloud est vide, et le dit.
    const { db, phone } = await linked(all);
    db.loseReply = true;
    db.afterWrite = () => { db.down = true; };
    await expect(phone.sync.eraseEverywhere()).rejects.toThrow('S\'il a tout effacé, cet appareil suivra');
    expect(keys(phone)).toEqual(['25', '4']);
    // Elle vérifie aussitôt, sans attendre qu'on revienne dans l'app.
    await vi.waitFor(() => expect(phone.status()).toBe('error'));
    db.down = false;
    expect(await phone.exchange()).toBe('apply');
    expect(phone.get()).toMatchObject(NO_DATA);
    expect(cloud(db)).toMatchObject(NO_DATA);
    phone.a.undo();
    expect(keys(phone)).toEqual(['25', '4']);
  });
});

describe('premier lien : décision', () => {
  async function undecided() {
    const lab = setup();
    lab.pc.a.addCatch('133');
    await lab.pc.exchange();
    lab.phone.a.addCatch('25');
    lab.phone.a.addCatch('4');
    expect(await lab.phone.exchange()).toBe('conflict');
    return lab;
  }

  it('sans décision, la synchro reste en pause et rien n\'est perdu', async () => {
    const { db, phone } = await undecided();
    expect(phone.sync.view.getState()).toMatchObject({ status: 'conflict', conflict: { reason: 'first' } });
    phone.a.addCatch('7');
    expect(await phone.exchange()).toBe('conflict');
    expect(cloud(db).catches.map(c => c.key)).toEqual(['133']);
    db.down = true; // une panne ne remplace pas la question
    await phone.exchange();
    expect(phone.status()).toBe('conflict');
  });

  it('« Fusionner », réponse perdue, app fermée : rien de ce que chacun avait ne manque', async () => {
    const { db, phone, pc, reopen } = await undecided();
    pc.a.createList({ name: 'Liste du PC', keys: { 1: true } });
    pc.a.createHunt({ targetId: '25', count: 900 });
    pc.a.toggleWish('150');
    await pc.exchange();
    phone.a.createHunt({ targetId: '7', count: 12 });
    await phone.exchange();
    db.loseReply = true;
    expect(await phone.sync.resolve('merge')).toBe(null);
    // La question est encore affichée. Une chasse abandonnée entre-temps ne revient pas avec un deuxième appui.
    phone.a.deleteHunt(phone.get().hunts.find(h => h.targetId === '7').id);
    db.loseReply = true;
    expect(await phone.sync.resolve('merge')).toBe(null);
    const again = reopen(phone);
    // La décision est prise : la question ne revient pas.
    expect(await again.exchange()).toBe('merge');
    await pc.exchange();
    for (const d of [again, pc]) {
      expect(keys(d)).toEqual(['133', '25', '4']);
      expect(d.get().hunts.map(h => [h.targetId, h.count])).toEqual([['25', 900]]);
      expect(d.get().lists.map(l => l.name)).toEqual(['Liste du PC']);
      expect(d.get().wishlist).toEqual({ 150: true });
    }
  });

  it('« Garder seulement le cloud » : copie gardée ; annulé, la question revient et le cloud est intact', async () => {
    const { db, phone, pc } = await undecided();
    await phone.sync.resolve('cloud');
    expect(keys(phone)).toEqual(['133']);
    expect([phone.keepPoint.mock.lastCall[0], phone.keepPoint.mock.lastCall[1].catches.length]).toEqual(['cloud', 2]);
    expect(phone.a.undo().label).toBe('Données du cloud reprises');
    expect(keys(phone)).toEqual(['25', '4']);
    expect(await phone.exchange()).toBe('conflict');
    expect(cloud(db).catches.map(c => c.key)).toEqual(['133']);
    await phone.sync.resolve('merge');
    await pc.exchange();
    expect(keys(pc)).toEqual(['133', '25', '4']);
  });

  it('« Remplacer le cloud par cet appareil » : une copie du cloud est gardée ici', async () => {
    const { db, phone } = await undecided();
    db.down = true;
    expect(await phone.sync.resolve('local')).toBe(null);
    expect(phone.sync.view.getState()).toMatchObject({ status: 'conflict', error: 'Le serveur ne répond pas' });
    db.down = false;
    await phone.sync.resolve('local');
    expect(cloud(db).catches.map(c => c.key).sort()).toEqual(['25', '4']);
    // Une seule, même après un essai raté.
    expect(phone.keepPoint).toHaveBeenCalledTimes(1);
    expect(phone.keepPoint.mock.lastCall[0]).toBe('replaced');
    expect(phone.keepPoint.mock.lastCall[1].catches.map(c => c.key)).toEqual(['133']);
  });

  it('déconnexion voulue, puis reconnexion : la synchro reprend sans question ; compte perdu : signalé', async () => {
    const { db, phone, pc } = await linked(a => { a.addCatch('25'); a.addCatch('4'); });
    expect(phone.sync.isCutOff()).toBe(false);
    phone.sync.disconnect();
    expect(phone.sync.isCutOff()).toBe(true);
    phone.sync.disconnect({ isWanted: true });
    expect(phone.sync.isCutOff()).toBe(false);
    phone.a.addCatch('7');
    phone.a.removeCatch(phone.get().catches.find(c => c.key === '4').id);
    pc.a.addCatch('133');
    await pc.exchange();
    phone.sync.connect(db.client, 'u1');
    expect(await phone.exchange()).toBe('merge');
    await pc.exchange();
    for (const d of [phone, pc]) expect(keys(d)).toEqual(['133', '25', '7']);
    phone.sync.disconnect();
    expect(phone.sync.isCutOff()).toBe(true);
  });

  it('mêmes données des deux côtés (reconnexion) : aucune question', async () => {
    const { db, phone, pc } = await linked(a => a.addCatch('25'));
    phone.sync.disconnect({ forget: true });
    phone.sync.connect(db.client, 'u1');
    expect(await phone.exchange()).toBe('none');
    // Le lien est bien refait : une suppression est reconnue.
    phone.a.removeCatch(phone.get().catches[0].id);
    phone.a.addCatch('4');
    await phone.exchange();
    await pc.exchange();
    expect(keys(pc)).toEqual(['4']);
  });
});

describe('document et mémoire', () => {
  it('ce qu\'une version plus récente a mis dans le document y reste', async () => {
    const { db, phone } = await linked(a => a.addCatch('25'));
    cloud(db).badges = { kanto: true };
    cloud(db).v = 4;
    phone.a.addCatch('4');
    await phone.exchange();
    expect(cloud(db)).toMatchObject({ v: 4, badges: { kanto: true } });
    expect(cloud(db).catches).toHaveLength(2);
  });

  it('ni réglages ni clé d\'API dans le document', () => {
    const state = { ...NO_DATA, settings: { apiKey: 'AIza' }, ui: { tab: 'dex' } };
    expect(Object.keys(toDoc(state)).sort()).toEqual(['catches', 'hunts', 'lists', 'seen', 'v', 'wishlist']);
  });

  it('relue après un redémarrage, même quand la place manque', () => {
    const storage = fakeStorage();
    const c = { id: 'c1', key: '25', updatedAt: 5, notes: 'x'.repeat(500) };
    const next = { userId: 'u1', remoteStamp: 7, pushedStamp: 6, base: { ...NO_DATA, catches: [c], wishlist: { 4: true } } };
    createCloudMemory(storage).save(next);
    expect(createCloudMemory(storage).load()).toMatchObject({ userId: 'u1', remoteStamp: 7, base: { catches: [{ id: 'c1', key: '25', notes: c.notes }], wishlist: { 4: true } } });
    storage.full = 300;
    createCloudMemory(storage).save({ ...next, base: { ...next.base, catches: [{ ...c, updatedAt: 9 }] } });
    expect(createCloudMemory(storage).load().base.catches).toEqual({ c1: 9 });
    storage.full = Infinity;
    // Premier envoi d'une grande collection : des captures, seulement leurs dates.
    const many = Array.from({ length: 300 }, (_, i) => ({ ...c, id: `m${i}`, updatedAt: i + 1 }));
    createCloudMemory(storage).save({ userId: 'u1', sent: [{ rev: 'r1', base: { ...NO_DATA, catches: many } }] });
    const [sent] = createCloudMemory(storage).load().sent;
    expect(sent.rev).toBe('r1');
    expect(Object.keys(sent.base.catches)).toHaveLength(300);
    expect(sent.base.catches.m9).toBe(10);
    expect(storage.map.get('shp:cloud-meta').length).toBeLessThan(10_000);
    storage.full = 120;
    createCloudMemory(storage).save({ ...next, remoteStamp: 8, base: { ...next.base, hunts: [{ id: 'h1', targetId: '25', notes: c.notes }] } });
    expect(createCloudMemory(storage).load()).toMatchObject({ remoteStamp: 8, base: null });
  });

  it.each([
    ['', () => {}],
    [', puis réseau coupé', async ({ db, phone }) => { db.down = true; await phone.exchange(); }],
    [', puis réseau coupé pendant un envoi', async ({ db, phone }) => { db.beforeWrite = () => { db.down = true; }; phone.a.toggleWish('9'); await phone.exchange(); }]
  ])('stockage plein%s : après un redémarrage, ce qui n\'était parti qu\'au cloud y est encore, compté une fois', async (_, ending) => {
    const lab = await linked(a => { a.addCatch('1'); return a.createHunt({ targetId: '133' }); });
    const { db, phone, pc, reopen, made: id } = lab;
    // Une capture de plus ne tient plus ; un compteur, si.
    const { catches } = phone.get();
    phone.store.setState({ saveFailed: true });
    phone.a.addCatch('25');
    phone.a.increment(id, 50);
    await phone.exchange();
    phone.a.increment(id, 10);
    await phone.exchange();
    expect(cloud(db).hunts[0].count).toBe(60);
    await ending(lab);
    db.down = false;
    const again = reopen({ storage: phone.storage, get: () => ({ ...phone.get(), catches }) });
    again.a.addCatch('4');
    await again.exchange();
    await pc.exchange();
    for (const d of [again, pc]) {
      expect(keys(d)).toEqual(['1', '25', '4']);
      expect(d.get().hunts[0].count).toBe(60);
    }
  });
});

describe('quand échanger', () => {
  beforeEach(() => { vi.useFakeTimers({ now: Date.parse('2026-12-31T20:00:00Z') }); });
  afterEach(() => { vi.useRealTimers(); });
  const phoneOnly = async () => {
    const db = fakeDb();
    const phone = device(db, () => Date.now());
    const id = phone.a.createHunt({ targetId: '133' });
    await phone.exchange();
    return { db, phone, id };
  };

  it('peu après la dernière modification, et au moins chaque minute quand on compte en continu', async () => {
    const { db, phone, id } = await phoneOnly();
    phone.a.increment(id, 1);
    await vi.advanceTimersByTimeAsync(2000);
    expect(cloud(db).hunts[0].count).toBe(0);
    await vi.advanceTimersByTimeAsync(1000);
    expect(cloud(db).hunts[0].count).toBe(1);
    const { writes } = db;
    for (let i = 0; i < 90; i++) {
      phone.a.increment(id, 1);
      await vi.advanceTimersByTimeAsync(1000);
    }
    expect(db.writes).toBe(writes + 1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(cloud(db).hunts[0].count).toBe(91);
  });

  it('un autre appareil écrit pendant un échange : ses changements arrivent juste après', async () => {
    const { db, phone, id } = await phoneOnly();
    const pc = device(db, () => Date.now());
    await pc.exchange();
    // Prévenu en direct, avant même la réponse à son propre envoi.
    db.afterWrite = async () => {
      pc.a.addCatch('4');
      await pc.exchange();
      phone.sync.notify(db.row.client_stamp);
    };
    phone.a.increment(id, 1);
    await phone.exchange();
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys(phone)).toEqual(['4']);
    // Pas prévenu, mais de retour au premier plan.
    db.afterWrite = async () => {
      pc.a.addCatch('7');
      await pc.exchange();
      phone.sync.run();
    };
    phone.a.increment(id, 1);
    await phone.exchange();
    await vi.advanceTimersByTimeAsync(1000);
    expect(keys(phone)).toEqual(['4', '7']);
  });

  it('prévenu de son propre envoi : rien n\'est relu', async () => {
    const { db, phone, id } = await phoneOnly();
    db.afterWrite = () => { phone.sync.notify(db.row.client_stamp); };
    phone.a.increment(id, 1);
    await phone.exchange();
    const { reads } = db;
    await vi.advanceTimersByTimeAsync(5000);
    expect(db.reads).toBe(reads);
  });

  it('rencontre comptée pendant que la décision s\'applique : envoyée ensuite', async () => {
    const { db, id } = await phoneOnly();
    const pc = device(db, () => Date.now());
    pc.a.addCatch('4');
    expect(await pc.exchange()).toBe('conflict');
    await vi.advanceTimersByTimeAsync(5000);
    db.beforeWrite = () => { pc.a.toggleWish('150'); };
    await pc.sync.resolve('merge');
    await vi.advanceTimersByTimeAsync(3000);
    expect(cloud(db)).toMatchObject({ hunts: [{ id }], wishlist: { 150: true } });
  });

  it('serveur en panne : l\'erreur est dite, puis un nouvel essai part tout seul', async () => {
    const { db, phone, id } = await phoneOnly();
    db.down = true;
    phone.a.increment(id, 1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(phone.sync.view.getState()).toMatchObject({ status: 'error', error: 'Le serveur ne répond pas', isStuck: false });
    // La panne dure : elle se voit sur tous les écrans.
    await vi.advanceTimersByTimeAsync(11 * MIN);
    expect(phone.sync.view.getState()).toMatchObject({ status: 'error', isStuck: true });
    db.down = false;
    await vi.advanceTimersByTimeAsync(61_000);
    expect(phone.sync.view.getState()).toMatchObject({ status: 'idle', isStuck: false });
    // Rouverte le lendemain sans réseau : le délai repart du premier échec, pas de la dernière synchro.
    await vi.advanceTimersByTimeAsync(24 * 60 * MIN);
    db.down = true;
    phone.a.increment(id, 1);
    await vi.advanceTimersByTimeAsync(3000 + 2 * MIN);
    expect(phone.sync.view.getState()).toMatchObject({ status: 'error', isStuck: false });
    // Fermée après deux minutes, puis encore en panne le surlendemain : cette fois, c'est dit tout de suite.
    phone.sync.disconnect();
    await vi.advanceTimersByTimeAsync(24 * 60 * MIN);
    const later = device(db, () => Date.now(), { storage: phone.storage });
    await later.exchange();
    expect(later.sync.view.getState()).toMatchObject({ status: 'error', isStuck: true });
    expect(cloud(db).hunts[0].count).toBe(1);
  });

  it('hors ligne : rien n\'est tenté', async () => {
    const { db, phone, id } = await phoneOnly();
    phone.env.online = false;
    phone.a.increment(id, 1);
    await vi.advanceTimersByTimeAsync(3000);
    expect(phone.status()).toBe('offline');
    phone.env.online = true;
    await phone.exchange();
    expect(cloud(db).hunts[0].count).toBe(1);
  });
});
