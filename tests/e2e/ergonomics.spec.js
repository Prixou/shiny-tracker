import { test, expect, sampleCatches, TODAY } from './fixtures.js';

// Au pouce, au clavier ou avec un lecteur d'écran : composants communs, texte agrandi, focus, mouvement réduit.
// (Zones de 44 px et contraste de chaque écran : screens.spec.js.)

const dialog = page => page.getByRole('dialog');
const button = (page, name) => page.getByRole('button', { name });
const hunt = (id, targetId, extra) => ({
  id, targetId, game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 1700, step: 1, elapsedMs: 5_400_000,
  phases: [{ key: '25', count: 41, at: TODAY.getTime() - 86_400_000, note: 'mauvais sexe' }], startedAt: null, status: 'active',
  createdAt: 1, updatedAt: 1, finishedAt: null, notes: '', ...extra
});
const collection = {
  // Fantominus : des types dont l'étiquette est déjà lisible.
  hunts: [hunt('h1', '92'), hunt('h2', '94', { game: 'xy', method: 'radar', createdAt: 2 }), hunt('h3', '1', { status: 'done', finishedAt: TODAY.getTime() })],
  catches: sampleCatches([{ key: '92' }, { key: '1' }]),
  settings: { myGames: ['sv', 'xy', 'usum'], defaultGame: 'sv' },
  ui: { activeHuntId: 'h1' }
};

test('Composants communs : onglets, puces, en-tête et « Annuler » du message font 44 px', async ({ page }) => {
  await page.goto('/');
  await button(page, 'Marquer Bulbizarre capturé').click();
  const parts = [
    page.getByRole('status').getByRole('button', { name: 'Annuler' }),
    page.getByRole('tab', { name: 'Manquants' }),
    page.getByRole('banner').getByRole('button', { name: /^Annuler : / }),
    page.getByRole('banner').getByRole('button', { name: /^Progression/ }),
    page.getByRole('banner').getByRole('button', { name: 'Shiny Hunter, accueil' }),
    page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Journal' })
  ];
  for (const part of parts) {
    const { width, height } = await part.boundingBox();
    expect(Math.min(width, height), await part.evaluate(el => el.getAttribute('aria-label') || el.textContent)).toBeGreaterThanOrEqual(43.9);
  }
  // Toute la hauteur de la zone réagit : on touche tout en bas du segment.
  const missing = page.getByRole('tab', { name: 'Manquants' });
  const box = await missing.boundingBox();
  await page.touchscreen.tap(box.x + box.width / 2, box.y + box.height - 1);
  await expect(missing).toHaveAttribute('aria-selected', 'true');
});

test('Texte agrandi à 130 % : onglets lisibles en entier, une liste au nom long reste dans le panneau', async ({ page, seed }) => {
  await seed({ lists: [{ id: 'l1', name: 'Tous les Pokémon que je veux montrer', emoji: '⭐', keys: [] }] });
  await page.goto('/');
  await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
  const cut = page.getByRole('tab').evaluateAll(tabs => tabs.filter(tab => {
    const text = document.createRange();
    text.selectNodeContents(tab);
    const [inside, zone] = [text.getBoundingClientRect(), tab.getBoundingClientRect()];
    return inside.left < zone.left || inside.right > zone.right || [tab, ...tab.children].some(el => el.scrollWidth > el.clientWidth + 1);
  }).map(tab => tab.textContent));
  expect(await cut).toEqual([]);
  await expect(page.getByRole('tab', { name: 'Objectifs' })).toBeInViewport({ ratio: 0.99 });
  await page.getByLabel('Filtres', { exact: true }).click();
  const chip = dialog(page).getByRole('button', { name: /Tous les Pokémon que je veux montrer/ });
  await expect(chip).toBeVisible();
  const { x, width } = await chip.boundingBox();
  expect(x + width).toBeLessThanOrEqual(412 - 26); // marge du panneau
});

