import { afterEach, expect, it, vi } from 'vitest';

// Images d'une ancienne version de l'app, notées par le service worker quand une nouvelle s'installe.

/** Juste ce que `public/sw-images.js` demande aux caches du navigateur. */
function fakeCaches() {
  const all = new Map();
  const cache = entries => ({
    keys: async () => [...entries.keys()].map(url => ({ url })),
    match: async key => entries.get(key)?.clone(),
    put: async (key, res) => { entries.set(key, res); },
    delete: async ({ url }) => entries.delete(url)
  });
  return {
    has: async name => all.has(name),
    open: async name => { if (!all.has(name)) all.set(name, new Map()); return cache(all.get(name)); },
    delete: async name => all.delete(name)
  };
}
afterEach(() => vi.unstubAllGlobals());

it('installation ratée puis reprise : les images notées la première fois restent à retélécharger', async () => {
  const caches = fakeCaches();
  let onInstall;
  vi.stubGlobal('caches', caches);
  vi.stubGlobal('self', { addEventListener: (_type, fn) => { onInstall = fn; } });
  await import('../../public/sw-images.js');
  const install = () => new Promise((resolve, reject) => { onInstall({ waitUntil: work => work.then(resolve, reject) }); });
  /** L'ancienne version range les images qu'elle affiche. */
  const seen = async urls => { const old = await caches.open('sprites'); for (const url of urls) await old.put(url, new Response()); };
  const todo = async () => (await (await caches.open('images-a-reprendre')).match('liste')).json();

  await seen(['1.png', '2.png', '3.png']);
  await install();
  expect(await todo()).toEqual(['1.png', '2.png', '3.png']);
  expect(await caches.has('sprites')).toBe(false);

  await seen(['3.png', '4.png']); // l'ancienne version est restée : elle a recommencé à ranger ses images
  await install();
  expect(await todo()).toEqual(['1.png', '2.png', '3.png', '4.png']);
  await install();
  expect(await todo()).toHaveLength(4);
});
