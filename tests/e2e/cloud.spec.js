import { goBack } from './back.js';
import { sampleCatches } from './fixtures.js';
import { test, expect, linked, signInLink, EXPIRED_LINK } from './fakeCloud.js';

const catches = sampleCatches([{ key: '25' }, { key: '4', nickname: 'Braise' }]);
const elsewhere = sampleCatches([{ key: '133', id: 'pc1' }, { key: '7', id: 'pc2' }, { key: '1', id: 'pc3' }]);
const tab = (page, name) => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name });
const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(`shp:${k}`) || 'null'), key);
const caughtHere = async page => (await stored(page, 'catches') || []).map(c => c.key).sort();
const inCloud = cloud => cloud.row.doc.catches.map(c => c.key).sort();
const alert = page => page.getByRole('button', { name: 'Synchro en pause : à toi de décider' });
const openData = async page => { await page.goto('/?tab=tools'); await page.getByRole('tab', { name: 'Données' }).click(); };
async function signIn(place) {
  await place.getByLabel('Adresse e-mail').fill('joueur@example.com');
  await place.getByRole('button', { name: 'Recevoir le code' }).click();
  await place.getByLabel('Code reçu par e-mail').fill('123456');
  await place.getByRole('button', { name: 'Valider' }).click();
}

test('Première connexion avec des données des deux côtés : à décider, remis à plus tard, puis fusionné', async ({ page, seed, cloud }) => {
  cloud.put({ catches: elsewhere });
  await seed({ catches, ...linked({ signedIn: false }) });
  await openData(page);
  await signIn(page);
  const dialog = page.getByRole('dialog', { name: 'Données déjà dans le cloud' });
  await expect(dialog).toContainText('Ton compte contient déjà 3 shiny et 0 chasse ; cet appareil, 2 shiny et 0 chasse.');
  // Retour d'Android : la décision attend, rien n'est parti ni perdu, et l'app est toujours là.
  await goBack(page, 2);
  await expect(dialog).toBeHidden();
  await expect(page.getByText('En pause : à toi de décider', { exact: true })).toBeVisible();
  expect(inCloud(cloud)).toEqual(['1', '133', '7']);
  expect(await caughtHere(page)).toEqual(['25', '4']);

  // La question reste visible sur tous les écrans.
  for (const name of ['Chasses', 'Journal', 'Pokédex']) {
    await tab(page, name).click();
    await expect(alert(page)).toBeVisible();
  }
  await page.reload();
  await expect(alert(page)).toBeVisible();
  await expect(page.getByRole('dialog')).toBeHidden();
  await alert(page).click();
  await page.getByRole('button', { name: 'Fusionner (recommandé)' }).click();
  await expect(page.getByText('Données réunies')).toBeVisible();
  await expect(alert(page)).toBeHidden();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '25', '4', '7']);
  expect(inCloud(cloud)).toEqual(['1', '133', '25', '4', '7']);
});

const openLink = (page, hash) => page.evaluate(h => { location.hash = h; }, hash);
test('Lien de connexion de l\'e-mail ouvert dans l\'app déjà ouverte : connecté, et la question se pose', async ({ page, seed, cloud }) => {
  cloud.put({ catches: elsewhere });
  await seed({ catches, ...linked({ signedIn: false }) });
  await openData(page);
  await openLink(page, signInLink());
  await expect(page.getByRole('dialog', { name: 'Données déjà dans le cloud' })).toBeVisible();
  await page.getByRole('button', { name: 'Fusionner (recommandé)' }).click();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '25', '4', '7']);
  expect(page.url()).not.toContain('access_token');
  // L'écran ouvert est resté là, et « retour » ramène au Pokédex au lieu de relire le lien.
  await expect(tab(page, 'Outils')).toHaveAttribute('aria-current', 'page');
  await goBack(page, 1);
  await expect(tab(page, 'Pokédex')).toHaveAttribute('aria-current', 'page');
  expect(new URL(page.url()).hash).toBe('');
});

