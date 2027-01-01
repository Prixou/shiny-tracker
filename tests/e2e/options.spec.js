import { test, expect, sampleCatches, TODAY } from './fixtures.js';

const openSheet = async (page, name) => {
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill(name);
  await page.getByRole('button', { name: new RegExp(`^${name}, `) }).first().click();
  return page.getByRole('dialog').first();
};
const best = sheet => sheet.locator('section', { hasText: 'Meilleures options shiny' });

test('Fiche : une pré-évolution plus simple à chasser lance la chasse sur elle', async ({ page }) => {
  const section = best(await openSheet(page, 'Dracolosse'));
  await expect(section).toContainText(/Draco\s: .*, puis évolution/);
  await section.getByRole('button', { name: 'Chasser Draco' }).first().click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt).toContainText('Draco');
  await expect(hunt).not.toContainText('Dracolosse');
});

test('Femelle : la fiche dit combien de shiny en sont, et la chasse le rappelle sous la chance cumulée', async ({ page }) => {
  // Rafflesia ♀ : c'est Ortide ♀ qu'on chasse, pas un Ortide mâle.
  await best(await openSheet(page, 'Rafflesia ♀')).getByRole('button', { name: 'Chasser Ortide ♀' }).first().click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt).toContainText('Ortide ♀');

  const section = best(await openSheet(page, 'Évoli ♀'));
  await expect(section).toContainText('Il faut aussi que ce soit une femelle (1 sur 8).');
  await section.getByRole('button', { name: 'Chasser avec ces réglages' }).first().click();
  await hunt.getByRole('button', { name: 'Lancer la chasse' }).click();
  await expect(page.getByRole('heading', { name: 'Évoli ♀' })).toBeVisible();
  await expect(page.getByText('Un shiny sur 8 est une femelle.')).toBeVisible();
});

test('Forme tirée au hasard : la fiche, « Nouvelle chasse » et la chasse disent combien de shiny l\'ont', async ({ page }) => {
  const section = best(await openSheet(page, 'Zarbi B'));
  await expect(section).toContainText('La lettre est tirée au hasard parmi les 28.');
  await section.getByRole('button', { name: 'Chasser avec ces réglages' }).first().click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt.getByText('Un shiny sur 28 a cette forme.')).toBeVisible();
  // Autre jeu, autre tirage.
  const brilliant = hunt.getByRole('region', { name: 'Meilleures options' }).getByRole('button', { name: /Diamant Étincelant/ });
  await expect(brilliant).toContainText('un shiny sur 20 convient');
  await brilliant.click();
  await expect(hunt.getByText('Un shiny sur 20 a cette forme.')).toBeVisible();
  await hunt.getByRole('button', { name: 'Lancer la chasse' }).click();
  await expect(page.getByRole('heading', { name: 'Zarbi B' })).toBeVisible();
  await expect(page.locator('main').getByText('Un shiny sur 20 a cette forme.')).toBeVisible();
});

test('Fiche : lieux repliés, autres méthodes du jeu et condition à connaître', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['usum'] } });
  const section = best(await openSheet(page, 'Évoli'));
  await expect(section.getByRole('button', { name: 'Chasser avec ces réglages' })).toHaveCount(1); // un seul jeu coché
  const more = section.getByRole('button', { name: /autres méthodes dans ce jeu/ });
  await more.click();
  await expect(more).toHaveAttribute('aria-expanded', 'true');
  await expect(section.getByRole('button', { name: /Méthode Masuda/ })).toBeVisible();
  await expect(section.getByRole('button', { name: /Cadeau \(Soft Reset\)/ })).toBeVisible();
  // Jeux non possédés : à part, repliés.
  await section.getByRole('button', { name: /options dans des jeux que tu n'as pas/ }).click();
  await expect(section.getByRole('button', { name: /XY · Poké Radar/ })).toBeVisible();
});

