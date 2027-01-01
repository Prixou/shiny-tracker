import { test, expect } from './fixtures.js';

const NEW_YEAR_EVE = new Date('2026-12-31T10:00:00Z');

const openAgenda = async (page, now = NEW_YEAR_EVE) => {
  await page.clock.setFixedTime(now);
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Agenda' }).click();
};
const card = (page, title) => page.locator('article').filter({ has: page.getByRole('heading', { name: title }) });

test('Agenda : shiny offerts en premier, badges justes, évènements passés repliés', async ({ page }) => {
  await openAgenda(page);
  const xerneas = card(page, /Xerneas/);
  await expect(page.locator('article').first()).toContainText('Xerneas');
  await expect(xerneas).toContainText('Shiny offert');
  await expect(xerneas).toContainText('Jusqu\'au 7 janv. 2027');
  await expect(xerneas).toContainText('Se termine dans 7 j');
  await expect(xerneas.getByRole('button', { name: /CELEBRATE30TH/ })).toBeVisible();
  await expect(card(page, /Yveltal/)).toContainText('ENJ0YH0L1DAYS');
  const home = card(page, /Six Pokémon chromatiques/);
  for (const name of ['Volcanion', 'Amovénus', 'Manaphy', 'Keldeo', 'Meltan', 'Meloetta']) await expect(home).toContainText(name);
  await expect(card(page, /Serpente-Eau/)).toContainText('Raid 5★');
  await expect(card(page, /Celebi/)).toContainText('Cadeau HOME');
  await expect(card(page, /Prismillon/)).toBeVisible();
  await expect(card(page, /règlement M-D/)).toBeVisible();

  await expect(card(page, /Germéclat/)).toHaveCount(0);
  await page.getByRole('button', { name: /Évènements passés \(\d+\)/ }).click();
  await expect(card(page, /Germéclat/)).toContainText('Shiny boosté');
  await expect(card(page, /Glaivodo/)).toContainText('Du 23 oct. au 3 déc. 2026');
  // Un évènement fini ne propose plus de chasse, mais ouvre toujours la fiche.
  await expect(page.getByRole('button', { name: /^Chasser/ })).toHaveCount(0);
  await card(page, /Germéclat/).getByRole('button', { name: /^Germéclat/ }).click();
  await expect(page.getByRole('dialog', { name: 'Germéclat' })).toBeVisible();
});

