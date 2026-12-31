// Images gardées pour le mode hors ligne : leur liste, celles qui sont déjà là, et le téléchargement des autres. Elles
// vont dans le cache « images » du service worker (voir vite.config.js), que l'app consulte toujours en premier.
import { POKE_BALLS, POKEMON_TYPES, ballSprite } from '../data/constants.js';
import { POKEDEX, artworkUrl, spriteUrl } from '../data/pokedex.js';

const CACHE = 'images';
const AT_ONCE = 8;
/** Refus à la suite au bout desquels on n'insiste plus : réseau trop faible, serveur d'images chargé, téléphone plein. */
const GIVE_UP = 24;

/** Petits sprites qui n'existent pas à cette adresse (Paragruel ♀ et Fragroin ♀) : l'app montre leur illustration. */
const NO_SPRITE = /\/pokemon\/shiny\/female\/(902|916)\.png$/;
const imageOf = p => (NO_SPRITE.test(spriteUrl(p)) ? artworkUrl(p) : spriteUrl(p));

/** Même adresse que `TypeIcon` (ui/pokemon.jsx). */
const typeIcon = type => `https://raw.githubusercontent.com/duiker101/pokemon-type-svg-icons/master/icons/${type}.svg`;

/**
 * Toutes les images des listes et des fiches : Pokémon, variantes et femelles, Balls, icônes de type.
 * @returns {string[]}
 */
export const offlineImages = () => [...new Set([...POKEDEX.map(imageOf), ...POKE_BALLS.map(b => ballSprite(b.id)), ...POKEMON_TYPES.map(t => typeIcon(t.id))])];

/**
 * Parmi ces images, celles qui manquent sur l'appareil.
 * @param {string[]} urls
 * @returns {Promise<string[]>}
 */
export async function missingImages(urls) {
  if (!('caches' in globalThis)) return urls;
  const cache = await caches.open(CACHE);
  const kept = new Set((await cache.keys()).map(request => request.url));
  return urls.filter(url => !kept.has(url));
}

/** Délai laissé au service worker pour ranger les dernières images. */
const SETTLE = [100, 300, 800, 2000];

/**
 * Télécharge ces images, quelques-unes à la fois.
 * @param {string[]} urls
 * @param {(done: number) => void} [onProgress] Nombre d'images traitées.
 * @returns {Promise<string[]>} Celles qui manquent encore sur l'appareil.
 */
export async function downloadImages(urls, onProgress = () => {}) {
  const cache = await caches.open(CACHE);
  const queue = [...urls];
  let refused = 0;
  let inARow = 0;
  const next = async () => {
    while (queue.length && inARow < GIVE_UP && navigator.onLine) {
      const url = queue.shift();
      const res = await fetch(url, { mode: 'cors', credentials: 'omit' }).catch(() => null);
      // Le service worker la range lui-même ; à la toute première visite, il ne s'occupe pas encore de la page.
      const isKept = res?.ok && (navigator.serviceWorker?.controller || await cache.put(url, res).then(() => true, () => false));
      inARow = isKept ? 0 : inARow + 1;
      if (!isKept) refused++;
      onProgress(urls.length - queue.length);
    }
  };
  await Promise.all(Array.from({ length: AT_ONCE }, next));
  // Seul le contenu du cache fait foi : une image reçue mais pas rangée ne serait pas là hors ligne.
  let missing = await missingImages(urls);
  for (const delay of SETTLE) {
    if (missing.length <= refused + queue.length) break;
    await new Promise(resolve => setTimeout(resolve, delay));
    missing = await missingImages(urls);
  }
  return missing;
}
