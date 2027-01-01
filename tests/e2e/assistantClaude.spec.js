import { CLAUDE_KEY, claude, fakeClaude } from './fakeClaude.js';
import { test, expect } from './fixtures.js';
import { cutTexts, smallTargets } from './measure.js';

const sheet = page => page.getByRole('dialog', { name: 'Assistant', exact: true });
const open = page => page.getByRole('button', { name: 'Assistant de chasse' }).click();
const field = page => page.getByLabel('Message pour l\'assistant');
async function ask(page, text) {
  await field(page).fill(text);
  await page.getByRole('button', { name: 'Envoyer' }).click();
}
/** Ce qui dépasse du panneau, à part les tableaux : eux défilent dans leur cadre. */
const overflowing = page => page.evaluate(() => [...document.querySelectorAll('[aria-label="Assistant"] *')]
  .filter(el => !el.closest('.overflow-x-auto') && el.getBoundingClientRect().right > 412.5).map(el => el.tagName));
/** Ce que Claude a reçu à la question n° `n` : un texte par message. */
const received = (page, n) => page.evaluate(i => window.claude.calls[i - 1].body.messages.map(m => `${m.role}: ${typeof m.content === 'string' ? m.content : m.content.map(b => b.text ?? b.type).join(' + ')}`), n);

/** Double appui du doigt au même endroit : le second tombe sur le bouton qui a pris la place du premier. */
async function doubleTap(page, button, side = 0.5) {
  await button.click({ trial: true }); // attend qu'il soit actif et que le panneau ait fini de glisser
  const { x, y, width, height } = await button.boundingBox();
  const tap = () => page.touchscreen.tap(x + width * side, y + height / 2);
  await tap();
  await page.waitForTimeout(120);
  await tap();
}

test.beforeEach(async ({ page, seed }) => {
  await fakeClaude(page);
  await seed(CLAUDE_KEY);
  await page.goto('/');
});

test('Arrêter puis continuer : l\'assistant sait où il en était', async ({ page }) => {
  await open(page);
  await ask(page, 'Où est Pikachu ?');
  await claude(page, 1, [['say', 'Pikachu se trouve ']]);
  await expect(sheet(page).getByText('Pikachu se trouve')).toBeVisible();
  await page.getByRole('button', { name: 'Arrêter' }).click();
  await expect(sheet(page).getByText('Réponse arrêtée.')).toBeVisible();
  await expect(sheet(page).getByText(/jetons/)).toBeVisible();
  await page.getByRole('button', { name: 'Continuer la réponse' }).click();
  await claude(page, 2, [['say', 'dans la **Forêt de Jade**.'], ['finish']]);
  await expect(sheet(page).getByText('Forêt de Jade')).toBeVisible();
  await expect(sheet(page).getByText(/^1\srequête · 12\s400\sjetons · ≈\s0,0\d\d\s\$$/)).toBeVisible();
  expect(await received(page, 2)).toEqual(['user: Où est Pikachu ?', 'assistant: Pikachu se trouve', expect.stringMatching(/interrompue[\s\S]* \+ Continue ta réponse\.$/)]);
});

test('App fermée pendant une réponse : la question et le début de réponse sont encore là', async ({ page }) => {
  await open(page);
  await ask(page, 'Où est Pikachu ?');
  await claude(page, 1, [['say', 'Pikachu se trouve ']]);
  await expect(sheet(page).getByText('Pikachu se trouve')).toBeVisible();
  await page.reload();
  await open(page);
  await expect(sheet(page).getByText('Où est Pikachu ?')).toBeVisible();
  await expect(sheet(page).getByText('Pikachu se trouve')).toBeVisible();
  await expect(sheet(page).getByText('Réponse interrompue : l\'app a été fermée.')).toBeVisible();
});

