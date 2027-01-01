import { useEffect, useRef, useSyncExternalStore } from 'react';
import { appUpdate } from '../lib/appUpdate.js';
import { useAppState } from '../state/StoreProvider.jsx';
import { useToast } from '../ui/index.js';
import { reloadApp } from './updates.js';

/** Chasse en pause ou finie : son message « Annuler » passe d'abord. */
const AFTER_HUNT = 5_000;

/**
 * Annonce une nouvelle version, une seule fois. Jamais pendant qu'un chrono tourne : le message couvrirait les boutons
 * du compteur pendant dix secondes.
 */
export function useUpdateToast() {
  const toast = useToast();
  const isReady = useSyncExternalStore(appUpdate.subscribe, () => appUpdate.getStatus() === 'ready');
  const isHunting = useAppState(s => s.hunts.some(h => h.startedAt));
  const isTold = useRef(false);
  const delay = useRef(0);
  useEffect(() => {
    if (isHunting) delay.current = AFTER_HUNT;
    if (isHunting || !isReady || isTold.current) return;
    const timer = setTimeout(() => {
      isTold.current = true;
      toast('Nouvelle version prête', { type: 'info', duration: 10_000, action: { label: 'Recharger', onClick: reloadApp } });
    }, delay.current);
    return () => clearTimeout(timer);
  }, [isReady, isHunting, toast]);
}
