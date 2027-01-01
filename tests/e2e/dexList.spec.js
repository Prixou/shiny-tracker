import { test, expect, sampleCatches } from './fixtures.js';
import { cutTexts } from './measure.js';

const scrollY = page => page.evaluate(() => window.scrollY);
/** Descend loin dans la grille, chargée au fur et à mesure (en repassant par le haut : le repère de fin est revu à chaque fois). */
const scrollFar = page => expect.poll(async () => {
  await page.evaluate(async () => {
    const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));
    window.scrollTo(0, 0);
    await frame();
    window.scrollTo(0, document.documentElement.scrollHeight);
    await frame();
  });
  return scrollY(page);
}).toBeGreaterThan(4000);
const card = (page, name) => page.getByRole('button', { name: new RegExp(`^${name}, `) });

test('Pokédex : une nouvelle recherche, un onglet, un filtre ou un tri montre le début de la liste', async ({ page }) => {
  await page.goto('/');
  await scrollFar(page);
  await page.getByRole('tab', { name: 'Manquants' }).click();
  await expect(card(page, 'Bulbizarre')).toBeInViewport();

  await scrollFar(page);
  await page.getByLabel('Rechercher un Pokémon').fill('a');
  await expect.poll(() => scrollY(page)).toBe(0);
  await expect(card(page, 'Bulbizarre')).toBeInViewport();
  await scrollFar(page);
  await page.getByRole('button', { name: 'Effacer' }).click();
  await expect(card(page, 'Bulbizarre')).toBeInViewport();

  // Dans un panneau : la fermeture (étape d'historique défaite) ne ramène pas l'ancienne position.
  await scrollFar(page);
  await page.getByLabel('Tri et affichage').click();
  await page.getByRole('button', { name: 'Nom (A → Z)' }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(card(page, 'Abo')).toBeInViewport();
  await scrollFar(page);
  await page.getByLabel('Filtres').click();
  await page.getByRole('dialog').getByRole('button', { name: 'Johto' }).click();
  await page.getByRole('dialog').getByRole('button', { name: /^Voir 100 Pokémon/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await page.waitForTimeout(300);
  expect(await scrollY(page)).toBe(0);
});

test('Pokédex : ouvrir puis fermer une fiche garde la position dans la liste', async ({ page }) => {
  await page.goto('/');
  await scrollFar(page);
  const before = await scrollY(page);
  const steps = () => page.evaluate(() => window.history.length);
  const opened = await steps();
  await page.getByRole('button', { name: /, non capturé$/ }).last().click();
  await expect(page.getByRole('dialog')).toBeVisible();
  // Le panneau pose son étape d'historique juste après s'être affiché : un doigt ne presse pas « retour » aussi vite.
  await expect.poll(steps).toBeGreaterThan(opened);
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  expect(await scrollY(page)).toBeGreaterThan(before - 200);
});

test('Une variante capturée, voulue ou dans une liste se voit même quand les variantes sont masquées', async ({ page, seed }) => {
  const mega = 'v-charizard-mega-x';
  await seed({ catches: sampleCatches([{ key: mega }]), wishlist: { 'v-charizard-mega-y': true }, lists: [{ id: 'l1', name: 'Méga', emoji: '💎', keys: { [mega]: true }, updatedAt: 1 }] });
  await page.goto('/');
  await expect(card(page, 'Dracaufeu')).toBeVisible();
  await expect(card(page, 'Méga-Dracaufeu X')).toHaveCount(0);
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await expect(card(page, 'Méga-Dracaufeu X')).toBeVisible();
  await page.getByRole('tab', { name: 'Objectifs' }).click();
  await expect(card(page, 'Méga-Dracaufeu Y')).toBeVisible();
  await page.getByRole('tab', { name: 'Tous' }).click();
  await page.getByLabel('Filtres').click();
  await page.getByRole('dialog').getByRole('button', { name: /Méga 1$/ }).click();
  await page.getByRole('dialog').getByRole('button', { name: 'Voir 1 Pokémon' }).click();
  await expect(card(page, 'Méga-Dracaufeu X')).toBeVisible();
});

test('Le nom d\'une forme se lit en entier : « Méga-Dracaufeu X » ne se confond pas avec « Méga-Dracaufeu Y »', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: 'v-urshifu-rapid-strike-gmax' }]), settings: { showVariants: true } });
  await page.goto('/');
  const cards = page.getByRole('button', { name: /, (non )?capturé/ });
  // Deux blocs de cartes : le second s'ajoute en défilant.
  await expect(cards.first()).toBeVisible();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect(cards.nth(119)).toBeAttached();
  for (const width of [412, 360]) {
    await page.setViewportSize({ width, height: 915 });
    expect(await cutTexts(cards.locator('span')), `cartes, ${width} px`).toEqual([]);
    // Une rangée garde des cartes de même hauteur, à toucher jusqu'en bas même quand leur nom est court.
    const heights = await cards.evaluateAll(list => Object.values(Object.groupBy(list, el => Math.round(el.getBoundingClientRect().top)))
      .map(row => new Set(row.map(el => Math.round(el.getBoundingClientRect().height))).size));
    expect(Math.max(...heights), `hauteurs par rangée, ${width} px`).toBe(1);
  }
  // Les formes au nom le plus long, et la barre de la fiche défilée.
  await page.getByLabel('Rechercher un Pokémon').fill('charmilly');
  await expect(card(page, 'Charmilly Mélange Caramel Baie en Sucre')).toBeVisible();
  expect(await cutTexts(cards.locator('span')), 'Charmilly').toEqual([]);
  await page.getByLabel('Rechercher un Pokémon').fill('shifours');
  await card(page, 'Shifours Style Mille Poings Gigamax').click();
  const sheet = page.getByRole('dialog');
  expect(await cutTexts(sheet.getByRole('button', { name: /Shifours/ }).locator('span')), 'formes et variantes').toEqual([]);
  await sheet.getByRole('link', { name: 'Voir sur Poképédia' }).scrollIntoViewIfNeeded();
  await expect(sheet.getByText('Shifours Style Mille Poings Gigamax', { exact: true })).toHaveCount(2);
  expect(await cutTexts(sheet.getByText('Shifours Style Mille Poings Gigamax', { exact: true })), 'barre de la fiche').toEqual([]);
  await page.goto('/?tab=journal');
  expect(await cutTexts(page.getByRole('button', { name: /Shifours/ }).getByText('Shifours')), 'Journal').toEqual([]);
});