test('Connexion coupée : message clair, et « Réessayer » repose la question', async ({ page, context }) => {
  await open(page);
  await ask(page, 'Où est Pikachu ?');
  await claude(page, 1, [['say', 'Pikachu'], ['drop']]);
  await expect(sheet(page).getByText(/Connexion coupée/)).toBeVisible();
  const retry = page.getByRole('button', { name: 'Réessayer' });
  await context.setOffline(true);
  await expect(retry).toBeDisabled();
  await context.setOffline(false);
  await retry.click();
  await claude(page, 2, [['say', 'Forêt de Jade.'], ['finish']]);
  await expect(sheet(page).getByText('Forêt de Jade.')).toBeVisible();
  await expect(sheet(page).getByText(/Connexion coupée/)).toHaveCount(0);
  await expect(sheet(page).getByText('Où est Pikachu ?')).toHaveCount(1);
  expect(await page.evaluate(() => window.claude.calls.length)).toBe(2);
  expect(await received(page, 2)).toEqual(await received(page, 1));
});

test('Réponse longue : on peut remonter lire le début pendant qu\'elle arrive', async ({ page }) => {
  await open(page);
  await ask(page, 'Raconte');
  const paragraphs = n => Array.from({ length: n }, (_, i) => `Paragraphe ${i} : une phrase assez longue pour occuper deux lignes à l'écran du téléphone.`).join('\n\n');
  await claude(page, 1, [['say', paragraphs(20)]]);
  await expect(sheet(page).getByText('Paragraphe 19')).toBeVisible();
  const place = () => sheet(page).locator('.overflow-y-auto').evaluate(el => ({ top: el.scrollTop, bottom: el.scrollHeight - el.clientHeight - el.scrollTop }));
  await expect.poll(async () => (await place()).bottom).toBeLessThan(2);
  expect((await place()).top).toBeGreaterThan(400);

  // Vrai geste du doigt, pendant que le texte continue d'arriver.
  const cdp = await page.context().newCDPSession(page);
  await page.evaluate(() => { window.timer = setInterval(() => window.claude.say(' Encore un peu de texte qui arrive.\n\n'), 40); });
  const touch = (type, y) => cdp.send('Input.dispatchTouchEvent', { type, touchPoints: type === 'touchEnd' ? [] : [{ x: 200, y }] });
  await touch('touchStart', 300);
  for (let y = 320; y <= 700; y += 20) { await touch('touchMove', y); await page.waitForTimeout(16); }
  const during = await place();
  await touch('touchEnd');
  await page.waitForTimeout(600);
  const after = await place();
  await page.evaluate(() => clearInterval(window.timer));
  expect(during.bottom).toBeGreaterThan(200);
  expect(after.top).toBeLessThan(during.top + 5);

  // Une nouvelle question ramène en bas.
  await claude(page, 1, [['finish']]);
  await ask(page, 'Et ensuite ?');
  await expect.poll(async () => (await place()).bottom).toBeLessThan(2);
  await claude(page, 2, [['say', paragraphs(5)], ['finish']]);
  await expect(sheet(page).getByText('Paragraphe 4').last()).toBeVisible();
  await expect.poll(async () => (await place()).bottom).toBeLessThan(2);

  // Clavier ouvert, puis zone de saisie agrandie : la fin de la réponse reste visible.
  await page.setViewportSize({ width: 412, height: 500 });
  await field(page).fill('Une question\nsur\nplusieurs\nlignes\nencore');
  await expect.poll(async () => (await place()).bottom).toBeLessThan(2);
});

