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
  const open = async name => {
    await page.getByLabel('Rechercher un Pokémon').fill(name);
    await page.getByRole('button', { name: new RegExp(`^${name}, `) }).click();
    const sheet = page.getByRole('dialog', { name });
    return { sheet, art: sheet.getByRole('img', { name, exact: true }).first() };
  };
  const { sheet, art } = await open('Miraidon');
  await expect.poll(() => shown(art)).toBe('other/official-artwork/shiny/1008.png');
  await expect(art).not.toHaveClass(/pixelated/); // une illustration reste lissée
  // … et garde sa taille et son halo, comme quand on n'a pas demandé d'animation ; la place est la même, rien ne bouge dessous.
  const look = () => art.evaluate(el => `${el.offsetWidth} px dans ${el.parentElement.offsetHeight} px, halo ${getComputedStyle(el).filter !== 'none'}`);
  expect(await look()).toBe('208 px dans 280 px, halo true');
  await sheet.getByRole('button', { name: 'Sprite animé' }).click();
  expect(await look()).toBe('208 px dans 280 px, halo true');
  await sheet.getByRole('button', { name: 'Sprite animé' }).click();

  // Sans illustration officielle : l'image de Pokémon HOME, dans les couleurs demandées.
  server.missing = ['.gif', 'official-artwork'];
  await sheet.getByRole('button', { name: 'Normal' }).click();
  await expect.poll(() => shown(art)).toBe('other/home/1008.png');
  await expect(art).not.toHaveClass(/pixelated/);

  // Plus aucune grande image : le petit sprite.
  server.missing = ['/other/'];
  await page.goBack();
  const koraidon = await open('Koraidon');
  await expect.poll(() => shown(koraidon.art)).toBe('shiny/1007.png');
  await expect(koraidon.art).toHaveClass(/pixelated/);

  // Plus aucune image du Pokémon : la Ball dessinée.
  server.missing = ['1010'];
  await page.goBack();
  const { art: none } = await open('Vert-de-Fer');
  await expect.poll(() => shown(none)).toBe('dessin');
});

test('Pokédex : une femelle dont le petit sprite manque montre sa grande image', async ({ page, seed }) => {
  await imageServer(page, ['/pokemon/shiny/female/25.png']);
  await seed({ catches: sampleCatches([{ key: '25-f' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await expect.poll(() => shown(page.getByRole('img', { name: 'Pikachu ♀' }))).toBe('other/home/shiny/female/25.png');
});

test('Fiche d\'une forme ou d\'une femelle : sa propre illustration et sa propre animation', async ({ page, seed }) => {
  await imageServer(page);
  await seed({ catches: sampleCatches([{ key: '25-f' }, { key: 'v-unown-b' }, { key: '734' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Capturés' }).click();
  for (const [name, art, animation] of [
    ['Pikachu ♀', 'other/home/shiny/female/25.png', 'other/showdown/shiny/female/25.gif'],
    ['Zarbi B', 'other/home/shiny/201-b.png', 'other/showdown/shiny/201-b.gif'],
    // Son animation shiny est restée dans les couleurs normales : l'illustration, juste, reste affichée.
    ['Manglouton', 'other/official-artwork/shiny/734.png', 'other/official-artwork/shiny/734.png']
  ]) {
    await page.getByRole('button', { name: new RegExp(`^${name}, \\d+, capturé$`) }).click();
    const sheet = page.getByRole('dialog', { name });
    const img = sheet.getByRole('img', { name, exact: true }).first();
    await expect.poll(() => shown(img)).toBe(art);
    await expect(img).not.toHaveClass(/pixelated/);
    await sheet.getByRole('button', { name: 'Sprite animé' }).click();
    await expect.poll(() => shown(img)).toBe(animation);
    expect(await img.evaluate(el => [el.offsetWidth, el.parentElement.offsetHeight])).toEqual([animation.endsWith('.gif') ? 160 : 208, 280]);
    await page.goBack();
    await expect(page.getByRole('dialog')).toHaveCount(0);
  }
});

test('Hors ligne : la fiche montre le petit sprite, puis l\'illustration au retour du réseau ; les Balls reviennent aussi', async ({ page, seed }) => {
  const server = await imageServer(page, ['/other/', '/items/']);
  await seed({ catches: sampleCatches([{ key: '6', ball: 'luxeball' }]) });
  await page.goto('/');
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await expect.poll(() => shown(page.getByRole('img', { name: 'Dracaufeu' }))).toBe('shiny/6.png');
  await expect(page.getByRole('img', { name: 'Luxe Ball' })).toHaveCount(0);
  await page.getByRole('button', { name: 'Dracaufeu, 006, capturé' }).click();
  const art = page.getByRole('dialog', { name: 'Dracaufeu' }).getByRole('img', { name: 'Dracaufeu', exact: true }).first();
  await expect.poll(() => shown(art)).toBe('shiny/6.png');

  server.missing = [];
  await page.evaluate(() => window.dispatchEvent(new Event('online')));
  await expect.poll(() => shown(art)).toBe('other/official-artwork/shiny/6.png');
  await page.goBack();
  await expect.poll(() => page.getByRole('img', { name: 'Luxe Ball' }).evaluate(el => /** @type {HTMLImageElement} */ (el).naturalWidth)).toBeGreaterThan(0);
});