test('App ouverte par le lien de connexion : connecté, et « retour » quitte l\'app au lieu de relire le lien', async ({ page, seed, cloud }) => {
  cloud.put({ catches: elsewhere });
  await seed({ ...linked({ signedIn: false }) });
  await page.goto('/?avant'); // ce qui était à l'écran avant
  await page.goto(`/${signInLink()}`);
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '7']);
  expect(new URL(page.url()).hash).toBe('');
  await page.goBack();
  await expect(page).toHaveURL(/avant/);
});

test('Lien de connexion expiré : dit, avec de quoi se connecter ; un appareil déjà connecté le reste', async ({ page, seed, cloud, otherDevice }) => {
  cloud.put({ catches: elsewhere });
  await seed({ ...linked({ signedIn: false }) });
  await page.goto('/');
  await openLink(page, EXPIRED_LINK);
  const dialog = page.getByRole('dialog', { name: 'Lien de connexion expiré' });
  await expect(dialog).toContainText('Ce lien a expiré ou a déjà servi.');
  expect(page.url()).not.toContain('error');
  await signIn(dialog);
  await expect(dialog).toBeHidden();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '7']);
  // Connecté entre-temps : le lien est oublié, la déconnexion n'en reparle pas.
  await tab(page, 'Outils').click();
  await page.getByRole('tab', { name: 'Données' }).click();
  await page.getByRole('button', { name: 'Déconnexion' }).click();
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible();
  await expect(dialog).toBeHidden();

  const connected = await otherDevice();
  await connected.goto('/');
  await expect.poll(() => caughtHere(connected)).toEqual(['1', '133', '7']);
  await openLink(connected, EXPIRED_LINK);
  await expect.poll(() => connected.url()).not.toContain('error');
  cloud.put({ catches: sampleCatches([{ key: '150' }]) });
  await expect.poll(() => caughtHere(connected)).toContain('150'); // toujours relié
  await expect(connected.getByRole('dialog')).toBeHidden();
});

const undo = page => page.getByRole('status').getByRole('button', { name: 'Annuler' });
const decide = async (page, choice) => { await alert(page).click(); await page.getByRole('button', { name: choice }).click(); };
/** Points de restauration gardés : raison et contenu, du plus récent au plus ancien. */
async function points(page) {
  await page.getByRole('button', { name: 'Revenir en arrière' }).click();
  const list = page.getByRole('dialog', { name: 'Points de restauration' }).getByRole('listitem');
  await expect(list).not.toHaveCount(0);
  const texts = await list.allInnerTexts();
  await goBack(page, 2);
  return texts.map(t => t.split('\n').slice(1).join(' · '));
}

test('« Garder seulement le cloud » : une copie est gardée, et « Annuler » rend tout', async ({ page, seed, cloud }) => {
  cloud.put({ catches: elsewhere });
  await seed({ catches, ...linked() });
  await openData(page);
  await decide(page, 'Garder seulement le cloud');
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '7']);
  await undo(page).click();
  await expect.poll(() => caughtHere(page)).toEqual(['25', '4']);
  // Rien n'est décidé : la question revient, et le cloud est intact.
  await expect(alert(page)).toBeVisible();
  expect(inCloud(cloud)).toEqual(['1', '133', '7']);
  expect(await points(page)).toContain('Avant de garder seulement le cloud · 2 shiny et 0 chasse');
});

test('« Remplacer le cloud » : confirmé une deuxième fois, et l\'ancien contenu reste récupérable', async ({ page, seed, cloud }) => {
  cloud.put({ catches: elsewhere });
  await seed({ catches, ...linked() });
  await openData(page);
  await decide(page, 'Remplacer le cloud par cet appareil');
  const sure = page.getByRole('dialog', { name: 'Remplacer le cloud ?' });
  await expect(sure).toContainText('Le cloud contient 3 shiny et 0 chasse');
  await sure.getByRole('button', { name: 'Annuler' }).click();
  expect(inCloud(cloud)).toEqual(['1', '133', '7']);
  await page.getByRole('button', { name: 'Remplacer le cloud par cet appareil' }).click();
  await sure.getByRole('button', { name: 'Remplacer', exact: true }).click();
  await expect(page.getByText('Cloud remplacé')).toBeVisible();
  expect(inCloud(cloud)).toEqual(['25', '4']);
  await expect(alert(page)).toBeHidden();
  expect(await points(page)).toContain('Contenu du cloud, avant son remplacement · 3 shiny et 0 chasse');
});

