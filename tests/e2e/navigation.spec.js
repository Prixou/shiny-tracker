import { test, expect, sampleCatches, TODAY } from './fixtures.js';

// Onglets gardés en mémoire, « Lancer la chasse » depuis n'importe quel panneau, raccourcis de l'icône.

const tab = (page, name) => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name });
const scrollY = page => page.evaluate(() => Math.round(window.scrollY));
const dialogs = page => page.getByRole('dialog');
const counter = page => page.getByRole('button', { name: /^Ajouter 1 / });
const hunt = extra => ({
  id: 'h1', targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 12, step: 1, phases: [],
  elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 1, finishedAt: null, notes: '', ...extra
});

/** Défile jusqu'à la hauteur voulue : la liste se charge au fur et à mesure. */
async function scrollTo(page, y) {
  await expect(async () => {
    await page.evaluate(to => window.scrollTo(0, to), y);
    expect(await scrollY(page)).toBe(y);
  }).toPass();
}

test('Onglets : recherche, filtres et position retrouvés ; toucher l\'onglet affiché remonte en haut', async ({ page, seed }) => {
  await seed({ catches: sampleCatches([{ key: '25', nickname: 'Éclair' }, { key: '133' }, { key: '1' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Manquants' }).click();
  await scrollTo(page, 6000); // au-delà des premières cartes chargées
  await tab(page, 'Journal').click();
  expect(await scrollY(page)).toBe(0);
  const search = page.getByLabel('Rechercher dans le journal');
  await search.fill('éclair');
  await expect(page.getByRole('button', { name: /Évoli/ })).toHaveCount(0);
  await tab(page, 'Pokédex').click();
  await expect(page.getByRole('tab', { name: 'Manquants' })).toHaveAttribute('aria-selected', 'true');
  expect(await scrollY(page)).toBe(6000);
  await tab(page, 'Journal').click();
  await expect(search).toHaveValue('éclair');
  await page.goBack();
  await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
  await expect.poll(() => scrollY(page)).toBe(6000);
  await tab(page, 'Pokédex').click();
  await expect.poll(() => scrollY(page)).toBe(0);

  await page.getByLabel('Rechercher un Pokémon').fill('mia');
  await tab(page, 'Stats').click();
  await tab(page, 'Pokédex').click();
  await expect(page.getByLabel('Rechercher un Pokémon')).toHaveValue('mia');
  await expect(page.getByRole('button', { name: /^Miaouss, / }).first()).toBeVisible();
});

test('Onglet gardé en mémoire : à jour des captures faites ailleurs, et rouvert avec le filtre choisi dans un tuto', async ({ page, seed }) => {
  await seed({ settings: { myGames: ['sv'] } });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('pikachu');
  await tab(page, 'Outils').click();
  await page.getByRole('tab', { name: 'Tutos' }).click();
  await page.getByRole('button', { name: /Masuda/ }).first().click();
  await dialogs(page).getByRole('button', { name: /^Voir les Pokémon : / }).first().click();
  // Le Pokédex montre les Pokémon du tuto, sans l'ancienne recherche.
  await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
  await expect(page.getByLabel('Rechercher un Pokémon')).toHaveValue('');
  await expect(page.getByRole('button', { name: 'Tout effacer' })).toBeVisible();
  await page.getByRole('button', { name: 'Tout effacer' }).click();
  await page.getByRole('button', { name: 'Marquer Bulbizarre capturé' }).click();
  await tab(page, 'Journal').click();
  await expect(page.getByRole('button', { name: /Bulbizarre/ })).toBeVisible();
  await page.getByRole('button', { name: /^Annuler : Bulbizarre/ }).click();
  await tab(page, 'Pokédex').click();
  await expect(page.getByRole('button', { name: 'Marquer Bulbizarre capturé' })).toBeVisible();
});

/** Touche le premier « Chasser … » du panneau et renvoie le nom du Pokémon. */
async function chase(page) {
  const button = dialogs(page).getByRole('button', { name: /^Chasser / }).first();
  const name = (await button.getAttribute('aria-label')).replace('Chasser ', '');
  await button.click();
  return name;
}

/** Ouvre « Nouvelle chasse » par-dessus un autre panneau ; renvoie le nom du Pokémon. */
const LAUNCHERS = {
  'la Banque': async page => {
    await page.goto('/');
    await page.getByRole('button', { name: /^Banque : J-/ }).click();
    return chase(page);
  },
  'l\'assistant': async page => {
    await page.goto('/');
    await page.getByRole('button', { name: 'Assistant de chasse' }).click();
    await dialogs(page).getByRole('button', { name: 'Chasser' }).click();
    return 'Ursaring';
  },
  'une zone de la carte': async page => {
    await page.goto('/?tab=tools');
    await page.locator('main li button').first().click();
    return chase(page);
  }
};
for (const [from, open] of Object.entries(LAUNCHERS)) {
  test(`« Lancer la chasse » depuis ${from} : tout se ferme et le compteur est là`, async ({ page, seed }) => {
    await seed({
      hunts: [hunt()], settings: { myGames: ['sv', 'xy'] },
      ai: { provider: 'gemini', keys: { gemini: 'AIza-test' }, models: {}, webSearch: true },
      'ai-chat': { native: [], items: [{ role: 'user', text: 'Une idée ?' }, { role: 'assistant', text: 'Ursaking.', actions: [{ type: 'hunt', key: '217', cfg: { game: 'sv', method: 'sv_wild', opts: { outbreak: true }, charm: true }, label: 'Apparition massive' }] }] }
    });
    await page.clock.setFixedTime(TODAY);
    const name = await open(page);
    await page.getByRole('dialog', { name: 'Nouvelle chasse' }).getByRole('button', { name: 'Lancer la chasse' }).click();
    await expect(dialogs(page)).toHaveCount(0);
    await expect(page.getByRole('heading', { name, level: 2 })).toBeVisible();
    await expect(counter(page)).toBeInViewport();
    await counter(page).click(); // rien par-dessus
    await expect(counter(page)).toContainText('1');
    // Une seule étape : retour au Pokédex, sans repasser par les panneaux fermés.
    await page.goBack();
    await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
    await expect(dialogs(page)).toHaveCount(0);
  });
}

test('« Chasse en cours » dans une fiche ouverte depuis la Banque montre son compteur', async ({ page, seed }) => {
  await page.clock.setFixedTime(TODAY);
  await seed({ settings: { myGames: ['xy', 'bw'] } });
  await page.goto('/');
  await page.getByRole('button', { name: /^Banque : J-/ }).click();
  const name = await chase(page);
  await page.getByRole('button', { name: 'Lancer la chasse' }).click();
  await tab(page, 'Pokédex').click();
  await page.getByRole('button', { name: /^Banque : J-/ }).click();
  await dialogs(page).getByRole('button', { name: new RegExp(`^${name}`) }).first().click();
  await page.getByRole('dialog', { name }).getByRole('button', { name: /Chasse en cours/ }).click();
  await expect(dialogs(page)).toHaveCount(0);
  await expect(counter(page)).toBeInViewport();
});

test('« Félicitations ! » : le bouton retour la ferme sans quitter l\'app', async ({ page, seed }) => {
  await seed({ hunts: [hunt()], ui: { activeHuntId: 'h1' } });
  await page.goto('/?tab=hunts');
  await page.getByRole('button', { name: /Shiny trouvé/ }).click();
  await page.getByRole('button', { name: 'Enregistrer la capture' }).click();
  await expect(page.getByText('Félicitations !')).toBeVisible();
  await page.goBack();
  await expect(page.getByText('Félicitations !')).toHaveCount(0);
  await expect(tab(page, 'Chasses')).toHaveAttribute('aria-current', 'page');
});

test('Raccourcis de l\'icône : le bon écran s\'ouvre, l\'adresse est nettoyée, un rechargement garde l\'onglet', async ({ page }) => {
  await page.goto('/?tab=hunts&ouvrir=ce-soir');
  await expect(page.getByRole('dialog', { name: 'Que chasser ce soir ?' })).toBeVisible();
  expect(new URL(page.url()).search).toBe('');
  await page.goBack();
  await expect(dialogs(page)).toHaveCount(0);
  await expect(tab(page, 'Chasses')).toHaveAttribute('aria-current', 'page');
  await tab(page, 'Journal').click();
  await page.reload();
  await expect(tab(page, 'Journal')).toHaveAttribute('aria-current', 'page');
  await expect(dialogs(page)).toHaveCount(0);

  await page.goto('/?tab=hunts&ouvrir=nouvelle-chasse');
  await expect(page.getByRole('dialog', { name: 'Nouvelle chasse' })).toBeVisible();
  await page.reload();
  await expect(tab(page, 'Chasses')).toHaveAttribute('aria-current', 'page');
  await expect(dialogs(page)).toHaveCount(0);
});

test('Raccourcis de l\'icône : chacun de ceux du manifeste ouvre ce que dit son nom', async ({ page }) => {
  await page.goto('/');
  const shortcuts = await page.evaluate(async () => {
    const link = document.querySelector('link[rel="manifest"]').href;
    const { shortcuts } = await (await fetch(link)).json();
    // Adresses relatives au manifeste ; l'icône doit exister.
    return Promise.all(shortcuts.map(async s => ({
      name: s.name.replace(/\s+/g, ' '),
      url: new URL(s.url, link).href,
      icon: (await fetch(new URL(s.icons[0].src, link))).headers.get('content-type')
    })));
  });
  // Android n'affiche que les trois premiers.
  const expected = {
    'Compteur de chasse': ['Chasses', null],
    'Que chasser ce soir ?': ['Chasses', 'Que chasser ce soir ?'],
    'Nouvelle chasse': ['Chasses', 'Nouvelle chasse'],
    'Pokédex shiny': ['Pokédex', null]
  };
  expect(shortcuts.map(s => s.name)).toEqual(Object.keys(expected));
  for (const { name, url, icon } of shortcuts) {
    const [shownTab, panel] = expected[name];
    expect(icon).toBe('image/png');
    await page.goto(url);
    await expect(tab(page, shownTab)).toHaveAttribute('aria-current', 'page');
    if (panel) await expect(page.getByRole('dialog', { name: panel })).toBeVisible();
    else await expect(dialogs(page)).toHaveCount(0);
  }
});
