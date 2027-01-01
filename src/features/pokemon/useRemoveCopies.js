import { useCallback } from 'react';
import { useActions } from '../../state/StoreProvider.jsx';
import { useConfirm } from '../../ui/index.js';

/**
 * Retirer tous les exemplaires d'un Pokémon (annulable).
 * @returns {(p: { key: string, name: string }, count: number, ask?: boolean) => Promise<boolean>} `ask` : demander
 *   d'abord confirmation ; renvoie faux si l'utilisateur renonce.
 */
export function useRemoveCopies() {
  const { removeCatchesOf } = useActions();
  const confirm = useConfirm();
  return useCallback(async (p, count, ask = true) => {
    const message = `${count > 1 ? `${count} exemplaires et leurs détails seront supprimés` : 'Ton exemplaire et ses détails seront supprimés'} (jeu, date, Ball, rencontres, notes…). Tu pourras annuler juste après.`;
    if (ask && !(await confirm({ title: `Retirer ${p.name}\u00a0?`, message, confirmLabel: 'Retirer', danger: true }))) return false;
    removeCatchesOf(p.key, `${p.name} retiré`);
    return true;
  }, [confirm, removeCatchesOf]);
}
