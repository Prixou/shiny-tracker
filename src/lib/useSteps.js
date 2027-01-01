import { useEffect, useRef, useState } from 'react';
import { spreadSteps } from './steps.js';

/**
 * Résultat d'un calcul long, réparti pour ne pas figer l'écran : null en attendant, puis gardé jusqu'au suivant.
 * @template T
 * @param {(() => Generator<unknown, T>) | null} start À mémoriser (useMemo) ; null : rien à calculer.
 * @returns {T | null}
 */
export function useSteps(start) {
  const [result, setResult] = useState(/** @type {T | null} */ (null));
  // Calcul déjà terminé : pas refait quand l'onglet revient à l'écran.
  const done = useRef(/** @type {unknown} */ (null));
  useEffect(() => {
    if (!start || done.current === start) return;
    let stopped = false;
    spreadSteps(start(), () => stopped)
      .then(value => {
        if (stopped) return;
        done.current = start;
        setResult(() => /** @type {T} */ (value));
      })
      // Erreur de calcul : relancée au rendu, pour l'écran d'erreur.
      .catch(e => { if (!stopped) setResult(() => { throw e; }); });
    return () => { stopped = true; };
  }, [start]);
  return start ? result : null;
}