test('Carte du Pokédex lue à voix haute : son nom contient tout ce qu\'elle affiche, numéro et exemplaires compris', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '3' }, { key: '3' }, { key: 'v-venusaur-mega' }]), settings: { showVariants: true } });
  await page.goto('/');
  for (const name of ['Bulbizarre, 001, non capturé', 'Florizarre, 003, 2 exemplaires, capturé', 'Méga-Florizarre, 003, capturé']) await expect(page.getByRole('button', { name, exact: true })).toBeVisible();
  // « Toucher Florizarre 003 » à la commande vocale : les mots affichés se suivent, dans le même ordre, dans le nom.
  const mismatch = () => page.getByRole('button', { name: /, (non )?capturé$/ }).evaluateAll(cards => {
    const words = text => ` ${text.match(/[\p{L}\p{N}]+/gu).join(' ')} `;
    return cards.filter(el => !words(el.getAttribute('aria-label')).includes(words(el.textContent))).map(el => `${el.getAttribute('aria-label')} ≠ ${el.textContent}`);
  });
  expect(await mismatch()).toEqual([]);
  await page.getByLabel('Tri et affichage').click();
  await page.getByRole('dialog').getByRole('tab', { name: 'Compacte' }).click();
  expect(await mismatch(), 'affichage compact').toEqual([]);
});

test('Décocher demande confirmation dès qu\'un détail serait perdu', async ({ page, seed }) => {
  const quick = key => ({ id: `q${key}`, key, ball: 'pokeball', count: 0, method: 'sv_wild', game: 'sv', date: '', timestamp: 0, odds: 4096 });
  await seed({ catches: [{ ...quick('1'), nature: 'Timide' }, quick('4')] });
  await page.goto('/');
  // Ajout d'un geste, sans rien de plus : retiré tout de suite (annulable).
  await page.getByRole('button', { name: 'Retirer Salamèche' }).click();
  await expect(page.getByRole('button', { name: 'Marquer Salamèche capturé' })).toBeVisible();

  await page.getByRole('button', { name: 'Retirer Bulbizarre' }).click();
  const ask = page.getByRole('dialog', { name: 'Retirer Bulbizarre ?' });
  await expect(ask).toContainText('Ton exemplaire et ses détails seront supprimés');
  await ask.getByRole('button', { name: 'Annuler' }).click();
  await expect(page.getByRole('button', { name: 'Retirer Bulbizarre' })).toBeVisible();
  await page.getByRole('button', { name: 'Retirer Bulbizarre' }).click();
  await ask.getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(page.getByRole('button', { name: 'Marquer Bulbizarre capturé' })).toBeVisible();
});

test('Recherche : mots dans n\'importe quel ordre, une seule croix, Entrée range le clavier', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '26-alola', nickname: 'Surfeur' }, { key: '25' }]) });
  await page.goto('/');
  const field = page.getByLabel('Rechercher un Pokémon');
  await field.fill('goupix alola');
  await expect(card(page, 'Goupix d\'Alola')).toBeVisible();
  await field.fill('mega dracaufeu');
  await expect(card(page, 'Méga-Dracaufeu X')).toBeVisible();
  await field.press('Enter');
  await expect(field).not.toBeFocused();

  // Une seule croix, de 44 px : juste à sa gauche, là où le navigateur dessine la sienne, un appui n'efface rien.
  const cross = page.getByRole('button', { name: 'Effacer' });
  await expect(cross).toHaveCount(1);
  const [box, input] = [await cross.boundingBox(), await field.boundingBox()];
  expect(Math.round(Math.min(box.width, box.height))).toBeGreaterThanOrEqual(44);
  for (const gap of [4, 8, 12, 16]) await field.click({ position: { x: box.x - input.x - gap, y: input.height / 2 } });
  await expect(field).toHaveValue('mega dracaufeu');
  await cross.click();
  await expect(field).toHaveValue('');
  await expect(card(page, 'Bulbizarre')).toBeVisible();

  // Même recherche dans le Journal et dans « Nouvelle chasse ».
  await page.getByRole('button', { name: 'Journal' }).click();
  const journal = page.getByLabel('Rechercher dans le journal');
  await journal.fill('alola raichu');
  await expect(page.getByRole('button', { name: /Surfeur/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Pikachu/ })).toHaveCount(0);
  await journal.fill('#25');
  await expect(page.getByRole('button', { name: /Pikachu/ })).toBeVisible();
  await expect(page.getByRole('button', { name: /Surfeur/ })).toHaveCount(0);
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Lancer une chasse' }).click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await hunt.getByPlaceholder('Rechercher le Pokémon ciblé…').fill('roue fer');
  await expect(hunt.getByRole('button', { name: /Roue-de-Fer/ })).toBeVisible();
});
