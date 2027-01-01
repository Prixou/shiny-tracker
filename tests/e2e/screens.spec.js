import { test, expect, linked } from './fakeCloud.js';
import { CLAUDE_KEY, fakeClaude } from './fakeClaude.js';
import { sampleCatches, TODAY } from './fixtures.js';
import { headingJumps, paleTexts, smallTargets, squashedIcons } from './measure.js';

// Chaque écran, au pouce et en plein jour : zones à toucher d'au moins 44 px, contraste suffisant (et, comme partout,
// ni erreur ni défilement horizontal). Un nouvel écran s'ajoute à la liste.

const dialog = page => page.getByRole('dialog').last();
const button = (page, name) => page.getByRole('button', { name });
const hunt = (id, targetId, extra) => ({
  id, targetId, game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 1700, step: 1, elapsedMs: 5_400_000,
  phases: [{ key: '25', count: 41, at: TODAY.getTime() - 86_400_000, note: 'mauvais sexe' }], startedAt: null, status: 'active',
  createdAt: 1, updatedAt: 1, finishedAt: null, notes: '', ...extra
});
const collection = {
  hunts: [hunt('h1', '92'), hunt('h2', '94', { game: 'xy', method: 'radar', createdAt: 2 }), hunt('h3', '1', { status: 'done', finishedAt: TODAY.getTime() })],
  catches: sampleCatches([
    { key: '92', nickname: 'Brume', gender: 'f', method: 'masuda', count: 812, odds: 512, nature: 'Timide' }, { key: '1' },
    { key: '148', game: 'usum', method: 'sos', count: 2400, odds: 273 }, { key: '148', game: 'usum' }, { key: '716', game: 'za', method: 'event', provisional: true },
    { key: '150', method: 'event', provisional: true },
    { key: '133', dateUnknown: true, date: '', timestamp: 0 }, { key: '37-alola', game: 'sm' }
  ], TODAY.getTime()),
  wishlist: { 149: true },
  lists: [{ id: 'l1', name: 'À faire en Z-A avant la fin de l\'été', emoji: '📌', keys: { 92: true, 149: true }, updatedAt: 1 }, { id: 'l2', name: 'Préférés', emoji: '❤️', keys: {}, updatedAt: 1 }],
  settings: { myGames: ['sv', 'xy', 'usum'], defaultGame: 'sv' },
  ui: { activeHuntId: 'h1' }
};

const FILTERS = { regions: ['kanto'], types: ['electric'], game: 'mine' };
/** Appareil déjà synchronisé avec le faux cloud. */
const SYNCED = { userId: '11111111-1111-4111-8111-111111111111', remoteStamp: 5, pushedStamp: 0 };

const openSheet = async (page, name) => {
  await page.getByLabel('Rechercher un Pokémon').fill(name);
  await page.getByRole('button', { name: new RegExp(`^${name}, `) }).first().click();
};
const density = async (page, name) => {
  await page.getByLabel('Tri et affichage').click();
  await dialog(page).getByRole('tab', { name }).click();
  await page.goBack();
  await expect(page.getByRole('dialog')).toHaveCount(0);
};
const loaded = (page, text) => expect(page.locator('main')).toContainText(text);
const openAssistant = page => button(page, 'Assistant de chasse').click();
const choose = (page, content) => page.getByLabel('Fichier de sauvegarde').setInputFiles({ name: 'sauvegarde.json', mimeType: 'text/plain', buffer: Buffer.from(content) });

