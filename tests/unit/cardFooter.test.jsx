// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, describe, expect, it } from 'vitest';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';
import { ToastProvider, useToast } from '../../src/ui/index.js';
import CardFooter from '../../src/features/assistant/CardFooter.jsx';
import { applyCard } from '../../src/features/assistant/cardStatus.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = null;
let toast;
const Toast = () => { toast = useToast(); return null; };
/** Carte « Ajouter Pikachu à tes objectifs », déjà appliquée. */
async function mountApplied() {
  const store = createAppStore();
  const { actions } = store.getState();
  const action = { type: 'change', kind: 'ajouter_objectifs', keys: ['25'], label: null, ...applyCard(store, () => actions.setWishes(['25'], true)) };
  const box = document.createElement('div');
  const root = createRoot(box);
  await act(async () => root.render(
    <StoreProvider store={store}><ToastProvider><Toast /><CardFooter action={action} applyLabel="Appliquer" doneLabel="Fait" /></ToastProvider></StoreProvider>
  ));
  unmount = () => act(async () => root.unmount());
  return { store, actions, box, cancel: () => [...box.querySelectorAll('button')].find(b => b.textContent.trim() === 'Annuler') };
}
afterEach(() => unmount?.());

describe('carte appliquée', () => {
  it('« Annuler » sur la carte annule cette carte', async () => {
    const { store, box, cancel } = await mountApplied();
    expect(box.textContent).toContain('Fait');
    await act(async () => cancel().click());
    expect(store.getState().wishlist['25']).toBeFalsy();
    expect(cancel()).toBeUndefined();
  });

  it('le message « Annuler » de l\'app ne reste pas : il annulerait l\'action d\'avant', async () => {
    const { cancel } = await mountApplied();
    await act(async () => { toast('Objectifs ajoutés', { action: { label: 'Annuler', onClick: () => {} } }); });
    expect(document.body.textContent).toContain('Annuler');
    await act(async () => cancel().click());
    expect(document.body.textContent).toMatch(/Annulé\s: Objectif/);
    expect(document.body.textContent).not.toContain('Annuler');
  });

  it('plus de bouton dès qu\'une autre action a suivi : il annulerait la mauvaise', async () => {
    const { store, actions, cancel } = await mountApplied();
    await act(async () => { actions.setWishes(['4'], true); });
    expect(cancel()).toBeUndefined();
    await act(async () => { actions.undo(); });
    expect(cancel()).toBeTruthy();
    expect(store.getState().wishlist['25']).toBe(true);
  });
});