test('Fiche : un lieu de la meilleure option dit ce qu\'il faut pour l\'y trouver', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['usum', 'dpp'] } });
  const rattata = best(await openSheet(page, 'Rattata d\'Alola'));
  await expect(rattata).toContainText(/Route 1\s: 35\s% \(la nuit\)/);
  await page.goBack();
  const caterpie = best(await openSheet(page, 'Chenipan'));
  await caterpie.getByRole('button', { name: /lieux?$/ }).first().click(); // tous les lieux
  await expect(caterpie).toContainText(/Forêt Vestigion \(Platine\)\s: 4\s% \(cartouche Rouge Feu\)/);
});

test('Fiche : shiny assuré à part des chasses, et Pokémon qu\'on ne peut pas chasser', async ({ page }) => {
  const gyarados = best(await openSheet(page, 'Léviator'));
  await expect(gyarados).toContainText('Shiny assuré · HeartGold / SoulSilver');
  await expect(gyarados).toContainText('Lac Colère');
  await page.goBack();

  const meltan = best(await openSheet(page, 'Meltan'));
  await expect(meltan).toContainText('Offert shiny par Pokémon HOME');
  await expect(meltan.getByRole('button', { name: /Chasser/ })).toHaveCount(0);
});

test('Lieux qui ne se chargent pas : message et nouvel essai, sans quitter la fiche', async ({ page }) => {
  await page.route(/\/encounters-[^/]*\.js/, route => route.abort());
  const sheet = await openSheet(page, 'Évoli');
  const alert = sheet.getByRole('alert').filter({ hasText: 'Meilleures options indisponibles' });
  await expect(alert).toBeVisible();
  await page.unroute(/\/encounters-[^/]*\.js/);
  await alert.getByRole('button', { name: 'Réessayer' }).click();
  await expect(best(sheet)).toContainText('Poké Radar');
});

test('Plan Banque : exclusivités, méthodes masquées et jeux non possédés', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25' }]), settings: { myGames: ['usum', 'sv'], hiddenMethods: ['reset'] } });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/');
  await page.getByRole('button', { name: /Banque : J-\d+/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan Banque Pokémon' });
  // Masquer le Soft Reset ne cache pas les Pokémon qui n'ont que lui.
  await plan.getByRole('tab', { name: /Seul moyen \(8\)/ }).click();
  await expect(plan.getByRole('button', { name: /^Vémini.*méthode masquée/ })).toBeVisible();
  await plan.getByRole('button', { name: /USUL · Appels à l'aide/ }).click();
  await expect(plan).toContainText('Pokémon HOME refuse le Spinda de Diamant Étincelant');
  await plan.getByRole('button', { name: /OAC · Soft Reset/ }).click();
  await expect(plan.getByRole('button', { name: /Celebi.*pas à toi/ })).toBeVisible();
});

test('Plan Banque : « 1 Pokémon ajouté », au singulier, quand le groupe n\'en a qu\'un', async ({ page, seed }) => {
  await seed({ lists: [{ id: 'l1', name: 'Avant la Banque', emoji: '⏳', keys: {}, createdAt: 1, updatedAt: 1 }], settings: { myGames: ['usum', 'sv'] } });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/');
  await page.getByRole('button', { name: /Banque : J-\d+/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan Banque Pokémon' });
  await plan.getByRole('button', { name: /OAC · Soft Reset/ }).click();
  await plan.getByRole('button', { name: /Ajouter à ma liste/ }).click();
  await expect(page.getByRole('status').filter({ hasText: '1 Pokémon ajouté à « Avant la Banque »' })).toBeVisible();
});

test('Plan Banque : sans jeu DS ou 3DS parmi ses jeux, « Bien plus faciles » est vide mais ne dit pas « bravo »', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['sv'] } });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/');
  await page.getByRole('button', { name: /Banque : J-\d+/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan Banque Pokémon' });
  await plan.getByRole('tab', { name: 'Bien plus faciles (0)' }).click();
  await expect(plan).toContainText('Aucun jeu DS ou 3DS parmi tes jeux');
  await expect(plan).not.toContainText('bravo');
});
