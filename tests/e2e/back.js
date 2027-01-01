import { expect } from '@playwright/test';

/**
 * Bouton Retour d'Android. Un panneau pose son étape d'historique juste après son affichage : un test va plus vite
 * qu'un doigt, il doit l'attendre.
 * @param {import('@playwright/test').Page} page
 * @param {number} steps Étapes ouvertes : un onglet autre que le Pokédex, puis chaque panneau.
 */
export async function goBack(page, steps) {
  await expect.poll(() => page.evaluate(() => window.history.state?.step || 0)).toBe(steps);
  await page.goBack();
}
