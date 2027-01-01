import { readFile } from 'node:fs/promises';
import LZString from 'lz-string';
import { goBack } from './back.js';
import { test, expect, sampleCatches } from './fixtures.js';

// Outils → Données : sauvegarder, partager, importer, revenir en arrière.

const DAY = 86_400_000;
const catches = sampleCatches([{ key: '25' }, { key: '4', nickname: 'Braise' }]);
const file = sampleCatches([{ key: '133', id: 'f1' }, { key: '7', id: 'f2' }, { key: '1', id: 'f3' }]);
const stored = (page, key) => page.evaluate(k => JSON.parse(localStorage.getItem(`shp:${k}`) || 'null'), key);
const caughtHere = async page => (await stored(page, 'catches') || []).map(c => c.key).sort();
const openData = async page => { await page.goto('/?tab=tools'); await page.getByRole('tab', { name: 'Données' }).click(); };
const undo = page => page.getByRole('status').getByRole('button', { name: 'Annuler' });
const pick = (page, content, name = 'sauvegarde.json') => page.getByLabel('Fichier de sauvegarde').setInputFiles({ name, mimeType: 'text/plain', buffer: Buffer.from(typeof content === 'string' ? content : JSON.stringify(content)) });
const importSheet = page => page.getByRole('dialog', { name: 'Importer une sauvegarde' });
/** Lien d'import, comme celui d'un QR code affiché sur l'autre appareil. */
const link = list => `#import=${LZString.compressToEncodedURIComponent(JSON.stringify({ c: 3, s: list.map(c => [c.key, 20260102, c.method, c.ball, c.game, c.count, 0, 0, c.id]), h: [], w: [], l: [] }))}`;

test('Points de restauration : état d\'avant les changements du jour, retour en arrière annulable', async ({ page, seed }) => {
  await seed({ catches, settings: { myGames: ['sv'] }, ai: { key: 'AIza-cle-secrete' } });
  await openData(page);
  await expect(page.getByText('Aucune pour l\'instant')).toBeVisible();
  await pick(page, { catches: file, settings: { myGames: ['xy'] } });
  await importSheet(page).getByRole('button', { name: 'Remplacer toutes mes données' }).click();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '7']);

  await page.getByRole('button', { name: 'Revenir en arrière' }).click();
  const list = page.getByRole('dialog', { name: 'Points de restauration' });
  await expect(list.getByRole('listitem')).toHaveCount(1);
  await expect(list.getByRole('listitem')).toContainText('Avant un import');
  await list.getByRole('button', { name: /2 shiny et 0 chasse/ }).click();
  const sure = page.getByRole('dialog', { name: 'Revenir en arrière ?' });
  await expect(sure).toContainText('Tes données d\'aujourd\'hui (3 shiny et 0 chasse) seront remplacées par celles du');
  await sure.getByRole('button', { name: 'Revenir en arrière' }).click();
  await expect.poll(() => caughtHere(page)).toEqual(['25', '4']);
  expect((await stored(page, 'settings')).myGames).toEqual(['sv']);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await undo(page).click();
  await expect.poll(() => caughtHere(page)).toEqual(['1', '133', '7']);

  // La clé de l'assistant n'entre dans aucun point.
  const kept = await page.evaluate(() => new Promise(done => {
    const req = indexedDB.open('shiny-hunter-points');
    req.onsuccess = () => { req.result.transaction('data').objectStore('data').getAll().onsuccess = e => done(JSON.stringify(e.target.result)); };
  }));
  expect(kept).toContain('Braise');
  expect(kept).not.toContain('AIza');

  await page.getByRole('button', { name: 'Revenir en arrière' }).click();
  await page.getByRole('button', { name: 'Supprimer ces copies' }).click();
  await page.getByRole('dialog', { name: 'Supprimer ces copies ?' }).getByRole('button', { name: 'Supprimer', exact: true }).click();
  await expect(page.getByText('Aucune pour l\'instant')).toBeVisible();
});

test('Sans IndexedDB : tout marche à l\'identique, et l\'app ne promet pas de copie', async ({ page, seed }) => {
  await page.addInitScript(() => Object.defineProperty(window, 'indexedDB', { get() { throw new DOMException('refusé', 'SecurityError'); } }));
  await seed({ catches });
  await openData(page);
  await expect(page.getByText('Ce navigateur ne permet pas d\'en garder')).toBeVisible();
  await page.getByRole('button', { name: 'Effacer mes données' }).click();
  await expect(page.getByRole('dialog')).toContainText('enregistre d\'abord une sauvegarde');
  await page.getByRole('button', { name: /^Effacer cet appareil/ }).click();
  await expect.poll(() => caughtHere(page)).toEqual([]);
  await undo(page).click();
  await expect.poll(() => caughtHere(page)).toEqual(['25', '4']);
});