test('Recherche, partout la même : texte d\'aide entier sur un petit téléphone, Entrée range le clavier, la croix efface', async ({ page, seed }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed({ catches: sampleCatches([{ key: '92' }]) });
  const room = field => field.evaluate(el => {
    const css = getComputedStyle(el);
    return el.getBoundingClientRect().width - ['paddingLeft', 'paddingRight', 'borderLeftWidth', 'borderRightWidth'].reduce((sum, side) => sum + parseFloat(css[side]), 0);
  });
  // Largeur de chaque texte en Roboto, la police d'Android : celle de l'ordinateur de test n'est pas la même.
  for (const [tab, tool, label, text, width] of [
    ['dex', null, 'Rechercher un Pokémon', 'Nom ou numéro…', 126],
    ['journal', null, 'Rechercher dans le journal', 'Nom, surnom, note…', 146],
    ['tools', 'Carte', 'Rechercher une zone', 'Route, ville, grotte…', 137],
    ['tools', 'Recettes', 'Chercher une recette', 'Type ou ingrédient…', 143]
  ]) {
    await page.goto(`/?tab=${tab}`);
    if (tool) await page.getByRole('tab', { name: tool }).click();
    const field = page.getByLabel(label);
    await expect(field).toHaveAttribute('placeholder', text);
    expect(await room(field), label).toBeGreaterThanOrEqual(width);
    await field.fill('fantominus');
    const [box, cross] = [await field.boundingBox(), await button(page, 'Effacer').boundingBox()];
    expect(await field.evaluate(el => parseFloat(getComputedStyle(el).paddingRight)), label).toBeGreaterThanOrEqual(box.x + box.width - cross.x);
    await field.press('Enter');
    await expect(field, label).not.toBeFocused();
    await button(page, 'Effacer').click();
    await expect(field, label).toHaveValue('');
  }
});

test('Panneaux : le focus y entre, y reste, et revient au bouton d\'origine', async ({ page, seed }) => {
  await seed(collection);
  await page.goto('/?tab=hunts');
  const settings = button(page, 'Paramètres de la chasse');
  const inside = () => page.evaluate(() => [...document.querySelectorAll('[role="dialog"]')].at(-1)?.contains(document.activeElement));
  await settings.click();
  await expect(dialog(page)).toHaveAccessibleName('Paramètres de la chasse');
  expect(await inside()).toBe(true);
  // La page derrière ne répond plus, ni au clavier, ni au lecteur d'écran.
  await expect(page.locator('#root')).toHaveAttribute('inert', '');
  for (let i = 0; i < 25; i++) {
    await page.keyboard.press('Tab');
    expect(await page.evaluate(() => !!document.activeElement.closest('#root')), 'focus parti derrière le panneau').toBe(false);
  }
  // Deux panneaux : seul celui du dessus répond, et Échap ne ferme que lui.
  const remove = dialog(page).getByRole('button', { name: 'Supprimer' });
  await remove.click();
  const confirm = page.getByRole('dialog', { name: 'Supprimer cette chasse ?' });
  await expect(confirm).toBeVisible();
  expect(await inside()).toBe(true);
  await expect(page.locator('[role="dialog"][inert]')).toHaveCount(1);
  await page.keyboard.press('Escape');
  await expect(confirm).toHaveCount(0);
  await expect(remove).toBeFocused();
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await expect(settings).toBeFocused();
  await expect(page.locator('#root')).not.toHaveAttribute('inert');
});

test('Lecteur d\'écran : le chrono et le compteur disent leur valeur', async ({ page, seed }) => {
  await seed({ ...collection, hunts: [hunt('h1', '92', { phases: [] })] });
  await page.goto('/?tab=hunts');
  await expect(page.getByRole('button', { name: 'Démarrer le chrono : 1:30:00' })).toBeVisible();
  const plus = button(page, /^Ajouter 1 œuf/);
  await expect(plus).toHaveAccessibleName(/compteur à 1.700$/);
  await plus.click();
  await expect(plus).toHaveAccessibleName(/compteur à 1.701$/);
});

test('Mouvement réduit : rien ne bouge, l\'illustration ne tremble pas', async ({ page, seed }) => {
  await page.emulateMedia({ reducedMotion: 'reduce' });
  await seed({ ...collection, hunts: [hunt('h1', '92', { startedAt: Date.now(), updatedAt: Date.now() })], settings: { autoPause: false } });
  await page.goto('/?tab=hunts');
  await expect(page.getByRole('button', { name: /^Mettre le chrono en pause/ })).toBeVisible();
  const moving = () => page.evaluate(() => document.getAnimations().map(a => a.animationName || a.transitionProperty));
  await expect.poll(moving).toEqual([]);
  await button(page, 'Fiche de Fantominus').click();
  await expect(dialog(page).getByRole('heading', { name: 'Fantominus' })).toBeVisible();
  await expect.poll(moving).toEqual([]);
});
