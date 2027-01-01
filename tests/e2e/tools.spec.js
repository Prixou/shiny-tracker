import { test, expect } from './fixtures.js';

const openTool = async (page, name) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name }).click();
};

/** Glisse un doigt (évènements tactiles réels : le navigateur décide de faire défiler la page ou non). */
async function swipe(page, from, to, steps = 12) {
  const cdp = await page.context().newCDPSession(page);
  const point = i => ({ x: from.x + ((to.x - from.x) * i) / steps, y: from.y + ((to.y - from.y) * i) / steps });
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point(0)] });
  for (let i = 1; i <= steps; i++) {
    await cdp.send('Input.dispatchTouchEvent', { type: 'touchMove', touchPoints: [point(i)] });
    await page.waitForTimeout(16);
  }
  await cdp.send('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}

/** Amène un élément au milieu de l'écran et renvoie son centre et son cadre. */
async function centered(locator) {
  await locator.evaluate(el => el.scrollIntoView({ block: 'center' }));
  const box = await locator.boundingBox();
  return { box, x: box.x + box.width / 2, y: box.y + box.height / 2 };
}

const scrollTop = page => page.evaluate(() => Math.round(window.scrollY));

/** Boutons, liens et champs de la page plus petits que 44 px (hors onglets, composant commun). */
const smallTargets = page => page.locator('main').evaluate(main => [...main.querySelectorAll('button, a, select, input, [role=switch]')]
  .filter(el => el.getAttribute('role') !== 'tab' && el.getClientRects().length)
  .map(el => ({ label: (el.getAttribute('aria-label') || el.textContent).trim().slice(0, 40), height: Math.round(el.getBoundingClientRect().height) }))
  .filter(t => t.height < 44));

/** Boutons dont le texte dépasse du cadre. */
const overflowing = page => page.locator('main').evaluate(main => [...main.querySelectorAll('button')]
  .filter(el => el.scrollWidth > el.clientWidth + 1).map(el => el.textContent.trim().slice(0, 40)));

test('Probas : défiler sur la courbe ne change pas la valeur, glisser à l\'horizontale la lit', async ({ page }) => {
  await openTool(page, 'Probas');
  const count = page.getByLabel(/^Nombre de/).first();
  await expect(count).toHaveValue('1000');
  const curve = page.getByRole('img', { name: /Courbe de probabilité/ });
  const from = await centered(curve);
  const before = await scrollTop(page);
  await swipe(page, from, { x: from.x, y: from.y + 180 });
  await expect.poll(() => scrollTop(page)).toBeLessThan(before - 100);
  await expect(count).toHaveValue('1000');

  const { box, y } = await centered(curve);
  await swipe(page, { x: box.x + box.width * 0.3, y }, { x: box.x + box.width * 0.8, y });
  await expect(count).not.toHaveValue('1000');
  expect(Number(await count.inputValue())).toBeGreaterThan(5000);
  // Graduations écrites à la française : « 50 % ».
  await expect(curve.locator('text').filter({ hasText: /^50\s%$/ })).toHaveCount(1);
  await page.getByLabel('Méthode').selectOption('masuda');
  await expect(page.getByLabel('Nombre d\'œufs').first()).toBeVisible();
});

test('Probas : défiler en passant sur le curseur ne change pas la valeur, le glisser la règle', async ({ page }) => {
  await openTool(page, 'Probas');
  const count = page.getByLabel(/^Nombre de/).first();
  const slider = page.getByRole('slider');
  const from = await centered(slider);
  const before = await scrollTop(page);
  await swipe(page, from, { x: from.x, y: from.y - 180 });
  await expect.poll(() => scrollTop(page)).toBeGreaterThan(before + 100);
  await expect(count).toHaveValue('1000');

  const { box, y } = await centered(slider);
  await swipe(page, { x: box.x + box.width * 0.3, y }, { x: box.x + box.width * 0.8, y });
  await expect.poll(async () => Number(await count.inputValue())).toBeGreaterThan(14000);
});

test('Tirage : la chasse s\'ouvre dans le jeu choisi, avec sa meilleure méthode', async ({ page, seed }) => {
  await seed({ wishlist: { 433: true } });
  await openTool(page, 'Tirage');
  await page.getByRole('tab', { name: 'Objectifs' }).click();
  await page.getByLabel('Jeu').selectOption('xy');
  await expect(page.getByText('1 Pokémon possible', { exact: true })).toBeVisible();
  await page.getByRole('button', { name: 'Lancer le tirage' }).click();
  await expect(page.getByRole('heading', { name: 'Korillon' })).toBeVisible();
  // Changer de filtre après coup ne change pas le jeu du Pokémon tiré.
  await page.getByLabel('Jeu').selectOption('sv');
  await page.getByRole('button', { name: 'Chasser' }).click();
  const hunt = page.getByRole('dialog', { name: 'Nouvelle chasse' });
  await expect(hunt.getByLabel('Jeu')).toHaveValue('xy');
  await expect(hunt.getByLabel('Méthode')).toHaveValue('radar');
});

test('Tirage interrompu par un changement d\'onglet : il se relance au retour', async ({ page }) => {
  await openTool(page, 'Tirage');
  await expect(page.getByText(/Pokémon possibles$/)).toBeVisible();
  await page.getByRole('button', { name: 'Lancer le tirage' }).click();
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Journal' }).click();
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Outils' }).click();
  await page.getByRole('button', { name: 'Lancer le tirage' }).click();
  await expect(page.getByRole('button', { name: 'Relancer' })).toBeEnabled();
});

test('Tirage : ni région vide, ni Pokémon impossible à chasser, listes lisibles en entier', async ({ page, seed }) => {
  // Jirachi et Mew : Fabuleux, aucune chasse possible. Un ancien filtre « Génération 10 » ne bloque plus le tirage.
  await seed({ wishlist: { 151: true, 385: true, 433: true }, ui: { randomOpts: { pool: 'wish', region: 'gen10' } } });
  await openTool(page, 'Tirage');
  const region = page.getByLabel('Région');
  const type = page.getByLabel('Type');
  await expect(page.getByText('1 Pokémon possible', { exact: true })).toBeVisible();
  await expect(region.locator('option')).toHaveText(['Toutes les régions', 'Kanto', 'Johto', 'Hoenn', 'Sinnoh', 'Unys', 'Kalos', 'Alola', 'Galar', 'Hisui', 'Paldea']);
  await expect(type.locator('option').first()).toHaveText('Tous les types');
  await expect(page.getByLabel('Jeu').locator('option', { hasText: 'Champions' })).toHaveCount(0);
  const [a, b] = [await region.boundingBox(), await type.boundingBox()];
  expect(b.y).toBeGreaterThanOrEqual(a.y + a.height);
  expect(Math.min(a.width, b.width)).toBeGreaterThan(300);

  // Filtres sans résultat : on le dit, et on ne lance rien.
  await type.selectOption('ground');
  await expect(page.getByText('Aucun Pokémon possible : change les filtres.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Lancer le tirage' })).toBeDisabled();
  await type.selectOption('all');

  // « Exclure les Shiny Lock » : jamais sous le bouton de l'assistant une fois la page descendue.
  const lock = page.getByRole('switch', { name: /Exclure les Shiny Lock/ });
  await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
  const covered = await lock.evaluate(el => {
    const r = el.getBoundingClientRect();
    return [0.05, 0.5, 0.85, 0.95].filter(f => !el.contains(document.elementFromPoint(r.left + r.width * f, r.top + r.height / 2)));
  });
  expect(covered).toEqual([]);
  await lock.click();
  await expect(page.getByText('3 Pokémon possibles', { exact: true })).toBeVisible();
});