test('Effacer « Cet appareil seulement » : le cloud et l\'autre appareil gardent tout ; annulable', async ({ page, seed, cloud, otherDevice }) => {
  cloud.put({ catches });
  await seed({ catches, ...linked() });
  await openData(page);
  const pc = await otherDevice({ catches });
  await pc.goto('/');
  await expect(page.getByText(/^Synchronisé/)).toBeVisible();
  await page.getByRole('button', { name: 'Effacer mes données' }).click();
  await page.getByRole('button', { name: /^Cet appareil seulement/ }).click();
  await expect.poll(() => caughtHere(page)).toEqual([]);
  // Déconnecté, de cet appareil seulement.
  await expect(page.getByLabel('Adresse e-mail')).toBeVisible();
  expect(cloud.signedOut).toEqual(['local']);
  await page.waitForTimeout(3500); // largement le temps d'un envoi
  expect(inCloud(cloud)).toEqual(['25', '4']);
  expect(await caughtHere(pc)).toEqual(['25', '4']);
  await undo(page).click();
  await expect.poll(() => caughtHere(page)).toEqual(['25', '4']);
});

test('Effacer partout : seconde confirmation, l\'autre appareil suit, « Annuler » rend tout partout', async ({ page, seed, cloud, otherDevice }) => {
  cloud.put({ catches });
  await seed({ catches, ...linked() });
  await openData(page);
  const pc = await otherDevice({ catches });
  await pc.goto('/');
  await expect(page.getByText(/^Synchronisé/)).toBeVisible();
  await page.getByRole('button', { name: 'Effacer mes données' }).click();
  await page.getByRole('button', { name: /^Cet appareil, le cloud et mes autres appareils/ }).click();
  const sure = page.getByRole('dialog', { name: 'Effacer partout ?' });
  await goBack(page, 3); // Retour : rien n'est effacé
  await expect(sure).toBeHidden();
  expect(inCloud(cloud)).toEqual(['25', '4']);
  await page.getByRole('button', { name: /^Cet appareil, le cloud et mes autres appareils/ }).click();
  await sure.getByRole('button', { name: 'Effacer partout' }).click();
  await expect.poll(() => caughtHere(page)).toEqual([]);
  expect(inCloud(cloud)).toEqual([]);
  await expect.poll(() => caughtHere(pc)).toEqual([]);
  await expect(pc.getByText('Données retirées depuis un autre appareil')).toBeVisible();
  await undo(page).click();
  await expect.poll(() => caughtHere(pc), { timeout: 10_000 }).toEqual(['25', '4']);
  expect(inCloud(cloud)).toEqual(['25', '4']);
});

test('Appareil vidé : le cloud n\'est jamais écrasé tout seul, et tout se récupère', async ({ page, seed, cloud }) => {
  const [one] = catches;
  cloud.put({ catches: [one] });
  await seed({ catches: [one], ...linked() });
  await openData(page);
  await expect(page.getByText(/^Synchronisé/)).toBeVisible();
  await tab(page, 'Pokédex').click();
  await page.getByRole('button', { name: 'Retirer Pikachu' }).click();
  await page.getByRole('dialog', { name: 'Retirer Pikachu ?' }).getByRole('button', { name: 'Retirer', exact: true }).click();
  await expect(alert(page)).toBeVisible();
  expect(inCloud(cloud)).toEqual(['25']);
  await alert(page).click();
  const dialog = page.getByRole('dialog', { name: 'Cet appareil a été vidé' });
  await expect(dialog).toContainText('Le cloud contient toujours 1 shiny et 0 chasse. Rien n\'y a été effacé.');
  await dialog.getByRole('button', { name: 'Récupérer le cloud' }).click();
  await expect(page.getByRole('button', { name: 'Retirer Pikachu' })).toBeVisible();
  await expect(alert(page)).toBeHidden();
  expect(inCloud(cloud)).toEqual(['25']);
});

