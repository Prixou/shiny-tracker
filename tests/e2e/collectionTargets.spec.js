import { test, expect, sampleCatches } from './fixtures.js';

/**
 * Boutons et champs de moins de 44 px. Ne sont pas mesurés ici : les composants communs (onglets, interrupteurs), les
 * sections « Meilleures options » et « Où le trouver » de la fiche, et les 12 barres du graphique des mois (44 px de
 * large chacune ne tiendraient pas à l'écran ; elles se touchent sur toute la hauteur du graphique).
 */
const tooSmall = root => root.evaluate(el => [...el.querySelectorAll('button, a[href], input, select, textarea')]
  .filter(x => x.checkVisibility() && !x.closest('[role="tablist"], [role="switch"], [aria-label^="Captures par mois"]')
    && !/^(Meilleures options|Où le trouver)/.test(x.closest('section')?.textContent.trim() || ''))
  .map(x => ({ name: x.getAttribute('aria-label') || x.textContent.trim().slice(0, 40) || x.tagName, box: x.getBoundingClientRect() }))
  .filter(({ box }) => box.width < 43.5 || box.height < 43.5)
  .map(({ name, box }) => `${name} : ${Math.round(box.width)} × ${Math.round(box.height)}`));

const screen = page => page.locator('main');
const lists = [{ id: 'l1', name: 'À faire en Z-A avant la fin de l\'été', emoji: '📌', keys: { 25: true }, updatedAt: 1 }, { id: 'l2', name: 'Préférés', emoji: '❤️', keys: {}, updatedAt: 1 }];

test('Pokédex, filtres et listes : tout se touche au pouce (44 px)', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }]), lists, ui: { dexFilters: { regions: ['kanto'], types: ['electric'], lists: ['l1'], game: 'mine' } }, settings: { myGames: ['sv', 'za'] } });
  await page.goto('/');
  await expect(page.getByRole('button', { name: 'Pikachu, capturé' })).toBeVisible();
  expect(await tooSmall(screen(page))).toEqual([]);
  for (const density of ['Compacte', 'Grande']) {
    await page.getByLabel('Tri et affichage').click();
    await page.getByRole('tab', { name: density }).click();
    expect(await tooSmall(page.getByRole('dialog', { name: 'Tri et affichage' }))).toEqual([]);
    await page.goBack();
    expect(await tooSmall(screen(page))).toEqual([]);
  }
  await page.getByLabel('Filtres').click();
  const filters = page.getByRole('dialog', { name: 'Filtres' });
  expect(await tooSmall(filters)).toEqual([]);
  await filters.getByRole('button', { name: 'Gérer' }).click();
  const sheet = page.getByRole('dialog', { name: 'Mes listes' });
  await sheet.getByRole('button', { name: 'Renommer Préférés' }).click();
  expect(await tooSmall(sheet)).toEqual([]);
});

test('Fiche : tout se touche au pouce (44 px)', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '26', nature: 'Timide' }, { key: '26' }]), lists });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Raichu');
  await page.getByRole('button', { name: 'Raichu, capturé' }).click();
  const sheet = page.getByRole('dialog', { name: 'Raichu' });
  // Les deux exemplaires et tous leurs détails.
  await expect(sheet.getByText('Mes exemplaires (2)')).toBeVisible();
  const closed = sheet.locator('section', { hasText: /^Mes exemplaires/ }).locator('button[aria-expanded="false"]');
  while (await closed.count()) await closed.first().click();
  await expect(sheet.getByLabel('Marque / ruban')).toHaveCount(2);
  expect(await tooSmall(sheet)).toEqual([]);
});

test('Journal, Stats et boîtes : tout se touche au pouce (44 px)', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }, { key: '1', date: '', timestamp: 0 }, { key: '152' }]) });
  await page.goto('/?tab=journal');
  await expect(page.getByLabel('Rechercher dans le journal')).toBeVisible();
  await page.getByLabel('Rechercher dans le journal').fill('a');
  await page.getByRole('button', { name: 'Sélectionner plusieurs shiny' }).click();
  await page.getByRole('button', { name: /^Sélectionner :/ }).first().click();
  expect(await tooSmall(screen(page))).toEqual([]);
  await page.getByRole('button', { name: 'Modifier', exact: true }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Choisir' }).click();
  expect(await tooSmall(page.getByRole('dialog'))).toEqual([]);

  await page.goto('/?tab=stats');
  await expect(page.getByText('Date de fin estimée')).toBeVisible();
  expect(await tooSmall(screen(page))).toEqual([]);

  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Boîtes' }).click();
  await expect(page.getByRole('heading', { name: 'Boîte 1' })).toBeVisible();
  expect(await tooSmall(screen(page))).toEqual([]);
});
