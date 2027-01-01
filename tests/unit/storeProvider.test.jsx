// @vitest-environment jsdom
// Deux fenêtres de l'app partagent le stockage de l'appareil : celle qui s'ouvre pendant que l'autre enregistre.
import { act, useEffect } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it } from 'vitest';
import { StoreProvider, useDisk, useStoreApi } from '../../src/state/StoreProvider.jsx';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

const hunt = { id: 'h1', targetId: '133', game: 'sv', method: 'masuda', opts: {}, status: 'active', count: 10, increment: 1, phases: [], startedAt: 1, updatedAt: 1 };
const stored = key => JSON.parse(localStorage.getItem(`shp:${key}`));

it('ouverte pendant que l\'autre fenêtre enregistre : elle prend son compteur, et ne l\'efface pas en écrivant', async () => {
  localStorage.clear();
  localStorage.setItem('shp:hunts', JSON.stringify([hunt]));
  let app;
  // L'autre fenêtre écrit quand celle-ci a déjà lu le stockage, mais n'écoute pas encore ses changements.
  const Other = () => {
    app = { store: useStoreApi(), disk: useDisk() };
    useEffect(() => localStorage.setItem('shp:hunts', JSON.stringify([{ ...hunt, count: 250, updatedAt: 2 }])), []);
    return null;
  };
  const root = createRoot(document.createElement('div'));
  await act(async () => root.render(<StoreProvider><Other /></StoreProvider>));
  const { store, disk } = app;
  expect(store.getState().hunts[0].count).toBe(250);

  act(() => store.getState().actions.updateHunt('h1', { notes: 'Pension' }));
  disk.flush();
  expect(stored('hunts')).toMatchObject([{ count: 250, notes: 'Pension' }]);
  await act(async () => root.unmount());
});
