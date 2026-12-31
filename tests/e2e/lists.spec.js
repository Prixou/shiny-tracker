import { test, expect } from './fixtures.js';

const names = page => page.evaluate(() => JSON.parse(localStorage.getItem('shp:lists')).map(l => l.name));
const openLists = async page => {
  await page.getByLabel('Filtres').click();
  await page.getByRole('dialog', { name: 'Filtres' }).getByRole('button', { name: 'Gérer' }).click();
  return page.getByRole('dialog', { name: 'Mes listes' });
};

test('Listes : le nouveau nom est gardé, même fermées par le bouton retour', async ({ page, seed }) => {
  await seed({ lists: [{ id: 'l1', name: 'À faire en Z-A', emoji: '📌', keys: { 1: true }, updatedAt: 1 }] });
  await page.goto('/');
  let sheet = await openLists(page);
  await sheet.getByRole('button', { name: 'Renommer À faire en Z-A' }).click();
  await sheet.getByLabel('Nouveau nom de À faire en Z-A').fill('Z-A avant l\'été');
  await page.goBack(); // sans valider au clavier
  await expect(page.getByRole('dialog', { name: 'Mes listes' })).toHaveCount(0);
  await expect.poll(() => names(page)).toEqual(['Z-A avant l\'été']);
  await page.goBack();

  // À la réouverture, plus aucun champ ouvert ; le bouton vert valide sans rien supprimer.
  sheet = await openLists(page);
  await sheet.getByRole('button', { name: 'Renommer Z-A avant l\'été' }).click();
  await sheet.getByLabel(/^Nouveau nom/).fill('Légendaires');
  await sheet.getByRole('button', { name: 'Valider le nom' }).click();
  await expect(sheet.getByRole('button', { name: 'Renommer Légendaires' })).toBeVisible();

  // Un nom vide est ignoré.
  await sheet.getByRole('button', { name: 'Renommer Légendaires' }).click();
  await sheet.getByLabel(/^Nouveau nom/).fill('');
  await sheet.getByLabel(/^Nouveau nom/).press('Enter');
  await expect(sheet.getByRole('button', { name: 'Renommer Légendaires' })).toBeVisible();
  await expect.poll(() => names(page)).toEqual(['Légendaires']);
});
