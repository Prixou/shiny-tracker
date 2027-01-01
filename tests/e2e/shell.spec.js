import { test, expect, sampleCatches } from './fixtures.js';

// Coquille de l'app : navigation, panneaux, annulation, erreurs d'affichage.

const nav = page => page.getByRole('navigation', { name: 'Navigation principale' });
const tab = (page, name) => nav(page).getByRole('button', { name });
const hunt = extra => ({
  id: 'h1', targetId: '133', game: 'usum', method: 'reset', opts: {}, charm: true, customOdds: null, count: 12, step: 1, phases: [],
  elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 1, finishedAt: null, notes: '', ...extra
});

/** Glisse un doigt de `from` vers le bas, par petits pas, comme sur un téléphone. */
async function swipeDown(page, from, distance, { release = true } = {}) {
  const cdp = await page.context().newCDPSession(page);
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: from.x, y }] });
  await touch('touchStart', from.y);
  for (let d = 10; d <= distance; d += 10) await touch('touchMove', from.y + d);
  if (release) await touch('touchEnd');
  return () => touch('touchEnd');
}

test('Bouton retour : ferme le panneau, puis ramène au Pokédex depuis n\'importe quel onglet', async ({ page }) => {
  await page.goto('/');
  await tab(page, 'Stats').click();
  await tab(page, 'Outils').click();
  await page.getByRole('tab', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: /Mes jeux et Charmes Chroma/ }).click();
  await expect(page.getByRole('dialog', { name: 'Mes jeux' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tab(page, 'Outils')).toHaveAttribute('aria-current', 'page');
  await page.goBack();
  await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Rechercher un Pokémon')).toBeVisible();
  // Revenir au Pokédex par la barre du bas ne laisse pas d'étape fantôme : le retour suivant ferme bien un panneau.
  await tab(page, 'Journal').click();
  await tab(page, 'Pokédex').click();
  await page.getByLabel('Filtres').click();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
});

test('Lecteur d\'écran : chaque onglet a son titre, un seul à la fois', async ({ page }) => {
  await page.goto('/');
  for (const name of ['Chasses', 'Journal', 'Stats', 'Outils', 'Pokédex']) {
    await tab(page, name).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText([name]);
  }
});

test('Panneau : se ferme en le tirant vers le bas, reste ouvert pour un petit geste', async ({ page }) => {
  await page.goto('/');
  const filters = page.getByLabel('Filtres');
  await filters.click();
  const sheet = page.getByRole('dialog', { name: 'Filtres' });
  await expect(sheet).toBeVisible();
  await page.waitForTimeout(400); // fin de l'animation d'ouverture
  const title = await sheet.getByRole('heading', { name: 'Filtres' }).boundingBox();
  const grip = { x: title.x + 20, y: title.y + 10 };
  const letGo = await swipeDown(page, grip, 60, { release: false });
  await page.waitForTimeout(300); // geste lent et court : le panneau revient
  await letGo();
  await expect(sheet).toBeVisible();
  await expect.poll(async () => Math.round((await sheet.getByRole('heading', { name: 'Filtres' }).boundingBox()).y)).toBe(Math.round(title.y));
  await swipeDown(page, grip, 260);
  await expect(sheet).toHaveCount(0);
  await expect(filters).toBeFocused();
});

test('Annuler puis rétablir : une chasse retirée par erreur revient avec son compteur', async ({ page, seed }) => {
  await seed({ hunts: [hunt()], ui: { activeHuntId: 'h1', tab: 'hunts' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Phase' }).click();
  await page.getByRole('button', { name: 'Enregistrer sans préciser le Pokémon' }).click();
  const plus = page.getByRole('button', { name: /^Ajouter 1 / });
  await plus.click();
  await plus.click();
  await expect(plus).toContainText('Total : 14');
  // Annuler la phase garde les deux resets comptés depuis.
  await page.getByRole('button', { name: /^Annuler : Phase 1/ }).click();
  await expect(plus).toContainText('14');
  await expect(plus).not.toContainText('Total');
  const toast = page.getByRole('status');
  await expect(toast).toContainText('Annulé : Phase 1');
  await toast.getByRole('button', { name: 'Rétablir' }).click();
  await expect(plus).toContainText('Total : 14');
  await page.getByRole('button', { name: /^Annuler : Phase 1/ }).click();
  await page.getByRole('button', { name: /^Rétablir : Phase 1/ }).click();
  await expect(plus).toContainText('Total : 14');
});

test('Écran indisponible : message clair, sauvegarde possible, reste de l\'app utilisable', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }]) });
  // Fichier de l'onglet absent du serveur (nouvelle version publiée entre-temps, par exemple).
  await page.route(/assets\/StatsView-.*\.js/, route => route.fulfill({ status: 404, body: '' }));
  await page.goto('/');
  await page.waitForLoadState('networkidle');
  let reloads = 0;
  page.on('load', () => { reloads++; });
  await tab(page, 'Stats').click();
  // L'app se recharge une fois pour prendre la nouvelle version, puis explique le problème au lieu de boucler.
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('Cet écran a rencontré un problème');
  expect(reloads).toBe(1);
  const download = page.waitForEvent('download');
  await alert.getByRole('button', { name: 'Enregistrer une sauvegarde' }).click();
  expect((await download).suggestedFilename()).toMatch(/^shiny-hunter-.*\.json$/);
  await tab(page, 'Journal').click();
  await expect(page.getByRole('button', { name: /Pikachu/ })).toBeVisible();
});

