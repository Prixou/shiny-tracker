import { test, expect } from './fixtures.js';

// Écran Chasses : rangée des chasses, saisie gardée, clavier, chrono, texte agrandi.

const chips = page => page.getByRole('group', { name: 'Chasses en cours' }).getByRole('button');
const plus = page => page.getByRole('button', { name: /^Ajouter 1 / });
const dialog = page => page.getByRole('dialog');
const hunt = (id, targetId, extra) => ({
  id, targetId, game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 12, step: 1, phases: [],
  elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 1, finishedAt: null, notes: '', ...extra
});
const one = { hunts: [hunt('h1', '133')], ui: { activeHuntId: 'h1' } };

test('Rangée des chasses : ordre fixe, chasse choisie toujours visible, « Nouvelle » à portée', async ({ page, seed }) => {
  // Créées de la première à la dernière, mais jouées dans le désordre.
  const targets = ['133', '217', '131', '443', '702', '25'];
  await seed({ hunts: targets.map((key, i) => hunt(`h${i}`, key, { createdAt: i + 1, updatedAt: 100 - i * i })), ui: { activeHuntId: 'h0' } });
  await page.goto('/?tab=hunts');
  const names = ['Pikachu', 'Dedenne', 'Griknot', 'Lokhlass', 'Ursaring', 'Évoli'];
  await expect(chips(page)).toHaveText(names.map(n => new RegExp(`^${n}`)));
  // La plus ancienne est au bout de la rangée : elle est pourtant visible, comme le bouton « Nouvelle ».
  const chip = name => chips(page).filter({ hasText: name });
  const newHunt = page.getByRole('button', { name: 'Nouvelle' });
  await expect(chip('Évoli')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('Évoli')).toBeInViewport({ ratio: 0.98 });
  await expect(newHunt).toBeInViewport({ ratio: 0.98 });

  // Compter ne déplace rien.
  await plus(page).click();
  await expect(plus(page)).toContainText('13');
  await expect(chips(page)).toHaveText(names.map(n => new RegExp(`^${n}`)));
  await expect(chip('Évoli')).toBeInViewport({ ratio: 0.98 });

  // Une autre chasse, touchée au bord de l'écran, vient se placer au milieu de la rangée.
  await chip('Lokhlass').click();
  await expect(chip('Lokhlass')).toHaveAttribute('aria-pressed', 'true');
  await expect(chip('Évoli')).toHaveAttribute('aria-pressed', 'false');
  await expect(chip('Lokhlass')).toBeInViewport({ ratio: 0.98 });
  await expect(newHunt).toBeInViewport({ ratio: 0.98 });
});

test('« Shiny trouvé ! » fermé par mégarde : la saisie est retrouvée, puis repart de zéro une fois enregistrée', async ({ page, seed }) => {
  await seed({ ...one, hunts: [hunt('h1', '133'), hunt('h2', '25', { updatedAt: 0 })] });
  await page.goto('/?tab=hunts');
  const open = () => page.getByRole('button', { name: 'Shiny trouvé !' }).click();
  const nickname = dialog(page).getByLabel('Surnom');
  await open();
  await dialog(page).getByRole('button', { name: 'Honor Ball' }).click();
  await nickname.fill('Tonnerre');
  await dialog(page).getByLabel('Notes').fill('Sous la pluie');
  await page.touchscreen.tap(200, 20); // à côté du panneau
  await expect(dialog(page)).toHaveCount(0);
  await open();
  await expect(nickname).toHaveValue('Tonnerre');
  await expect(dialog(page).getByRole('button', { name: 'Honor Ball' })).toHaveAttribute('aria-pressed', 'true');
  // Même après un tour sur une autre chasse, dont le panneau est vide.
  await page.goBack();
  await chips(page).filter({ hasText: 'Pikachu' }).click();
  await open();
  await expect(dialog(page)).toContainText('Pikachu shiny !');
  await expect(nickname).toHaveValue('');
  await page.goBack();
  await chips(page).filter({ hasText: 'Évoli' }).click();
  await open();
  await expect(nickname).toHaveValue('Tonnerre');
  await expect(dialog(page).getByLabel('Notes')).toHaveValue('Sous la pluie');
  await dialog(page).getByRole('button', { name: 'Enregistrer la capture' }).click();
  await page.getByRole('button', { name: /^Félicitations !/ }).click();

  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: 'Journal' }).click();
  await expect(page.getByRole('button', { name: /Évoli/ })).toContainText('Tonnerre');
  // Capture annulée : la chasse revient, et son panneau est vide.
  await page.getByRole('button', { name: 'Annuler : Capture enregistrée' }).click();
  await page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name: /^Chasses|Chasses$/ }).click();
  await chips(page).filter({ hasText: 'Évoli' }).click();
  await open();
  await expect(nickname).toHaveValue('');
});

