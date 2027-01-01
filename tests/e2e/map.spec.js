import { goBack } from './back.js';
import { test, expect, sampleCatches } from './fixtures.js';

test('Carte : zones d\'un jeu, shiny manquants et chasse pré-réglée', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '16', game: 'frlg' }]), settings: { defaultGame: 'frlg' } });
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Carte' }).click();
  await expect(page.getByRole('combobox', { name: 'Jeu' })).toHaveValue('frlg');
  // Rouge / Bleu / Jaune (sans shiny) ne sont pas proposés.
  await expect(page.locator('option[value="rbj"]')).toHaveCount(0);

  await page.getByLabel('Rechercher une zone').fill('Route 1');
  await page.getByRole('button', { name: /^Route 1 \d+ ✨/ }).click();
  const zone = page.getByRole('dialog', { name: 'Route 1' });
  await expect(zone).toContainText('Roucool');
  await expect(zone.getByLabel('Déjà shiny')).toHaveCount(1); // Roucool, capturé
  await zone.getByRole('button', { name: 'Chasser Rattata' }).click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt).toContainText('Rattata');
  await expect(hunt.locator('select').first()).toHaveValue('frlg');
});

/** Textes coupés en bout de ligne. */
const cut = lines => lines.evaluateAll(all => all.filter(e => e.scrollWidth > e.clientWidth).map(e => e.textContent));

test('Carte : noms, chance, condition et version entiers, à 360 px', async ({ page, seed }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await seed({ settings: { defaultGame: 'dpp' } });
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Carte' }).click();
  await expect(page.getByText('Tunnel Ruinemaniac')).toBeVisible();
  expect(await cut(page.getByRole('listitem').locator('span'))).toEqual([]);

  // « Tauros de Paldea (Flamboyante) » ; puis un Pokémon dont chaque version a une forme.
  const zones = [
    ['usum', 'Route 1', 20, 'Nv.'], ['sv', 'Désert Rôtissable', 20, 'Flamboyante'],
    ['swsh', 'Forêt de Lumirinth', 10, 'Épée (dans Bouclier\u00a0: Wimessir ♀)']
  ];
  for (const [game, name, many, text] of zones) {
    await page.getByRole('combobox', { name: 'Jeu' }).selectOption(game);
    await page.getByLabel('Rechercher une zone').fill(name);
    await page.getByRole('button', { name: new RegExp(`^${name} \\d+ ✨`) }).click();
    const lines = page.getByRole('dialog', { name }).getByRole('listitem');
    await expect(lines.first()).toBeVisible();
    expect(await lines.count()).toBeGreaterThan(many);
    await expect(lines.filter({ hasText: text })).not.toHaveCount(0);
    expect(await cut(lines.locator('span'))).toEqual([]);
    await page.keyboard.press('Escape');
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('Carte : filtre « Manquants » et retour à la liste', async ({ page }) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Carte' }).click();
  await page.getByRole('combobox', { name: 'Jeu' }).selectOption('xy');
  const rows = page.getByRole('listitem');
  const all = await rows.count();
  expect(all).toBeGreaterThan(30);
  await page.getByRole('button', { name: 'Manquants' }).click();
  await expect(page.getByRole('button', { name: 'Manquants' })).toHaveAttribute('aria-pressed', 'true');
  expect(await rows.count()).toBeLessThanOrEqual(all);
  await page.getByRole('button', { name: /^Route 2 / }).click();
  await expect(page.getByRole('dialog', { name: 'Route 2' })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Carte : « bravo » seulement quand il ne manque rien, pas pour une recherche sans résultat', async ({ page }) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Carte' }).click();
  await page.getByRole('button', { name: 'Manquants' }).click();
  await page.getByLabel('Rechercher une zone').fill('Bourg Palette');
  await expect(page.getByText('Aucune zone de ce nom avec un shiny manquant.')).toBeVisible();
  await expect(page.getByText(/bravo/)).toHaveCount(0);
});

test('Fiche : un lieu de « Où le trouver » ouvre la zone', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Rattata');
  await page.getByRole('button', { name: /^Rattata, / }).first().click();
  const places = page.getByRole('dialog').first().locator('section', { hasText: 'Où le trouver' });
  await places.getByRole('button', { name: /Rouge Feu \/ Vert Feuille/ }).click();
  await places.getByRole('button', { name: /^Route 1 / }).first().click();
  await expect(page.getByRole('dialog', { name: 'Route 1' })).toBeVisible();
  await page.goBack(); // le bouton retour ferme la zone, la fiche reste ouverte
  await expect(page.getByRole('dialog', { name: 'Route 1' })).toHaveCount(0);
  await expect(page.getByRole('dialog')).toHaveCount(1);
});