/** Conversation déjà commencée : une carte de chaque sorte, des sources, et une réponse interrompue. */
const CHAT = {
  provider: 'claude', model: 'claude-opus-5-5', webSearch: true, tools: '', system: '', sent: {}, native: [],
  items: [
    { role: 'user', text: 'Que chasser ce soir ?' },
    { role: 'assistant', id: 'a', text: '**Ponchiot** en X / Y :\n\n1. Chaîne de 40 au `Poké Radar`\n2. Taux : 1/95\n\n| Jeu | Taux |\n|---|---|\n| XY | 1/95 |\n\nVoir https://www.pokepedia.fr', actions: [
      { type: 'hunt', key: '64', evolveTo: '65', cfg: { game: 'xy', method: 'radar', opts: {}, charm: true }, confirmed: false, label: 'Chaîne de 40' },
      { type: 'capture', key: '133', extra: { game: 'sv', method: 'sv_wild', opts: { sparkling: 3, outbreak: true }, odds: 512, gender: 'f', count: 75, date: '2026-10-08', timestamp: 1, nickname: 'Rex' }, warnings: ['Vérifie le jeu : Violet.'], label: null },
      { type: 'capture', key: '1', extra: { game: 'sv', method: 'masuda', date: '', timestamp: 0 }, warnings: [], label: null, status: 'done' },
      { type: 'change', kind: 'creer_liste', keys: ['1', '4', '7'], name: 'Starters', emoji: '🗼', label: 'Les trois premiers', status: 'undone' },
      { type: 'change', kind: 'ajouter_objectifs', keys: ['151'], label: null, status: 'dismissed' }
    ], sources: [{ url: 'https://www.pokepedia.fr/', title: 'Poképédia' }], usage: { input: 3000, cacheRead: 9000, output: 400, requests: 1, model: 'claude-opus-5-5' } },
    { role: 'note', text: 'Nouvelle conversation : la précédente était trop longue' },
    { role: 'user', text: 'Et demain ?' },
    { role: 'assistant', id: 'b', text: 'Demain, ', end: 'stopped' }
  ]
};

/**
 * L'onglet (ou la section d'Outils), puis ce qu'il faut faire pour arriver à l'écran. Sans `panel: false`, un panneau
 * est attendu quand il y a quelque chose à toucher. `storage` : autre stockage local (assistant, compte cloud) ;
 * `inCloud` : contenu du cloud ; `before` : à préparer avant d'ouvrir la page.
 */