const hunt = { id: 'h1', targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 100, step: 1, phases: [], elapsedMs: 0, startedAt: null, status: 'active', createdAt: 1, updatedAt: 2, finishedAt: null, notes: '' };
const counter = p => p.getByRole('button', { name: /^Ajouter 1 / });
/** Le compteur est à l'écran, et le premier échange est fait. */
async function openHunt(p) {
  await p.goto('/?tab=hunts');
  await expect(counter(p)).toContainText('100');
  await expect.poll(async () => (await p.evaluate(() => JSON.parse(localStorage.getItem('shp:cloud-meta') || '{}'))).userId).toBeTruthy();
}

test('Deux appareils en direct : captures reçues, et la même chasse comptée des deux côtés s\'additionne', async ({ page, seed, cloud, otherDevice }) => {
  const same = { catches, hunts: [hunt] };
  cloud.put(same);
  await seed({ ...same, ...linked(), ui: { activeHuntId: 'h1' } });
  const pc = await otherDevice({ ...same, ui: { activeHuntId: 'h1' } });
  for (const p of [page, pc]) await openHunt(p);
  for (let i = 0; i < 6; i++) await counter(page).click();
  for (let i = 0; i < 3; i++) await counter(pc).click();
  for (const p of [page, pc]) await expect(counter(p)).toContainText('109', { timeout: 12_000 });
  await tab(pc, 'Pokédex').click();
  await pc.getByRole('button', { name: 'Marquer Bulbizarre capturé' }).click();
  await tab(page, 'Pokédex').click();
  await expect(page.getByRole('button', { name: 'Retirer Bulbizarre' })).toBeVisible({ timeout: 12_000 });
  expect(cloud.row.doc.hunts[0].count).toBe(109);
});

test('App ouverte dans deux onglets, et la même chasse comptée ailleurs : rien n\'est ajouté deux fois', async ({ page, seed, cloud }) => {
  cloud.put({ catches, hunts: [hunt] });
  await seed({ catches, hunts: [hunt], ...linked(), ui: { activeHuntId: 'h1' } });
  const second = await page.context().newPage();
  await second.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, route => route.abort());
  await cloud.attach(second);
  for (const p of [page, second]) await openHunt(p);
  for (let i = 0; i < 6; i++) await counter(page).click();
  await expect(counter(second)).toContainText('106');
  // Le PC en a fait 3 : les deux onglets l'apprennent en même temps, et la réponse au premier qui envoie tarde.
  cloud.replyAfter = 2000;
  cloud.put({ catches, hunts: [{ ...hunt, count: 103, updatedAt: Date.now() }] });
  await expect.poll(() => cloud.row.doc.hunts[0].count, { timeout: 12_000 }).toBe(109);
  await page.waitForTimeout(3000);
  for (const p of [page, second]) await expect(counter(p)).toContainText('109');
  expect(cloud.row.doc.hunts[0].count).toBe(109);
  await second.close();
});

