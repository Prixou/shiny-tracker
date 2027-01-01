import { test, expect, sampleCatches, TODAY } from './fixtures.js';
import { cutTexts, overlappingTexts } from './measure.js';

const quick = (key, extra = {}) => ({ id: `q${key}`, key, ball: 'pokeball', count: 0, method: 'sv_wild', game: 'sv', date: '2026-10-01', timestamp: 1790848800000, odds: 4096, ...extra });
const openSheet = async (page, name) => {
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill(name);
  await page.getByRole('button', { name: new RegExp(`^${name}, `) }).first().click();
  return page.getByRole('dialog', { name, exact: true });
};
/** Liste déroulante de la fiche (« Jeu », « Méthode »). */
const choice = (sheet, label) => sheet.locator('label', { hasText: new RegExp(`^${label}`) }).locator('select');
const saved = (page, id) => page.evaluate(x => JSON.parse(localStorage.getItem('shp:catches')).find(c => c.id === x), id);

test('Fiche : la croix ferme la fiche, en haut comme après avoir défilé', async ({ page, seed }) => {
  await seed({ catches: [quick('25')] });
  const sheet = await openSheet(page, 'Pikachu');
  const cross = sheet.getByRole('button', { name: 'Fermer' });
  await expect(cross).toBeInViewport();
  const box = await cross.boundingBox();
  // Arrondi : pendant l'ouverture du panneau, le navigateur mesure 43,99999 px.
  expect(Math.round(Math.min(box.width, box.height))).toBeGreaterThanOrEqual(44);
  // Elle ne recouvre aucun autre bouton du haut de la fiche.
  for (const name of ['Sprite animé', 'Normal', 'Shiny']) {
    const other = await sheet.getByRole('button', { name, exact: true }).boundingBox();
    expect(other.x + other.width, name).toBeLessThanOrEqual(box.x);
  }
  await sheet.getByRole('link', { name: 'Voir sur Poképédia' }).scrollIntoViewIfNeeded();
  await expect(cross).toBeInViewport();
  await cross.click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Fiche au texte très agrandi : la croix ne couvre pas « Shiny », et aucun taux ne s\'écrit sur le texte de son option', async ({ page, seed }) => {
  await seed({ catches: [quick('25')], settings: { myGames: ['sv', 'xy', 'usum'], defaultGame: 'sv' } });
  await page.setViewportSize({ width: 360, height: 740 });
  const sheet = await openSheet(page, 'Dracolosse');
  const more = sheet.getByRole('button', { name: /autres? méthodes? dans ce jeu/ });
  await more.first().click();
  await expect(sheet).toContainText('Méthode Masuda');
  for (const size of ['100%', '130%', '150%', '200%']) {
    await page.evaluate(s => { document.documentElement.style.fontSize = s; }, size);
    await sheet.getByRole('button', { name: 'Shiny', exact: true }).scrollIntoViewIfNeeded();
    const cross = await sheet.getByRole('button', { name: 'Fermer' }).boundingBox();
    for (const name of ['Sprite animé', 'Normal', 'Shiny']) {
      const box = await sheet.getByRole('button', { name, exact: true }).boundingBox();
      expect(box.x + box.width <= cross.x || box.y >= cross.y + cross.height, `${name}, ${size}`).toBe(true);
    }
    await sheet.getByRole('button', { name: /^Méthode Masuda/ }).first().scrollIntoViewIfNeeded(); // seul ce qui se voit est mesuré
    expect(await overlappingTexts(sheet), size).toEqual([]);
  }
});

test('Fiche défilée : le nom reste en haut avec la croix, dans une barre qui ne laisse rien dépasser', async ({ page, seed }) => {
  await seed({ catches: [quick('1')] });
  const sheet = await openSheet(page, 'Bulbizarre');
  const names = sheet.getByText('Bulbizarre', { exact: true });
  await expect(sheet.getByRole('heading', { name: 'Bulbizarre' })).toBeInViewport();
  await expect(names).toHaveCount(1); // le nom de la fiche seulement
  await sheet.getByLabel('Surnom').scrollIntoViewIfNeeded();
  await expect(sheet.getByRole('heading', { name: 'Bulbizarre' })).not.toBeInViewport();
  await expect(names).toHaveCount(2);
  await expect(names.first()).toBeInViewport();
  // Sur toute la largeur, du haut de la zone qui défile jusqu'à la croix, on ne touche que la barre.
  const covered = await sheet.getByRole('button', { name: 'Fermer' }).evaluate(cross => {
    const bar = cross.parentElement;
    const { left, right, top, bottom } = bar.getBoundingClientRect();
    const start = bar.closest('.overflow-y-auto').getBoundingClientRect().top;
    const points = [left + 2, (left + right) / 2, right - 2].flatMap(x => [start + 1, (start + bottom) / 2, bottom - 2].map(y => document.elementFromPoint(x, y)));
    return { gap: Math.round(top - start), all: points.every(el => bar.contains(el)), opaque: getComputedStyle(bar).backgroundColor };
  });
  expect(covered).toMatchObject({ gap: 0, all: true });
  expect(covered.opaque).not.toMatch(/, 0(\.\d+)?\)$|\/ 0/);
  await sheet.getByRole('heading', { name: 'Bulbizarre' }).scrollIntoViewIfNeeded();
  await expect(names).toHaveCount(1);
});

