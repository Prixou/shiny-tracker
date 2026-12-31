import { X } from 'lucide-react';
import { countOf } from '../../lib/format.js';

/**
 * Barre du mode sélection, à portée de pouce. Elle prend la place de la navigation (retrouvée en quittant la sélection) :
 * les messages « Annuler », affichés juste au-dessus, ne la recouvrent pas.
 */
export default function SelectionBar({ count, onEdit, onClose }) {
  return (
    <div role="toolbar" aria-label="Sélection"
      className="fixed z-[45] inset-x-0 bottom-0 pb-safe bg-slate-900 border-t border-amber-500/40 md:inset-x-auto md:right-[5.5rem] md:bottom-6 md:w-96 md:border md:rounded-2xl md:shadow-xl md:shadow-black/40">
      <div className="flex items-center gap-2 px-4 md:px-1.5 h-[var(--nav-h)]">
        <button onClick={onClose} className="icon-btn -ml-2 md:ml-0" aria-label="Quitter la sélection">
          <X className="w-5 h-5" />
        </button>
        <span className="flex-1 min-w-0 text-sm font-bold text-slate-100 truncate" aria-live="polite">{countOf(count, 'sélectionnés')}</span>
        <button onClick={onEdit} disabled={!count} className="btn-primary px-6 shrink-0">Modifier</button>
      </div>
    </div>
  );
}