test('Fiche, lieu, « Chasser » puis Retour : le lieu répond encore, et chaque Retour ferme seulement le panneau du dessus', async ({ page }) => {
  await page.goto('/');
  await page.getByPlaceholder('Nom ou numéro…').fill('Évoli');
  await page.getByRole('button', { name: /^Évoli(?! ♀)/ }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Évoli' });
  await sheet.getByRole('button', { name: /X \/ Y.*lieu/ }).click();
  await sheet.getByRole('button', { name: /^Route 10/ }).first().click();
  const place = page.getByRole('dialog', { name: 'Route 10' });
  // « Nouvelle chasse » s'ouvre ici pour la première fois : son fichier se charge, sans toucher aux panneaux déjà ouverts.
  await place.getByRole('button', { name: 'Chasser Snubbull' }).click();
  const newHunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(newHunt).toBeVisible();
  await goBack(page, 3);
  await expect(newHunt).toBeHidden();
  await expect(place).toBeVisible();
  // Deuxième ouverture, puis la croix du lieu : c'est bien lui qui répond, pas la fiche cachée dessous.
  await place.getByRole('button', { name: 'Chasser Snubbull' }).click({ timeout: 5000 });
  await expect(newHunt).toBeVisible();
  await goBack(page, 3);
  await expect(newHunt).toBeHidden();
  await goBack(page, 2);
  await expect(place).toBeHidden();
  await expect(sheet).toBeVisible();
  await goBack(page, 1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Fiche : noms de jeu et de lieu entiers dans « Où le trouver », à 360 px', async ({ page }) => {
  await page.setViewportSize({ width: 360, height: 780 });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Hippopotas');
  await page.getByRole('button', { name: /^Hippopotas, / }).first().click();
  const places = page.getByRole('dialog').first().locator('section', { hasText: 'Où le trouver' });
  await expect(places.getByText('Méga-Dimension')).toBeVisible();
  expect(await cut(places.locator('button[aria-expanded] > span:first-child'))).toEqual([]);
  await places.getByRole('button', { name: /Diamant \/ Perle/ }).click();
  await expect(places.getByText('Tunnel Ruinemaniac')).toBeVisible();
  expect(await cut(places.locator('li button span'))).toEqual([]);
});

test('Provisoire : rappel quand le Pokémon devient chassable, puis remplacement', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '150', provisional: true, method: 'event', game: 'other' }]) });
  await page.goto('/');
  const banner = page.getByRole('button', { name: /Mewtwo provisoire : chassable/ });
  await expect(banner).toBeVisible();
  await banner.click();
  const sheet = page.getByRole('dialog');
  await expect(sheet).toContainText('Provisoire');
  await expect(sheet).toContainText('Ton exemplaire est provisoire');

  // Son propre exemplaire : le rappel disparaît, l'ancien est signalé comme remplaçable.
  await sheet.getByRole('button', { name: 'Un de plus' }).click();
  await expect(sheet).not.toContainText('Ton exemplaire est provisoire');
  await page.goBack();
  await expect(banner).toHaveCount(0);
});

test('Provisoire : la case du formulaire et le masquage du rappel', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '150', provisional: true, method: 'event', game: 'other' }]) });
  await page.goto('/');
  await expect(page.getByRole('button', { name: /provisoire : chassable/ })).toBeVisible();
  await page.getByRole('button', { name: 'Masquer le rappel des provisoires' }).click();
  await expect(page.getByRole('button', { name: /provisoire : chassable/ })).toHaveCount(0);
  await page.reload();
  await expect(page.getByRole('button', { name: /provisoire : chassable/ })).toHaveCount(0);

  await page.getByLabel('Rechercher un Pokémon').fill('Mewtwo');
  await page.getByRole('button', { name: /^Mewtwo, / }).first().click();
  await expect(page.getByRole('switch', { name: /Provisoire \(distribution\)/ })).toHaveAttribute('aria-checked', 'true');
});