test.describe('Densité d\'écran qui ne tombe pas juste', () => {
  test.use({ deviceScaleFactor: 2.625 });
  test('Fiche défilée : pas un fil de ce qui défile au-dessus de la barre', async ({ page, seed }) => {
    await seed({ catches: [quick('1')] });
    const sheet = await openSheet(page, 'Bulbizarre');
    await sheet.getByLabel('Surnom').scrollIntoViewIfNeeded();
    await expect(sheet.getByText('Bulbizarre', { exact: true })).toHaveCount(2);
    const body = sheet.locator('.overflow-y-auto').first();
    const leaks = [];
    for (let scroll = 400; scroll < 720; scroll += 27) {
      const top = await body.evaluate((el, y) => { el.scrollTop = y; return el.getBoundingClientRect().top; }, scroll);
      const strip = await page.screenshot({ clip: { x: 24, y: top - 4, width: 364, height: 8 } });
      // Entre la poignée et la barre, la bande est d'une seule couleur, à un arrondi près (2 sur 255).
      const gap = await page.evaluate(async png => {
        const image = await createImageBitmap(await (await fetch(`data:image/png;base64,${png}`)).blob());
        const cx = new OffscreenCanvas(image.width, image.height).getContext('2d');
        cx.drawImage(image, 0, 0);
        const { data } = cx.getImageData(0, 0, image.width, image.height);
        return data.reduce((most, value, i) => Math.max(most, Math.abs(value - data[i % 4])), 0);
      }, strip.toString('base64'));
      if (gap > 2) leaks.push(`à ${scroll} px : écart de ${gap}`);
    }
    expect(leaks).toEqual([]);
  });
});

test('Fiche : une forme touchée s\'ouvre par le haut, avec sa région et sa génération', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '26' }, { key: '26' }]) });
  const sheet = await openSheet(page, 'Raichu');
  await expect(sheet).toContainText('Kanto · Gen 1');
  const alola = sheet.getByRole('button', { name: 'Raichu d\'Alola' });
  await alola.scrollIntoViewIfNeeded();
  await alola.click();
  const next = page.getByRole('dialog', { name: 'Raichu d\'Alola' });
  await expect(next.getByRole('heading', { name: 'Raichu d\'Alola' })).toBeInViewport();
  await expect(next.getByText('Alola · Gen 7')).toBeInViewport();
});

test('Fiche : corriger le jeu et la méthode recalcule le taux et la chance ; un taux saisi à la main est gardé', async ({ page, seed }) => {
  await seed({ catches: [quick('1', { count: 1638 })] });
  const sheet = await openSheet(page, 'Bulbizarre');
  const rate = sheet.getByLabel('Taux (1/x)');
  await expect(rate).toHaveValue('4096');
  await expect(sheet).toContainText('Chatteux du Dimanche');
  await choice(sheet, 'Jeu').selectOption('dpp');
  await choice(sheet, 'Méthode').selectOption('masuda');
  await expect(rate).toHaveValue('1639');
  await expect(sheet).toContainText('Respectueux des Stats');

  await rate.fill('700');
  await choice(sheet, 'Méthode').selectOption('wild');
  await expect(rate).toHaveValue('700');
  await sheet.getByRole('button', { name: 'Utiliser le taux de cette méthode : 1/8192' }).click();
  await expect(rate).toHaveValue('8192');
  await choice(sheet, 'Méthode').selectOption('masuda');
  await expect(rate).toHaveValue('1639'); // le calcul a repris la main

  // Champ vidé : un nouveau nombre se tape seul, sans s'ajouter à l'ancien ; laissé vide, le taux calculé revient.
  await rate.fill('');
  await rate.pressSequentially('2000');
  await expect(rate).toHaveValue('2000');
  await rate.fill('');
  await rate.blur();
  await expect(rate).toHaveValue('1639');
  await expect.poll(async () => (await saved(page, 'q1')).odds).toBe(1639);
});

