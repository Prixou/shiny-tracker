// Nouvelles versions de l'app. Le navigateur n'en cherche une qu'au chargement de la page : une app gardée ouverte
// plusieurs jours n'en verrait aucune. On en cherche donc aussi au retour au premier plan, et sur demande (Réglages).

/** Au retour au premier plan, une recherche par heure suffit. */
const CHECK_EVERY = 60 * 60_000;

/**
 * - `idle` : rien cherché depuis l'ouverture ; `checking` : recherche ou installation en cours ;
 * - `current` : pas de version plus récente ; `failed` : recherche impossible (hors ligne…) ;
 * - `ready` : nouvelle version installée, elle s'affichera au prochain rechargement.
 * @typedef {'idle' | 'checking' | 'current' | 'failed' | 'ready'} UpdateStatus
 */

/**
 * @typedef {object} AppUpdate
 * @property {() => UpdateStatus | null} getStatus null : pas de mise à jour possible ici (sans service worker).
 * @property {(fn: () => void) => () => void} subscribe Prévient à chaque changement ; renvoie le désabonnement.
 * @property {(registration: ServiceWorkerRegistration | undefined) => void} attach Service worker de l'app, une fois enregistré.
 * @property {() => Promise<void>} check Cherche une nouvelle version ; si elle existe, elle s'installe aussitôt.
 * @property {() => void} setReady Nouvelle version installée.
 */

/**
 * @param {{ page?: Pick<Document, 'visibilityState' | 'addEventListener'>, now?: () => number }} [env]
 * @returns {AppUpdate}
 */
export function createAppUpdate({ page = globalThis.document, now = () => Date.now() } = {}) {
  /** @type {UpdateStatus | null} */
  let status = null;
  /** @type {ServiceWorkerRegistration | null} */
  let registration = null;
  let checkedAt = 0;
  const listeners = new Set();
  /** @param {UpdateStatus} next */
  const set = next => {
    if (status === next || status === 'ready') return;
    status = next;
    listeners.forEach(fn => fn());
  };

  async function check() {
    if (!registration || status === 'checking' || status === 'ready') return;
    checkedAt = now();
    set('checking');
    try {
      await registration.update();
    } catch {
      checkedAt = 0; // pas de réseau : nouvel essai au prochain retour
      set('failed');
      return;
    }
    const found = registration.installing || registration.waiting;
    if (!found) { set('current'); return; }
    found.addEventListener('statechange', () => {
      // Première installation de l'app : rien de plus récent à attendre. Une mise à jour passe par `setReady`.
      if (found.state === 'activated') set('current');
      if (found.state === 'redundant') set('failed');
    });
  }

  return {
    getStatus: () => status,
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    attach(found) {
      if (!found || registration) return;
      registration = found;
      checkedAt = now(); // le navigateur vient de regarder, au chargement
      set('idle');
      page.addEventListener('visibilitychange', () => {
        if (page.visibilityState === 'visible' && now() - checkedAt >= CHECK_EVERY) check();
      });
    },
    check,
    setReady: () => set('ready')
  };
}

/** Mises à jour de cette page. */
export const appUpdate = createAppUpdate();

/** Deux rechargements automatiques de suite : le fichier manque vraiment, on laisse l'écran d'erreur s'afficher. */
const RETRY_AFTER = 20_000;
/**
 * Un écran chargé à la demande a disparu : recharger la page le rendra-t-il ? En ligne, oui, depuis le serveur ; hors
 * ligne, seulement si la nouvelle version, qui a remplacé ses fichiers, est déjà sur l'appareil.
 * @param {{ isOnline: boolean, status: UpdateStatus | null, reloadedAt: number, now?: number }} page `reloadedAt` : dernier
 *   rechargement automatique.
 */
export const canReload = ({ isOnline, status, reloadedAt, now = Date.now() }) => (isOnline || status === 'ready') && now - reloadedAt >= RETRY_AFTER;

/** Actions en cours qu'un rechargement ferait perdre. */
const holds = new Set();

/**
 * Retient le rechargement automatique tant qu'une action est en cours : code attendu par e-mail, fichier en train
 * d'être choisi, images en téléchargement… Toutes mettent l'app en arrière-plan sans panneau ouvert.
 * @returns {() => void} À appeler à la fin de l'action.
 */
export function holdReload() {
  const hold = {};
  holds.add(hold);
  return () => { holds.delete(hold); };
}

export const isHeld = () => holds.size > 0;
