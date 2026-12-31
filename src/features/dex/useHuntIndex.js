import { useMemo } from 'react';
import { huntIndexSteps, knownHuntIndex } from '../../domain/huntIndex.js';
import { useSteps } from '../../lib/useSteps.js';

/**
 * Pokémon de chaque méthode de chasse (null : lieux ou calcul en cours). Calculé une fois, sans figer l'écran.
 * @param {ReturnType<typeof import('../../state/encounters.js').useEncounters>} data
 */
export function useHuntIndex(data) {
  const ready = data && !data.error ? data : null;
  const known = ready ? knownHuntIndex(ready) : null;
  const fresh = useSteps(useMemo(() => (ready && !known ? () => huntIndexSteps(ready) : null), [ready, known]));
  return known || fresh;
}