test('Fiche : avec une chaîne, le taux et la chance suivent les rencontres, comme pour une chasse', async ({ page, seed }) => {
  await seed({ catches: [quick('1')] });
  const sheet = await openSheet(page, 'Bulbizarre');
  await choice(sheet, 'Jeu').selectOption('xy');
  await choice(sheet, 'Méthode').selectOption('radar');
  await sheet.getByLabel('Rencontres').fill('300');
  await expect(sheet.getByLabel('Taux (1/x)')).toHaveValue('100'); // et non le taux de départ
  await expect(sheet).toContainText('Suffer Squad');
});

test('Fiche : « Disponible dans » explique les jeux barrés, seulement quand il y en a', async ({ page }) => {
  const mew = await openSheet(page, 'Mew');
  const legend = sheet => sheet.getByText('Barré : Shiny Lock probable');
  await expect(legend(mew)).toBeVisible();
  await expect(mew.getByLabel('Shiny Lock probable').first()).toBeVisible();
  const bulbasaur = await openSheet(page, 'Bulbizarre');
  await expect(bulbasaur.getByRole('heading', { name: 'Disponible dans' })).toBeVisible();
  await expect(legend(bulbasaur)).toHaveCount(0);
});

test('Fiche : « Date inconnue » se défait d\'un second appui', async ({ page, seed }) => {
  await page.clock.setFixedTime(TODAY);
  await seed({ catches: [quick('7')] });
  const sheet = await openSheet(page, 'Carapuce');
  await sheet.getByRole('button', { name: 'Date inconnue', exact: true }).click();
  await expect(sheet.getByLabel('Date de capture')).toHaveCount(0);
  await expect.poll(async () => (await saved(page, 'q7')).date).toBe('');
  await sheet.getByRole('button', { name: 'Remettre le 1er oct. 2026' }).click();
  await expect(sheet.getByLabel('Date de capture')).toHaveValue('2026-10-01');
  await expect.poll(async () => (await saved(page, 'q7')).timestamp).toBe(1790848800000); // et son heure
});

test('Fiche : une distribution se note dans le jeu où elle est reçue, d\'office si elle est provisoire', async ({ page, seed }) => {
  await seed({ catches: [quick('717', { game: 'xy', method: 'other' }), quick('4', { huntId: 'h1', count: 300, odds: 99, luck: 0.4, method: 'radar', game: 'xy', opts: { chain: 40 } })] });
  let sheet = await openSheet(page, 'Yveltal');
  await choice(sheet, 'Jeu').selectOption('za');
  await choice(sheet, 'Méthode').selectOption({ label: '🎁 Distribution / Évènement' });
  await expect(choice(sheet, 'Jeu')).toHaveValue('za');
  await page.goBack();

  sheet = await openSheet(page, 'Salamèche');
  const method = choice(sheet, 'Méthode');
  await sheet.getByRole('switch', { name: /^Provisoire/ }).click();
  await expect(method).toHaveValue('event');
  // Décoché aussitôt : la méthode, le taux et la chance de la chasse reviennent.
  await sheet.getByRole('switch', { name: /^Provisoire/ }).click();
  await expect(method).toHaveValue('radar');
  await expect.poll(async () => { const { odds, luck, opts } = await saved(page, 'q4'); return { odds, luck, opts }; }).toEqual({ odds: 99, luck: 0.4, opts: { chain: 40 } });
});

test('Fiche : les Balls de Hisui sont proposées pour Légendes Arceus, pas pour les autres jeux', async ({ page, seed }) => {
  await seed({ catches: [quick('1', { game: 'pla', method: 'wild' })] });
  const sheet = await openSheet(page, 'Bulbizarre');
  const ball = name => sheet.getByRole('button', { name, exact: true });
  await expect(ball('Poké Ball (Hisui)')).toBeVisible();
  await expect(ball('Luxe Ball')).toHaveCount(0);
  await ball('Plume Ball').click();
  await expect(ball('Plume Ball')).toHaveAttribute('aria-pressed', 'true');
  await expect.poll(() => saved(page, 'q1').then(c => c.ball)).toBe('plumeball');
  // Autre jeu : la Ball choisie reste visible, puis les Balls de Hisui s'effacent.
  await choice(sheet, 'Jeu').selectOption('sv');
  await expect(ball('Plume Ball')).toHaveAttribute('aria-pressed', 'true');
  await ball('Luxe Ball').click();
  await expect(ball('Plume Ball')).toHaveCount(0);
});

