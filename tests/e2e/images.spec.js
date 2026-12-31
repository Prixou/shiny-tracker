import { test, expect, sampleCatches } from './fixtures.js';

const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR42mNk+M9QDwADhgGAWjR9awAAAABJRU5ErkJggg==', 'base64');
const CORS = { 'access-control-allow-origin': '*' };

/** Serveur d'images simulé. `state.missing` : adresses qui n'existent pas (404) ; `state.down` : plus de réseau. */
async function imageServer(page, missing = []) {
  const state = { missing, down: false };
  await page.route(/^https:\/\/raw\.githubusercontent\.com\//, route => {
    const url = route.request().url();
    if (state.down) return route.abort();
    if (state.missing.some(part => url.includes(part))) return route.fulfill({ status: 404, body: '', headers: CORS });
    return route.fulfill({ status: 200, contentType: 'image/png', body: PNG, headers: CORS });
  });
  return state;
}
/** Adresse de l'image montrée (« dessin » : la Ball grise). */
const shown = img => img.evaluate(el => (el.tagName !== 'IMG' ? 'dessin' : el.naturalWidth > 0 ? el.src.replace(/^.*\/sprites\/pokemon\//, '') : 'en cours'));

test('Fiche : sprite animé absent, puis illustration absente, puis petit sprite, et la Ball en tout dernier', async ({ page, seed }) => {
  const server = await imageServer(page, ['.gif']);
  await seed({ settings: { animatedSprites: true } });
  await page.goto('/');
  await page.getByLabel('Rechercher un Pokémon').fill('Miraidon');
  await page.getByRole('button', { name: /^Miraidon, / }).click();
  const sheet = page.getByRole('dialog', { name: 'Miraidon' });
  const art = sheet.getByRole('img', { name: 'Miraidon', exact: true }).first();
  await expect.poll(() => shown(art)).toBe('other/official-artwork/shiny/1008.png');
  await expect(art).not.toHaveClass(/pixelated/); // une illustration reste lissée

  server.missing = ['.gif', 'official-artwork'];
  await sheet.getByRole('button', { name: 'Normal' }).click();
  await expect.poll(() => shown(art)).toBe('1008.png'); // dans les couleurs demandées
  await expect(art).toHaveClass(/pixelated/);

  // Plus aucune image du Pokémon : la Ball dessinée.
  server.missing = ['1007'];
  await page.goBack();
  await page.getByLabel('Rechercher un Pokémon').fill('Koraidon');
  await page.getByRole('button', { name: /^Koraidon, / }).click();
  await expect.poll(() => shown(page.getByRole('dialog', { name: 'Koraidon' }).getByRole('img', { name: 'Koraidon', exact: true }).first())).toBe('dessin');
});

test('Pokédex : les femelles sans petit sprite montrent leur grande image', async ({ page, seed }) => {
  await imageServer(page, ['/pokemon/shiny/female/902.png']);
  await seed({ catches: sampleCatches([{ key: '902-f' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await expect.poll(() => shown(page.getByRole('img', { name: 'Paragruel ♀' }))).toBe('other/home/shiny/female/902.png');
});

test('Hors ligne : la fiche montre le petit sprite, puis l\'illustration au retour du réseau ; les Balls reviennent aussi', async ({ page, seed }) => {
  const server = await imageServer(page, ['official-artwork', '/items/']);
  await seed({ catches: sampleCatches([{ key: '6', ball: 'luxeball' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await expect.poll(() => shown(page.getByRole('img', { name: 'Dracaufeu' }))).toBe('shiny/6.png');
  await expect(page.getByRole('img', { name: 'Luxe Ball' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dracaufeu, capturé' }).click();
  const art = page.getByRole('dialog', { name: 'Dracaufeu' }).getByRole('img', { name: 'Dracaufeu', exact: true }).first();
  await expect.poll(() => shown(art)).toBe('shiny/6.png');

  server.missing = [];
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => shown(art)).toBe('other/official-artwork/shiny/6.png');
  await page.goBack();
  await expect.poll(() => page.getByRole('img', { name: 'Luxe Ball' }).evaluate(el => /** @type {HTMLImageElement} */ (el).naturalWidth)).toBeGreaterThan(0);
});
