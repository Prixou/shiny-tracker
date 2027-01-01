import { test, expect, sampleCatches } from './fixtures.js';

const tab = (page, name) => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name });
const mark = (page, name) => page.getByRole('button', { name: `Marquer ${name} capturé` });
const unmark = (page, name) => page.getByRole('button', { name: `Retirer ${name}` });

test('App ouverte à deux endroits : chacun voit les captures de l\'autre, aucune ne se perd', async ({ page, context }) => {
  await page.goto('/');
  const other = await context.newPage();
  await other.goto('/');
  await mark(page, 'Bulbizarre').click();
  await expect(unmark(other, 'Bulbizarre')).toBeVisible();
  await mark(other, 'Herbizarre').click();
  await expect(unmark(page, 'Herbizarre')).toBeVisible();
  await page.waitForTimeout(400); // écritures regroupées
  await page.reload();
  await expect(unmark(page, 'Bulbizarre')).toBeVisible();
  await expect(unmark(page, 'Herbizarre')).toBeVisible();
  await other.close();
});

test('Données illisibles : l\'app le dit partout, et un point de restauration les rend', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }]) });
  await page.goto('/?tab=dex');
  await mark(page, 'Bulbizarre').click(); // premier changement du jour : l'état d'avant est gardé
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches')).length)).toBe(2);
  const cut = await page.evaluate(() => localStorage.getItem('shp:catches').slice(0, 80));
  await page.evaluate(text => localStorage.setItem('shp:catches', text), cut);
  await page.goto('/?tab=tools');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('tes shiny n\'étaient plus lisibles');
  // Un nouveau shiny n'efface pas le texte abîmé.
  await tab(page, 'Pokédex').click();
  await mark(page, 'Herbizarre').click();
  await page.waitForTimeout(400);
  expect(await page.evaluate(() => localStorage.getItem('ill:catches'))).toBe(cut);
  await tab(page, 'Outils').click();
  const download = page.waitForEvent('download');
  await alert.getByRole('button', { name: 'Enregistrer le texte abîmé' }).click();
  expect((await download).suggestedFilename()).toBe('shiny-hunter-texte-abime.txt');
  await alert.getByRole('button', { name: 'Retrouver mes données' }).click();
  await page.getByRole('button', { name: 'Revenir en arrière' }).click();
  await page.getByRole('dialog', { name: 'Points de restauration' }).getByRole('button', { name: /1 shiny et 0 chasse/ }).click();
  await page.getByRole('dialog', { name: 'Revenir en arrière ?' }).getByRole('button', { name: 'Revenir en arrière' }).click();
  await alert.getByRole('button', { name: 'C\'est réglé' }).click();
  await page.getByRole('dialog', { name: 'Données retrouvées ?' }).getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(alert).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ill:catches'))).toBe(null);
  await tab(page, 'Pokédex').click();
  await expect(unmark(page, 'Pikachu')).toBeVisible();
});

test('Réglages illisibles : l\'app le dit, et mène à « Mes jeux »', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }]), settings: { myGames: ['sv'], charmGames: { sv: true } } });
  await page.goto('/?tab=dex');
  await page.evaluate(() => localStorage.setItem('shp:settings', localStorage.getItem('shp:settings').slice(0, 30)));
  await page.goto('/?tab=dex');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('tes réglages n\'étaient plus lisibles');
  await expect(unmark(page, 'Pikachu')).toBeVisible(); // la collection, elle, est intacte
  await alert.getByRole('button', { name: 'Ouvrir les réglages' }).click();
  await expect(page.getByRole('button', { name: /^Mes jeux et Charmes Chroma/ })).toBeVisible();
  await alert.getByRole('button', { name: 'C\'est réglé' }).click();
  await page.getByRole('dialog', { name: 'Réglages refaits ?' }).getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(alert).toHaveCount(0);
  expect(await page.evaluate(() => localStorage.getItem('ill:settings'))).toBe(null);
});
test('Données illisibles, puis appareil effacé : l\'alerte s\'en va avec le texte abîmé', async ({ page }) => {
  await page.goto('/');
  await page.evaluate(() => localStorage.setItem('shp:lists', '[{"id":'));
  await page.goto('/?tab=tools');
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('tes listes n\'étaient plus lisibles');
  await alert.getByRole('button', { name: 'Retrouver mes données' }).click();
  await page.getByRole('button', { name: 'Effacer mes données' }).click();
  await page.getByRole('button', { name: 'Effacer cet appareil' }).click();
  await expect(alert).toHaveCount(0);
});

test('Stockage plein : l\'app le dit et propose une sauvegarde', async ({ page }) => {
  await page.addInitScript(() => {
    Storage.prototype.setItem = () => { throw new DOMException('plein', 'QuotaExceededError'); };
  });
  await page.goto('/');
  await mark(page, 'Bulbizarre').click();
  const alert = page.getByRole('alert');
  await expect(alert).toContainText('ne s\'enregistrent plus');
  const download = page.waitForEvent('download');
  await alert.getByRole('button', { name: 'Enregistrer une sauvegarde' }).click();
  expect((await download).suggestedFilename()).toMatch(/^shiny-hunter-.*\.json$/);
  await tab(page, 'Stats').click();
  await expect(alert).toBeVisible();
});
