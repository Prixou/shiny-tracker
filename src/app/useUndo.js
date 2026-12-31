import { useCallback, useEffect } from 'react';
import { useActions, useStoreApi } from '../state/StoreProvider.jsx';
import { useToast } from '../ui/index.js';
import { feedback } from '../lib/feedback.js';

/**
 * Annulation : chaque action annulable affiche un toast « Annuler » ; une annulation propose « Rétablir ».
 * Clavier : Ctrl/Cmd+Z annule, Ctrl/Cmd+Maj+Z ou Ctrl+Y rétablit.
 * Renvoie les fonctions des boutons ↶ et ↷ de l'en-tête.
 */
export function useUndo() {
  const store = useStoreApi();
  const { undo, redo } = useActions();
  const toast = useToast();

  // Le toast d'une action rétablie vient de l'abonnement ci-dessous, comme pour une nouvelle action.
  const doRedo = useCallback(() => {
    if (redo()) feedback.tap();
  }, [redo]);

  const doUndo = useCallback(() => {
    const entry = undo();
    if (!entry) return;
    feedback.undo();
    toast(`Annulé\u00a0: ${entry.label}`, { type: 'info', action: { label: 'Rétablir', onClick: doRedo }, duration: 6000 });
  }, [undo, toast, doRedo]);

  // Nouvelle entrée d'annulation → toast, affiché après les éventuels messages de l'action elle-même.
  useEffect(() => store.subscribe((s, prev) => {
    const top = s.undoStack.at(-1);
    if (!top || prev.undoStack.includes(top)) return;
    queueMicrotask(() => toast(top.label, { action: { label: 'Annuler', onClick: doUndo }, duration: 4500 }));
  }), [store, toast, doUndo]);

  useEffect(() => {
    const onKey = e => {
      if (!(e.ctrlKey || e.metaKey) || ['INPUT', 'TEXTAREA'].includes(document.activeElement?.tagName)) return;
      const key = e.key.toLowerCase();
      const run = key === 'z' ? (e.shiftKey ? doRedo : doUndo) : key === 'y' ? doRedo : null;
      if (!run) return;
      e.preventDefault();
      run();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [doUndo, doRedo]);

  return { undo: doUndo, redo: doRedo };
}
