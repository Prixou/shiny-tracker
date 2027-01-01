import { test, expect, sampleCatches, TODAY } from './fixtures.js';
import { cutTexts, smallTargets } from './measure.js';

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

test('63 formes au choix : l\'objectif d\'abord, chaque nom en entier ; le sexe noté choisit pour Cheniti', async ({ page, seed }) => {
  const wanted = 'v-alcremie-ruby-cream-love-sweet';
  await seed({ catches: sampleCatches([{ key: '868' }, { key: 'v-burmy-sandy', gender: 'm' }]), wishlist: { [wanted]: true } });
  await page.goto('/');
  const open = async (species, name = species) => {
    await page.getByLabel('Rechercher un Pokémon').fill(species);
    await page.getByRole('button', { name: new RegExp(`^${species}, `) }).first().click();
    if (name !== species) await page.getByRole('dialog', { name: species, exact: true }).getByRole('button', { name }).click();
    return page.getByRole('dialog', { name, exact: true });
  };
  const milcery = await open('Crèmy');
  await milcery.getByRole('button', { name: 'Il a évolué…' }).click();
  const choices = milcery.getByRole('button', { name: /^Il a évolué en / });
  await expect(choices).toHaveCount(63);
  await expect(choices.first()).toHaveAccessibleName('Il a évolué en Charmilly Lait Ruby Cœur en Sucre (objectif)');
  await expect(milcery.getByRole('button', { name: 'Il a évolué en Charmilly Lait Vanille Fraise en Sucre', exact: true })).toBeVisible(); // la fiche « Charmilly »
  for (const width of [412, 360]) {
    await page.setViewportSize({ width, height: 780 });
    expect(await cutTexts(choices.locator('span')), `${width} px`).toEqual([]);
    expect(await smallTargets(page), `${width} px`).toEqual([]);
  }
  await page.setViewportSize({ width: 412, height: 915 });
  await choices.first().click();
  await expect(page.getByRole('dialog', { name: 'Charmilly Lait Ruby Cœur en Sucre' })).toContainText('Mes exemplaires (1)');
  await expect.poll(() => page.evaluate(() => [JSON.parse(localStorage.getItem('shp:wishlist')), JSON.parse(localStorage.getItem('shp:catches'))[0].key])).toEqual([{}, wanted]);

  await page.goto('/');
  const burmy = await open('Cheniti', 'Cheniti Sable');
  await expect(burmy.getByRole('button', { name: /^Il a évolué/ })).toHaveText(['Il a évolué en Papilord']);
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