test('« Shiny trouvé ! » avec la méthode corrigée : les félicitations disent toujours la chance', async ({ page, seed }) => {
  await seed({ ...one, hunts: [hunt('h1', '133', { count: 300 })] });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: 'Shiny trouvé !' }).click();
  await dialog(page).locator('label', { hasText: /^Méthode/ }).locator('select').selectOption('sv_wild');
  await dialog(page).getByRole('button', { name: 'Enregistrer la capture' }).click();
  await expect(page.getByText(/^après 300 rencontres · .* Cocu Master$/)).toBeVisible();
});

test('Phase : la note tapée est retrouvée si le panneau se ferme avant d\'enregistrer', async ({ page, seed }) => {
  await seed(one);
  await page.goto('/?tab=hunts');
  const open = () => page.getByRole('button', { name: 'Phase', exact: true }).click();
  const note = dialog(page).getByLabel('Note (facultatif)');
  await open();
  await note.fill('mauvais sexe');
  await page.goBack();
  await expect(dialog(page)).toHaveCount(0);
  await open();
  await expect(note).toHaveValue('mauvais sexe');
  await dialog(page).getByRole('button', { name: 'Enregistrer sans préciser le Pokémon' }).click();
  await expect(page.getByText('mauvais sexe')).toBeVisible();
  await open();
  await expect(note).toHaveValue('');
});

test('Clavier : Entrée et Espace activent le bouton visé, et comptent partout ailleurs', async ({ page, seed }) => {
  await seed(one);
  await page.goto('/?tab=hunts');
  const count = n => expect(plus(page)).toHaveAccessibleName(`Ajouter 1 œuf, compteur à ${n}`);
  const focused = () => page.evaluate(() => {
    const el = document.activeElement;
    return el === document.body ? '' : (el.getAttribute('aria-label') || el.textContent).replace(/\s+/g, ' ');
  });
  const tabTo = async name => {
    for (let i = 0; i < 40 && !(await focused()).includes(name); i++) await page.keyboard.press('Tab');
    expect(await focused()).toContain(name);
  };
  // Rien de visé : la barre d'espace compte.
  await count(12);
  await page.keyboard.press('Space');
  await count(13);
  await tabTo('Paramètres de la chasse');
  await page.keyboard.press('Space');
  await expect(dialog(page)).toHaveAccessibleName('Paramètres de la chasse');
  await page.keyboard.press('Escape');
  await tabTo('Shiny trouvé !');
  await page.keyboard.press('Enter');
  await expect(dialog(page)).toHaveAccessibleName('Évoli shiny !');
  await page.keyboard.press('Escape');
  await expect(dialog(page)).toHaveCount(0);
  await count(13);
  await tabTo('Ajouter 1 œuf');
  await page.keyboard.press('Enter');
  await count(14);
  // Un bouton seulement touché du doigt : la télécommande Bluetooth (Entrée) continue de compter.
  await page.getByRole('button', { name: 'Retirer 1' }).tap();
  await count(13);
  await page.keyboard.press('Enter');
  await count(14);
  await page.keyboard.press('ArrowDown');
  await count(13);
  await tabTo('Journal');
  await page.keyboard.press('Enter');
  await expect(page.getByText('Journal vide')).toBeVisible();
});