test('Capture dictée : rien n\'est écrit avant « Enregistrer », et « Annuler » l\'efface', async ({ page }) => {
  await open(page);
  await ask(page, 'J\'ai eu Évoli en 312 œufs dans Violet, dans une Hyper Ball !');
  await claude(page, 1, [['use', 'proposer_capture', { pokemon: 'Évoli', jeu: 'Violet', methode: 'masuda', rencontres: 312, ball: 'Hyper Ball', surnom: 'Rex' }]]);
  await claude(page, 2, [['say', 'Bravo ! Appuie sur « Enregistrer ».'], ['finish']]);
  await expect(sheet(page).getByText('Évoli « Rex »')).toBeVisible();
  await expect(sheet(page).getByText(/^312\sœufs · /)).toBeVisible();
  await expect(sheet(page).getByText('Hyper Ball', { exact: true })).toBeVisible();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches') || '[]'));
  await page.waitForTimeout(400);
  expect(await saved()).toEqual([]);
  const save = page.getByRole('button', { name: 'Enregistrer', exact: true });
  await save.click();
  await expect(sheet(page).getByText('Capture enregistrée')).toBeVisible();
  await expect.poll(async () => (await saved()).length).toBe(1);
  expect((await saved())[0]).toMatchObject({ key: '133', game: 'sv', method: 'masuda', count: 312, ball: 'hyperball', nickname: 'Rex' });
  // Sur la carte, puis avec le message « Capture enregistrée · Annuler » de l'app.
  for (const cancel of [sheet(page), page.getByRole('status')]) {
    await cancel.getByRole('button', { name: 'Annuler' }).click();
    await expect(sheet(page).getByText('Annulé', { exact: true })).toBeVisible();
    // Un second « Annuler », resté à l'écran, annulerait l'action d'avant.
    await expect(page.getByRole('button', { name: 'Annuler' })).toHaveCount(0);
    await expect(sheet(page).getByText('Capture enregistrée')).toHaveCount(0);
    await expect.poll(async () => (await saved()).length).toBe(0);
    await save.click();
    await expect.poll(async () => (await saved()).length).toBe(1);
  }
});

test('Capture dictée avec son sandwich, ses KO et son sexe : la carte les montre, la capture les garde', async ({ page }) => {
  await open(page);
  await ask(page, 'J\'ai eu Gardevoir femelle après 75 KO dans une apparition massive de Violet, avec un sandwich Brillance');
  await claude(page, 1, [['use', 'proposer_capture', { pokemon: 'Gardevoir', jeu: 'Violet', methode: 'apparition massive', reglages: ['sandwich Brillance'], rencontres: 75, sexe: 'femelle' }]]);
  await claude(page, 2, [['say', 'Bravo !'], ['finish']]);
  await expect(sheet(page).getByText('Gardevoir ♀')).toBeVisible();
  await expect(sheet(page).getByText('Brillance Nv. 3 · Apparition massive')).toBeVisible();
  const rate = (await sheet(page).getByText(/^75\sKO · 1\/\d+ · /).textContent()).match(/1\/(\d+)/)[1];
  await page.getByRole('button', { name: 'Enregistrer', exact: true }).click();
  await expect(sheet(page).getByText('Capture enregistrée')).toBeVisible();
  const saved = () => page.evaluate(() => JSON.parse(localStorage.getItem('shp:catches') || '[]')[0]);
  await expect.poll(saved).toMatchObject({ key: '282', gender: 'f', method: 'sv_wild', opts: { outbreak: true, sparkling: 3 }, count: 75, odds: Number(rate) });
});

test('Double appui sur « Appliquer » : la modification reste faite', async ({ page }) => {
  await open(page);
  await ask(page, 'Crée une liste avec Pikachu');
  await claude(page, 1, [['use', 'proposer_action', { action: 'creer_liste', pokemon: ['Pikachu'], liste: 'Essai' }]]);
  await claude(page, 2, [['say', 'Appuie sur « Appliquer ».'], ['finish']]);
  const lists = () => page.evaluate(() => JSON.parse(localStorage.getItem('shp:lists') || '[]').filter(l => l.name === 'Essai').length);
  const apply = page.getByRole('button', { name: 'Appliquer' });
  const undo = sheet(page).getByRole('button', { name: 'Annuler' });
  await doubleTap(page, apply);
  await expect(undo).toBeEnabled();
  await expect(sheet(page).getByText('Fait', { exact: true })).toBeVisible();
  await expect.poll(lists).toBe(1);
  // Même chose dans l'autre sens : annulée, elle ne se refait pas toute seule.
  await doubleTap(page, undo);
  await expect(apply).toBeEnabled();
  await expect(sheet(page).getByText('Annulé', { exact: true })).toBeVisible();
  await expect.poll(lists).toBe(0);
  // À droite du bouton, c'est « Ignorer » qui arrive sous le doigt : la carte peut encore être appliquée.
  await apply.click();
  await doubleTap(page, undo, 0.8);
  await expect(apply).toBeEnabled();
});

