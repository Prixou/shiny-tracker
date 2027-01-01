import { test, expect, sampleCatches, TODAY } from './fixtures.js';
import { cutNumbers, cutTexts } from './measure.js';

test('Mes jeux : réglage, filtre « Dans mes jeux » et meilleures options', async ({ page }) => {
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Réglages' }).click();
  await page.getByRole('button', { name: /Mes jeux et Charmes Chroma/ }).click();
  const sheet = page.getByRole('dialog', { name: 'Mes jeux' });
  await sheet.getByRole('button', { name: /^.{0,3}X \/ Y$/ }).click();
  await expect(sheet).toContainText('1 jeu coché');
  await page.goBack();
  const line = page.getByRole('button', { name: /Mes jeux et Charmes Chroma/ });
  await expect(line).toContainText('1 jeu · aucun Charme');
  // Le Charme par défaut vaut dans les jeux non précisés : il compte aussi.
  await page.getByRole('switch', { name: /Charme Chroma par défaut/ }).click();
  await expect(line).toContainText('1 jeu · Charme dans 1');
  await page.getByRole('button', { name: 'Pokédex' }).click();
  await page.getByLabel('Filtres').click();
  await page.getByRole('dialog').locator('select').first().selectOption('mine');
  await expect(page.getByRole('dialog').getByRole('button', { name: /Voir \d+ Pokémon/ })).toBeVisible();
});

test('Stats : date de fin estimée', async ({ page, seed }) => {
  await seed({ catches: sampleCatches(['1', '4', '7', '25', '133', '152'].map(key => ({ key }))) });
  await page.goto('/?tab=stats');
  const card = page.locator('section', { hasText: 'Date de fin estimée' });
  await expect(card).toContainText('nouvelles espèces par mois');
  await card.getByRole('button', { name: /Par région/ }).click();
  await expect(card.getByRole('listitem').filter({ hasText: 'Kanto' })).toContainText(/ 20\d\d$/);
  // Une seule capture à Johto : aucune date inventée.
  await expect(card.getByRole('listitem').filter({ hasText: 'Johto' })).toContainText('Pas encore assez de captures');
  await expect(card).toContainText('Chaque région avance à son propre rythme');
});

test('Stats : pas de date de fin d\'après des shiny saisis en quelques jours', async ({ page, seed }) => {
  const DAY = 86400000;
  await seed({ catches: ['1', '4', '7', '25'].map((key, i) => ({ id: `c${i}`, key, ball: 'pokeball', count: 0, method: 'sv_wild', game: 'sv', date: new Date(TODAY.getTime() - i * DAY).toISOString().slice(0, 10), timestamp: TODAY.getTime() - i * DAY })) });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/?tab=stats');
  await expect(page.locator('section', { hasText: 'Date de fin estimée' })).toContainText('Pas encore assez de captures. Il faut au moins 3 nouvelles espèces datées, sur 14 jours ou plus');
});

test('Agenda : évènements et accès au plan Banque', async ({ page }) => {
  await page.clock.setFixedTime(TODAY);
  await page.goto('/?tab=tools');
  await page.getByRole('tab', { name: 'Agenda' }).click();
  const bank = page.locator('article', { hasText: 'Fermeture de la Banque Pokémon' });
  await expect(bank).toBeVisible();
  await bank.getByRole('button', { name: /Mon plan avant la fermeture/ }).click();
  await expect(page.getByRole('dialog', { name: 'Plan Banque Pokémon' })).toBeVisible();
});

test('Plan Banque : transferts, check-list et priorités', async ({ page, seed }) => {
  await seed({
    catches: sampleCatches([{ key: '133', game: 'xy', method: 'radar', nickname: 'Reine des Neiges Éternelles' }, { key: '506', game: 'bw' }, { key: '25', game: 'sv' }], TODAY.getTime()),
    settings: { myGames: ['xy', 'usum', 'sv'], charmGames: {} }
  });
  await page.clock.setFixedTime(TODAY);
  await page.goto('/');
  await page.getByRole('button', { name: /Banque : J-\d+/ }).click();
  const plan = page.getByRole('dialog', { name: 'Plan Banque Pokémon' });
  await expect(plan).toContainText('À transférer (2)');
  expect(await cutTexts(plan.getByText(/^Évoli «/))).toEqual([]); // un long surnom passe à la ligne
  await plan.getByRole('button', { name: /est transféré$/ }).first().click();
  await expect(plan).toContainText('À transférer (1)');
  await plan.getByRole('button', { name: /La Banque Pokémon et Poké Transfert sont installés/ }).click();
  await expect(plan).toContainText('1/5');
  await expect(plan.getByRole('tab', { name: /Seul moyen \(\d+\)/ })).toBeVisible();
  await plan.getByRole('button', { name: /Ajouter à ma liste/ }).first().click();
  await expect(page.getByRole('status').filter({ hasText: '« Avant la Banque »' })).toBeVisible();
  // Sauvegarde locale différée (250 ms) : on attend qu'elle arrive.
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:lists') || '[]').map(l => l.name)))
    .toContain('Avant la Banque');
});