const SCREENS = {
  'Pokédex': { tab: 'dex', panel: false, open: page => loaded(page, /Banque\s: J-/) },
  'Pokédex, affichage compact': { tab: 'dex', panel: false, open: page => density(page, 'Compacte') },
  'Pokédex, grandes cartes': { tab: 'dex', panel: false, open: page => density(page, 'Grande') },
  'Pokédex filtré': { tab: 'dex', panel: false, ui: { dexFilters: FILTERS }, open: page => expect(button(page, /^Pikachu, /).first()).toBeVisible() },
  'Pokédex, filtres': { tab: 'dex', ui: { dexFilters: FILTERS }, open: page => page.getByLabel(/^Filtres/).click() },
  'Pokédex, tri': { tab: 'dex', open: page => page.getByLabel('Tri et affichage').click() },
  'Pokédex, provisoires à remplacer': { tab: 'dex', open: page => button(page, /^2 provisoires/).click() },
  'fiche capturée': { tab: 'dex', open: async page => {
    await openSheet(page, 'Draco');
    await expect(dialog(page)).toContainText('Meilleures options shiny');
    // Les deux exemplaires et tous leurs détails.
    const closed = dialog(page).locator('section', { hasText: /^Mes exemplaires/ }).locator('button[aria-expanded="false"]');
    while (await closed.count()) await closed.first().click();
    await expect(dialog(page).getByLabel('Insigne ou ruban')).toHaveCount(2);
  } },
  'fiche manquante': { tab: 'dex', open: async page => {
    await openSheet(page, 'Dracolosse');
    await expect(dialog(page)).toContainText('Tu as 2 Draco shiny');
    await expect(dialog(page)).toContainText('Meilleures options shiny');
    await button(dialog(page), /autres? méthodes? dans ce jeu/).first().click();
  } },
  'fiche Shiny Lock': { tab: 'dex', open: async page => { await openSheet(page, 'Mew'); await expect(dialog(page)).toContainText(/Fabuleux/); } },
  'plan de la Banque, à faire': { tab: 'dex', open: async page => { await button(page, /^Banque : J-/).click(); await expect(dialog(page)).toContainText('Draco'); } },
  'plan de la Banque, priorités': { tab: 'dex', open: async page => {
    await button(page, /^Banque : J-/).click();
    await expect(dialog(page).getByRole('button', { name: /^Chasser / }).first()).toBeVisible();
  } },
  'journal': { tab: 'journal', panel: false, open: page => loaded(page, 'Brume') },
  'journal, sélection': { tab: 'journal', panel: false, open: async page => {
    await page.getByLabel('Sélectionner plusieurs shiny').click();
    await page.getByRole('main').getByRole('button', { name: /Bulbizarre/ }).first().click();
    await expect(page.getByRole('toolbar', { name: 'Sélection' })).toBeVisible();
  } },
  'journal, modification groupée': { tab: 'journal', open: async page => {
    await page.getByLabel('Sélectionner plusieurs shiny').click();
    await page.getByRole('main').getByRole('button', { name: /Bulbizarre/ }).first().click();
    await page.getByRole('toolbar', { name: 'Sélection' }).getByRole('button', { name: /Modifier/ }).click();
    await button(dialog(page), 'Choisir').click();
  } },
  'journal, dates à corriger': { tab: 'journal', catches: Array.from({ length: 30 }, (_, i) => ({ id: `m${i}`, key: String(i + 1), date: '2026-10-01', timestamp: TODAY.getTime() - 7 * 86_400_000, count: 0, method: 'other', game: '', ball: 'pokeball' })),
    open: page => button(page, /Corrige les dates/).click() },
  'statistiques': { tab: 'stats', panel: false, open: page => loaded(page, 'Par région') },
  'chasse en cours': { tab: 'hunts', panel: false, open: page => expect(button(page, /^Ajouter 1 /).first()).toBeVisible() },
  'chasse à la chaîne': { tab: 'hunts', panel: false, open: async page => {
    await button(page, /^Ectoplasma/).click();
    await expect(page.getByRole('heading', { name: 'Ectoplasma' })).toBeVisible();
  } },
  'nouvelle chasse, choix du Pokémon': { tab: 'hunts', open: page => button(page, 'Nouvelle').click() },
  'nouvelle chasse, réglages': { tab: 'hunts', open: async page => {
    await button(page, 'Nouvelle').click();
    await dialog(page).getByPlaceholder(/Rechercher/).fill('Fantominus');
    await dialog(page).getByRole('button', { name: /Fantominus/ }).first().click();
    await expect(dialog(page).getByRole('region', { name: 'Meilleures options' })).toBeVisible();
  } },
  'paramètres de la chasse': { tab: 'hunts', open: page => button(page, 'Paramètres de la chasse').click() },
  'nouvelle phase': { tab: 'hunts', open: page => page.getByRole('button', { name: 'Phase', exact: true }).click() },
  'shiny trouvé': { tab: 'hunts', open: page => button(page, 'Shiny trouvé !').click() },
  'ajouter du temps': { tab: 'hunts', open: page => button(page, /par durée$/).click() },
  'chasses terminées': { tab: 'hunts', open: page => button(page, /Chasses terminées/).click() },
  'que chasser ce soir ?': { tab: 'hunts', open: async page => {
    await button(page, 'Que chasser ce soir ?').click();
    await expect(dialog(page).getByRole('article').first()).toBeVisible();
    await expect(dialog(page)).toContainText('Sans chasser');
  } },
  'carte': { tool: 'map', panel: false, open: page => loaded(page, /shiny/) },
  'carte, une zone': { tool: 'map', open: async page => {
    await page.getByLabel('Jeu').selectOption('usum');
    await page.getByLabel('Rechercher une zone').fill('Route 1');
    await page.getByRole('main').getByRole('button', { name: /Route 1/ }).first().click();
  } },
  'boîtes': { tool: 'boxes', panel: false, open: page => expect(page.getByRole('region', { name: /^Boîte / })).toBeVisible() },
  'tirage': { tool: 'random', panel: false, open: async page => {
    await expect(page.getByText(/Pokémon possibles$/)).toBeVisible();
    await button(page, 'Lancer le tirage').click();
    await expect(button(page, 'Relancer')).toBeEnabled();
  } },
  'probas': { tool: 'odds', panel: false, open: page => expect(page.getByRole('slider')).toBeVisible() },
  'agenda': { tool: 'agenda', panel: false, open: page => loaded(page, 'Banque Pokémon') },
  'tutos': { tool: 'guides', panel: false, open: page => loaded(page, 'Méthode Masuda') },
  'un tuto': { tool: 'guides', open: async page => {
    await button(page, /Méthode Masuda/).first().click();
    await expect(dialog(page)).toContainText('Pokémon disponibles');
    await expect(dialog(page).getByRole('button', { name: /^Voir les Pokémon/ }).first()).toBeVisible();
  } },
  'recettes de sandwichs': { tool: 'recipes', panel: false, open: page => loaded(page, 'Brillance') },
  'recettes sans Épice secrète': { tool: 'recipes', panel: false, open: page => page.getByRole('tab', { name: /Sans Épice secrète/ }).click() },
  'recettes de donuts': { tool: 'recipes', panel: false, open: page => page.getByRole('tab', { name: /Z-A/ }).click() },
  'réglages': { tool: 'settings', panel: false, open: page => expect(page.getByRole('switch').first()).toBeVisible() },
  'mes listes': { tool: 'settings', open: async page => {
    await button(page, 'Gérer mes listes').click();
    await button(page, 'Renommer Préférés').click();
  } },
  'mes jeux': { tool: 'settings', open: page => button(page, /Mes jeux et Charmes Chroma/).click() },
  'assistant à configurer': { tab: 'dex', open: openAssistant },
  'assistant, questions proposées': { tab: 'dex', storage: CLAUDE_KEY, open: openAssistant },
  'assistant, réponses et cartes': { tab: 'dex', storage: { ...CLAUDE_KEY, 'ai-chat': CHAT }, open: async page => {
    await openAssistant(page);
    await expect(button(dialog(page), 'Continuer la réponse')).toBeVisible();
  } },
  'assistant, effacer la conversation': { tab: 'dex', storage: { ...CLAUDE_KEY, 'ai-chat': CHAT }, open: async page => {
    await openAssistant(page);
    await button(page, 'Nouvelle conversation').click();
  } },
  'réglages de l\'assistant, Gemini': { tab: 'dex', open: async page => {
    await openAssistant(page);
    await button(page, 'Configurer l\'assistant').click();
  } },
  'réglages de l\'assistant, Claude': { tab: 'dex', storage: CLAUDE_KEY, before: fakeClaude, open: async page => {
    await openAssistant(page);
    await button(page, 'Réglages de l\'assistant').click();
    await expect(dialog(page)).toContainText('Claude Opus 9');
  } },
  'données': { tool: 'data', panel: false, open: page => loaded(page, 'Transfert PC') },
  'données, serveur': { tool: 'data', open: page => button(page, 'Configurer le serveur').click() },
  'données, connexion': { tool: 'data', panel: false, storage: linked({ signedIn: false }), open: page => expect(page.getByLabel('Adresse e-mail')).toBeVisible() },
  'données, compte connecté': { tool: 'data', panel: false, storage: linked(), open: page => loaded(page, /Synchronisé/) },
  'données, à décider': { tool: 'data', storage: linked(), inCloud: { catches: sampleCatches([{ key: '7', id: 'pc1' }]) }, open: async page => {
    await page.getByRole('button', { name: 'Décider', exact: true }).click();
    await expect(dialog(page)).toContainText('Que veux-tu garder');
  } },
  'synchro arrêtée': { tab: 'dex', storage: { ...linked({ signedIn: false }), 'cloud-meta': SYNCED }, open: page => button(page, 'Synchro arrêtée').click() },
  'synchro en panne': {
    tab: 'dex', storage: { ...linked(), 'cloud-meta': { ...SYNCED, failingSince: TODAY.getTime() - 1_200_000 } },
    before: (page, cloud) => { cloud.down = true; },
    open: page => button(page, 'Synchro en panne').click({ timeout: 25_000 }) // Supabase insiste 7 s avant de renoncer
  },
  'données illisibles': {
    tab: 'dex', panel: false, before: page => page.addInitScript(() => { for (const key of ['ill:catches', 'ill:settings']) localStorage.setItem(key, '[{'); }),
    open: page => expect(page.getByRole('alert')).toContainText('tes shiny')
  },
  'importer un fichier': { tool: 'data', open: page => choose(page, JSON.stringify({ catches: [...collection.catches, 'illisible'], settings: { myGames: ['za'] } })) },
  'importer un fichier illisible': { tool: 'data', open: page => choose(page, 'pas une sauvegarde') },
  'coller une sauvegarde': { tool: 'data', open: page => page.getByRole('button', { name: 'Coller', exact: true }).click() },
  'QR code de transfert': { tool: 'data', open: page => page.getByRole('button', { name: 'Afficher', exact: true }).click() },
  'points de restauration': { tool: 'data', open: async page => {
    await button(page, 'Effacer mes données').click();
    await button(page, /^Effacer cet appareil/).click();
    await expect(page.getByRole('dialog')).toHaveCount(0);
    await button(page, 'Revenir en arrière').click();
  } },
  'effacer mes données': { tool: 'settings', open: page => button(page, 'Effacer mes données').click() },
  'effacer mes données, compte connecté': { tool: 'data', storage: linked(), open: async page => {
    await loaded(page, /Synchronisé/);
    await button(page, 'Effacer mes données').click();
  } }
};

