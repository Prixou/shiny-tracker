// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { useFollowBottom } from '../../src/features/assistant/useFollowBottom.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;

let observers = [];
let unmount = null;

/** Zone qui défile comme dans le navigateur : 2000 px de messages, 600 px visibles. */
function scroller() {
  const el = document.createElement('div');
  const size = { content: 2000, view: 600 };
  let top = 0;
  const clamp = v => Math.max(0, Math.min(v, size.content - size.view));
  Object.defineProperties(el, {
    scrollHeight: { get: () => size.content },
    clientHeight: { get: () => size.view },
    scrollTop: { get: () => clamp(top), set: v => { top = clamp(v); } }
  });
  return { el, size, bottom: () => size.content - size.view - el.scrollTop };
}

/** Hook branché sur cette zone ; `grow` ajoute du texte à la réponse. */
async function mount() {
  const zone = scroller();
  const ref = { current: zone.el };
  let follow = null;
  let step = 0;
  const Probe = ({ content }) => { follow = useFollowBottom(ref, true, content); return null; };
  const root = createRoot(document.createElement('div'));
  const render = () => act(async () => root.render(<Probe content={step++} />));
  await render();
  unmount = () => act(async () => root.unmount());
  return {
    ...zone,
    follow: () => follow(),
    grow: async px => { zone.size.content += px; await render(); },
    /** L'utilisateur fait défiler. */
    scrollTo: top => { zone.el.scrollTop = top; zone.el.dispatchEvent(new Event('scroll')); },
    touch: (type, fingers = 0) => zone.el.dispatchEvent(Object.assign(new Event(type), { touches: Array(fingers) }))
  };
}

beforeEach(() => {
  vi.useFakeTimers();
  observers = [];
  vi.stubGlobal('ResizeObserver', class {
    constructor(callback) { observers.push(callback); }
    observe() {}
    disconnect() {}
  });
});
afterEach(async () => {
  await unmount?.();
  unmount = null;
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

describe('la conversation suit la réponse', () => {
  it('sauf si l\'utilisateur est remonté lire, jusqu\'à son retour en bas ou une nouvelle question', async () => {
    const zone = await mount();
    expect(zone.bottom()).toBe(0);
    await zone.grow(300);
    expect(zone.bottom()).toBe(0);
    zone.scrollTo(900);
    await zone.grow(300);
    expect(zone.el.scrollTop).toBe(900);
    zone.scrollTo(1950);
    await zone.grow(300);
    expect(zone.bottom()).toBe(0);
    zone.scrollTo(400);
    zone.follow();
    await zone.grow(50);
    expect(zone.bottom()).toBe(0);
  });

  it('rien ne bouge sous le doigt, puis la fin revient', async () => {
    const zone = await mount();
    const top = zone.el.scrollTop;
    zone.touch('touchstart', 1);
    await zone.grow(300);
    expect(zone.el.scrollTop).toBe(top);
    zone.touch('touchend');
    vi.advanceTimersByTime(200);
    expect(zone.bottom()).toBe(0);
  });

  it('clavier qui s\'ouvre en plusieurs étapes : la fin reste visible', async () => {
    const zone = await mount();
    for (const view of [450, 300, 150]) {
      zone.size.view = view;
      // Le navigateur annonce d'abord le défilement de l'étape d'avant, puis la nouvelle taille.
      zone.el.dispatchEvent(new Event('scroll'));
      observers.forEach(resized => resized());
      expect(zone.bottom()).toBe(0);
    }
  });
});
