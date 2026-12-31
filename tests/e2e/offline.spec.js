import { test as base, expect } from './fixtures.js';

// Service worker réel (bloqué dans les autres tests) : app et images hors ligne, reprise des images d'une ancienne version.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const IMAGES = /^https:\/\/raw\.githubusercontent\.com\//;
const sprite = id => `https://raw.githubusercontent.com/PokeAPI/sprites/master/sprites/pokemon/shiny/${id}.png`;

const test = base.extend({
  // Serveur d'images simulé, pour la page et pour le service worker (contexte) ; `busy` : adresses qui répondent
  // « trop de demandes ».
  images: async ({ context, page }, use) => {
    const busy = new Set();
    const serve = route => (busy.has(route.request().url())
      ? route.fulfill({ status: 429, body: 'Too Many Requests', headers: { 'access-control-allow-origin': '*' } })
      : route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }));
    await context.route(IMAGES, serve);
    await page.route(IMAGES, serve);
    await use({ busy });
  }
});
test.use({ serviceWorkers: 'allow' });

const controlled = page => page.evaluate(() => navigator.serviceWorker.ready.then(() => new Promise(done => {
  if (navigator.serviceWorker.controller) done();
  else navigator.serviceWorker.addEventListener('controllerchange', () => done());
})));
const cached = (page, name) => page.evaluate(async n => {
  if (!(await caches.has(n))) return null;
  const cache = await caches.open(n);
  const found = {};
  for (const req of await cache.keys()) { const res = await cache.match(req); found[req.url] = `${res.type} ${res.status}`; }
  return found;
}, name);
const shown = (page, name) => page.getByRole('img', { name, exact: true }).first().evaluate(el => el.tagName === 'IMG' && el.naturalWidth > 0);

test('Hors ligne : l\'app et les images déjà vues restent là ; une erreur du serveur n\'est jamais gardée', async ({ page, context, images }) => {
  images.busy.add(sprite(4));
  await page.goto('/');
  await controlled(page);
  await page.reload();
  await expect.poll(() => shown(page, 'Bulbizarre')).toBe(true);
  // Salamèche : le serveur a répondu « trop de demandes ». Dessin de remplacement, et rien dans le cache.
  await expect.poll(() => shown(page, 'Salamèche')).toBe(false);
  await expect.poll(async () => (await cached(page, 'images'))?.[sprite(1)]).toBe('cors 200');
  expect((await cached(page, 'images'))[sprite(4)]).toBeUndefined();
  // Le serveur répond de nouveau : l'image revient sans recharger la page.
  images.busy.clear();
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => shown(page, 'Salamèche')).toBe(true);

  await context.setOffline(true);
  await page.reload();
  await expect.poll(() => shown(page, 'Bulbizarre')).toBe(true);
  await expect.poll(() => shown(page, 'Salamèche')).toBe(true);
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Stats' }).click();
  await expect(page.getByRole('heading', { name: 'Statistiques' })).toBeVisible();
  await context.setOffline(false);
});

test('Mise à jour depuis une ancienne version : la place est libérée et les images reprises', async ({ page, images }) => {
  // Ancien cache : images enregistrées sans que leur contenu soit lisible.
  await page.goto('/manifest.webmanifest');
  await page.evaluate(async urls => {
    const old = await caches.open('sprites');
    for (const url of urls) await old.put(url, await fetch(url, { mode: 'no-cors' }));
  }, [sprite(900), sprite(901)]);
  expect(Object.values(await cached(page, 'sprites'))).toEqual(['opaque 0', 'opaque 0']);
  images.busy.add(sprite(901));

  await page.goto('/');
  await controlled(page);
  expect(await cached(page, 'sprites')).toBeNull();
  await page.reload();
  await expect.poll(async () => (await cached(page, 'images'))?.[sprite(900)], { timeout: 12_000 }).toBe('cors 200');
  // Le serveur n'a pas donné la deuxième : elle est reprise au démarrage suivant, puis la liste disparaît.
  expect(await cached(page, 'images-a-reprendre')).not.toBeNull();
  images.busy.clear();
  await page.reload();
  await expect.poll(async () => (await cached(page, 'images'))?.[sprite(901)], { timeout: 12_000 }).toBe('cors 200');
  await expect.poll(() => cached(page, 'images-a-reprendre')).toBeNull();
});