test('Recettes : noms français des baies et des lieux', async ({ page }) => {
  await openTool(page, 'Recettes');
  await page.getByRole('tab', { name: '🍩 Z-A' }).click();
  const main = page.locator('main');
  await expect(main).toContainText('Extra Baies Panga');
  await expect(main).toContainText('Extra Baies Fraigo');
  await expect(main).toContainText('Méga-Dimension');
  await expect(main).not.toContainText(/Mega Dimension|Hyper Tanga|Haban|Hyperespace/);
  await page.getByRole('tab', { name: '🥪 Sans Épice secrète' }).click();
  await expect(main).not.toContainText('Casseroya');
  // Recherche : « banane » n'a de recette que dans cet onglet ; l'autre le dit.
  const none = main.getByText('Aucune recette trouvée dans cet onglet.');
  await page.getByLabel('Chercher une recette').fill('banane');
  await expect(main.locator('article')).not.toHaveCount(0);
  await expect(none).toHaveCount(0);
  await page.getByRole('tab', { name: '✨ Brillance' }).click();
  await expect(none).toBeVisible();
  await page.getByLabel('Chercher une recette').fill('');
  await expect(none).toHaveCount(0);
});

test('Outils : chaque bouton, lien ou champ fait au moins 44 px', async ({ page }) => {
  await page.clock.setFixedTime(new Date('2026-12-31T10:00:00Z'));
  await openTool(page, 'Agenda');
  await page.getByRole('button', { name: /Évènements passés/ }).click();
  expect(await smallTargets(page), 'Agenda').toEqual([]);
  await page.getByRole('tab', { name: 'Tirage' }).click();
  await expect(page.getByRole('button', { name: 'Lancer le tirage' })).toBeEnabled();
  expect(await smallTargets(page), 'Tirage').toEqual([]);
  await page.getByRole('tab', { name: 'Probas' }).click();
  await page.getByLabel('Jeu').selectOption('frlg');
  expect(await smallTargets(page), 'Probas').toEqual([]);
  // Seuils à 5 ou 6 chiffres : le nombre tient dans son bouton, même sur un petit téléphone.
  await page.getByLabel('Taux personnalisé (facultatif)').fill('50000');
  await expect(page.getByRole('button', { name: /^99\s%/ })).toContainText('230');
  expect(await overflowing(page), 'Probas').toEqual([]);
  await page.setViewportSize({ width: 360, height: 740 });
  expect(await overflowing(page), 'Probas à 360 px').toEqual([]);
  await page.setViewportSize({ width: 412, height: 915 });
  await page.getByRole('tab', { name: 'Recettes' }).click();
  expect(await smallTargets(page), 'Recettes').toEqual([]);
});
