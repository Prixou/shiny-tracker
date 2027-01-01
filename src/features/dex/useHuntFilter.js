import { useMemo } from 'react';
import { useEncounters } from '../../state/encounters.js';
import { useHuntIndex } from '../../state/huntIndex.js';

const NONE = new Set();

/**
 * Pokémon de la méthode choisie dans le filtre « Chassable avec » (les données de lieux se chargent à la demande).
 * @param {string | undefined} hunt « jeu|méthode » ou 'all'.
 * @returns {{ keys: Set<string> | null, status: 'off' | 'loading' | 'error' | 'ready', retry?: () => void }} `retry` : recharger après un échec.
 */
export function useHuntFilter(hunt) {
  const active = !!hunt && hunt !== 'all';
  const data = useEncounters(active);
  const index = useHuntIndex(active ? data : null);
  return useMemo(() => {
    if (!active) return { keys: null, status: 'off' };
    if (data?.error) return { keys: NONE, status: 'error', retry: data.retry };
    if (!index) return { keys: NONE, status: 'loading' };
    return { keys: index.byId.get(hunt)?.keys || NONE, status: 'ready' };
  }, [active, data, index, hunt]);
}
