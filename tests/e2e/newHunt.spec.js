import { test, expect, TODAY } from './fixtures.js';
import { cutTexts } from './measure.js';

// « Nouvelle chasse » : meilleures options d'un appui, méthode toujours possible, retour au Pokémon précédent.

const sheet = page => page.getByRole('dialog', { name: 'Nouvelle chasse' });
const game = page => sheet(page).locator('select').first();
const method = page => sheet(page).getByLabel('Méthode');
const options = page => sheet(page).getByRole('region', { name: 'Meilleures options' }).getByRole('button');

async function pick(page, name) {
  await sheet(page).getByPlaceholder('Rechercher le Pokémon ciblé…').fill(name);
  await sheet(page).getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
}

test('Meilleures options : un appui remplit le jeu, la méthode et les réglages', async ({ page, seed }) => {
  await seed({ settings: { defaultGame: 'xy', charmGames: { pla: true } } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Lancer une chasse' }).click();
  await pick(page, 'Tarsal');
  // Tarsal ne se pêche pas : le jeu principal propose une méthode qui marche.
  await expect(game(page)).toHaveValue('xy');
  await expect(method(page)).toHaveValue('radar');
  await expect(options(page)).toHaveCount(3);

  const arceus = options(page).filter({ hasText: 'Légendes Pokémon : Arceus' });
  await expect(arceus).toContainText('Charme Chroma');
  await expect(arceus).toHaveAttribute('aria-pressed', 'false');
  await arceus.click();
  await expect(arceus).toHaveAttribute('aria-pressed', 'true');
  await expect(game(page)).toHaveValue('pla');
  await expect(method(page)).toHaveValue('pla_mo');
  await expect(sheet(page).getByRole('switch', { name: /Charme Chroma/ })).toHaveAttribute('aria-checked', 'true');
  await expect(sheet(page).getByText('n\'apparaît pas')).toHaveCount(0);

  await sheet(page).getByRole('button', { name: 'Lancer la chasse' }).click();
  await expect(page.getByRole('heading', { name: 'Tarsal', level: 2 })).toBeVisible();
  await expect(page.locator('main')).toContainText('LPA · ✨ Apparition massive');
});

test('Option d\'une pré-évolution : c\'est elle qu\'on chasse', async ({ page }) => {
  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await pick(page, 'Dracolosse');
  await options(page).filter({ hasText: 'Draco : Pêche à la chaîne (20+), puis évolution' }).click();
  await expect(sheet(page).getByText('Draco', { exact: true })).toBeVisible();
  await expect(game(page)).toHaveValue('xy');
  await expect(method(page)).toHaveValue('chain_fishing');
  await expect(sheet(page).getByText('aucun lieu connu')).toHaveCount(0);
  await sheet(page).getByRole('button', { name: 'Lancer la chasse' }).click();
  await expect(page.getByRole('heading', { name: 'Draco', level: 2, exact: true })).toBeVisible();
});

test('Changer de jeu propose une méthode possible ; une méthode sans lieu connu est signalée', async ({ page }) => {
  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await pick(page, 'Tarsal');
  await game(page).selectOption('xy');
  await expect(method(page)).toHaveValue('radar');
  await method(page).selectOption('chain_fishing');
  await expect(sheet(page).getByText('« Pêche à la chaîne » : aucun lieu connu pour Tarsal dans XY')).toBeVisible();
  await expect(sheet(page).getByLabel('Prises par appui')).toHaveValue('1');
  // Méthode présente et possible dans l'autre jeu : gardée.
  await method(page).selectOption('masuda');
  await expect(sheet(page).getByLabel('Œufs par appui')).toHaveValue('1');
  await expect(sheet(page).getByText('aucun lieu connu')).toHaveCount(0);
  await game(page).selectOption('swsh');
  await expect(method(page)).toHaveValue('masuda');
});

test('Méthode d\'un tuto qui ne convient pas au Pokémon choisi : une autre est proposée, et c\'est dit', async ({ page }) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Tutos' }).click();
  await page.getByRole('button', { name: /Pêche à la chaîne/ }).click();
  await page.getByRole('dialog', { name: /Pêche à la chaîne/ }).getByRole('button', { name: 'Chasser avec cette méthode' }).click();
  await pick(page, 'Tarsal');
  await expect(method(page)).toHaveValue('radar');
  await expect(sheet(page).getByText(/aucun lieu connu pour Tarsal dans XY.*Une autre méthode est proposée/)).toBeVisible();
  await sheet(page).getByRole('button', { name: 'Changer de Pokémon' }).click();
  await pick(page, 'Magicarpe');
  await expect(method(page)).toHaveValue('chain_fishing');
  await expect(sheet(page).getByText('Une autre méthode')).toHaveCount(0);
});

test('Choix du Pokémon : un nom mal écrit trouve quand même, et le lecteur d\'écran continue à partir du nom choisi', async ({ page }) => {
  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await sheet(page).getByRole('searchbox').fill('loklass');
  await expect(sheet(page).getByText('Tu cherchais peut-être')).toBeVisible();
  await sheet(page).getByRole('button', { name: /Lokhlass/ }).click();
  await expect(sheet(page).getByRole('button', { name: 'Lancer la chasse' })).toBeVisible();
  await expect(sheet(page).getByText('Lokhlass', { exact: true })).toBeFocused();
});

test('Un shiny sur 100 seulement est le bon : dit sur la fiche, à la préparation et pendant la chasse', async ({ page, seed }) => {
  await seed({ settings: { defaultGame: 'sv', myGames: ['sv'] } });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Famignol');
  await page.getByRole('button', { name: /^Famignol, / }).first().click();
  await page.getByRole('dialog', { name: 'Famignol', exact: true }).getByRole('button', { name: 'Famignol Famille de Trois' }).click();
  const three = page.getByRole('dialog', { name: 'Famignol Famille de Trois' });
  await three.getByRole('button', { name: /autres? méthodes? dans ce jeu/ }).first().click();
  await three.getByRole('button', { name: /^Méthode Masuda.*un shiny sur 100 convient/ }).click();

  const only = /Un Compagnol sur 100 seulement devient une Famille de Trois/;
  await expect(method(page)).toHaveValue('masuda');
  await expect(sheet(page).getByText(only)).toBeVisible();
  // Le raid, lui, montre déjà la bonne forme.
  await method(page).selectOption('raid');
  await expect(sheet(page).getByText(only)).toHaveCount(0);
  await method(page).selectOption('masuda');
  await sheet(page).getByRole('button', { name: 'Lancer la chasse' }).click();
  await expect(page.locator('main').getByText(only)).toBeVisible();
});

test('Évolution à faire à un endroit précis : dite avant de chasser, même quand c\'est la pré-évolution qu\'on chasse', async ({ page, seed }) => {
  await seed({ settings: { defaultGame: 'usum', myGames: ['usum'] } });
  const where = sheet(page).getByText('Fais évoluer Pikachu dans l\'Ultra-Dimension : ailleurs dans ce jeu, il devient Raichu d\'Alola.');
  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await pick(page, 'Raichu');
  await expect(method(page)).toHaveValue('masuda');
  await expect(where).toBeVisible();
  // Par Pikachu : c'est toujours Raichu qu'on veut.
  await options(page).filter({ hasText: 'Pikachu : Appels à l\'aide (chaîne 31+), puis évolution' }).click();
  await expect(sheet(page).getByText('Pikachu', { exact: true })).toBeVisible();
  await expect(method(page)).toHaveValue('sos');
  await expect(where).toBeVisible();
  // Pikachu choisi pour lui-même : rien à faire évoluer.
  await sheet(page).getByRole('button', { name: 'Changer de Pokémon' }).click();
  await pick(page, 'Pikachu');
  await expect(method(page)).toHaveValue('sos');
  await expect(where).toHaveCount(0);
});

/** Écrans qui font chasser Pikachu pour avoir Raichu. */
const FOR_RAICHU = {
  'sa fiche': async page => {
    await page.goto('/');
    await page.getByLabel('Rechercher un Pokémon').fill('Raichu');
    await page.getByRole('button', { name: /^Raichu, / }).first().click();
    await page.getByRole('dialog', { name: 'Raichu', exact: true }).getByRole('button', { name: 'Chasser Pikachu' }).click();
  },
  '« Que chasser ce soir ? »': async page => {
    await page.goto('/?tab=hunts&ouvrir=ce-soir');
    await page.getByRole('dialog').getByRole('button', { name: 'Chasser Pikachu pour avoir Raichu, objectif', exact: true }).click();
  },
  'l\'assistant': async page => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Assistant de chasse' }).click();
    await page.getByRole('dialog', { name: 'Assistant' }).getByRole('button', { name: 'Chasser', exact: true }).click();
  }
};
for (const [from, open] of Object.entries(FOR_RAICHU)) {
  test(`Pikachu chassé pour avoir Raichu, depuis ${from} : l'endroit où le faire évoluer est dit`, async ({ page, seed }) => {
    const card = { type: 'hunt', key: '25', evolveTo: '26', cfg: { game: 'usum', method: 'sos', opts: {}, charm: false } };
    await seed({
      wishlist: { 26: 1 }, settings: { defaultGame: 'usum', myGames: ['usum'] },
      ai: { provider: 'gemini', keys: { gemini: 'AIza-test' }, models: {}, webSearch: true },
      'ai-chat': { native: [], items: [{ role: 'user', text: 'Raichu ?' }, { role: 'assistant', text: 'Par Pikachu.', actions: [card] }] }
    });
    await page.clock.setFixedTime(TODAY);
    await open(page);
    await expect(sheet(page).getByText('Pikachu', { exact: true })).toBeVisible();
    await expect(sheet(page).getByText('Fais évoluer Pikachu dans l\'Ultra-Dimension')).toBeVisible();
  });
}

