import { test, expect, sampleCatches, TODAY } from './fixtures.js';

test('Doublon : « il a évolué » complète la collection, et s\'annule', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '148', nickname: 'Azur' }, { key: '148' }]) });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Dracolosse');
  await page.getByRole('button', { name: /^Dracolosse, / }).first().click();
  // Dracolosse manque, mais Draco est en double : pas besoin de chasser.
  await page.getByRole('dialog', { name: 'Dracolosse' }).getByRole('button', { name: /Tu as 2 Draco shiny : fais-en évoluer un/ }).click();
  const draco = page.getByRole('dialog', { name: 'Draco', exact: true });
  await draco.getByRole('button', { name: /Azur/ }).click();
  await draco.getByRole('button', { name: 'Il a évolué en Dracolosse' }).click();

  const dracolosse = page.getByRole('dialog', { name: 'Dracolosse' });
  await expect(dracolosse).toContainText('Mes exemplaires (1)');
  await expect(dracolosse).toContainText('Azur');
  await page.getByRole('button', { name: 'Annuler', exact: true }).click();
  await expect(dracolosse).not.toContainText('Mes exemplaires');
});

test('Évolutions multiples : on choisit, jamais sans une action de plus', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '133' }]) });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Évoli');
  await page.getByRole('button', { name: /^Évoli, / }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Évoli', exact: true });
  await sheet.getByRole('button', { name: 'Il a évolué…' }).click();
  await expect(sheet.getByRole('button', { name: /^Il a évolué en / })).toHaveCount(8);
  await sheet.getByRole('button', { name: 'Il a évolué en Nymphali' }).click();
  await expect(page.getByRole('dialog', { name: 'Nymphali' })).toContainText('Mes exemplaires (1)');
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches')).map(c => c.key))).toEqual(['700']);
});

test('Ce soir : les shiny à obtenir sans chasser', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '148' }, { key: '148' }, { key: '1' }]), settings: { myGames: ['sv'] } });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Que chasser ce soir ?' }).click();
  const free = page.getByRole('region', { name: 'Sans chasser' });
  await expect(free).toContainText('1 shiny');
  await free.getByRole('button', { name: 'Faire évoluer Draco en Dracolosse' }).click();
  await expect(page.getByRole('dialog', { name: 'Draco', exact: true })).toBeVisible();
});
