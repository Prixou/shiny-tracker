import { useEffect, useLayoutEffect, useRef } from 'react';

/**
 * Ramène en haut de la page quand la liste affichée change (recherche, onglet, filtre, tri) : sinon la nouvelle liste
 * s'ouvre à la hauteur de l'ancienne et ses premiers Pokémon semblent manquer.
 * La clé est comparée à la dernière montrée : revenir sur l'écran sans rien changer ne fait pas défiler.
 * @param {string} key
 */
export function useListTop(key) {
  const shown = useRef(key);
  // Fermer le panneau des filtres défait une étape de l'historique : le navigateur remettrait l'ancienne hauteur.
  useEffect(() => { window.history.scrollRestoration = 'manual'; }, []);
  useLayoutEffect(() => {
    if (shown.current === key) return;
    shown.current = key;
    window.scrollTo({ top: 0 });
  }, [key]);
}
