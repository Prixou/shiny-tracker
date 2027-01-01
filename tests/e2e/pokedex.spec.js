import { readFileSync } from 'node:fs';
import { test, expect } from './fixtures.js';

test('Pokédex : recherche, capture et annulation', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Pikachu');
  await page.getByRole('button', { name: 'Marquer Pikachu capturé' }).click();
  await expect(page.getByRole('button', { name: 'Retirer Pikachu' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Progression' })).toContainText('1');
  await page.getByRole('button', { name: /^Annuler/ }).first().click();
  await expect(page.getByRole('button', { name: 'Marquer Pikachu capturé' })).toBeVisible();
});

test('Pokédex : filtre par région, fermeture par le bouton retour', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Filtres').click();
  const sheet = page.getByRole('dialog');
  await sheet.getByRole('button', { name: 'Johto' }).click();
  await expect(sheet.getByRole('button', { name: /Voir 100 Pokémon/ })).toBeVisible();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Johto' })).toBeVisible(); // puce du filtre actif
});

test('Fiche Pokémon : meilleures options et chasse pré-réglée', async ({ page }) => {
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Évoli');
  await page.getByRole('button', { name: /^Évoli, / }).first().click();
  const best = page.getByRole('dialog').locator('section', { hasText: 'Meilleures options shiny' });
  await expect(best).toContainText('Poké Radar');
  await best.getByRole('button', { name: 'Chasser avec ces réglages' }).first().click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt).toBeVisible();
  await expect(hunt.locator('select').first()).toHaveValue('xy');
});

test('Recherche sans résultat et sans filtre : on propose de l\'effacer, et l\'ordre choisi reste', async ({ page }) => {
  await page.goto('/');
  await page.getByRole('button', { name: 'Tri et affichage' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Nom \(/ }).click();
  await expect(page.getByRole('button', { name: /^Abo, / })).toBeVisible();
  await page.getByLabel('Rechercher un Pokémon').fill('zzzz');
  await expect(page.getByRole('heading', { name: 'Aucun Pokémon trouvé' })).toBeVisible();
  await expect(page.getByRole('main')).not.toContainText('filtres');
  await page.getByRole('button', { name: 'Effacer la recherche' }).click();
  await expect(page.getByRole('button', { name: /^Abo, / })).toBeVisible();
});

test('Nom mal écrit : le Pokédex propose le bon, parmi les Pokémon que les filtres laissent voir', async ({ page }) => {
  await page.goto('/');
  const search = page.getByLabel('Rechercher un Pokémon');
  await search.fill('dracofeu');
  await expect(page.getByRole('heading', { name: 'Aucun Pokémon trouvé' })).toBeVisible();
  await expect(page.getByText('Tu cherchais peut-être')).toBeVisible();
  await page.getByRole('button', { name: 'Dracaufeu', exact: true }).click();
  await expect(search).toHaveValue('Dracaufeu');
  await expect(page.getByRole('button', { name: /^Dracaufeu, / })).toBeVisible();
  // Rien de capturé : dans « Capturés », rien à proposer.
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await search.fill('dracofeu');
  await expect(page.getByText('Essaie un autre nom ou retire quelques filtres.')).toBeVisible();
  await expect(page.getByText('Tu cherchais peut-être')).toHaveCount(0);
});

test('Onglets « Capturés », « Manquants » et « Objectifs » vides : le message dit quoi faire, sans parler de filtres', async ({ page, seed }) => {
  await page.goto('/');
  const tab = name => page.getByRole('tab', { name }).click();
  const reset = page.getByRole('button', { name: 'Réinitialiser les filtres' });
  await tab('Objectifs');
  await expect(page.getByRole('heading', { name: 'Aucun objectif' })).toBeVisible();
  await expect(page.getByText('Touche l\'étoile sur une fiche pour en ajouter un.')).toBeVisible();
  await expect(reset).toHaveCount(0);
  await tab('Capturés');
  await expect(page.getByRole('heading', { name: 'Aucun shiny pour l\'instant' })).toBeVisible();
  await expect(reset).toHaveCount(0);
  // Une recherche ou un filtre en est la cause : on propose de les retirer.
  await page.getByLabel('Rechercher un Pokémon').fill('pikachu');
  await expect(page.getByRole('heading', { name: 'Aucun Pokémon trouvé' })).toBeVisible();
  await reset.click();
  await expect(page.getByRole('button', { name: /^Bulbizarre, / })).toBeVisible();

  const { species, forms } = JSON.parse(readFileSync(new URL('../../src/data/pokedex.json', import.meta.url), 'utf8'));
  await seed({ catches: [...species, ...forms].map(({ id }) => ({ id: `c${id}`, key: `${id}`, ball: 'pokeball', count: 0, method: 'other', game: 'other', date: '', timestamp: 0, odds: null })) });
  await page.reload();
  await tab('Manquants');
  await expect(page.getByRole('heading', { name: 'Il ne t\'en manque aucun' })).toBeVisible();
  await expect(reset).toHaveCount(0);
});
