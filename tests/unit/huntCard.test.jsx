// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, expect, it } from 'vitest';
import { ChangeCard, HuntCard } from '../../src/features/assistant/cards.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { NavContext } from '../../src/state/nav.jsx';
import { createAppStore } from '../../src/state/store.js';
import { ToastProvider } from '../../src/ui/index.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let unmount = null;
afterEach(() => unmount?.());
async function mount(action) {
  const opened = [];
  const box = document.createElement('div');
  const root = createRoot(box);
  const nav = /** @type {any} */ ({ openNewHunt: (key, cfg) => opened.push([key, cfg]), openPokemon: () => {} });
  await act(async () => root.render(<NavContext.Provider value={nav}><HuntCard action={{ type: 'hunt', label: null, confirmed: true, ...action }} /></NavContext.Provider>));
  unmount = () => act(async () => root.unmount());
  const hunt = [...box.querySelectorAll('button')].find(b => b.textContent.trim() === 'Chasser');
  return { box, opened, hunt };
}
const cfg = { game: 'xy', method: 'radar', opts: {}, charm: false };

it('carte « Chasser » d\'une pré-évolution : c\'est elle qu\'on chasse, et la carte dit pourquoi', async () => {
  const { box, opened, hunt } = await mount({ key: '64', evolveTo: '65', cfg });
  expect(box.textContent).toContain('Kadabra');
  expect(box.textContent).toMatch(/évoluer ensuite en Alakazam/);
  await act(async () => hunt.click());
  expect(opened).toEqual([['64', cfg]]);
});

it('carte ordinaire : rien de plus', async () => {
  const { box } = await mount({ key: '65', cfg });
  expect(box.textContent).not.toMatch(/évoluer|par horde/);
});

it('horde : le même taux que sur la fiche', async () => {
  const { box } = await mount({ key: '65', cfg: { ...cfg, method: 'horde' } });
  expect(box.textContent).toMatch(/1\/820\s*par horde/);
});

it('Pokémon propre à une version : elle est écrite sur la carte', async () => {
  const { box } = await mount({ key: '228', cfg, versions: ['X'] });
  expect(box.textContent).toContain('X seulement');
  expect((await mount({ key: '65', cfg })).box.textContent).not.toContain('seulement');
});

it('façon de chasser écrite comme sur la fiche : réglages et Charme Chroma qui donnent ce taux', async () => {
  const sandwich = { game: 'sv', method: 'sv_wild', opts: { sparkling: 3, outbreak: true }, charm: true };
  const way = 'Apparition massive (60 KO) + sandwich Brillance Nv. 3';
  expect((await mount({ key: '128-paldea-aqua', cfg: sandwich, way })).box.textContent).toContain(`ÉV · ${way} · Charme Chroma`);
  // Carte d'une conversation plus ancienne, ou méthode que l'app ne peut pas vérifier : le nom de la méthode.
  expect((await mount({ key: '65', cfg })).box.textContent).toContain('XY · Poké RadarTaux');
});

it('nom qui commence par une voyelle : « le chrono d\'Évoli », « vérifie si Évoli… »', async () => {
  expect((await mount({ key: '133', cfg, confirmed: false })).box.textContent).toContain('vérifie si Évoli s\'obtient bien ainsi');
  const box = document.createElement('div');
  const root = createRoot(box);
  const action = { type: 'change', kind: 'pause_chasse', keys: ['133'], huntId: 'h1', label: null };
  await act(async () => root.render(<StoreProvider store={createAppStore()}><ToastProvider><ChangeCard action={action} /></ToastProvider></StoreProvider>));
  expect(box.textContent).toContain('le chrono d\'Évoli');
  await act(async () => root.unmount());
});

it('pause demandée le lendemain : la nuit n\'est pas comptée sans le dire, la chasse propose de la retirer', async () => {
  const H = 3600000;
  const now = Date.now();
  const hunt = ago => ({ id: 'h1', targetId: '133', game: 'sv', method: 'sv_wild', count: 40, status: 'active', startedAt: now - ago - H, updatedAt: now - ago, elapsedMs: 0 });
  const paused = async ago => {
    const store = createAppStore({ hunts: [hunt(ago)], settings: { autoPause: false } });
    const box = document.createElement('div');
    const root = createRoot(box);
    const action = { type: 'change', kind: 'pause_chasse', keys: ['133'], huntId: 'h1', label: null };
    await act(async () => root.render(<StoreProvider store={store}><ToastProvider><ChangeCard action={action} onChange={() => {}} /></ToastProvider></StoreProvider>));
    await act(async () => [...box.querySelectorAll('button')].find(b => b.textContent.includes('Appliquer')).click());
    await act(async () => root.unmount());
    return store.getState().hunts[0];
  };
  const night = await paused(8 * H);
  expect(night.startedAt).toBe(null);
  expect(Math.round(night.idleMs / H)).toBe(8);
  // Arrêt ordinaire, en pleine chasse : rien à retirer.
  const evening = await paused(60000);
  expect(evening.startedAt).toBe(null);
  expect(evening.idleMs).toBe(undefined);
});
