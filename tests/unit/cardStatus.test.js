import { describe, it, expect } from 'vitest';
import { applyCard, followUndo, patchAction } from '../../src/features/assistant/cardStatus.js';
import { createAppStore } from '../../src/state/store.js';

/** Conversation avec une carte, branchée sur un vrai store comme dans useChat. */
function setup(action, initial) {
  const store = createAppStore(initial);
  let chat = { items: [{ role: 'user', text: 'Q' }, { role: 'assistant', text: 'R', actions: [action] }] };
  store.subscribe((s, prev) => { chat = followUndo(chat, prev, s); });
  const { actions } = store.getState();
  return {
    store, actions,
    apply: run => { chat = patchAction(chat, 1, 0, applyCard(store, run)); },
    get card() { return chat.items[1].actions[0]; }
  };
}
const wishes = { type: 'change', kind: 'ajouter_objectifs', keys: ['25', '1'], label: null };
const capture = { type: 'capture', key: '133', extra: {}, warnings: [], label: null };

describe('cartes de l\'assistant : appliquées, annulées, rétablies', () => {
  it('objectifs : ↶ puis ↷', () => {
    const t = setup(wishes);
    t.apply(() => t.actions.setWishes(wishes.keys, true));
    expect(t.card).toMatchObject({ status: 'done', undoId: t.store.getState().undoStack.at(-1).id });
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    t.actions.redo();
    expect(t.card).toMatchObject({ status: 'done', undoId: t.store.getState().undoStack.at(-1).id });
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    // Appliquée de nouveau.
    t.apply(() => t.actions.setWishes(wishes.keys, true));
    expect(t.card.status).toBe('done');
  });

  it('annuler autre chose ne change pas la carte', () => {
    const t = setup(wishes);
    t.actions.addCatch('4');
    t.apply(() => t.actions.setWishes(wishes.keys, true));
    t.actions.addCatch('7');
    t.actions.undo();
    expect(t.card.status).toBe('done');
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    t.actions.redo();
    expect(t.card.status).toBe('undone');
    t.actions.redo();
    expect(t.card.status).toBe('done');
  });

  it('capture annulée : une autre capture ne la fait pas passer pour enregistrée', () => {
    const t = setup(capture);
    t.apply(() => t.actions.addCatch('133', {}, 'Capture enregistrée'));
    expect(t.card.madeId).toBe(t.store.getState().catches[0].id);
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    t.actions.addCatch('133', {}, 'Capture enregistrée');
    expect(t.card.status).toBe('undone');
    t.actions.undo();
    expect(t.card.status).toBe('undone');
  });

  it('capture rétablie : la carte ne propose pas de l\'enregistrer deux fois', () => {
    const t = setup(capture);
    t.apply(() => t.actions.addCatch('133', {}, 'Capture enregistrée'));
    t.actions.undo();
    t.actions.redo();
    expect(t.card.status).toBe('done');
    expect(t.store.getState().catches).toHaveLength(1);
  });

  it('listes : créer, compléter, vider', () => {
    const created = setup({ type: 'change', kind: 'creer_liste', keys: ['25'], name: 'Z-A', emoji: '🗼', label: null });
    created.apply(() => created.actions.createList({ name: 'Z-A', keys: { 25: true } }));
    created.actions.undo();
    expect(created.card.status).toBe('undone');
    created.actions.redo();
    expect(created.card.status).toBe('done');

    const lists = [{ id: 'l1', name: 'A', emoji: '📌', keys: { 4: true }, updatedAt: 1 }];
    for (const [kind, keys, on] of [['ajouter_a_liste', ['25'], true], ['retirer_de_liste', ['4'], false]]) {
      const t = setup({ type: 'change', kind, keys, listId: 'l1', label: null }, { lists });
      t.apply(() => t.actions.setInList('l1', keys, on));
      t.actions.undo();
      expect(t.card.status).toBe('undone');
      t.actions.redo();
      expect(t.card.status).toBe('done');
    }
  });

  it('objectifs retirés', () => {
    const t = setup({ ...wishes, kind: 'retirer_objectifs' }, { wishlist: { 25: true, 1: true } });
    t.apply(() => t.actions.setWishes(wishes.keys, false));
    t.actions.undo();
    expect(t.card.status).toBe('undone');
    t.actions.redo();
    expect(t.card.status).toBe('done');
  });

  it('pause d\'un chrono : faite, sans annulation possible', () => {
    const t = setup({ type: 'change', kind: 'pause_chasse', keys: ['25'], huntId: 'h', label: null });
    t.actions.addCatch('4');
    t.apply(() => {});
    expect(t.card).toMatchObject({ status: 'done', undoId: undefined });
    t.actions.undo();
    expect(t.card.status).toBe('done');
  });

  it('anciennes cartes, conversation absente, cartes ignorées : rien ne bouge', () => {
    const old = setup({ ...wishes, status: 'done' });
    old.actions.addCatch('4');
    old.actions.undo();
    expect(old.card.status).toBe('done');
    const ignored = setup({ ...wishes, status: 'dismissed' });
    ignored.actions.setWishes(wishes.keys, true);
    ignored.actions.undo();
    expect(ignored.card.status).toBe('dismissed');
    expect(followUndo(null, { undoStack: [], redoStack: [] }, { undoStack: [1], redoStack: [] })).toBe(null);
    const chat = { items: [{ role: 'user', text: 'Q' }] };
    expect(patchAction(chat, 0, 0, { status: 'done' })).toBe(chat);
    expect(patchAction(null, 0, 0, { status: 'done' })).toBe(null);
  });
});
