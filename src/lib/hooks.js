import { useEffect, useRef, useState, useCallback } from 'react';
import { createBackStack } from './backStack.js';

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

const openLayer = typeof window === 'undefined' ? null
  : createBackStack({ history: window.history, onPop: listener => window.addEventListener('popstate', listener) });

/**
 * Le bouton « retour » d'Android (ou le geste d'iOS) appelle `onClose` tant que `open` est vrai et que rien
 * d'autre n'est ouvert par-dessus.
 * @param {boolean} open
 * @param {() => void} onClose
 */
export function useBackClose(open, onClose) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  useEffect(() => (open ? openLayer?.(() => onCloseRef.current?.()) : undefined), [open]);
}

export function useInstallPrompt() {
  const [event, setEvent] = useState(null);
  const [installed, setInstalled] = useState(() =>
    window.matchMedia?.('(display-mode: standalone)').matches || /** @type {any} */ (window.navigator).standalone === true);
  useEffect(() => {
    const onPrompt = e => { e.preventDefault(); setEvent(e); };
    const onInstalled = () => { setInstalled(true); setEvent(null); };
    window.addEventListener('beforeinstallprompt', onPrompt);
    window.addEventListener('appinstalled', onInstalled);
    return () => {
      window.removeEventListener('beforeinstallprompt', onPrompt);
      window.removeEventListener('appinstalled', onInstalled);
    };
  }, []);
  const prompt = useCallback(async () => {
    if (!event) return false;
    event.prompt();
    const choice = await event.userChoice.catch(() => null);
    setEvent(null);
    return choice?.outcome === 'accepted';
  }, [event]);
  return { canInstall: !!event, installed, prompt };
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

export function useDebouncedValue(value, delay = 150) {
  const [v, setV] = useState(value);
  useEffect(() => {
    const t = setTimeout(() => setV(value), delay);
    return () => clearTimeout(t);
  }, [value, delay]);
  return v;
}

/**
 * Affichage progressif d'une longue liste (rendu par paquets de `page` éléments au défilement).
 * Renvoie [limite, ref à poser sur un élément sentinelle en bas de liste]. La limite repart à `page` quand `resetKey` change.
 * @param {{ page?: number, resetKey?: unknown }} [options]
 */
export function useProgressiveList({ page = 72, resetKey } = {}) {
  const [limit, setLimit] = useState(page);
  // Repère de fin de liste en « ref callback » : l'observateur se rebranche dès que le repère réapparaît.
  // (Avec une ref simple, après une recherche à moins de `page` résultats puis effacée, le repère revenait
  // sans observateur et la liste restait bloquée aux premiers Pokémon.)
  const [sentinel, setSentinel] = useState(/** @type {Element | null} */ (null));
  useEffect(() => { setLimit(page); }, [resetKey, page]);
  useEffect(() => {
    if (!sentinel) return;
    if (typeof IntersectionObserver === 'undefined') { setLimit(Infinity); return; }
    // Le premier rappel arrive dès l'observation : si le repère est encore visible, on charge la suite.
    const io = new IntersectionObserver(entries => {
      if (entries[0].isIntersecting) setLimit(l => l + page);
    }, { rootMargin: '1200px 0px' });
    io.observe(sentinel);
    return () => io.disconnect();
  }, [sentinel, limit, page]);
  return [limit, setSentinel];
}
