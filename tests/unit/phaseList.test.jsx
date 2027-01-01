// @vitest-environment jsdom
// Écran de chasse redessiné à chaque rencontre et à chaque seconde du chrono : la liste des phases, elle, ne bouge pas.
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { expect, it, vi } from 'vitest';
import PhaseList from '../../src/features/hunts/PhaseList.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

it('+1 rencontre : la liste des phases n\'est pas redessinée ; une phase de plus, si', async () => {
  const store = createAppStore();
  const { actions } = store.getState();
  const id = actions.createHunt({ targetId: '133', game: 'sv', method: 'masuda', count: 40 });
  actions.addPhase(id, {});
  const box = document.createElement('div');
  const root = createRoot(box);
  const show = () => act(async () => {
    const [hunt] = store.getState().hunts;
    root.render(<StoreProvider store={store}><p>{hunt.count}</p><PhaseList huntId={hunt.id} phases={hunt.phases} dynamic={false} /></StoreProvider>);
  });
  const drawn = vi.spyOn(store.getState().hunts[0].phases, 'map');
  await show();
  expect(drawn).toHaveBeenCalledTimes(1);
  actions.increment(id, 1);
  await show();
  expect(box.querySelector('p').textContent).toBe('1');
  expect(drawn).toHaveBeenCalledTimes(1);

  actions.addPhase(id, {});
  await show();
  expect(box.textContent).toContain('Phases (2)');
  await act(async () => root.unmount());
});
