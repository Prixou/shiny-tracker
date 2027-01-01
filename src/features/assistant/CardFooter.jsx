import { Check, Undo2 } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { feedback } from '../../lib/feedback.js';
import { useSettled } from '../../lib/hooks.js';
import { useToast } from '../../ui/index.js';

/**
 * Bas d'une carte à valider : ses boutons, puis ce qu'elle est devenue. « Annuler » n'est proposé que tant que la carte
 * est la dernière action faite dans l'app : ensuite, il annulerait autre chose. `children` : boutons d'une carte validée.
 */
export default function CardFooter({ action, applyLabel, doneLabel, onApply, onDismiss, children }) {
  const { undo } = useActions();
  const toast = useToast();
  const cancel = () => {
    const { label } = undo();
    feedback.undo();
    // Remplace le message « … · Annuler » de l'action : encore affiché, il annulerait la précédente.
    toast(`Annulé\u00a0: ${label}`, { type: 'info' });
  };
  // « Annuler » prend la place d'« Appliquer » et d'« Ignorer », et inversement.
  const settled = useSettled(action.status);
  const undoable = useAppState(s => !!action.undoId && s.undoStack.at(-1)?.id === action.undoId);
  if (action.status === 'dismissed') return <div className="text-xs font-bold text-slate-400">Ignoré</div>;
  if (action.status === 'done') {
    return (
      <div className="space-y-2">
        <div className="flex items-center gap-1.5 text-sm font-bold text-emerald-300"><Check className="w-4 h-4 shrink-0" /> {doneLabel}</div>
        {(undoable || children) && (
          <div className="flex flex-wrap gap-2 *:flex-1">
            {undoable && <button className="btn-secondary min-h-11" onClick={cancel} disabled={!settled}><Undo2 className="w-4 h-4" /> Annuler</button>}
            {children}
          </div>
        )}
      </div>
    );
  }
  return (
    <div className="space-y-2">
      {action.status === 'undone' && <div className="flex items-center gap-1.5 text-sm font-bold text-slate-400"><Undo2 className="w-4 h-4" /> Annulé</div>}
      <div className="flex flex-wrap gap-2 *:flex-1">
        <button className="btn-primary min-h-11" onClick={onApply} disabled={!settled}><Check className="w-4 h-4" /> {applyLabel}</button>
        <button className="btn-secondary min-h-11" onClick={onDismiss} disabled={!settled}>Ignorer</button>
      </div>
    </div>
  );
}
