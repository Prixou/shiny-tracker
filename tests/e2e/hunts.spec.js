import { test, expect } from './fixtures.js';

test('Chasse : création, compteur et taux', async ({ page }) => {
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Lancer une chasse' }).click();
  const sheet = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await sheet.getByPlaceholder('Rechercher le Pokémon ciblé…').fill('Évoli');
  await sheet.getByRole('button', { name: /Évoli/ }).first().click();
  await sheet.locator('select').first().selectOption('sv');
  await sheet.getByRole('button', { name: 'Lancer la chasse' }).click();
  const plus = page.getByRole('button', { name: /^Ajouter 1 / });
  for (let i = 0; i < 3; i++) await plus.click();
  await expect(plus).toContainText('3');
  await page.getByRole('button', { name: /^Retirer 1/ }).click();
  await expect(plus).toContainText('2');
  // Le compteur survit à un rechargement.
  await page.reload();
  await expect(page.getByRole('button', { name: /^Ajouter 1 / })).toContainText('2');
});

test('Probas : évènement shiny boosté d\'Écarlate / Violet', async ({ page }) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Probas' }).click();
  await page.locator('select').first().selectOption('sv');
  const rate = page.locator('text=/^1\\/\\d+$/').first();
  await expect(rate).toHaveText('1/4096');
  await page.getByRole('switch', { name: /Évènement shiny boosté/ }).click();
  await expect(rate).toHaveText('1/191');
});

test('Chasse : shiny trouvé, journal sans débordement et annulation', async ({ page, seed }) => {
  const now = Date.now();
  await seed({
    hunts: [{ id: 'h1', targetId: '133', game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling: 3 }, charm: true, count: 250, step: 1, phases: [], elapsedMs: 600000, startedAt: null, status: 'active', createdAt: now, updatedAt: now }],
    ui: { activeHuntId: 'h1' }
  });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /Shiny trouvé/ }).click();
  await page.getByRole('button', { name: 'Enregistrer la capture' }).click();
  await expect(page.getByText('Félicitations !')).toBeVisible();
  await page.getByRole('button', { name: 'Fermer' }).last().click();
  await expect(page.getByRole('button', { name: /Chasses terminées/ })).toBeVisible();

  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Journal' }).click();
  // Libellé de méthode long : la carte doit rester dans l'écran (le test vérifie aussi l'absence de défilement horizontal).
  const entry = page.getByRole('button', { name: /Évoli/ });
  await expect(entry).toContainText('Sauvage / Apparition massive');
  const today = new Date().toLocaleDateString('fr-FR', { day: 'numeric', month: 'short', year: 'numeric' });
  await expect(entry).toContainText(today);
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'défilement horizontal du journal').toBeLessThanOrEqual(412);
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeInViewport();

  await page.getByRole('button', { name: 'Annuler : Capture enregistrée' }).click();
  await expect(page.getByText('Journal vide')).toBeVisible();
});

const running = extra => ({
  targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 40, step: 1, phases: [], elapsedMs: 600000,
  startedAt: null, status: 'active', createdAt: 1, updatedAt: 2, finishedAt: null, notes: '', ...extra
});

test('Paramètres de la chasse : saisie au téléphone, sans écraser ce qui est compté entre-temps', async ({ page, context, seed }) => {
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  const settings = page.getByRole('button', { name: 'Paramètres de la chasse' });
  const sheet = page.getByRole('dialog', { name: 'Paramètres de la chasse' });
  const plus = page.getByRole('button', { name: /^Ajouter \d+ œufs?$/ });

  // Toucher un nombre le sélectionne : on tape directement le nouveau, sans zéro ni un en trop.
  await settings.click();
  await sheet.getByLabel('Compteur').click();
  await page.keyboard.type('250');
  await expect(sheet.getByLabel('Compteur')).toHaveValue('250');
  await sheet.getByLabel('Pas', { exact: true }).click();
  await page.keyboard.press('Backspace');
  await expect(sheet.getByLabel('Pas', { exact: true })).toHaveValue('');
  await page.keyboard.type('5');
  await expect(sheet.getByLabel('Pas', { exact: true })).toHaveValue('5');
  await sheet.getByLabel('Minutes').click();
  await page.keyboard.type('75');
  await expect(sheet.getByLabel('Minutes')).toHaveValue('59');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(plus).toContainText('250');
  await expect(page.getByRole('button', { name: 'Ajouter 5 œufs' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Démarrer le chrono' })).toContainText('59:00');

  // Un +1 arrivé pendant que le panneau est ouvert (écouteurs, autre onglet) n'est pas perdu en enregistrant une note.
  await settings.click();
  const other = await context.newPage();
  await other.goto('/?tab=hunts');
  await other.getByRole('button', { name: 'Ajouter 5 œufs' }).click();
  await expect(plus).toContainText('255');
  await sheet.getByLabel('Notes').fill('Pension de Mesaledo');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(plus).toContainText('255');
  await other.close();
});

test('Félicitations : se ferment seules même si une autre chasse est chronométrée', async ({ page, seed }) => {
  const now = Date.now();
  await seed({ hunts: [running({ id: 'h1' }), running({ id: 'h2', targetId: '25', startedAt: now, updatedAt: now })], settings: { autoPause: false }, ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /Shiny trouvé/ }).click();
  await page.getByRole('button', { name: 'Enregistrer la capture' }).click();
  const party = page.getByText('Félicitations !');
  await expect(party).toBeVisible();
  await expect(party).toBeHidden({ timeout: 7000 });
});

test('Statistiques : les phases comptent dans ce qu\'il reste à faire', async ({ page, seed }) => {
  // Masuda + Charme (8 tirages sur 4096) : 90 % après 1 179 œufs ; 700 en phase précédente et 40 depuis.
  await seed({ hunts: [running({ id: 'h1', phases: [{ count: 700, at: 1, key: '', note: '' }] })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await expect(page.getByText('Pour 90 %').locator('..')).toContainText('439');
});