test('Télécommande : elle compte dès le premier appui sur l\'onglet Chasses', async ({ page, seed }) => {
  await seed(one);
  await page.goto('/');
  await page.getByRole('button', { name: 'Chasses' }).tap();
  await expect(plus(page)).toHaveAccessibleName('Ajouter 1 œuf, compteur à 12');
  await page.keyboard.press('Enter');
  await expect(plus(page)).toHaveAccessibleName('Ajouter 1 œuf, compteur à 13');
  await page.keyboard.press('Space');
  await expect(plus(page)).toHaveAccessibleName('Ajouter 1 œuf, compteur à 14');
});

test('Chrono en marche : l\'écran n\'est redessiné qu\'une ou deux fois par seconde', async ({ page, seed }) => {
  await seed({ ...one, hunts: [hunt('h1', '133', { startedAt: Date.now(), updatedAt: Date.now() }), hunt('h2', '25')], settings: { autoPause: false } });
  await page.goto('/?tab=hunts');
  await expect(chips(page).filter({ hasText: 'Évoli' })).toHaveAccessibleName(/chrono en marche/);
  // Une animation sans fin redessine l'écran à chaque image, sauf si elle avance par paliers.
  const endless = await page.evaluate(() => document.getAnimations().map(a => a.effect).filter(e => e.getTiming().iterations === Infinity)
    .map(e => ({ seconds: e.getTiming().duration / 1000, steps: Number(getComputedStyle(e.target).animationTimingFunction.match(/^steps\((\d+)/)?.[1]) || Infinity })));
  for (const { seconds, steps } of endless) expect(steps / seconds, 'images par seconde').toBeLessThanOrEqual(2);
});

test('Grand nombre et texte agrandi à 130 % : aucun chiffre coupé', async ({ page, seed }) => {
  await seed({ hunts: [hunt('h1', '133', { count: 1234567, phases: [{ key: '25', count: 41, at: 1, note: 'Chaîne cassée par un orage' }], elapsedMs: 432_000_000 })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  /** Largeur des textes comparée à celle de l'écran et de leur bouton. */
  const cut = () => page.evaluate(() => [...document.querySelectorAll('main *')].filter(el => {
    // Titre réservé au lecteur d'écran : jamais à l'image.
    if (!el.getClientRects().length || el.matches('.sr-only') || ![...el.childNodes].some(n => n.nodeType === Node.TEXT_NODE && n.textContent.trim())) return false;
    const range = document.createRange();
    range.selectNodeContents(el);
    const box = range.getBoundingClientRect();
    const frame = (el.closest('button, .card') || document.body).getBoundingClientRect();
    return box.left < frame.left - 1 || box.right > frame.right + 1 || el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflowX !== 'visible';
  }).map(el => el.textContent));
  expect(await cut()).toEqual([]);
  const size = () => plus(page).getByText(/^1.234.567$/).evaluate(el => parseFloat(getComputedStyle(el).fontSize));
  expect(await size()).toBeGreaterThan(55);
  await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
  expect(await cut()).toEqual([]);
  expect(await page.evaluate(() => document.documentElement.scrollWidth)).toBeLessThanOrEqual(412);
});

test('« Shiny trouvé ! » reste au-dessus de la barre du bas : petit écran, texte agrandi, question sur le chrono', async ({ page, seed }) => {
  const bonus = { method: 'sv_wild', opts: { outbreak: true, sparkling: 3 } };
  await seed({ hunts: [hunt('h1', '443', { ...bonus, phases: [{ count: 12, at: 1 }] }), hunt('h2', '133', { ...bonus, idleMs: 3600000 })], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  const nav = page.getByRole('navigation', { name: 'Navigation principale' });
  /** Place entre le bouton et la barre, et hauteur du compteur. */
  const measure = async (width, height, size) => {
    await page.setViewportSize({ width, height });
    await page.evaluate(percent => { document.documentElement.style.fontSize = `${percent}%`; }, size);
    const [found, bar, counter] = await Promise.all([page.getByRole('button', { name: 'Shiny trouvé !' }), nav, plus(page)].map(x => x.boundingBox()));
    return { room: bar.y - found.y - found.height, counter: counter.height };
  };
  for (const [width, height, size] of [[360, 740, 100], [412, 732, 100], [412, 850, 130], [412, 915, 130]]) {
    expect((await measure(width, height, size)).room, `${width} × ${height}, texte à ${size} %`).toBeGreaterThan(0);
  }
  // Quand la place ne manque pas, le compteur garde 36 % de l'écran ; il en cède à la question sur le chrono.
  expect((await measure(412, 915, 100)).counter).toBeCloseTo(0.36 * 915, 0);
  await chips(page).filter({ hasText: 'Évoli' }).click();
  await expect(page.getByText('Chrono arrêté')).toBeVisible();
  expect((await measure(412, 915, 100)).room, 'question affichée').toBeGreaterThan(0);
});

/** Haut et bas des boutons et du compteur, bas de son dernier texte et de la fiche, haut de la barre du bas, une fois l'écran remis en page. */
const layout = async (page, [width, height, size, wide]) => {
  await page.setViewportSize({ width, height });
  return page.evaluate(async ([percent, spacing]) => {
    Object.assign(document.documentElement.style, { fontSize: `${percent}%`, letterSpacing: spacing });
    await new Promise(done => { requestAnimationFrame(() => requestAnimationFrame(done)); });
    const counter = document.querySelector('[data-counter]');
    const found = [...document.querySelectorAll('button')].find(b => b.textContent.includes('Shiny trouvé'));
    const box = el => el.getBoundingClientRect();
    return {
      buttons: box(found).top, buttonsEnd: box(found).bottom, bar: box(document.querySelector('nav[aria-label="Navigation principale"]')).top,
      text: box(counter.lastElementChild).bottom, counter: box(counter).top, counterEnd: box(counter).bottom, card: box(counter.previousElementSibling).bottom
    };
  }, [size, wide ? '0.08em' : '']);
};

test('Compteur : il prend la place qui reste, et aucun bouton ne couvre ses textes ni la fiche', async ({ page, seed }) => {
  const phases = [{ count: 212, at: 1 }];
  const bonus = { method: 'sv_wild', count: 247, opts: { outbreak: true, sparkling: 3 } };
  await seed({
    hunts: [hunt('h1', '443', { ...bonus, phases }), hunt('h2', '447', { game: 'usum', count: 614, phases }), hunt('h3', '133', { ...bonus, idleMs: 3600000 })],
    ui: { activeHuntId: 'h1' }
  });
  await page.goto('/?tab=hunts');
  // `wide` : police large, comme certains téléphones en proposent ; les textes de la fiche passent sur plus de lignes.
  const phones = [[360, 740, 100, true], [412, 732, 100, true], [412, 850, 130], [412, 915, 130], [360, 640, 100]];
  const check = async screen => {
    const { buttons, text, counter, card } = await layout(page, screen);
    expect(buttons, `textes du compteur, ${screen}`).toBeGreaterThanOrEqual(text);
    expect(counter, `fiche, ${screen}`).toBeGreaterThanOrEqual(card);
  };
  for (const name of ['Griknot', 'Riolu']) {
    await chips(page).filter({ hasText: name }).click();
    for (const screen of phones) await check(screen);
  }
  // En paysage, ou quand la question sur le chrono prend la place, les boutons restent sous le compteur.
  for (const screen of [[740, 360, 100], [915, 412, 100]]) await check(screen);
  await page.setViewportSize({ width: 412, height: 915 });
  await chips(page).filter({ hasText: 'Évoli' }).click();
  await expect(page.getByText('Chrono arrêté')).toBeVisible();
  for (const screen of phones) await check(screen);
});

test('Nom très long : le compteur se lit en entier, et « Shiny trouvé ! » reste au-dessus de la barre du bas tant qu\'il tient', async ({ page, seed }) => {
  const phases = [{ count: 1234, at: 1 }, { count: 2468, at: 2 }];
  await seed({
    hunts: [
      hunt('h1', 'v-alcremie-caramel-swirl-strawberry-sweet', { game: 'swsh', method: 'masuda', count: 12345, step: 5, phases }),
      hunt('h2', 'v-lycanroc-midnight', { game: 'usum', method: 'sos', count: 31, phases })
    ],
    ui: { activeHuntId: 'h1' }
  });
  await page.goto('/?tab=hunts');
  for (const name of ['Charmilly', 'Lougaroc']) {
    await chips(page).filter({ hasText: name }).click();
    await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
    for (const screen of [[360, 740, 100], [412, 732, 100], [393, 851, 115], [412, 915, 100], [412, 915, 130]]) {
      const { buttons, buttonsEnd, bar, text } = await layout(page, screen);
      expect(buttons, `${name}, textes du compteur, ${screen}`).toBeGreaterThanOrEqual(text);
      expect(buttonsEnd, `${name}, barre du bas, ${screen}`).toBeLessThanOrEqual(bar);
    }
    // Petit écran et texte très agrandi : plus rien ne tient, les boutons restent sous le compteur au lieu de le couvrir.
    for (const screen of [[360, 640, 130], [360, 740, 130], [412, 732, 130]]) {
      const { buttons, text, counter, card } = await layout(page, screen);
      expect(buttons, `${name}, textes du compteur, ${screen}`).toBeGreaterThanOrEqual(text);
      expect(counter, `${name}, fiche, ${screen}`).toBeGreaterThanOrEqual(card);
    }
  }
});

test('Toutes les hauteurs d\'écran : la rangée du dessous ne mord jamais sur le compteur, même sous une alerte', async ({ page, seed }) => {
  const phases = [{ count: 1234, at: 1 }, { count: 2468, at: 2 }];
  await seed({
    hunts: [
      hunt('h1', '443', { game: 'xy', method: 'radar', count: 41, step: 10, phases }), hunt('h2', '133', { count: 12345, step: 30, phases }),
      hunt('h3', 'v-maushold-family-of-three', { count: 1234567, step: 10, phases })
    ],
    ui: { activeHuntId: 'h1' }
  });
  await page.goto('/?tab=hunts');
  const check = async label => {
    for (const [width, size] of [[360, 100], [360, 130], [412, 100], [412, 130]]) for (let height = 575; height <= 935; height += 45) {
      const { buttons, text, counter, counterEnd, card } = await layout(page, [width, height, size, size === 130]);
      const screen = `${label}, ${width} × ${height}, texte à ${size} %`;
      expect(buttons, `${screen} : rangée`).toBeGreaterThanOrEqual(counterEnd - 0.5);
      expect(text, `${screen} : textes`).toBeLessThanOrEqual(counterEnd + 0.5);
      expect(counter, `${screen} : fiche`).toBeGreaterThanOrEqual(card);
    }
  };
  for (const name of ['Griknot', 'Évoli', 'Famignol']) {
    await chips(page).filter({ hasText: name }).click();
    await expect(page.getByRole('heading', { name: new RegExp(name) })).toBeVisible();
    await check(name);
  }
  // Une alerte en haut de l'écran prend de la place à tout le reste : sur le téléphone visé, tout tient encore.
  await page.evaluate(() => { Storage.prototype.setItem = () => { throw new DOMException('plein', 'QuotaExceededError'); }; });
  await page.locator('[data-counter]').click();
  await expect(page.getByRole('alert')).toContainText('Tes changements ne s\'enregistrent plus');
  await check('alerte');
  await chips(page).filter({ hasText: 'Griknot' }).click();
  // Ordinateur : pas de barre du bas, sa place revient au compteur.
  const wide = await layout(page, [1366, 768, 100]);
  expect(768 - wide.buttonsEnd).toBeGreaterThanOrEqual(0);
  expect(768 - wide.buttonsEnd).toBeLessThanOrEqual(24);
  const { buttonsEnd, bar } = await layout(page, [412, 915, 100]);
  expect(buttonsEnd).toBeLessThanOrEqual(bar);
});
