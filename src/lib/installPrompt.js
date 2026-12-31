// Proposition d'installation du navigateur (Chrome) : elle arrive une seule fois, juste après l'ouverture de la page.
// Écoutée dès le démarrage, avant l'affichage, elle attend le bouton « Installer l'application ».

/**
 * @typedef {object} InstallPrompt
 * @property {() => { canInstall: boolean, installed: boolean }} getState
 * @property {(fn: () => void) => () => void} subscribe Prévient à chaque changement ; renvoie le désabonnement.
 * @property {() => Promise<boolean>} prompt Ouvre la fenêtre d'installation ; vrai si elle est acceptée.
 */

/**
 * @param {{ target: Pick<EventTarget, 'addEventListener'>, installed?: boolean }} env
 *   `installed` : l'app est déjà ouverte depuis l'écran d'accueil.
 * @returns {InstallPrompt}
 */
export function createInstallPrompt({ target, installed = false }) {
  /** @type {any} */
  let event = null;
  let state = { canInstall: false, installed };
  const listeners = new Set();
  const update = patch => {
    state = { ...state, ...patch };
    listeners.forEach(fn => fn());
  };
  target.addEventListener('beforeinstallprompt', e => {
    e.preventDefault();
    event = e;
    update({ canInstall: true });
  });
  target.addEventListener('appinstalled', () => {
    event = null;
    update({ canInstall: false, installed: true });
  });
  return {
    getState: () => state,
    subscribe(fn) {
      listeners.add(fn);
      return () => { listeners.delete(fn); };
    },
    async prompt() {
      if (!event) return false;
      const asked = event;
      event = null;
      asked.prompt();
      const choice = await asked.userChoice.catch(() => null);
      // Une proposition ne sert qu'une fois ; le navigateur en renverra une si elle a été refusée.
      if (!event) update({ canInstall: false });
      return choice?.outcome === 'accepted';
    }
  };
}

const page = typeof window === 'undefined' ? null : window;

/** Proposition d'installation de cette page. */
export const installPrompt = createInstallPrompt({
  target: page || new EventTarget(),
  installed: !!page && (page.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (page.navigator).standalone === true)
});