test('Nombre de rencontres et taux : jamais coupés dans une ligne trop longue, même en texte agrandi à 130 %', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['pla'] }, catches: sampleCatches([
    { key: '164', count: 4520, method: 'sv_wild' }, { key: '25', count: 1234567, method: 'sv_wild', nickname: 'Éclair' },
    { key: '101-hisui', method: 'event', provisional: true }, { key: '76', method: 'event', provisional: true }
  ]) });
  const tab = name => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name }).click();
  await page.goto('/?tab=journal');
  // Le nombre d'abord : seule la fin du nom de la méthode peut manquer.
  await expect(page.getByRole('button', { name: /Noarfang/ })).toContainText('4 520 rencontres · 🥪 Sauvage / Apparition massive');
  for (const size of ['100%', '130%']) {
    await page.evaluate(s => { document.documentElement.style.fontSize = s; }, size);
    await tab('Journal');
    expect.soft(await cutNumbers(page.locator('main')), `Journal, ${size}`).toEqual([]);
    await page.getByRole('button', { name: /Éclair/ }).click();
    const copy = page.getByRole('dialog').getByRole('button', { name: /Éclair/ });
    await expect(copy).toContainText(/ÉV · Sauvage \/ Apparition massive · 1\s234\s567 rencontres/); // le jeu, écrit une seule fois
    expect.soft(await cutNumbers(copy), `fiche, ${size}`).toEqual([]);
    await page.goBack();
    await tab('Stats');
    expect.soft(await cutNumbers(page.locator('main')), `Stats, ${size}`).toEqual([]);
    await tab('Outils');
    await page.getByRole('tab', { name: 'Boîtes' }).click();
    await page.getByLabel('Boîte', { exact: true }).selectOption('1');
    await expect(page.getByRole('region', { name: 'Boîte 2' })).toContainText('n° 27 Sabelette d\'Alola → n° 51 · 0/30');
    expect.soft(await cutNumbers(page.locator('main')), `boîtes, ${size}`).toEqual([]);
    await tab('Pokédex');
    await page.getByRole('button', { name: /2 provisoires chassables/ }).click();
    expect.soft(await cutNumbers(page.getByRole('dialog')), `provisoires, ${size}`).toEqual([]);
    await page.goBack();
  }
});

test('Totaux du Journal et des Stats : un très grand nombre rapetisse, il n\'est jamais coupé', async ({ page, seed }) => {
  await page.setViewportSize({ width: 360, height: 740 });
  await seed({ catches: sampleCatches([{ key: '164', count: 10_712_335, elapsedMs: 2805 * 3_600_000 }, ...Array.from({ length: 120 }, (_, i) => ({ key: String(i + 1), count: 1 }))]) });
  for (const tab of ['journal', 'stats']) {
    await page.goto(`/?tab=${tab}`);
    await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
    for (const total of [/^10\s712\s455$/, /^2805\sh$/]) {
      const number = page.locator('main').getByText(total);
      expect(await number.evaluate(el => el.scrollWidth <= el.clientWidth), `${tab}, ${total}`).toBe(true);
    }
    const outside = page.locator('main .card').evaluateAll(cards => cards.flatMap(card => [...card.querySelectorAll('*')]
      .filter(el => el.getBoundingClientRect().right > card.getBoundingClientRect().right).map(el => el.textContent)));
    expect(await outside, `${tab}, textes qui dépassent de leur carte`).toEqual([]);
  }
});

for (const [noGame, games] of [[1, ['sv', '']], [2, ['', '']]]) {
  test(`Stats : ${noGame} shiny sur 2 sans jeu noté, c'est dit sous la répartition par jeu`, async ({ page, seed }) => {
    await seed({ catches: sampleCatches([{ key: '25', game: games[0] }, { key: '7', game: games[1] }]) });
    await page.goto('/?tab=stats');
    await expect(page.getByRole('heading', { name: 'Jeux', exact: true })).toBeVisible();
    await expect(page.getByText(`${noGame} shiny sans jeu noté.`)).toBeVisible();
  });
}

test('Stats sur un petit écran : chaque nom de jeu se lit en entier', async ({ page, seed }) => {
  await seed({ catches: sampleCatches(['za', 'sv', 'pla', 'bdsp', 'swsh', 'frlg', 'rse', 'pogo'].map((game, i) => ({ key: String(i + 1), game }))) });
  await page.goto('/?tab=stats');
  await page.setViewportSize({ width: 360, height: 740 });
  const bars = page.locator('section', { has: page.getByRole('heading', { name: 'Jeux', exact: true }) });
  await expect(bars).toContainText('Légendes Pokémon : Z-A (+ Méga-Dimension)');
  for (const size of ['100%', '130%']) {
    await page.evaluate(s => { document.documentElement.style.fontSize = s; }, size);
    expect(await cutTexts(bars.locator('span')), size).toEqual([]);
  }
});

test('Objectif coché par erreur puis décoché : il redevient un objectif', async ({ page, seed }) => {
  await seed({ wishlist: { 25: true } });
  await page.goto('/');
  const tab = name => page.getByRole('tab', { name }).click();
  await tab('Objectifs');
  await page.getByRole('button', { name: 'Marquer Pikachu capturé' }).click();
  await expect(page.getByRole('heading', { name: 'Aucun objectif' })).toBeVisible();
  await tab('Capturés');
  await page.getByRole('button', { name: 'Retirer Pikachu' }).click();
  await tab('Objectifs');
  await expect(page.getByRole('button', { name: 'Marquer Pikachu capturé' })).toBeVisible();
});

test('Stats : une femelle ou une autre forme pour seul shiny compte, comme dans le Journal', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25-f', count: 120 }]) });
  await page.goto('/?tab=journal');
  await expect(page.getByRole('button', { name: /Pikachu/ })).toBeVisible();
  await page.goto('/?tab=stats');
  await expect(page.getByText('1 exemplaire · variantes 1/')).toBeVisible();
  await expect(page.getByText('Pas encore de statistiques')).toHaveCount(0);
});