test('Rappel de sauvegarde : en jours, remis à jour par un fichier ; la clé de l\'assistant n\'y va pas', async ({ page, seed }) => {
  await seed({ catches, ui: { lastBackup: Date.now() - 12 * DAY }, ai: { key: 'AIza-cle-secrete' } });
  await openData(page);
  await expect(page.getByText('Dernière sauvegarde : il y a 12 jours.')).toBeVisible();
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Fichier' }).first().click();
  const text = await readFile(await (await download).path(), 'utf8');
  expect(JSON.parse(text).catches).toHaveLength(2);
  expect(text).not.toContain('AIza');
  await expect(page.getByText('Dernière sauvegarde : aujourd\'hui.')).toBeVisible();
  await page.reload();
  await page.getByRole('tab', { name: 'Données' }).click();
  await expect(page.getByText('Dernière sauvegarde : aujourd\'hui.')).toBeVisible();
});

test('Partager : un fichier .txt que Chrome accepte, réimportable ; refusé, il est téléchargé', async ({ page, seed }) => {
  // Chrome sur Android : `canShare` dit oui, puis le partage d'un .json est refusé.
  await page.addInitScript(() => {
    navigator.canShare = () => true;
    navigator.share = async ({ files: [f] }) => {
      if (window.refuse || !f.name.endsWith('.txt') || f.type !== 'text/plain') throw new DOMException('Permission denied', 'NotAllowedError');
      window.shared = await f.text();
    };
  });
  await seed({ catches });
  await openData(page);
  await page.getByRole('button', { name: 'Partager' }).click();
  await expect(page.getByText('Dernière sauvegarde : aujourd\'hui.')).toBeVisible();
  const shared = await page.evaluate(() => window.shared);
  await page.evaluate(() => { window.refuse = true; });
  const download = page.waitForEvent('download');
  await page.getByRole('button', { name: 'Partager' }).click();
  expect((await download).suggestedFilename()).toMatch(/^shiny-hunter-.*\.json$/);
  await expect(page.getByText('Partage impossible ici : fichier téléchargé')).toBeVisible();

  await pick(page, shared, 'shiny-hunter-2026-10-08.txt');
  await expect(importSheet(page)).toContainText('Sur cet appareil : 2 shiny et 0 chasse.');
  await importSheet(page).getByRole('button', { name: 'Fusionner avec mes données' }).click();
  await expect(importSheet(page)).toBeHidden();
  expect(await caughtHere(page)).toEqual(['25', '4']);
});

test('Lien d\'import ouvert dans l\'app déjà ouverte, même avec un panneau devant', async ({ page, seed }) => {
  await seed({ catches });
  await page.goto('/');
  const follow = list => page.evaluate(hash => { location.hash = hash; }, link(list));
  await follow([file[0]]);
  await expect(importSheet(page)).toContainText('Un QR code ou un lien ne contient ni les chasses terminées, ni les notes');
  await expect.poll(() => new URL(page.url()).hash).toBe('');
  await goBack(page, 1); // Retour : fermé, et il ne revient pas
  await expect(importSheet(page)).toBeHidden();
  await page.waitForTimeout(300);
  await expect(importSheet(page)).toBeHidden();
  // Le même lien, pendant qu'une fiche est ouverte : l'import s'ouvre par-dessus et la rend, sans retour en trop.
  await page.getByRole('button', { name: 'Stats' }).click();
  await page.getByRole('button', { name: /^Pikachu/ }).first().click();
  const pikachu = page.getByRole('dialog', { name: 'Pikachu' });
  await expect(pikachu).toBeVisible();
  await follow([file[0]]);
  await expect(importSheet(page)).toBeVisible();
  await goBack(page, 3);
  await expect(importSheet(page)).toBeHidden();
  await expect(pikachu).toBeVisible();
  await follow([file[0]]);
  await importSheet(page).getByRole('button', { name: 'Fusionner avec mes données' }).click();
  await expect.poll(() => caughtHere(page)).toEqual(['133', '25', '4']);
  await expect(importSheet(page)).toBeHidden();
  await expect(pikachu).toBeVisible();
  await goBack(page, 2);
  await expect(page.getByRole('dialog')).toHaveCount(0);
  await expect(page.getByRole('button', { name: 'Stats' })).toHaveAttribute('aria-current', 'page');
  await goBack(page, 1);
  await expect(page.getByRole('searchbox', { name: 'Rechercher un Pokémon' })).toBeVisible();
  // Au démarrage aussi, et une seule fois.
  await page.goto('/?tab=stats');
  await page.goto(`/${link([file[1]])}`);
  await expect(importSheet(page)).toBeVisible();
  await page.reload();
  await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
  await page.waitForTimeout(500); // le temps que le panneau s'ouvre, s'il devait revenir
  await expect(importSheet(page)).toBeHidden();
});

