import { useEffect, useState } from 'react';
import { listPoints, watchPoints } from '../../services/restorePoints.js';

/** Nom de la section, dans les textes qui y renvoient. */
export const POINTS_PLACE = '«\u00a0Points de restauration\u00a0»';

/**
 * Points de restauration, du plus récent au plus ancien, tenus à jour. `undefined` : lecture en cours ; `null` : cet
 * appareil ne peut pas en garder.
 * @param {boolean} [isNeeded] Rien n'est lu tant que ce n'est pas vrai.
 * @returns {import('../../domain/restorePoints.js').PointInfo[] | null | undefined}
 */
export function usePoints(isNeeded = true) {
  const [points, setPoints] = useState(undefined);
  useEffect(() => {
    if (!isNeeded) return;
    let alive = true;
    const read = () => { listPoints().then(list => { if (alive) setPoints(list); }); };
    read();
    const stop = watchPoints(read);
    return () => { alive = false; stop(); };
  }, [isNeeded]);
  return points;
}