test('Fin de page dégagée du bouton de l\'assistant, sur tous les onglets', async ({ page, seed }) => {
  await seed({ catches: sampleCatches(Array.from({ length: 30 }, (_, i) => ({ key: String(i + 1) }))), ui: { dexFilters: { regions: ['kanto'] } } });
  await page.goto('/');
  const fab = page.getByRole('button', { name: 'Assistant de chasse' });
  /** Page défilée jusqu'en bas (les longues listes se complètent en route) : ce que le bouton recouvre encore. */
  const covered = async () => {
    let height = 0;
    await expect(async () => {
      const before = height;
      height = await page.evaluate(() => { window.scrollTo(0, document.documentElement.scrollHeight); return document.documentElement.scrollHeight; });
      expect(height).toBe(before);
    }).toPass({ intervals: [150] });
    const top = (await fab.boundingBox()).y;
    return page.evaluate(limit => {
      const texts = document.createTreeWalker(document.querySelector('main'), NodeFilter.SHOW_TEXT);
      const range = document.createRange();
      const found = [];
      while (texts.nextNode()) {
        range.selectNodeContents(texts.currentNode);
        const { width, bottom } = range.getBoundingClientRect();
        if (width && bottom > limit) found.push(texts.currentNode.textContent.trim());
      }
      return found.concat([...document.querySelectorAll('main button, main input, main select, main a')]
        .filter(el => el.getClientRects().length && el.getBoundingClientRect().bottom > limit).map(el => el.getAttribute('aria-label') || el.textContent));
    }, top);
  };
  for (const name of ['Pokédex', 'Journal', 'Stats']) {
    await tab(page, name).click();
    await expect(page.getByRole('heading', { level: 1 })).toHaveText([name]);
    await expect(page.locator('main .animate-spin')).toHaveCount(0); // l'écran lui-même, pas son chargement
    await expect(fab).toBeVisible();
    expect(await covered(), name).toEqual([]);
  }
  await tab(page, 'Outils').click();
  const sections = page.getByRole('tablist').first().getByRole('tab');
  await expect(sections).toHaveCount(9);
  for (const section of await sections.all()) {
    await section.click();
    await page.waitForLoadState('networkidle');
    expect(await covered(), await section.textContent()).toEqual([]);
  }
});

test('« Installer l\'application » : la proposition arrivée au démarrage attend l\'ouverture de Données', async ({ page }) => {
  // Chrome l'envoie une seule fois, juste après le chargement.
  await page.addInitScript(() => {
    window.addEventListener('load', () => {
      window.dispatchEvent(Object.assign(new Event('beforeinstallprompt', { cancelable: true }), {
        prompt: () => { window.asked = true; },
        userChoice: Promise.resolve({ outcome: 'accepted' })
      }));
    });
  });
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Données' }).click();
  await page.getByRole('button', { name: 'Installer l\'application' }).click();
  expect(await page.evaluate(() => window.asked)).toBe(true);
  await page.evaluate(() => window.dispatchEvent(new Event('appinstalled')));
  await expect(page.getByText('Application installée')).toBeVisible();
});