test('Lien d\'import ouvert par-dessus le lieu d\'une fiche : chaque panneau garde sa place', async ({ page, seed }) => {
  await seed({ catches });
  await page.goto('/');
  await page.getByPlaceholder('Nom ou numéro…').fill('Évoli');
  await page.getByRole('button', { name: /^Évoli(?! ♀)/ }).first().click();
  const sheet = page.getByRole('dialog', { name: 'Évoli' });
  await sheet.getByRole('button', { name: /X \/ Y.*lieu/ }).click();
  await sheet.getByRole('button', { name: /^Route 10/ }).first().click();
  const place = page.getByRole('dialog', { name: 'Route 10' });
  await expect(place).toBeVisible();
  await page.evaluate(hash => { location.hash = hash; }, link([file[0]]));
  await expect(importSheet(page)).toBeVisible();
  await goBack(page, 3);
  await expect(importSheet(page)).toBeHidden();
  await place.getByRole('button', { name: 'Fermer' }).click({ timeout: 5000 });
  await expect(place).toBeHidden();
  await expect(sheet).toBeVisible();
  await goBack(page, 1);
  await expect(page.getByRole('dialog')).toHaveCount(0);
});

test('Scanner un QR code : l\'import s\'ouvre, sans vibrer quand les vibrations sont coupées', async ({ page, seed }) => {
  await page.addInitScript(rawValue => {
    window.BarcodeDetector = class { async detect() { return [{ rawValue }]; } };
    navigator.mediaDevices.getUserMedia = async () => {
      const canvas = document.createElement('canvas');
      canvas.getContext('2d').fillRect(0, 0, 10, 10);
      return canvas.captureStream();
    };
    navigator.vibrate = () => { window.hasBuzzed = true; return true; };
  }, `https://exemple.fr/${link([file[0]])}`);
  await seed({ catches, settings: { haptics: false } });
  await openData(page);
  await page.getByRole('button', { name: 'Scanner' }).click();
  await expect(importSheet(page)).toContainText('Un QR code ou un lien ne contient ni les chasses terminées, ni les notes');
  await expect(page.getByRole('dialog', { name: 'Scanner un QR code' })).toBeHidden();
  expect(await page.evaluate(() => window.hasBuzzed)).toBeUndefined();
});

test('QR code : ce qui n\'y tient pas est annoncé avant l\'envoi', async ({ page, seed }) => {
  await seed({ catches });
  await openData(page);
  await page.getByRole('button', { name: 'Afficher', exact: true }).click();
  const panel = page.getByRole('dialog', { name: 'QR code de transfert' });
  await expect(panel.getByRole('img', { name: 'QR code de transfert' })).toBeVisible();
  await expect(panel).toContainText('les chasses terminées, les notes et les détails');
});

test('Fichier vide : c\'est dit, et l\'import ne s\'ouvre pas', async ({ page, seed }) => {
  await seed({ catches });
  await openData(page);
  await pick(page, ' \n');
  await expect(page.getByText('Ce fichier est vide')).toBeVisible();
  await expect(importSheet(page)).toHaveCount(0);
});