test('Fiche : une forme montre ses propres lieux, et prévient quand on ne les connaît pas ou qu\'elle se change', async ({ page, seed }) => {
  await seed();
  const warning = /cette forme n'y apparaît pas forcément|Sa forme se change après la capture/;
  const openForm = async (species, form) => {
    await (await openSheet(page, species)).getByRole('button', { name: form }).click();
    const sheet = page.getByRole('dialog', { name: form, exact: true });
    await expect(sheet).toContainText('Meilleures options shiny');
    return sheet;
  };
  const blue = await openForm('Bargantua', 'Bargantua Bleu');
  const places = blue.locator('section', { hasText: 'Où le trouver' });
  await places.getByRole('button', { name: /Ultra-Soleil \/ Ultra-Lune/ }).click();
  await expect(places.getByRole('button', { name: /^Colline Clapotis .*Ultra-Lune/ }).first()).toBeVisible();
  await expect(places.getByRole('button', { name: /Nv\..*Ultra-Soleil/ })).toHaveCount(0);
  await expect(blue).not.toContainText(warning);
  const letter = await openForm('Zarbi', 'Zarbi B');
  await expect(letter).toContainText(/Lieux de l'espèce dans .*HGSS.* cette forme n'y apparaît pas forcément/);
  const cloak = await openForm('Cheniti', 'Cheniti Sable');
  await expect(cloak).toContainText('Sa forme se change après la capture');
  // Émeraude donnait cette forme, au bout d'un ticket de l'époque : la fiche ne dit ni « aucun jeu », ni « jamais shiny ».
  const speed = await openForm('Deoxys', 'Deoxys Vitesse');
  await expect(speed).toContainText(/Seul Émeraude le donne sous cette forme.*Météorite/);
  const found = speed.locator('section', { hasText: 'Où le trouver' });
  await found.getByRole('button', { name: /Rubis \/ Saphir \/ Émeraude/ }).click();
  await expect(found.getByRole('button', { name: /^Île Aurore .*ticket plus distribué/ })).toBeVisible();
  await expect(found).not.toContainText('jamais shiny');
  await page.keyboard.press('Escape');
  const dialga = (await openSheet(page, 'Dialga')).locator('section', { hasText: 'Où le trouver' });
  await dialga.getByRole('button', { name: /HeartGold \/ SoulSilver/ }).click();
  await expect(dialga.getByRole('button', { name: /^Ruines Sinjoh .*Arceus d'évènement plus distribué/ })).toBeVisible();
  // Offert par un autre Dresseur : il peut être shiny, mais pas à l'ID du joueur.
  await page.keyboard.press('Escape');
  const shuckle = (await openSheet(page, 'Caratroc')).locator('section', { hasText: 'Où le trouver' });
  await shuckle.getByRole('button', { name: /Or \/ Argent \/ Cristal/ }).click();
  await expect(shuckle.getByRole('button', { name: /^Irisia .*à l'ID d'un autre Dresseur/ })).toBeVisible();
  await expect(shuckle).not.toContainText('jamais shiny');
});

test('Fiche d\'une forme sans option dans « Mes jeux » : la mise en garde vient avec les options des autres jeux', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['sv', 'swsh'] } });
  await (await openSheet(page, 'Arceus')).getByRole('button', { name: 'Arceus Feu' }).click();
  const fire = page.getByRole('dialog', { name: 'Arceus Feu', exact: true });
  await expect(fire).toContainText('Aucune option dans tes jeux.');
  await expect(fire).not.toContainText('Sa forme se change après la capture');
  await fire.getByRole('button', { name: /dans des jeux que tu n'as pas/ }).click();
  await expect(fire).toContainText('Sa forme se change après la capture');
});

test('Exemplaire au long surnom : son sexe, « Baron » et « Provisoire » se lisent quand même', async ({ page, seed }) => {
  await seed({ catches: [quick('25', { nickname: 'Capitaine Crochet Magnif', gender: 'f', alpha: true, provisional: true })] });
  const sheet = await openSheet(page, 'Pikachu');
  const title = sheet.getByText('Capitaine Crochet Magnif ♀ · Baron');
  await expect(title).toContainText('Provisoire');
  expect(await cutTexts(title)).toEqual([]);
});
