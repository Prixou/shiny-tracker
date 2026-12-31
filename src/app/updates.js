import { registerSW } from 'virtual:pwa-register';
import { appUpdate, isHeld } from '../lib/appUpdate.js';
import { getRemoteState } from '../lib/mediaRemote.js';
import { keepFirstImages } from './firstImages.js';
import { moveOldImages } from './imageCache.js';

// Mises à jour de l'app. Une nouvelle version s'installe en arrière-plan et remplace les fichiers de l'ancienne.
// On ne recharge jamais la page sous les doigts : un message le propose, et le rechargement se fait tout seul
// quand l'app passe en arrière-plan, sauf si quelque chose d'en cours serait perdu (voir isBusy).

const RELOADED_KEY = 'shp:reloaded-at';
/** Deux rechargements automatiques de suite : le fichier manque vraiment, on laisse l'écran d'erreur s'afficher. */
const RETRY_AFTER = 20_000;
/** Laisse d'abord s'afficher les images de l'écran d'accueil. */
const MOVE_IMAGES_AFTER = 4_000;

/** Recherche tapée, encore à l'écran (Pokédex, Journal, carte, recettes). */
const isSearching = () => [...document.querySelectorAll('input[type="search"]')].some(field => field.value && field.offsetParent);
/** Panneau ouvert (saisie en cours), compteur aux écouteurs actif, recherche ou autre action en cours (`holdReload`). */
const isBusy = () => document.documentElement.classList.contains('sheet-open') || getRemoteState().active || isHeld() || isSearching();

export const reloadApp = () => window.location.reload();

/**
 * Prévient quand une nouvelle version est prête (tout de suite si elle l'est déjà).
 * @param {() => void} fn
 * @returns {() => void} Désabonnement.
 */
export function onUpdateReady(fn) {
  const tell = () => { if (appUpdate.getStatus() === 'ready') fn(); };
  tell();
  return appUpdate.subscribe(tell);
}

function updateInstalled() {
  if (appUpdate.getStatus() === 'ready') return;
  appUpdate.setReady();
  const reloadIfHidden = () => { if (document.visibilityState === 'hidden' && !isBusy()) reloadApp(); };
  reloadIfHidden();
  document.addEventListener('visibilitychange', reloadIfHidden);
}

let placesFailed = false;
/**
 * Un écran chargé à la demande a disparu du serveur (nouvelle version publiée pendant que l'app est ouverte) :
 * on recharge une fois pour prendre la nouvelle version. Hors ligne, recharger n'aiderait pas.
 * Lieux de capture : l'écran propose déjà de réessayer, on ne recharge que si le nouvel essai échoue aussi.
 * @param {Event & { payload?: Error }} e
 */
function onMissingFile(e) {
  if (!navigator.onLine) return;
  if (!placesFailed && /\/encounters-/.test(e.payload?.message || '')) { placesFailed = true; return; }
  const last = Number(sessionStorage.getItem(RELOADED_KEY)) || 0;
  if (Date.now() - last < RETRY_AFTER) return;
  sessionStorage.setItem(RELOADED_KEY, String(Date.now()));
  e.preventDefault();
  reloadApp();
}

/** À appeler une fois au démarrage : service worker, fichiers manquants, images à garder hors ligne. */
export function startUpdates() {
  window.addEventListener('vite:preloadError', onMissingFile);
  keepFirstImages();
  registerSW({ immediate: true, onNeedReload: updateInstalled, onRegisteredSW: (_url, registration) => appUpdate.attach(registration) });
  setTimeout(() => moveOldImages().catch(() => {}), MOVE_IMAGES_AFTER);
}