test('« Changer de Pokémon » puis Retour : le choix précédent est intact', async ({ page }) => {
  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await pick(page, 'Évoli');
  await game(page).selectOption('swsh');
  await sheet(page).getByLabel('Compteur de départ').fill('12');
  const change = sheet(page).getByRole('button', { name: 'Changer de Pokémon' });
  await change.click();
  await expect(sheet(page).getByPlaceholder('Rechercher le Pokémon ciblé…')).toBeVisible();
  await page.goBack();
  await expect(sheet(page)).toContainText('Évoli');
  await expect(game(page)).toHaveValue('swsh');
  await expect(sheet(page).getByLabel('Compteur de départ')).toHaveValue('12');
  // Même chose avec le bouton « Garder ».
  await change.click();
  await sheet(page).getByRole('button', { name: 'Garder Évoli' }).click();
  await expect(game(page)).toHaveValue('swsh');
  // Un autre Pokémon : le jeu choisi à la main reste s'il lui convient.
  await change.click();
  await pick(page, 'Pikachu');
  await expect(sheet(page)).toContainText('Pikachu');
  await expect(game(page)).toHaveValue('swsh');
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Le nom d\'une forme se lit en entier : « Tauros de Paldea (Aquatique) » ne se confond pas avec « (Flamboyante) »', async ({ page, seed }) => {
  const hunt = (id, targetId) => ({ id, targetId, game: 'sv', method: 'sv_wild', opts: {}, charm: true, count: 12, step: 1, phases: [], elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 1 });
  const card = { type: 'hunt', key: '128-paldea-aqua', cfg: { game: 'sv', method: 'sv_wild', opts: {}, charm: true } };
  await seed({
    hunts: [hunt('h1', '128-paldea-combat'), hunt('h2', '128-paldea-blaze')],
    ai: { provider: 'gemini', keys: { gemini: 'AIza-test' }, models: {}, webSearch: true },
    'ai-chat': { native: [], items: [{ role: 'user', text: 'Une idée ?' }, { role: 'assistant', text: 'Celui-ci.', actions: [card] }] }
  });
  await page.setViewportSize({ width: 360, height: 740 });
  await page.goto('/?tab=hunts');
  const names = page.getByText(/^Tauros de Paldea \(/);
  await expect(names).toHaveCount(3); // deux chasses en cours, et le titre de celle qui est affichée
  expect(await cutTexts(names), 'chasses en cours').toEqual([]);
  await page.getByRole('button', { name: 'Nouvelle', exact: true }).click();
  await pick(page, 'Tauros de Paldea');
  await expect(sheet(page).getByRole('button', { name: 'Lancer la chasse' })).toBeVisible();
  expect(await cutTexts(sheet(page).getByText(/^Tauros de Paldea \(/)), 'Nouvelle chasse').toEqual([]);
  await page.goto('/?tab=dex');
  await page.getByRole('button', { name: 'Assistant de chasse' }).click();
  const proposed = page.getByRole('dialog', { name: 'Assistant' }).getByText('Tauros de Paldea (Aquatique)');
  await expect(proposed).toBeVisible();
  expect(await cutTexts(proposed), 'carte « Chasser » de l\'assistant').toEqual([]);
});

/** Écrans qui préparent une chasse avec les réglages d'une option. */
const READY_MADE = {
  'une fiche': async page => {
    await page.goto('/');
    await page.getByLabel('Rechercher un Pokémon').fill('magicarpe');
    await page.getByRole('button', { name: /^Magicarpe, / }).first().click();
    await page.getByRole('dialog', { name: 'Magicarpe' }).getByRole('button', { name: 'Chasser avec ces réglages' }).first().click();
  },
  '« Que chasser ce soir ? »': async page => {
    await page.goto('/?tab=hunts&ouvrir=ce-soir');
    await page.getByRole('dialog').locator('article').first().getByRole('button', { name: /^Chasser / }).first().click();
  },
  'le plan de la Banque': async page => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Banque : J-/ }).click();
    await page.getByRole('button', { name: /XY · Poké Radar/ }).click();
    await page.getByRole('button', { name: 'Chasser Spinda' }).click();
  }
};
for (const [from, open] of Object.entries(READY_MADE)) {
  test(`Charme jamais déclaré : une chasse préparée depuis ${from} part sans lui`, async ({ page }) => {
    await page.clock.setFixedTime(TODAY);
    await open(page);
    await expect(sheet(page).getByRole('switch', { name: /Charme Chroma/ })).toHaveAttribute('aria-checked', 'false');
    await sheet(page).getByRole('button', { name: 'Lancer la chasse' }).click();
    await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:hunts'))?.[0]?.charm)).toBe(false);
  });
}
