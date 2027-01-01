import { useEffect, useLayoutEffect, useRef, useState, useSyncExternalStore } from 'react';
import { holdReload } from './appUpdate.js';
import { createBackStack } from './backStack.js';
import { installPrompt } from './installPrompt.js';

// Re-rend le composant chaque seconde tant que `active` est vrai (affichage des chronomètres).
export function useNow(active, interval = 1000) {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    if (!active) return;
    setNow(Date.now());
    const t = setInterval(() => setNow(Date.now()), interval);
    return () => clearInterval(t);
  }, [active, interval]);
  return now;
}

/**
 * Vrai tant que l'écran a été touché (ou que `signal` a changé) il y a moins de `limit` ms.
 * @param {number} limit
 * @param {unknown} [signal]
 */
export function useRecentActivity(limit, signal) {
  const [recent, setRecent] = useState(true);
  useEffect(() => {
    let timer;
    const restart = () => {
      clearTimeout(timer);
      setRecent(true);
      timer = setTimeout(() => setRecent(false), limit);
    };
    restart();
    const onVisible = () => { if (document.visibilityState === 'visible') restart(); };
    window.addEventListener('pointerdown', restart, { passive: true });
    window.addEventListener('keydown', restart);
    document.addEventListener('visibilitychange', onVisible);
    return () => {
      clearTimeout(timer);
      window.removeEventListener('pointerdown', restart);
      window.removeEventListener('keydown', restart);
      document.removeEventListener('visibilitychange', onVisible);
    };
  }, [limit, signal]);
  return recent;
}

// Garde l'écran allumé (Screen Wake Lock API) tant que `enabled` est vrai.
export function useWakeLock(enabled) {
  const [active, setActive] = useState(false);
  useEffect(() => {
    if (!enabled || !('wakeLock' in navigator)) return;
    let lock = null;
    let cancelled = false;
    const acquire = async () => {
      if (document.visibilityState !== 'visible' || cancelled) return;
      try {
        const got = await navigator.wakeLock.request('screen');
        // Chasse quittée pendant la demande : on rend le verrou, sinon l'écran resterait allumé.
        if (cancelled) { got.release().catch(() => {}); return; }
        lock = got;
        setActive(true);
        lock.addEventListener('release', () => setActive(false));
      } catch {
        setActive(false);
      }
    };
    acquire();
    const onVis = () => { if (document.visibilityState === 'visible') acquire(); };
    document.addEventListener('visibilitychange', onVis);
    return () => {
      cancelled = true;
      document.removeEventListener('visibilitychange', onVis);
      lock?.release().catch(() => {});
      setActive(false);
    };
  }, [enabled]);
  return active;
}

const backStack = typeof window === 'undefined' ? null
  : createBackStack({ history: window.history, page: window.location, onPop: listener => window.addEventListener('popstate', listener) });

/**
 * Le bouton « retour » d'Android (ou le geste d'iOS) appelle `onClose` tant que `open` est vrai et que rien
 * d'autre n'est ouvert par-dessus.
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {{ page?: boolean }} [options] `page` : un onglet et non un panneau, il reste sous tous les panneaux.
 */
export function useBackClose(open, onClose, { page = false } = {}) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Avant l'affichage : un retour pressé dès que le panneau apparaît le ferme déjà.
  useLayoutEffect(() => (open ? backStack?.open(() => onCloseRef.current?.(), { page }) : undefined), [open, page]);
}

/** Ferme tout ce qui est ouvert par-dessus les onglets : à appeler avant de montrer un autre écran. */
export const closePanels = () => backStack?.closePanels();

/**
 * Lien vers l'app, lu dans son adresse (`#…`) à l'ouverture ou pendant qu'elle est là. Il en sort dès qu'il est lu (dans
 * le second cas, par lib/backStack.js) : ni « retour » ni un rechargement ne le relisent.
 * @template T
 * @param {(url: string) => T | null} read
 * @returns {[T | null, (link: T | null) => void]}
 */