test('Panne qui dure : visible sur tous les écrans, puis rétablie', async ({ page, seed, cloud }) => {
  cloud.put({ catches });
  await seed({ catches, ...linked(), 'cloud-meta': { userId: '11111111-1111-4111-8111-111111111111', remoteStamp: 5, pushedStamp: 0, lastSync: Date.now() - 86_400_000 } });
  cloud.down = true;
  await page.goto('/');
  const row = page.getByRole('button', { name: 'Synchro en panne' });
  await expect(page.getByRole('button', { name: 'Retirer Pikachu' })).toBeVisible();
  // Premier échec (Supabase insiste 7 s à chaque fois) : une coupure passagère ne dérange pas.
  const meta = () => page.evaluate(() => JSON.parse(localStorage.getItem('shp:cloud-meta')));
  await expect.poll(async () => (await meta()).failingSince, { timeout: 25_000 }).toBeTruthy();
  await expect(row).toBeHidden();
  // La même panne, 20 minutes plus tard.
  await page.evaluate(m => localStorage.setItem('shp:cloud-meta', JSON.stringify({ ...m, failingSince: m.failingSince - 20 * 60_000 })), await meta());
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect(row).toBeVisible({ timeout: 25_000 });
  await row.click();
  const dialog = page.getByRole('dialog', { name: 'Synchro en panne' });
  await expect(dialog).toContainText('Le serveur ne répond pas');
  await dialog.getByRole('button', { name: 'Réessayer' }).click();
  await expect(dialog.getByRole('button', { name: 'Réessayer' })).toBeEnabled({ timeout: 12_000 });
  await expect(dialog).toBeVisible();
  cloud.down = false;
  await dialog.getByRole('button', { name: 'Réessayer' }).click();
  await expect(dialog).toBeHidden();
  await expect(row).toBeHidden();
});

test('Accès refusé par le cloud : le bouton cité par le message est écrit à l\'écran', async ({ page, seed, cloud }) => {
  cloud.put({ catches });
  // Table créée sans les droits que Supabase ne donne plus d'office.
  await page.route(/fakeproj\.supabase\.co\/rest\//, route => (route.request().method() === 'OPTIONS' ? route.fallback()
    : route.fulfill({ status: 403, headers: { 'access-control-allow-origin': '*' }, json: { code: '42501', message: 'permission denied for table shiny_data' } })));
  await seed({ catches, ...linked() });
  await openData(page);
  await expect(page.getByText(/relance le script \(Outils → Données → Configurer le serveur\)/)).toBeVisible();
  await page.getByText('Configurer le serveur', { exact: true }).click();
  await expect(page.getByRole('dialog', { name: 'Serveur de synchronisation' }).getByRole('button', { name: 'Copier le script' })).toBeVisible();
});

/** Appareil relié hier, dont la session a expiré. */
const cutOff = () => ({ ...linked({ signedIn: false }), 'cloud-meta': { userId: '11111111-1111-4111-8111-111111111111', remoteStamp: 5, pushedStamp: 0, lastSync: Date.now() - 86_400_000 } });
const cutOffRow = page => page.getByRole('button', { name: 'Synchro arrêtée : reconnecte-toi' });

test('Session perdue, puis appareil effacé : plus d\'alerte, et tout revient à la connexion suivante', async ({ page, seed, cloud }) => {
  cloud.put({ catches });
  await seed({ catches, ...cutOff() });
  await openData(page);
  await expect(cutOffRow(page)).toBeVisible();
  await page.getByRole('button', { name: 'Effacer mes données' }).click();
  await page.getByRole('button', { name: /^Effacer cet appareil/ }).click();
  await expect.poll(() => caughtHere(page)).toEqual([]);
  await expect(cutOffRow(page)).toBeHidden();
  await signIn(page);
  await expect.poll(() => caughtHere(page)).toEqual(['25', '4']);
  await expect(page.getByRole('dialog')).toBeHidden();
  expect(inCloud(cloud)).toEqual(['25', '4']);
});

test('Session perdue : signalée partout ; reconnecté, tout reprend sans question', async ({ page, seed, cloud }) => {
  cloud.put({ catches: [...catches, ...elsewhere] });
  await seed({ catches, ...cutOff() });
  await page.goto('/?tab=hunts');
  await cutOffRow(page).click();
  const dialog = page.getByRole('dialog', { name: 'Synchro arrêtée' });
  await signIn(dialog);
  await expect(dialog).toBeHidden();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '25', '4', '7']);
  await expect(page.getByRole('button', { name: /^Synchro/ })).toBeHidden();
});
