// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { Suggestions } from '../../src/features/assistant/Welcome.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = null;
afterEach(() => unmount?.());
/** Questions proposées, sans les espaces insécables. */
async function questions(wishlist = {}) {
  const store = createAppStore();
  store.setState({ wishlist });
  const box = document.createElement('div');
  const root = createRoot(box);
  await act(async () => root.render(<StoreProvider store={store}><Suggestions onAsk={() => {}} online /></StoreProvider>));
  unmount = () => act(async () => root.unmount());
  return [...box.querySelectorAll('button')].map(b => b.textContent.replace(/\u00a0/g, ' '));
}

it('objectif à chasser : une variante compte, pas un Shiny Lock', async () => {
  expect(await questions({ 'v-charizard-mega-x': true })).toContain('Comment obtenir Méga-Dracaufeu X shiny le plus facilement ?');
  // Zacian (n° 888) ne se chasse nulle part : l'objectif suivant.
  expect(await questions({ 888: true, 921: true })).toContain('Comment obtenir Pohm shiny le plus facilement ?');
  expect(await questions({ 888: true })).toContain('Quel est le shiny le plus facile qu\'il me manque ?');
});