export function useLink(read) {
  const [link, setLink] = useState(() => read(window.location.href));
  useEffect(() => {
    if (read(window.location.href)) window.history.replaceState(window.history.state, '', window.location.pathname + window.location.search);
    const onLink = e => setLink(was => read(e.newURL) || was);
    window.addEventListener('hashchange', onLink);
    return () => window.removeEventListener('hashchange', onLink);
  }, [read]);
  return [link, setLink];
}

/**
 * Tant que `active` est vrai, une nouvelle version ne recharge pas l'app en arrière-plan : ce qui est à l'écran serait
 * perdu. Inutile dans un panneau, qui la retient déjà.
 * @param {boolean} active
 */
export function useHoldReload(active) {
  useEffect(() => (active ? holdReload() : undefined), [active]);
}

/** Installation de l'app : possible ? déjà faite ? et la fonction du bouton « Installer l'application ». */
export function useInstallPrompt() {
  const state = useSyncExternalStore(installPrompt.subscribe, installPrompt.getState);
  return { ...state, prompt: installPrompt.prompt };
}

export function useOnline() {
  const [online, setOnline] = useState(() => navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(true);
    const off = () => setOnline(false);
    window.addEventListener('online', on);
    window.addEventListener('offline', off);
    return () => { window.removeEventListener('online', on); window.removeEventListener('offline', off); };
  }, []);
  return online;
}

/**
 * Hauteur d'un bloc, tenue à jour dans une variable CSS de son parent : ce qui suit s'y adapte, quels que soient la police
 * du téléphone et la taille du texte.
 * @param {string} name `--…`
 * @returns {import('react').RefObject<HTMLDivElement | null>} à donner au bloc
 */
export function useHeightVar(name) {
  const ref = useRef(/** @type {HTMLDivElement | null} */ (null));
  // Avant l'affichage : rien ne bouge sous les yeux.
  useLayoutEffect(() => {
    const el = ref.current;
    if (!el) return;
    const measure = () => el.parentElement?.style.setProperty(name, `${el.offsetHeight}px`);
    measure();
    const resized = new ResizeObserver(measure);
    resized.observe(el);
    return () => resized.disconnect();
  }, [name]);
  return ref;
}

export function useDebouncedValue(value, delay = 150) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

/**
 * Vrai quand `value` n'a pas changé depuis une demi-seconde. Un bouton qui en remplace un autre sous le doigt attend ce
 * moment pour agir : sinon, un double appui fait puis défait.
 */
export const useSettled = value => useDebouncedValue(value, 500) === value;

/**
 * Affichage progressif d'une longue liste (rendu par paquets de `page` éléments au défilement).
 * Renvoie [limite, ref à poser sur un élément sentinelle en bas de liste]. La limite repart à `page` quand `resetKey` change.
 * @param {{ page?: number, resetKey?: unknown }} [options]
 */
export function useProgressiveList({ page = 72, resetKey } = {}) {
  // La limite est gardée avec sa clé : elle repart de `page` avec une nouvelle recherche, mais pas quand on
  // revient sur un onglet resté en mémoire.
  const [shown, setShown] = useState({ resetKey, limit: page });
  const limit = shown.resetKey === resetKey ? shown.limit : page;
  // Repère de fin de liste en « ref callback » : l'observateur se rebranche dès que le repère réapparaît.
  // (Avec une ref simple, après une recherche à moins de `page` résultats puis effacée, le repère revenait
  // sans observateur et la liste restait bloquée aux premiers Pokémon.)
  const [sentinel, setSentinel] = useState(/** @type {Element | null} */ (null));
  useEffect(() => {
    if (!sentinel) return;
    if (typeof IntersectionObserver === 'undefined') { setShown({ resetKey, limit: Infinity }); return; }
    // Le premier rappel arrive dès l'observation : si le repère est encore visible, on charge la suite.
    // Plusieurs avis peuvent arriver ensemble : c'est le dernier qui compte.
    const io = new IntersectionObserver(entries => {
      if (entries.at(-1).isIntersecting) setShown({ resetKey, limit: limit + page });
    }, { rootMargin: '1200px 0px' });
    io.observe(sentinel);
    return () => io.disconnect();
  }, [sentinel, limit, page, resetKey]);
  return [limit, setSentinel];
}
