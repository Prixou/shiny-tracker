import { test, expect, TODAY } from './fixtures.js';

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
  await page.clock.setFixedTime(TODAY);
  const now = TODAY.getTime();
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
  await expect(entry).toContainText('8 oct. 2026');
  expect(await page.evaluate(() => document.documentElement.scrollWidth), 'défilement horizontal du journal').toBeLessThanOrEqual(412);
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeInViewport();

  await page.getByRole('button', { name: 'Annuler : Capture enregistrée' }).click();
  await expect(page.getByText('Journal vide')).toBeVisible();
});

const running = extra => ({
  targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 40, step: 1, phases: [], elapsedMs: 600000,
  startedAt: null, status: 'active', createdAt: 1, updatedAt: 2, finishedAt: null, notes: '', ...extra
});

test('« Annuler » pendant « Félicitations ! » : l\'écran se ferme avec la capture, et « Rétablir » ne le rouvre pas', async ({ page, seed }) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Shiny trouvé !' }).click();
  await page.clock.pauseAt(now + 60000); // plus aucune minuterie : il ne se fermera pas tout seul
  await page.getByRole('button', { name: 'Enregistrer la capture' }).click();
  const cheers = page.getByText('Félicitations !');
  const toast = page.getByRole('status');
  await expect(cheers).toBeVisible();
  await toast.getByRole('button', { name: 'Annuler' }).click();
  await expect(cheers).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 40' })).toBeVisible();
  await toast.getByRole('button', { name: 'Rétablir' }).click();
  await expect(page.getByRole('button', { name: /Chasses terminées/ })).toBeVisible();
  await expect(cheers).toHaveCount(0);
});

test('Paramètres de la chasse : saisie au téléphone, sans écraser ce qui est compté entre-temps', async ({ page, context, seed }) => {
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  const settings = page.getByRole('button', { name: 'Paramètres de la chasse' });
  const sheet = page.getByRole('dialog', { name: 'Paramètres de la chasse' });
  const plus = page.getByRole('button', { name: /^Ajouter \d+ œufs?, compteur à/ });

  // Toucher un nombre le sélectionne : on tape directement le nouveau, sans zéro ni un en trop.
  await settings.click();
  await sheet.getByLabel('Compteur').click();
  await page.keyboard.type('250');
  await expect(sheet.getByLabel('Compteur')).toHaveValue('250');
  await sheet.getByLabel('Œufs par appui').click();
  await page.keyboard.press('Backspace');
  await expect(sheet.getByLabel('Œufs par appui')).toHaveValue('');
  await page.keyboard.type('5');
  await expect(sheet.getByLabel('Œufs par appui')).toHaveValue('5');
  await sheet.getByLabel('Minutes').click();
  await page.keyboard.type('75');
  await expect(sheet.getByLabel('Minutes')).toHaveValue('59');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(plus).toContainText('250');
  await expect(page.getByRole('button', { name: /^Ajouter 5 œufs/ })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Démarrer le chrono' })).toContainText('59:00');

  // Un +1 arrivé pendant que le panneau est ouvert (écouteurs, autre onglet) n'est pas perdu en enregistrant une note.
  await settings.click();
  const other = await context.newPage();
  await other.goto('/?tab=hunts');
  await other.getByRole('button', { name: /^Ajouter 5 œufs/ }).click();
  await expect(plus).toContainText('255');
  await sheet.getByLabel('Notes').fill('Pension de Mesaledo');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(plus).toContainText('255');
  await other.close();
});

test('Paramètres de la chasse : un taux changé en cours de route vaut aussi pour les rencontres déjà faites', async ({ page, seed }) => {
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Paramètres de la chasse' }).click();
  const sheet = page.getByRole('dialog', { name: 'Paramètres de la chasse' });
  const note = sheet.getByText('Ce taux vaut pour toute la chasse, rencontres déjà faites comprises.');
  await sheet.getByLabel('Compteur').fill('60');
  await expect(note).toHaveCount(0);
  const charm = sheet.getByRole('switch', { name: 'Charme Chroma' });
  await charm.click();
  await expect(note).toBeVisible();
  await charm.click();
  await expect(note).toHaveCount(0);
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

test('Compteur : chaque pouce compte, même quand les appuis se chevauchent ou glissent', async ({ page, context, seed }) => {
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  const plus = page.getByRole('button', { name: /^Ajouter 1 œuf/ });
  const box = await plus.boundingBox();
  const left = { x: box.x + 80, y: box.y + 200, id: 1 };
  const right = { x: box.x + 280, y: box.y + 200, id: 2 };
  const cdp = await context.newCDPSession(page);
  const touch = (type, touchPoints) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints });

  // Le deuxième pouce se pose avant que le premier soit levé, dix fois de suite.
  for (let i = 0; i < 10; i++) {
    await touch('touchStart', [left]);
    await touch('touchStart', [left, right]);
    await touch('touchEnd', [right]);
    await touch('touchEnd', []);
  }
  await expect(plus).toContainText('60');
  // Un doigt qui glisse de 40 px compte aussi, une seule fois, sans faire défiler la page.
  await touch('touchStart', [left]);
  for (const dy of [10, 25, 40]) await touch('touchMove', [{ ...left, y: left.y - dy }]);
  await touch('touchEnd', []);
  await expect(plus).toContainText('61');
  expect(await page.evaluate(() => window.scrollY)).toBe(0);
  // Geste repris par le système (retour Android) : l'appui est rendu.
  await touch('touchStart', [left]);
  await expect(plus).toContainText('62');
  await touch('touchCancel', []);
  await expect(plus).toContainText('61');
  // Clavier et lecteur d'écran.
  await plus.focus();
  await page.keyboard.press('Enter');
  await expect(plus).toContainText('62');
  await plus.evaluate(b => b.click());
  await expect(plus).toContainText('63');
});

test('Chrono oublié : arrêté après une heure sans appui, ce temps se retire', async ({ page, seed }) => {
  const now = Date.now();
  await page.clock.install({ time: now });
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /^Ajouter 1 œuf/ }).tap();
  await page.clock.runFor(5 * 60000);
  await page.getByRole('button', { name: /^Ajouter 1 œuf/ }).tap();
  await expect(page.getByRole('button', { name: 'Mettre le chrono en pause' })).toContainText('15:0');
  await page.clock.runFor(59 * 60000);
  await expect(page.getByRole('button', { name: 'Mettre le chrono en pause' })).toBeVisible();
  await page.clock.runFor(2 * 60000);
  const chrono = page.getByRole('button', { name: 'Démarrer le chrono' });
  await expect(chrono).toContainText('1:15:0');
  await expect(page.getByRole('status')).toContainText('Chrono arrêté : rien compté pendant 1 h 00');
  await page.getByRole('button', { name: 'Retirer 1 h 00' }).click();
  await expect(chrono).toContainText('15:0');
  await expect(page.getByText('rien compté pendant')).toHaveCount(0);
});