test('Fichier abîmé : ce qui est lisible est repris, le reste est signalé, aucun écran ne plante', async ({ page, seed }) => {
  await seed({ catches });
  await openData(page);
  await pick(page, {
    catches: [
      ...file, null, 'x', { id: 'a', key: 'constructor' }, { id: 'b', key: '../../x' },
      { id: 'c', key: '150', nickname: { a: 1 }, notes: ['x'], date: '2026-13-45', count: 'beaucoup', ball: 'zzz', game: {}, method: null, box: { x: 1 } },
      { id: 'd', key: '99999', game: 'sv', method: 'wild' }
    ],
    hunts: [
      { id: 'h1', targetId: '133', game: 'sv', method: 'sv_wild', opts: null, count: 5, phases: [null, { count: 3, at: 'hier' }], status: 'active' },
      { id: 'h2', targetId: '99999', game: 'inconnu', method: 'inconnue', count: -4, status: 'zzz' }
    ],
    wishlist: ['25', '26', 'constructor'], lists: [{ id: 'l1', name: { x: 1 }, emoji: { y: 2 } }, { id: 'l2', name: 'Inconnus', keys: { 99999: true, constructor: true } }],
    settings: { density: 'x', myGames: 'sv', defaultGame: 'constructor', charmGames: null }
  });
  await expect(importSheet(page)).toContainText('4 fiches de ce fichier sont illisibles');
  await importSheet(page).getByRole('button', { name: 'Fusionner avec mes données' }).click();
  await expect.poll(async () => (await caughtHere(page)).length).toBe(7);
  for (const name of ['dex', 'hunts', 'journal', 'stats', 'tools']) {
    await page.goto(`/?tab=${name}`);
    await expect(page.getByRole('navigation', { name: 'Navigation principale' })).toBeVisible();
    await expect(page.getByText('Cet écran a rencontré un problème')).toHaveCount(0);
    await expect(page.getByRole('main')).not.toBeEmpty();
  }
});

test('Fusionner sur un appareil neuf : les réglages du fichier sont annoncés et repris', async ({ page }) => {
  await openData(page);
  await pick(page, { catches: file, settings: { myGames: ['sv', 'xy'], charmGames: { sv: true }, hiddenMethods: ['radar'], apiKey: 'AIza-cle-secrete' } });
  await expect(importSheet(page)).toContainText('Elle reprend aussi tes jeux, tes Charmes Chroma et tes méthodes masquées, encore à régler ici.');
  await importSheet(page).getByRole('button', { name: 'Fusionner avec mes données' }).click();
  await expect.poll(async () => (await stored(page, 'settings'))?.myGames).toEqual(['sv', 'xy']);
  expect(await page.evaluate(() => JSON.stringify({ ...localStorage }))).not.toContain('AIza');
});

test('Configurer le serveur : les étapes sont dans l\'app, avec le script et l\'adresse à copier', async ({ page, context }) => {
  await context.grantPermissions(['clipboard-read', 'clipboard-write']);
  const copied = () => page.evaluate(() => navigator.clipboard.readText());
  await openData(page);
  await page.getByRole('button', { name: 'Configurer le serveur' }).click();
  const panel = page.getByRole('dialog', { name: 'Serveur de synchronisation' });
  await expect(panel.getByRole('listitem')).toHaveCount(5);
  await panel.getByRole('button', { name: 'Copier le script' }).click();
  await expect.poll(copied).toContain('create table if not exists public.shiny_data');
  await panel.getByRole('button', { name: 'Copier l\'adresse' }).click();
  await expect.poll(copied).toBe(new URL('/', page.url()).href);
});

test('Données : cibles d\'au moins 44 px et champs lisibles sans zoom', async ({ page, seed }) => {
  await seed({ catches });
  await openData(page);
  const check = async where => {
    const small = await page.evaluate(() => {
      const top = [...document.querySelectorAll('[role="dialog"]')].at(-1) || document.querySelector('main');
      const box = el => el.getBoundingClientRect();
      const targets = [...top.querySelectorAll('button:not([role=tab])')].filter(el => box(el).width && (box(el).height < 43.5 || box(el).width < 43.5)).map(el => el.getAttribute('aria-label') || el.textContent);
      const fields = [...top.querySelectorAll('input:not([type=file]), textarea')].filter(el => parseFloat(getComputedStyle(el).fontSize) < 16).map(el => el.placeholder);
      return [...targets, ...fields];
    });
    expect(small, where).toEqual([]);
  };
  await check('écran');
  for (const [button, title] of [['Coller', 'Coller une sauvegarde'], ['Configurer le serveur', 'Serveur de synchronisation'], ['Effacer mes données', 'Effacer mes données'], ['Afficher', 'QR code de transfert']]) {
    await page.getByRole('button', { name: button, exact: true }).click();
    await expect(page.getByRole('dialog', { name: title })).toBeVisible();
    await check(title);
    await goBack(page, 2);
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});