test('Double appui sur « Envoyer » : la réponse arrive ; sur « Arrêter » : la question suivante ne part pas', async ({ page }) => {
  await open(page);
  await field(page).fill('Où est Pikachu ?');
  await doubleTap(page, page.getByRole('button', { name: 'Envoyer' }));
  await claude(page, 1, [['say', 'Forêt de Jade']]);
  await expect(sheet(page).getByText('Forêt de Jade')).toBeVisible();
  await field(page).fill('Et Évoli ?');
  await doubleTap(page, page.getByRole('button', { name: 'Arrêter' }));
  await expect(sheet(page).getByText('Réponse arrêtée.')).toBeVisible();
  await expect(page.getByRole('button', { name: 'Envoyer' })).toBeEnabled();
  await expect(field(page)).toHaveValue('Et Évoli ?');
  expect(await page.evaluate(() => window.claude.calls.length)).toBe(1);
});

test('Nouvelle conversation : demande confirmation avant d\'effacer', async ({ page }) => {
  await open(page);
  await ask(page, 'Bonjour');
  await claude(page, 1, [['say', 'Salut, prêt à chasser ?'], ['finish']]);
  await expect(sheet(page).getByText('Salut, prêt à chasser ?')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle conversation' }).click();
  await page.getByRole('button', { name: 'Garder' }).click();
  await expect(sheet(page).getByText('Salut, prêt à chasser ?')).toBeVisible();
  await page.getByRole('button', { name: 'Nouvelle conversation' }).click();
  await page.getByRole('button', { name: 'Effacer', exact: true }).click();
  await expect(sheet(page).getByText('Salut, prêt à chasser ?')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Qu\'est-ce que je chasse ce soir ?' })).toBeVisible();
});

test('Réponse mise en forme : listes, tableau et liens tiennent dans l\'écran', async ({ page }) => {
  await open(page);
  await ask(page, 'Que chasser ?');
  await claude(page, 1, [['say', '1. **Ponchiot**\n   - Taux : 1/95\n\n2. **Lucario**\n\n| Jeu | Méthode | Taux avec le Charme Chroma | Durée moyenne estimée |\n|---|---|---|---|\n| XY | PokéRadarSansEspacesTrèsLong | 1/95 | 1 h |\n\nhttps://www.serebii.net/une-adresse-vraiment-tres-longue/qui-depasse/largement/la-largeur-de-l-ecran.shtml'], ['finish']]);
  await expect(sheet(page).locator('ol > li')).toHaveCount(2);
  await expect(sheet(page).locator('ol > li').nth(1)).toHaveJSProperty('value', 2);
  await expect(sheet(page).getByRole('table')).toBeVisible();
  const link = sheet(page).getByRole('link', { name: /serebii/ });
  await expect(link).toHaveAttribute('rel', 'noopener noreferrer');
  expect(await overflowing(page)).toEqual([]);
});

