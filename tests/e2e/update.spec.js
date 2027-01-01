import { goBack } from './back.js';
import { CLAUDE_KEY, claude, fakeClaude } from './fakeClaude.js';
import { test as base, expect, linked } from './fakeCloud.js';
import { sampleCatches } from './fixtures.js';

// Service worker réel : images du premier lancement, recherche d'une nouvelle version, version affichée, rechargement.

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const IMAGES = /^https:\/\/raw\.githubusercontent\.com\//;

const test = base.extend({
  /** Serveur d'images simulé, pour la page et pour le service worker. `ready` : il répond ensuite ; `down` : il refuse. */
  images: async ({ context, page }, use) => {
    const server = { ready: Promise.resolve(), down: false };
    const serve = async route => {
      await server.ready;
      return server.down ? route.abort() : route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: { 'access-control-allow-origin': '*' } });
    };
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

/** L'app passe en arrière-plan et au premier plan à la demande : `window.show('hidden' | 'visible')`. */
const controlVisibility = page => page.addInitScript(() => {
  let state = 'visible';
  Object.defineProperty(document, 'visibilityState', { get: () => state });
  window.show = next => { state = next; document.dispatchEvent(new Event('visibilitychange')); };
});
/** Quitte l'app un instant. Si la page se recharge, l'appel échoue : elle n'est plus là pour répondre. */
const leave = page => page.evaluate(async () => {
  window.show('hidden');
  await new Promise(done => setTimeout(done, 500));
  window.show('visible');
});
/** Quitte l'app, qui se recharge (juste après la réponse, sinon elle se perdrait). */
const leaveAndReload = page => Promise.all([page.waitForEvent('load'), page.evaluate(() => { setTimeout(() => window.show('hidden')); })]);
const updateReady = page => page.getByText('Nouvelle version prête');
/**
 * Une nouvelle version s'installe : le serveur de test n'en publie pas, elle prend une autre adresse. Elle attend que
 * l'ancienne ait fini de répondre : aucune image en route (`images.down`).
 */
async function publish(page) {
  await page.evaluate(() => navigator.serviceWorker.ready.then(() => navigator.serviceWorker.register('/sw.js?v=2')).then(() => {}));
  await page.waitForFunction(() => navigator.serviceWorker.controller?.scriptURL.endsWith('v=2') && navigator.serviceWorker.controller.state === 'activated');
}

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
  await controlVisibility(page);
  await page.addInitScript(() => {
    window.checks = 0;
    const update = ServiceWorkerRegistration.prototype.update;
    ServiceWorkerRegistration.prototype.update = function () { window.checks++; return update.call(this); };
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
  // « v3.0.0 · 1er janv. 2027 · 3b89f97 »
  await expect(page.getByText(/^v\d+\.\d+\.\d+ · (1er|\d{1,2})\s\p{L}+\.?\s\d{4} · [0-9a-f]{7}$/u)).toBeVisible();
  await page.getByRole('button', { name: 'Rechercher une mise à jour' }).click();
  await expect(page.getByRole('button', { name: 'À jour' })).toBeVisible();
});

test('Nouvelle version prête, app quittée un instant : fichier à choisir, images et code reçu par e-mail ne sont pas perdus', async ({ page, seed, cloud, images }) => {
  expect(cloud.down).toBe(false);
  images.down = true;
  await controlVisibility(page);
  await seed({ ...linked({ signedIn: false }), ui: { tab: 'tools', toolsSection: 'data' } });
  const restore = page.locator('section').filter({ has: page.getByRole('heading', { name: 'Restaurer / importer' }) });
  const fileButton = restore.getByRole('button', { name: 'Fichier' });
  await page.goto('/');
  await publish(page);
  await expect(updateReady(page)).toBeVisible();

  // Choix du fichier abandonné : plus rien n'est en cours, l'app se recharge.
  const browser = await page.context().newCDPSession(page);
  await browser.send('Page.setInterceptFileChooserDialog', { enabled: true, cancel: true });
  await fileButton.click();
  await browser.detach();
  await leaveAndReload(page);
  await expect(updateReady(page)).toBeVisible();

  const [chooser] = await Promise.all([page.waitForEvent('filechooser'), fileButton.click()]);
  await leave(page);
  await chooser.setFiles({ name: 'sauvegarde.json', mimeType: 'application/json', buffer: Buffer.from(JSON.stringify({ catches: sampleCatches([{ key: '25' }]) })) });
  const sheet = page.getByRole('dialog', { name: 'Importer une sauvegarde' });
  await expect(sheet).toBeVisible();
  await goBack(page, 2);
  await expect(sheet).toBeHidden();

  let answer;
  images.ready = new Promise(done => { answer = done; });
  await page.getByRole('button', { name: /^Télécharger/ }).click();
  await leave(page);
  await expect(page.getByRole('button', { name: 'Téléchargement… 0 %' })).toBeVisible();
  answer();
  await expect(page.getByText(/images n'ont pas pu être téléchargées/)).toBeVisible();

  await page.getByLabel('Adresse e-mail').fill('joueur@example.com');
  await page.getByRole('button', { name: 'Recevoir le code' }).click();
  await expect(page.getByLabel('Code reçu par e-mail')).toBeVisible();
  await leave(page);
  await page.getByLabel('Code reçu par e-mail').fill('123456');
  await page.getByRole('button', { name: 'Valider' }).click();
  await expect(page.getByLabel('Code reçu par e-mail')).toBeHidden();
  await leaveAndReload(page);
});

test('Nouvelle version prête, app quittée un instant : question à l\'assistant, recherche, sélection et calculs restent là', async ({ page, seed, images }) => {
  images.down = true;
  await controlVisibility(page);
  await fakeClaude(page);
  await seed({ ...CLAUDE_KEY, catches: sampleCatches([{ key: '25' }, { key: '4' }]) });
  await page.goto('/');
  await publish(page);
  await expect(updateReady(page)).toBeVisible();
  const tab = name => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name }).click();
  const tool = async name => { await tab('Outils'); await page.getByRole('tab', { name }).click(); };

  await test.step('question commencée, puis réponse en cours, panneau de l\'assistant fermé', async () => {
    const question = page.getByLabel('Message pour l\'assistant');
    const openAssistant = () => page.getByRole('button', { name: 'Assistant de chasse' }).click();
    await openAssistant();
    await question.fill('Où est Pikachu ?');
    await goBack(page, 1);
    await expect(question).toBeHidden();
    await leave(page);
    await openAssistant();
    await expect(question).toHaveValue('Où est Pikachu ?');
    await page.getByRole('button', { name: 'Envoyer' }).click();
    await claude(page, 1, [['say', 'Dans la ']]);
    await goBack(page, 1);
    await expect(question).toBeHidden();
    await leave(page);
    await claude(page, 1, [['say', 'Forêt de Jade.'], ['finish']]);
    await openAssistant();
    await expect(page.getByText('Dans la Forêt de Jade.')).toBeVisible();
    await goBack(page, 1);
  });

  await test.step('recherche', async () => {
    const search = page.getByRole('searchbox', { name: 'Rechercher un Pokémon' });
    await search.fill('Dracaufeu');
    await leave(page);
    await expect(search).toHaveValue('Dracaufeu');
  });

  await test.step('sélection dans le Journal', async () => {
    await tab('Journal');
    await page.getByRole('button', { name: 'Sélectionner plusieurs shiny' }).click();
    await page.getByRole('button', { name: /Pikachu/ }).click();
    await leave(page);
    await expect(page.getByText('1 sélectionné')).toBeVisible();
    await page.getByRole('button', { name: 'Quitter la sélection' }).click();
  });

  await test.step('calcul', async () => {
    await tool('Probas');
    const count = page.getByLabel(/^Nombre de/).first();
    await count.fill('250');
    await leave(page);
    await expect(count).toHaveValue('250');
  });

  await test.step('Pokémon tiré au sort', async () => {
    await tool('Tirage');
    await page.getByRole('button', { name: 'Lancer le tirage' }).click();
    await expect(page.getByRole('button', { name: 'Relancer' })).toBeEnabled();
    const name = await page.getByRole('main').getByRole('heading', { level: 3 }).innerText();
    await leave(page);
    await expect(page.getByRole('heading', { name, exact: true })).toBeVisible();
  });

  await tool('Agenda');
  await leaveAndReload(page);
});

test('Nouvelle version prête pendant une chasse : le message ne couvre pas le compteur, il attend la pause', async ({ page, seed, images }) => {
  images.down = true;
  await seed({ hunts: [{ id: 'h1', targetId: '133', game: 'sv', method: 'sv_wild', opts: {}, charm: true, count: 40, step: 1, phases: [], elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 1 }], ui: { tab: 'hunts', activeHuntId: 'h1' } });
  await page.goto('/');
  await page.getByRole('button', { name: /^Ajouter 1 / }).first().click(); // compter lance le chrono
  await publish(page);
  await page.waitForTimeout(500);
  await expect(updateReady(page)).toBeHidden();
  await page.clock.install();
  await page.getByRole('button', { name: '+5', exact: true }).click();
  await page.getByRole('button', { name: 'Mettre le chrono en pause' }).click();
  await page.clock.runFor(1000);
  await expect(page.getByRole('status').getByRole('button', { name: 'Annuler' })).toBeVisible(); // lui d'abord
  await page.clock.runFor(5000);
  await expect(updateReady(page)).toBeVisible();
  // Annoncée une seule fois : la chasse peut reprendre, et s'arrêter, sans revoir le message.
  await page.clock.runFor(11_000);
  await expect(updateReady(page)).toBeHidden();
  await page.getByRole('button', { name: 'Démarrer le chrono' }).click();
  await page.getByRole('button', { name: 'Mettre le chrono en pause' }).click();
  await page.clock.runFor(6000);
  await expect(updateReady(page)).toBeHidden();
});