for (const [name, { tab = 'tools', tool, catches = collection.catches, ui, storage, inCloud, before, panel = true, open }] of Object.entries(SCREENS)) {
  test(`Zones de 44 px et textes lisibles : ${name}`, async ({ page, seed, cloud }) => {
    await page.clock.setFixedTime(TODAY);
    if (inCloud) cloud.put(inCloud);
    await before?.(page, cloud);
    await seed({ ...collection, catches, ui: { ...collection.ui, toolsSection: tool, ...ui }, ...storage });
    await page.goto(`/?tab=${tab}`);
    await open(page);
    if (panel) await expect(dialog(page)).toBeVisible();
    await expect.poll(() => page.evaluate(() => document.getAnimations().filter(a => a.effect.getTiming().iterations !== Infinity).length), 'animations d\'ouverture finies').toBe(0);
    // Seule exception : les 12 barres du graphique des captures par mois, étroites mais hautes de plus de 100 px.
    const small = async () => (await smallTargets(page)).filter(t => !/^\d\d × 1\d\d px : \p{L}+ \d{4}\s: \d+$/u.test(t));
    expect.soft(await small(), 'zones à toucher trop petites').toEqual([]);
    expect.soft(await paleTexts(page), 'textes trop pâles').toEqual([]);
    expect.soft(await headingJumps(page), 'titres qui sautent un niveau').toEqual([]);
    expect.soft(await squashedIcons(page), 'icônes écrasées').toEqual([]);
    // Texte agrandi à 130 %, puis petit téléphone : tout se resserre.
    await page.evaluate(() => { document.documentElement.style.fontSize = '130%'; });
    expect.soft(await squashedIcons(page), 'icônes écrasées, texte à 130 %').toEqual([]);
    await page.evaluate(() => { document.documentElement.style.fontSize = ''; });
    await page.setViewportSize({ width: 360, height: 740 });
    expect.soft(await small(), 'zones à toucher trop petites, 360 px').toEqual([]);
    expect.soft(await squashedIcons(page), 'icônes écrasées, 360 px').toEqual([]);
  });
}