test('Agenda : code copié d\'un toucher, fiche de chaque Pokémon, agenda trop vieux signalé', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  await openAgenda(page);
  await page.getByRole('button', { name: 'Copier le code ENJ0YH0L1DAYS' }).click();
  await expect(page.getByRole('status').filter({ hasText: 'Code ENJ0YH0L1DAYS copié' })).toBeVisible();
  expect(await page.evaluate(() => navigator.clipboard.readText())).toBe('ENJ0YH0L1DAYS');

  // Fiches ouvertes puis refermées par Retour, variantes comprises.
  for (const name of ['Volcanion', 'Serpente-Eau', 'Prismillon Poké Ball', 'Celebi', 'Méga-Carchacrok Z']) {
    await page.getByRole('listitem').getByRole('button', { name: new RegExp(`^${name}`) }).click();
    await expect(page.getByRole('dialog', { name })).toBeVisible();
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }

  await expect(page.getByText(/date de plus d'un mois/)).toHaveCount(0);
  await openAgenda(page, new Date('2027-03-15T10:00:00Z'));
  await expect(page.getByText(/date de plus d'un mois/)).toBeVisible();
  await expect(card(page, /Xerneas/)).toHaveCount(0);
});

test('Agenda : « Je l\'ai reçu » pré-remplit la capture, puis « Reçu »', async ({ page }) => {
  await openAgenda(page);
  const xerneas = card(page, /Xerneas/);
  await xerneas.getByRole('button', { name: 'Je l\'ai reçu' }).click();
  const sheet = page.getByRole('dialog', { name: /Xerneas/ });
  await expect(sheet.getByLabel('Jeu')).toHaveValue('za');
  await expect(sheet.getByLabel('Méthode')).toHaveValue('event');
  await expect(sheet.getByLabel('Date de capture')).toHaveValue('2026-12-31');
  await expect(sheet.getByRole('switch', { name: /Provisoire/ })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'Enregistrer la capture' }).click();
  await expect(sheet).toHaveCount(0);
  await expect(xerneas).toContainText('Reçu ✓');
  await expect(xerneas.getByRole('button', { name: 'Je l\'ai reçu' })).toHaveCount(0);

  // Retrouvée après un rechargement, avec les bonnes valeurs.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches') || '[]').length)).toBe(1);
  await page.reload();
  await page.getByRole('tab', { name: 'Agenda' }).click();
  await expect(xerneas).toContainText('Reçu ✓');
  const saved = await page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches'))[0]);
  expect(saved).toMatchObject({ key: '716', game: 'za', method: 'event', date: '2026-12-31', provisional: true, ball: 'memoireball', level: 100 });

  // Toucher le Pokémon ouvre sa fiche ; Retour ramène à l'Agenda.
  await xerneas.getByRole('button', { name: /^Xerneas/ }).click();
  await expect(page.getByRole('dialog', { name: 'Xerneas' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Agenda : cadeau reçu puis annulé, Retour ferme le panneau sans rien enregistrer', async ({ page }) => {
  await openAgenda(page);
  const keldeo = page.getByRole('listitem').filter({ hasText: 'Keldeo' });
  await keldeo.getByRole('button', { name: 'Je l\'ai reçu' }).click();
  await expect(page.getByRole('dialog', { name: /Keldeo/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(keldeo.getByRole('button', { name: 'Je l\'ai reçu' })).toBeVisible();

  // Cadeau de l'app mobile Pokémon HOME : aucun jeu en particulier.
  await keldeo.getByRole('button', { name: 'Je l\'ai reçu' }).click();
  const sheet = page.getByRole('dialog', { name: /Keldeo/ });
  await expect(sheet.getByLabel('Jeu')).toHaveValue('other');
  await expect(sheet.getByLabel('Méthode')).toHaveValue('event');
  await expect(sheet.getByRole('switch', { name: /Provisoire/ })).toHaveAttribute('aria-checked', 'true');
  await sheet.getByRole('button', { name: 'Enregistrer la capture' }).click();
  await expect(keldeo).toContainText('Reçu ✓');
  await page.getByRole('button', { name: /^Annuler/ }).first().click();
  await expect(keldeo.getByRole('button', { name: 'Je l\'ai reçu' })).toBeVisible();
});

test('Agenda : « Chasser » pendant un évènement boosté, au taux du Charme de l\'utilisateur', async ({ page, seed }) => {
  const august = new Date('2026-08-10T10:00:00Z');
  await openAgenda(page, august);
  const outbreak = card(page, /Germéclat/);
  await expect(outbreak.getByRole('button', { name: /Chasser Germéclat/ })).toContainText('1/155');

  await seed({ settings: { charmGames: { sv: true }, defaultGame: 'xy' } });
  await openAgenda(page, august);
  const hunt = outbreak.getByRole('button', { name: /Chasser Germéclat/ });
  await expect(hunt).toContainText('1/144');
  await hunt.click();
  const sheet = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(sheet.getByLabel('Jeu')).toHaveValue('sv');
  await expect(sheet.getByRole('switch', { name: /Charme Chroma/ })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet.getByRole('switch', { name: /Évènement shiny boosté/ })).toHaveAttribute('aria-checked', 'true');
});

test('Fermeture de la Banque : la même heure, écrite pareil dans l\'Agenda et dans le plan', async ({ page }) => {
  await openAgenda(page);
  await expect(card(page, /Banque Pokémon/)).toContainText('Jusqu\'au 26 févr. 2027 à 4 h');
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Pokédex' }).click();
  await page.getByRole('button', { name: /^Banque : J-/ }).click();
  await expect(page.getByRole('dialog')).toContainText('vendredi 26 février 2027 à 4 h (25 février, 19 h heure du Pacifique)');
});
