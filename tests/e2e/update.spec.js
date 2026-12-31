import { test as base, expect } from './fixtures.js';

// Service worker réel : images du premier lancement, recherche d'une nouvelle version, version affichée.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const IMAGES = /^https:\/\/raw\.githubusercontent\.com\//;

const test = base.extend({
  /** Serveur d'images simulé, pour la page et pour le service worker. `down` : plus aucune réponse. */
  images: async ({ context, page }, use) => {
    const server = { down: false };
    const serve = route => (server.down ? route.abort() : route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } }));
    await context.route(IMAGES, serve);
    await page.route(IMAGES, serve);
    await use(server);
  }
});
test.use({ serviceWorkers: 'allow' });

/** Images de Pokémon visibles à l'écran : [chargées, total]. */
const visibleImages = page => page.evaluate(() => {
  const imgs = [...document.querySelectorAll('main [role="img"], main img')].filter(el => {
    const { width, top, bottom } = el.getBoundingClientRect();
    return width > 20 && bottom > 0 && top < innerHeight;
  });
  return [imgs.filter(el => el.naturalWidth > 0).length, imgs.length];
});

test('Premier lancement : les images déjà vues sont là hors ligne dès la deuxième ouverture', async ({ page, context, images }) => {
  await page.goto('/');
  await expect.poll(async () => (await visibleImages(page))[0]).toBeGreaterThan(15);
  const seen = await visibleImages(page);
  // Le service worker prend la main après l'affichage : les images vues le rejoignent, sans rechargement.
  await page.evaluate(() => navigator.serviceWorker.ready);
  const kept = () => page.evaluate(async () => (await caches.has('images') ? (await (await caches.open('images')).keys()).length : 0));
  await expect.poll(kept).toBeGreaterThanOrEqual(seen[0]);

  images.down = true;
  await context.setOffline(true);
  await page.reload();
  await expect.poll(() => visibleImages(page)).toEqual(seen);
  await context.setOffline(false);
});

test('App laissée ouverte : une nouvelle version est cherchée au retour au premier plan, une fois par heure', async ({ page, images }) => {
  expect(images.down).toBe(false);
  await page.addInitScript(() => {
    window.checks = 0;
    const update = ServiceWorkerRegistration.prototype.update;
    ServiceWorkerRegistration.prototype.update = function () { window.checks++; return update.call(this); };
    let state = 'visible';
    Object.defineProperty(document, 'visibilityState', { get: () => state });
    window.show = next => { state = next; document.dispatchEvent(new Event('visibilitychange')); };
  });
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Réglages' }).click();
  await expect(page.getByRole('button', { name: 'Rechercher une mise à jour' })).toBeVisible();
  const back = () => page.evaluate(() => { window.show('hidden'); window.show('visible'); return window.checks; });
  expect(await back()).toBe(0);
  await page.clock.setSystemTime(Date.now() + 61 * 60_000);
  expect(await back()).toBe(1);
  await expect(page.getByRole('button', { name: 'À jour' })).toBeVisible();
  expect(await back()).toBe(1);
});

test('Réglages : la version construite est affichée, et une mise à jour se cherche d\'un appui', async ({ page, images }) => {
  expect(images.down).toBe(false);
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Réglages' }).click();
  // « v2.0.0 · 31 déc. 2026 · 3b89f97 »
  await expect(page.getByText(/^v\d+\.\d+\.\d+ · \d{1,2}\s\p{L}+\.?\s\d{4} · [0-9a-f]{7}$/u)).toBeVisible();
  await page.getByRole('button', { name: 'Rechercher une mise à jour' }).click();
  await expect(page.getByRole('button', { name: 'À jour' })).toBeVisible();
});