test('Cartes, sources et longue erreur : rien ne dépasse, tout se touche au pouce (44 px)', async ({ page }) => {
  const long = 'x'.repeat(150);
  const cards = [
    { type: 'hunt', key: '25', cfg: { game: 'xy', method: 'radar', opts: {}, charm: true }, confirmed: false, label: `Une phrase courte ${long}` },
    { type: 'capture', key: '133', extra: { game: 'sv', method: 'sv_wild', opts: { sparkling: 3, outbreak: true, eventBoost: true }, odds: 1024, gender: 'f', count: 31200, date: '2026-10-08', timestamp: 1, nickname: 'W'.repeat(40) }, warnings: ['Vérifie le jeu : Violet.'], label: null },
    { type: 'capture', key: '133', extra: { game: 'sv', method: 'masuda', date: '', timestamp: 0 }, warnings: [], label: null, status: 'done' },
    { type: 'change', kind: 'creer_liste', keys: ['1', '4', '7', '25', '133', '150', '151', '152', '155', '158', '249'], name: 'M'.repeat(40), emoji: '🗼', label: null, status: 'undone' }
  ];
  await page.evaluate(items => localStorage.setItem('shp:ai-chat', JSON.stringify({ provider: 'claude', model: 'claude-opus-5-5', webSearch: true, tools: '', system: '', sent: {}, native: [], items })), [
    { role: 'user', text: `Quoi de neuf ? ${long}` },
    { role: 'assistant', id: 'a', text: 'Voici.', actions: cards, sources: [{ url: 'https://www.pokemon.com/fr/actus', title: 'Un titre de page bien trop long pour tenir sur une seule ligne' }, { url: 'https://www.serebii.net/', title: null }] },
    { role: 'user', text: 'Et demain ?' },
    { role: 'assistant', id: 'b', text: '', error: `Erreur : ${long}` }
  ]);
  await page.reload();
  await open(page);
  await expect(sheet(page).getByText(/^Erreur\u00a0: x/)).toBeVisible();
  await expect(sheet(page).getByRole('link')).toHaveCount(2);
  await expect(sheet(page).getByRole('button', { name: 'Enregistrer', exact: true })).toHaveCount(1);
  expect(await overflowing(page)).toEqual([]);
  expect(await smallTargets(page)).toEqual([]);
});

test('Cartes : noms, façon de chasser et boutons en entier, même en texte agrandi à 130 %', async ({ page }) => {
  await page.evaluate(actions => localStorage.setItem('shp:ai-chat', JSON.stringify({ provider: 'claude', model: '', webSearch: true, tools: '', system: '', sent: {}, native: [], items: [{ role: 'user', text: 'Alors ?' }, { role: 'assistant', id: 'a', text: 'Voici.', actions }] })), [
    { type: 'hunt', key: '128-paldea-aqua', cfg: { game: 'sv', method: 'sv_wild', opts: { sparkling: 3, outbreak: true }, charm: true }, way: 'Apparition massive (60 KO) + sandwich Brillance Nv. 3', versions: ['Violet'], confirmed: true, label: 'Le meilleur taux pour toi.' },
    { type: 'capture', key: '128-paldea-aqua', extra: { game: 'sv', method: 'masuda', date: '', timestamp: 0 }, warnings: [], label: null }
  ]);
  await page.reload();
  await open(page);
  await expect(sheet(page).getByText('Tauros de Paldea (Aquatique)')).toHaveCount(2);
  await expect(sheet(page).getByText(/Apparition massive \(60\sKO\) \+ sandwich Brillance Nv\. 3 · Charme Chroma/)).toBeVisible();
  for (const size of ['100%', '130%']) {
    await page.evaluate(s => { document.documentElement.style.fontSize = s; }, size);
    expect(await cutTexts(sheet(page).locator('.truncate, button')), size).toEqual([]);
    expect(await overflowing(page), size).toEqual([]);
  }
});

test('Modèles Claude : lus avec la clé, sans changer le choix de l\'utilisateur', async ({ page }) => {
  await open(page);
  await page.getByRole('button', { name: 'Réglages de l\'assistant' }).click();
  const settings = page.getByRole('dialog', { name: 'Réglages de l\'assistant' });
  await expect(settings.getByRole('button', { name: /Claude Opus 9/ })).toBeVisible();
  await expect(settings.getByRole('button', { name: /Claude Opus 5\.5/ })).toHaveAttribute('aria-pressed', 'true');
  await expect(settings.getByRole('button', { name: /Claude Opus 5\.5/ })).toContainText('un modèle plus récent existe');
  await settings.getByRole('button', { name: /Claude Opus 9/ }).click();
  await page.goBack();
  await expect(sheet(page).getByText('Claude · Claude Opus 9')).toBeVisible();
  await ask(page, 'Bonjour');
  await claude(page, 1, [['say', 'Salut !'], ['finish']]);
  expect(await page.evaluate(() => window.claude.calls[0].body.model)).toBe('claude-opus-9');
  // Tarif inconnu de l'app : pas de coût inventé.
  await expect(sheet(page).getByText(/12\s400\sjetons$/)).toBeVisible();
});
