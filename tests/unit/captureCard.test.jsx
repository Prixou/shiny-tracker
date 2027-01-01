// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import CaptureCard from '../../src/features/assistant/CaptureCard.jsx';
import { NavContext } from '../../src/state/nav.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';
import { ToastProvider } from '../../src/ui/index.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = null;
afterEach(() => unmount?.());
/** Texte de la carte, sans les espaces insécables. */
async function card(key, extra, more = {}) {
  const box = document.createElement('div');
  const root = createRoot(box);
  const nav = /** @type {any} */ ({ openPokemon: () => {} });
  const action = { type: 'capture', key, extra: { game: 'sv', method: 'sv_wild', date: '2026-10-01', ...extra }, warnings: [], label: null, ...more };
  await act(async () => root.render(
    <NavContext.Provider value={nav}><StoreProvider store={createAppStore()}><ToastProvider><CaptureCard action={action} onChange={() => {}} /></ToastProvider></StoreProvider></NavContext.Provider>
  ));
  unmount = () => act(async () => root.unmount());
  return box.textContent.replace(/\u00a0/g, ' ');
}

it('exemplaire provisoire : dit avant d\'enregistrer', async () => {
  expect(await card('893', { game: 'swsh', method: 'event', provisional: true })).toMatch(/Provisoire : à remplacer/);
  expect(await card('25', {})).not.toMatch(/Provisoire/);
});

it('taux, réglages et sexe : visibles avant d\'enregistrer', async () => {
  const text = await card('282', { opts: { outbreak: true, sparkling: 3 }, count: 75, odds: 512, gender: 'f', nickname: 'Rex' });
  expect(text).toMatch(/Gardevoir ♀ « Rex »/);
  expect(text).toMatch(/Brillance Nv\. 3 · Apparition massive75 KO · 1\/512 · 1er oct\. 2026/);
  // Distribution : pas de taux à montrer.
  expect(await card('893', { game: 'swsh', method: 'event', odds: 1 })).not.toMatch(/1\/1/);
});
