// Annuler ou supprimer sur un appareil, alors que l'autre a avancé.
import { describe, it, expect } from 'vitest';
import { huntTotal } from '../../src/domain/hunt.js';
import { linked } from './cloudLab.js';

const MIN = 60_000;
const hunt = d => d.get().hunts[0];
/** [phases, compteur, total] de la chasse. */
const counts = d => [hunt(d).phases.map(p => p.count), hunt(d).count, huntTotal(hunt(d))];
const settle = async (...devices) => { for (let i = 0; i < 3; i++) for (const d of devices) await d.exchange(); };

describe('annuler une phase', () => {
  it('celles reçues depuis de l\'autre appareil restent, avec leurs rencontres ; « Rétablir » aussi', async () => {
    const { phone, pc, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.addPhase(id, {}, 'Phase 1 enregistrée à 100');
    await settle(phone, pc);
    pc.a.increment(id, 800);
    pc.a.addPhase(id, { key: '25' });
    pc.a.increment(id, 50);
    await settle(pc, phone);
    expect(counts(phone)).toEqual([[100, 800], 50, 950]);

    phone.a.undo();
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(counts(d)).toEqual([[800], 150, 950]);
    phone.a.redo();
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(counts(d)).toEqual([[100, 800], 50, 950]);
  });

  it('phase supprimée puis remise : celle de l\'autre appareil est toujours là', async () => {
    const { phone, pc, made: id } = await linked(a => {
      const hunt = a.createHunt({ targetId: '133', count: 40 });
      a.addPhase(hunt);
      return hunt;
    });
    phone.a.removePhase(id, 0);
    await settle(phone, pc);
    pc.a.increment(id, 7);
    pc.a.addPhase(id);
    await settle(pc, phone);
    phone.a.undo();
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(counts(d)).toEqual([[40, 7], 0, 47]);
  });

  it('même phase terminée sur les deux appareils, puis annulée sur l\'un : ses rencontres ne comptent qu\'une fois', async () => {
    // Le téléphone a déjà reçu la phase du PC, ou pas encore.
    for (const hasReceived of [false, true]) {
      const { phone, pc, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
      pc.a.increment(id, 6);
      pc.a.addPhase(id);
      phone.a.addPhase(id);
      await phone.exchange();
      await pc.exchange();
      if (hasReceived) await phone.exchange();
      phone.a.undo();
      await settle(phone, pc);
      for (const d of [phone, pc]) expect(counts(d)).toEqual([[106], 0, 106]);
    }
  });

  it('ajout annulé après que l\'autre appareil l\'a rangé dans une phase : la phase est corrigée', async () => {
    const { phone, pc, made: id } = await linked(a => a.createHunt({ targetId: '133', count: 100 }));
    phone.a.increment(id, 70, '+70');
    await settle(phone, pc);
    pc.a.addPhase(id);
    pc.a.increment(id, 4);
    await settle(pc, phone);
    phone.a.undo();
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(counts(d)).toEqual([[104], 0, 104]);
  });
});

describe('supprimer une chasse', () => {
  it('terminée puis supprimée ailleurs : elle part aussi d\'ici, même si son chrono y tournait', async () => {
    const { db, phone, pc, made: id, wait } = await linked(a => a.createHunt({ targetId: '133', count: 18 }));
    pc.a.toggleTimer(id);
    wait(20 * MIN);
    phone.a.finishHunt(id);
    phone.a.deleteHunt(id);
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(d.get().hunts).toEqual([]);
    expect(db.row.doc.hunts).toEqual([]);
    // Et la capture reste.
    for (const d of [phone, pc]) expect(d.get().catches.map(c => c.key)).toEqual(['133']);
  });

  it('avancée ici entre-temps : elle est gardée partout', async () => {
    const { phone, pc, made: id } = await linked(a => {
      a.addCatch('1');
      return a.createHunt({ targetId: '133', count: 18 });
    });
    pc.a.increment(id, 30);
    phone.a.deleteHunt(id);
    await settle(phone, pc);
    for (const d of [phone, pc]) expect(counts(d)).toEqual([[], 48, 48]);
  });
});
