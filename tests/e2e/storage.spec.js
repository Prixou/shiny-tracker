import { test, expect } from './fixtures.js';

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
