import { test, expect } from './fixtures.js';

/** Fait défiler jusqu'en bas tant que de nouvelles cartes arrivent ; renvoie le nombre de cartes affichées. */
async function scrollToEnd(page) {
  const cards = page.getByRole('button', { name: /^(Marquer .+ capturé|Retirer .+)$/ });
  let previous = -1;
  for (let i = 0; i < 60; i++) {
    const count = await cards.count();
    if (count === previous) break;
    previous = count;
    await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
    await page.waitForTimeout(250);
  }
  return cards.count();
}

test('Pokédex : jamais bloqué aux premiers Pokémon quand le navigateur regroupe ses avis', async ({ page }) => {
  // Chaque avis « visible ou non » arrive avec l'avis contraire juste avant, comme après un défilement rapide.
  await page.addInitScript(() => {
    const Real = window.IntersectionObserver;
    window.IntersectionObserver = class extends Real {
      constructor(callback, options) {
        super((entries, io) => callback(entries.flatMap(e => [{ target: e.target, isIntersecting: !e.isIntersecting }, e]), io), options);
      }
    };
  });
  await page.goto('/');
  const cards = page.getByRole('button', { name: /^(Marquer .+ capturé|Retirer .+)$/ });
  await expect(cards.first()).toBeVisible();
  const before = await cards.count();
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight));
  await expect.poll(() => cards.count()).toBeGreaterThan(before);
});

/** Nombre total de Pokémon des résultats, lu dans le compteur « obtenus/total · % ». */
const totalShown = async page => Number((await page.locator('text=/^\\d+\\/\\d+ · \\d+\\s%$/').first().innerText()).split('/')[1].split(' ')[0]);

test('Pokédex : tous les Pokémon s\'affichent en défilant, même après une recherche', async ({ page }) => {
  await page.goto('/');
  const total = await totalShown(page);
  expect(total).toBeGreaterThan(1000);

  // Une recherche avec peu de résultats, puis on l'efface : la liste complète doit pouvoir se charger.
  await page.getByLabel('Rechercher un Pokémon').fill('Pikachu');
  await expect.poll(() => totalShown(page)).toBeLessThan(72);
  await page.getByLabel('Rechercher un Pokémon').fill('');
  await expect.poll(() => totalShown(page)).toBe(total);
  expect(await scrollToEnd(page)).toBe(total);

  // Même chose avec un filtre de statut qui vide presque la liste.
  await page.evaluate(() => window.scrollTo(0, 0));
  await page.getByRole('tab', { name: 'Capturés' }).click();
  await page.getByRole('tab', { name: 'Tous' }).click();
  expect(await scrollToEnd(page)).toBe(total);
});

test('Pokédex entièrement défilé : les cartes hors de l\'écran ne ralentissent rien, et l\'onglet retrouve sa position', async ({ page }) => {
  await page.goto('/');
  await scrollToEnd(page);
  const cards = page.getByRole('button', { name: /^(Marquer .+ capturé|Retirer .+)$/ });
  expect(await cards.evaluateAll(list => [...new Set(list.map(b => getComputedStyle(b.parentElement).contentVisibility))])).toEqual(['auto']);
  await page.evaluate(() => window.scrollTo(0, document.documentElement.scrollHeight / 2));
  /** Première carte entière sous l'en-tête, et sa hauteur à l'écran. */
  const shown = () => cards.evaluateAll(list => {
    const first = list.find(b => b.getBoundingClientRect().top > 250);
    return `${first.getAttribute('aria-label')} à ${Math.round(first.getBoundingClientRect().top)} px`;
  });
  // Les cartes qui arrivent à l'écran prennent leur vraie hauteur.
  await page.waitForTimeout(300);
  const before = await shown();
  const tab = name => page.getByRole('navigation', { name: 'Navigation principale' }).getByRole('button', { name });
  await tab('Chasses').click();
  await expect(page.getByRole('heading', { name: 'Chasses', exact: true })).toBeAttached();
  await tab('Pokédex').click();
  expect(await shown()).toBe(before);
});
