import { useCallback, useEffect, useLayoutEffect, useRef, useState } from 'react';
import { useActions, useStoreApi } from '../state/StoreProvider.jsx';
import { closePanels, useBackClose } from '../lib/hooks.js';
import { HOME, initialTab } from './navigation.js';

/** Réglage d'un onglet qu'un autre écran peut changer (« Voir les Pokémon » d'un tuto…) : l'onglet est alors rouvert avec. */
const SETUP = { dex: ui => ui.dexFilters, tools: ui => ui.toolsSection };
const setupOf = (tab, ui) => SETUP[tab]?.(ui);

const reducedMotion = () => window.matchMedia('(prefers-reduced-motion: reduce)').matches;

/**
 * Onglet affiché, et onglets déjà ouverts, gardés en mémoire avec leur recherche et leur position.
 * - `showTab` (barres d'onglets, bouton retour) retrouve l'onglet là où on l'avait laissé ; sur l'onglet déjà
 *   affiché, il remonte en haut.
 * - `goTo` (bouton d'un écran : « Lancer la chasse », « Chasse en cours »…) ferme tout ce qui est ouvert et montre
 *   l'onglet depuis le haut.
 * @param {string | null} asked Onglet demandé par l'adresse d'ouverture.
 * @returns {{ tab: string, opened: Record<string, number>, showTab: (tab: string) => void, goTo: (tab: string) => void }}
 *   `opened` : onglets en mémoire, avec un numéro qui change quand l'écran doit repartir de zéro.
 */
export function useTabs(asked) {
  const store = useStoreApi();
  const { setUiValue } = useActions();
  const [{ tab, opened }, setTabs] = useState(() => {
    const first = initialTab(store.getState().ui, asked);
    return { tab: first, opened: { [first]: 1 } };
  });
  const tabRef = useRef(tab);
  // Position et réglage de chaque onglet au moment où on l'a quitté, et position à donner à celui qui s'affiche.
  const left = useRef(/** @type {Record<string, { y: number, setup: unknown }>} */ ({}));
  const nextY = useRef(0);

  const change = useCallback((next, fromTop) => {
    const { ui } = store.getState();
    left.current[tabRef.current] = { y: window.scrollY, setup: setupOf(tabRef.current, ui) };
    const before = left.current[next];
    const restart = !before || before.setup !== setupOf(next, ui);
    nextY.current = restart || fromTop ? 0 : before.y;
    tabRef.current = next;
    setTabs(s => ({ tab: next, opened: restart ? { ...s.opened, [next]: (s.opened[next] || 0) + 1 } : s.opened }));
    setUiValue('tab', next);
  }, [store, setUiValue]);

  const showTab = useCallback(next => {
    if (next !== tabRef.current) change(next, false);
    else window.scrollTo({ top: 0, behavior: reducedMotion() ? 'auto' : 'smooth' });
  }, [change]);

  const goTo = useCallback(next => {
    closePanels();
    if (next !== tabRef.current) return change(next, true);
    // Déjà affiché : un bouton posé par-dessus (alerte, panneau) vient peut-être de changer son réglage.
    if (SETUP[next]) setTabs(s => ({ ...s, opened: { ...s.opened, [next]: s.opened[next] + 1 } }));
    window.scrollTo({ top: 0 });
  }, [change]);

  useLayoutEffect(() => { window.scrollTo({ top: nextY.current }); }, [tab]);
  // Bouton retour d'Android : d'abord le Pokédex, puis seulement la sortie de l'app.
  useBackClose(tab !== HOME, () => showTab(HOME), { page: true });
  // Un rechargement rouvre l'onglet demandé par l'adresse. (Au tour suivant : la sauvegarde automatique, branchée par
  // un composant parent, n'écoute le store qu'après cet effet.)
  useEffect(() => { if (asked) queueMicrotask(() => setUiValue('tab', asked)); }, [asked, setUiValue]);
  // À chaque retour dans l'historique, le navigateur remettrait la page à la hauteur de l'onglet précédent.
  useEffect(() => { window.history.scrollRestoration = 'manual'; }, []);

  return { tab, opened, showTab, goTo };
}
