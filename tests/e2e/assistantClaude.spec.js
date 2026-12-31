import { test, expect } from './fixtures.js';

const MODELS = [
  { id: 'claude-opus-9', display_name: 'Claude Opus 9', created_at: '2026-12-01T00:00:00Z', type: 'model' },
  { id: 'claude-opus-5-5', display_name: 'Claude Opus 5.5', created_at: '2026-09-01T00:00:00Z', type: 'model' },
  { id: 'claude-haiku-5-5', display_name: 'Claude Haiku 5.5', created_at: '2026-09-01T00:00:00Z', type: 'model' }
];

/**
 * Claude simulé dans la page (page.route ne sait pas répondre au fil de l'eau) : chaque question ouvre un flux que le
 * test remplit avec `say`, `use` (outil), `finish` ou `drop` (coupure).
 */
async function fakeClaude(page) {
  await page.addInitScript(models => {
    const real = window.fetch;
    const encoder = new TextEncoder();
    const calls = [];
    const send = (call, type, data = {}) => call.stream.enqueue(encoder.encode(`event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`));
    const last = () => calls.at(-1);
    window.claude = {
      calls,
      say(text) {
        const call = last();
        if (!call.open) { call.open = true; send(call, 'content_block_start', { index: call.blocks, content_block: { type: 'text', text: '' } }); }
        send(call, 'content_block_delta', { index: call.blocks, delta: { type: 'text_delta', text } });
      },
      close() {
        const call = last();
        if (call.open) { send(call, 'content_block_stop', { index: call.blocks++ }); call.open = false; }
      },
      use(name, input) {
        this.close();
        const call = last();
        send(call, 'content_block_start', { index: call.blocks, content_block: { type: 'tool_use', id: `t${calls.length}`, name, input: {} } });
        send(call, 'content_block_delta', { index: call.blocks, delta: { type: 'input_json_delta', partial_json: JSON.stringify(input) } });
        send(call, 'content_block_stop', { index: call.blocks++ });
        this.finish('tool_use');
      },
      finish(stop_reason = 'end_turn') {
        this.close();
        const call = last();
        send(call, 'message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 400 } });
        send(call, 'message_stop');
        call.stream.close();
      },
      drop() { last().stream.error(new TypeError('network error')); }
    };
    window.fetch = async (input, init) => {
      const url = new URL(String(input?.url || input), window.location.href);
      if (url.hostname !== 'api.anthropic.com') return real(input, init);
      const headers = { 'content-type': 'application/json', 'x-should-retry': 'false' };
      if (url.pathname === '/v1/models') return new Response(JSON.stringify({ data: models, has_more: false, first_id: null, last_id: null }), { headers });
      const call = { body: JSON.parse(init.body), blocks: 0, open: false, stream: null };
      const body = new ReadableStream({ start: c => { call.stream = c; } });
      init.signal?.addEventListener('abort', () => { try { call.stream.error(new DOMException('Arrêt', 'AbortError')); } catch { /* déjà fermé */ } });
      calls.push(call);
      send(call, 'message_start', { message: { id: `m${calls.length}`, type: 'message', role: 'assistant', model: call.body.model, content: [], stop_reason: null, stop_sequence: null, usage: { input_tokens: 3000, cache_read_input_tokens: 9000, output_tokens: 1 } } });
      return new Response(body, { headers: { 'content-type': 'text/event-stream' } });
    };
  }, MODELS);
}

const KEYS = { 'shp:ai': { provider: 'claude', keys: { claude: 'sk-ant-test' }, models: {}, webSearch: true } };
const sheet = page => page.getByRole('dialog', { name: 'Assistant', exact: true });
const open = page => page.getByRole('button', { name: 'Assistant de chasse' }).click();
const field = page => page.getByLabel('Message pour l\'assistant');
/** Fait parler Claude, une fois que la question n° `n` lui est arrivée. */
async function claude(page, n, steps) {
  await page.waitForFunction(count => window.claude.calls.length >= count, n);
  await page.evaluate(list => list.forEach(([name, ...args]) => window.claude[name](...args)), steps);
}
async function ask(page, text) {
  await field(page).fill(text);
  await page.getByRole('button', { name: 'Envoyer' }).click();
}
/** Ce qui dépasse du panneau, à part les tableaux : eux défilent dans leur cadre. */
const overflowing = page => page.evaluate(() => [...document.querySelectorAll('[aria-label="Assistant"] *')]
  .filter(el => !el.closest('.overflow-x-auto') && el.getBoundingClientRect().right > 412.5).map(el => el.tagName));
/** Boutons, liens et champs de moins de 44 px (sans les composants communs : onglets, interrupteurs). */
const tooSmall = root => root.evaluate(el => [...el.querySelectorAll('button, a[href], input, select, textarea')]
  .filter(x => !x.closest('[role="tablist"], [role="switch"]'))
  .map(x => ({ name: x.getAttribute('aria-label') || x.textContent.trim() || x.tagName, box: x.getBoundingClientRect() }))
  .filter(({ box }) => box.width < 43.5 || box.height < 43.5).map(({ name }) => name));
/** Ce que Claude a reçu à la question n° `n` : un texte par message. */
const received = (page, n) => page.evaluate(i => window.claude.calls[i - 1].body.messages.map(m => `${m.role}: ${typeof m.content === 'string' ? m.content : m.content.map(b => b.text ?? b.type).join(' + ')}`), n);

test.beforeEach(async ({ page, seed }) => {
  await fakeClaude(page);
  await seed(KEYS);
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

test('Cartes, sources, longue erreur et réglages : rien ne dépasse, tout se touche au pouce (44 px)', async ({ page }) => {
  const long = 'x'.repeat(150);
  const cards = [
    { type: 'hunt', key: '25', cfg: { game: 'xy', method: 'radar', opts: {}, charm: true }, confirmed: false, label: `Une phrase courte ${long}` },
    { type: 'capture', key: '133', extra: { game: 'sv', method: 'masuda', count: 312, date: '2026-10-08', timestamp: 1, nickname: 'W'.repeat(40) }, warnings: ['Vérifie le jeu : Violet.'], label: null },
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
  expect(await tooSmall(sheet(page))).toEqual([]);
  await page.getByRole('button', { name: 'Réglages de l\'assistant' }).click();
  expect(await tooSmall(page.getByRole('dialog', { name: 'Réglages de l\'assistant' }))).toEqual([]);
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
