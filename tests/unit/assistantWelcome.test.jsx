// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, expect, it, vi } from 'vitest';
import { EVENTS } from '../../src/data/events.js';
import { BANK_DEADLINE } from '../../src/domain/bank.js';
import { Suggestions } from '../../src/features/assistant/Welcome.jsx';
import BankPlanSheet from '../../src/features/bank/BankPlanSheet.jsx';
import BankBanner from '../../src/features/dex/BankBanner.jsx';
import EventCard from '../../src/features/tools/agenda/EventCard.jsx';
import { stateLines } from '../../src/services/ai/context.js';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';

vi.mock('../../src/features/bank/BankPriorities.jsx', () => ({ default: () => null }));

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = null;
beforeEach(() => { vi.useFakeTimers({ toFake: ['Date'], now: new Date('2026-12-10T19:00:00') }); });
afterEach(async () => {
  await unmount?.();
  vi.useRealTimers();
});

const plain = text => text.replace(/\u00a0/g, ' ').trim();
/** Affiche des éléments de l'app et renvoie leur boîte. */
async function show(children, patch = {}) {
  await unmount?.();
  const store = createAppStore();
  store.setState(patch);
  const box = document.createElement('div');
  const root = createRoot(box);
  await act(async () => root.render(<StoreProvider store={store}>{children}</StoreProvider>));
  unmount = () => act(async () => root.unmount());
  return { box, store };
}
/** Questions proposées à l'accueil. */
async function questions(wishlist = {}) {
  const { box } = await show(<Suggestions onAsk={() => {}} online />, { wishlist });
  return [...box.querySelectorAll('button')].map(b => plain(b.textContent));
}

it('objectif à chasser : une variante compte, pas un Shiny Lock', async () => {
  expect(await questions({ 'v-charizard-mega-x': true })).toContain('Comment obtenir Méga-Dracaufeu X shiny le plus facilement ?');
  // Zacian (n° 888) ne se chasse nulle part : l'objectif suivant.
  expect(await questions({ 888: true, 921: true })).toContain('Comment obtenir Pohm shiny le plus facilement ?');
  expect(await questions({ 888: true })).toContain('Quel est le shiny le plus facile qu\'il me manque ?');
});

it('fermeture de la Banque : la question n\'est plus proposée après', async () => {
  const bank = expect.stringMatching(/avant la fermeture de la Banque/);
  expect(await questions()).toContainEqual(bank);
  vi.setSystemTime(BANK_DEADLINE);
  const after = await questions();
  expect(after).not.toContainEqual(bank);
  expect(after).toHaveLength(3);
});

it('plan de la Banque : l\'assistant cite le panneau et ses boutons par leur vrai nom', async () => {
  const { box, store } = await show(<>
    <BankBanner />
    <EventCard event={EVENTS.find(e => e.plan)} status="live" now={Date.now()} />
    <BankPlanSheet open onClose={() => {}} />
  </>);
  const [banner] = box.querySelectorAll('button');
  const agenda = [...box.querySelectorAll('article button')].find(b => /plan/.test(b.textContent));
  const names = [document.querySelector('[role="dialog"] h2'), banner, agenda].map(el => plain(el.textContent).replace(/J-\d+/, 'J-…'));
  const { text } = stateLines({ ...store.getState(), shinies: {} }, '').find(l => l.id === 'banque');
  for (const name of names) expect(text).toContain(`« ${name} »`);
});