test('Chrono : le premier +1 après une longue pause le démarre', async ({ page, seed }) => {
  await page.clock.install({ time: Date.now() });
  await seed({ hunts: [running({ id: 'h1' })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await expect(page.getByRole('button', { name: 'Démarrer le chrono' })).toContainText('10:00');
  await page.clock.runFor(11 * 60000);
  await page.getByRole('button', { name: /^Ajouter 1 œuf/ }).tap();
  await page.clock.runFor(3 * 60000);
  await expect(page.getByRole('button', { name: 'Mettre le chrono en pause' })).toContainText(/^13:/);
});

for (const back of ['téléphone déverrouillé', 'app rouverte']) {
  test(`Chrono oublié sans pause automatique : une nuit de veille se retire (${back})`, async ({ page, seed }) => {
    const now = Date.now();
    await page.clock.install({ time: now });
    await page.addInitScript(() => {
      let state = 'visible';
      Object.defineProperty(document, 'visibilityState', { get: () => state });
      window.show = next => { state = next; document.dispatchEvent(new Event('visibilitychange')); };
    });
    await seed({ hunts: [running({ id: 'h1' })], settings: { autoPause: false }, ui: { activeHuntId: 'h1' } });
    await page.goto('/?tab=hunts');
    await page.getByRole('button', { name: /^Ajouter 1 œuf/ }).tap();
    const inProgress = page.getByRole('button', { name: 'Mettre le chrono en pause' });
    await expect(inProgress).toBeVisible();
    const sleep = async ms => {
      await page.evaluate(() => window.show('hidden'));
      await page.clock.setSystemTime(now + ms); // page gelée : aucune minuterie ne passe
      if (back === 'app rouverte') await page.reload();
      else await page.evaluate(() => window.show('visible'));
    };
    // Une demi-heure sans compter : la chasse continue peut-être.
    await sleep(30 * 60000);
    await expect(inProgress).toContainText(/^(39|40):/);
    await sleep(8 * 3600000);
    const chrono = page.getByRole('button', { name: 'Démarrer le chrono' });
    await expect(chrono).toContainText(/8:(09|10):/);
    await expect(page.getByRole('status')).toContainText(/Chrono arrêté\s: rien compté pendant (7 h 59|8 h 00)/);
    await page.getByRole('button', { name: /^Retirer (7|8) h/ }).click();
    await expect(chrono).toContainText('10:0');
  });
}

test('Chrono oublié : la question suit le chrono, et disparaît quand le temps est saisi ou remis à zéro', async ({ page, seed }) => {
  await seed({ hunts: [running({ id: 'h1', elapsedMs: 2 * 3600000, idleMs: 3600000 })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  const question = page.getByRole('status').filter({ hasText: 'Tu chassais sans compter' });
  await expect(question).toContainText('Chrono arrêté : rien compté pendant 1 h 00.');
  // Il recompte : le chrono tourne de nouveau.
  await page.getByRole('button', { name: /^Ajouter 1 œuf/ }).click();
  await expect(question).toContainText('Rien compté pendant 1 h 00.');
  await expect(question).not.toContainText('Chrono arrêté');

  const sheet = page.getByRole('dialog', { name: 'Paramètres de la chasse' });
  await page.getByRole('button', { name: 'Paramètres de la chasse' }).click();
  await sheet.getByLabel('Heures').fill('1');
  await sheet.getByRole('button', { name: 'Enregistrer' }).click();
  await expect(question).toHaveCount(0);

  await page.getByRole('button', { name: 'Annuler : Chasse modifiée' }).click();
  await expect(question).toBeVisible();
  await page.getByRole('button', { name: 'Paramètres de la chasse' }).click();
  await sheet.getByRole('button', { name: 'Remettre à 0' }).click();
  await page.getByRole('button', { name: 'Remettre à zéro' }).click();
  await expect(page.getByRole('button', { name: 'Démarrer le chrono' })).toContainText('00:00');
  await expect(question).toHaveCount(0);
});

test('Reprendre une chasse terminée : la même en retirant le shiny, ou une nouvelle à 0', async ({ page, seed }) => {
  await seed({
    hunts: [running({ id: 'h1', status: 'done', finishedAt: 3, count: 320, notes: 'Pension de Mesaledo' })],
    catches: [{ id: 'c1', key: '133', date: '2026-10-01', timestamp: 3, method: 'masuda', ball: 'pokeball', game: 'sv', count: 320, odds: 512, huntId: 'h1' }]
  });
  const collection = () => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches')).length);
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /Chasses terminées/ }).click();
  await expect(page.getByRole('dialog', { name: 'Chasses terminées' })).toContainText('Pension de Mesaledo');
  await page.getByRole('button', { name: 'Reprendre la chasse d\'Évoli' }).click();
  const choice = page.getByRole('dialog', { name: 'Évoli : reprendre ?' });
  await page.goBack(); // retour Android : seul ce panneau se ferme
  await expect(choice).toBeHidden();
  await expect(page.getByRole('dialog', { name: 'Chasses terminées' })).toBeVisible();

  await page.getByRole('button', { name: 'Reprendre la chasse d\'Évoli' }).click();
  await choice.getByRole('button', { name: /En chercher un autre/ }).click();
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 0' })).toBeVisible();
  await expect.poll(collection).toBe(1);

  await page.getByRole('button', { name: /Chasses terminées/ }).click();
  await page.getByRole('button', { name: 'Reprendre la chasse d\'Évoli' }).click();
  await choice.getByRole('button', { name: /Continuer cette chasse/ }).click();
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 320' })).toBeVisible();
  await expect.poll(collection).toBe(0);
  await page.getByRole('button', { name: 'Annuler : Chasse reprise' }).click();
  await expect.poll(collection).toBe(1);
});

test('Dernière chasse terminée supprimée : le panneau le dit, et « Annuler » la remet', async ({ page, seed }) => {
  await seed({ hunts: [running({ id: 'h1', status: 'done', finishedAt: 3 })] });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /Chasses terminées/ }).click();
  const history = page.getByRole('dialog', { name: 'Chasses terminées' });
  await history.getByRole('button', { name: 'Supprimer la chasse d\'Évoli' }).click();
  await expect(history.getByText('Plus aucune chasse terminée.')).toBeVisible();
  await page.getByRole('status').getByRole('button', { name: 'Annuler' }).click();
  await expect(history.getByRole('button', { name: 'Reprendre la chasse d\'Évoli' })).toBeVisible();
  await expect(history.getByText('Plus aucune chasse terminée.')).toHaveCount(0);
});

test('Reprendre une chasse à phases : le compteur annoncé est celui de la dernière phase', async ({ page, seed }) => {
  const phases = [{ count: 41, at: 1 }, { count: 12, at: 2 }];
  await seed({ hunts: [running({ id: 'h1', status: 'done', finishedAt: 3, count: 23, phases }), running({ id: 'h2', targetId: '25', status: 'done', finishedAt: 3 })] });
  await page.goto('/?tab=hunts');
  const resume = async ofName => {
    await page.getByRole('button', { name: /Chasses terminées/ }).click();
    await page.getByRole('button', { name: `Reprendre la chasse ${ofName}` }).click();
    return page.getByRole('button', { name: /Continuer cette chasse/ });
  };
  const choice = await resume('d\'Évoli');
  await expect(choice).toContainText('Le compteur repart de 23 (76 au total).');
  await choice.click();
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 23' })).toContainText('Total : 76');
  await expect(await resume('de Pikachu')).toContainText('Le compteur repart de 40 œufs.');
});

test('Phase : le shiny apparu rejoint la collection, et tout s\'annule d\'un coup', async ({ page, seed }) => {
  await seed({ hunts: [running({ id: 'h1', count: 80 })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Phase', exact: true }).click();
  const sheet = page.getByRole('dialog', { name: 'Nouvelle phase' });
  await sheet.getByPlaceholder('Quel shiny est apparu ?').fill('Pikachu');
  await sheet.getByRole('button', { name: /Pikachu/ }).first().click();
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 0' })).toContainText('Total : 80');
  await page.getByRole('button', { name: /^Annuler : Phase 1 enregistrée à 80, Pikachu ajouté/ }).click();
  await expect(page.getByRole('button', { name: 'Ajouter 1 œuf, compteur à 80' })).toBeVisible();
  await expect.poll(() => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches') || '[]').length)).toBe(0);
});
