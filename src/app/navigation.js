// Onglets de la barre de navigation, et ce que l'adresse demande d'ouvrir au démarrage.
import { Layers, Timer, BookOpen, BarChart3, Wrench } from 'lucide-react';

export const NAV = [
  { id: 'dex', label: 'Pokédex', icon: Layers },
  { id: 'hunts', label: 'Chasses', icon: Timer },
  { id: 'journal', label: 'Journal', icon: BookOpen },
  { id: 'stats', label: 'Stats', icon: BarChart3 },
  { id: 'tools', label: 'Outils', icon: Wrench }
];
export const TABS = NAV.map(n => n.id);

/** Onglet d'accueil : le bouton retour y ramène depuis les autres onglets. */
export const HOME = 'dex';

/** Panneaux qu'un raccourci de l'icône peut ouvrir avec `?ouvrir=` (liste des raccourcis : vite.config.js). */
export const START_PANELS = ['nouvelle-chasse', 'ce-soir'];

/**
 * Ce que l'adresse demande d'ouvrir (raccourcis de l'app installée) : onglet `?tab=` et panneau `?ouvrir=`.
 * La demande est aussitôt retirée de l'adresse : un rechargement garde l'onglet où l'on est.
 * @param {{ location: Pick<Location, 'href'>, history: Pick<History, 'state' | 'replaceState'> }} [page]
 * @returns {{ tab: string | null, panel: string | null }}
 */
export function takeStart({ location, history } = window) {
  const url = new URL(location.href);
  const take = (name, known) => {
    const value = url.searchParams.get(name);
    url.searchParams.delete(name);
    return known.includes(value) ? value : null;
  };
  const start = { tab: take('tab', TABS), panel: take('ouvrir', START_PANELS) };
  if (url.href !== location.href) history.replaceState(history.state, '', url.pathname + url.search + url.hash);
  return start;
}

/**
 * Onglet affiché au démarrage : celui que demande l'adresse, sinon le dernier utilisé, sinon le Pokédex.
 * @param {Record<string, any>} ui
 * @param {string | null} asked
 */
export const initialTab = (ui, asked) => asked || (TABS.includes(ui.tab) ? ui.tab : HOME);
