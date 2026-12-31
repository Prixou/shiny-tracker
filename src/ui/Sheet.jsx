import { useEffect, useRef } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';
import { useBackClose } from '../lib/hooks.js';
import { useDragToClose } from './useDragToClose.js';

// Pile des fenêtres ouvertes : Échap ne ferme que celle du dessus.
const sheetStack = [];

/** Éléments qui rouvriraient le clavier du téléphone : on ne leur rend pas le focus à la fermeture. */
const TEXT_FIELD = 'input, textarea, select';

/**
 * Panneau glissant depuis le bas sur mobile, fenêtre centrée sur grand écran. Se ferme avec la croix, le fond,
 * le bouton retour d'Android, Échap, ou en le tirant vers le bas par sa poignée ou son en-tête.
 */
export function Sheet({ open, onClose, title, label, subtitle, icon, actions, children, footer, wide = false, full = false, bodyRef }) {
  useBackClose(open, onClose);
  const panelRef = useRef(null);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const grip = useDragToClose(panelRef, () => onCloseRef.current?.());
  // Bouton qui a ouvert le panneau, relevé avant qu'un champ du panneau ne prenne le focus (autoFocus).
  const openerRef = useRef(/** @type {HTMLElement | null} */ (null));
  if (open && !openerRef.current) openerRef.current = /** @type {HTMLElement | null} */ (document.activeElement);
  if (!open) openerRef.current = null;

  useEffect(() => {
    if (!open) return;
    const id = Symbol('sheet');
    sheetStack.push(id);
    document.documentElement.classList.add('sheet-open');
    // Lecteur d'écran et clavier : le focus entre dans le panneau, puis revient au bouton qui l'a ouvert.
    const opener = openerRef.current;
    const panel = panelRef.current;
    if (panel && !panel.contains(document.activeElement)) panel.focus({ preventScroll: true });
    const onKey = e => {
      if (e.key === 'Escape' && sheetStack[sheetStack.length - 1] === id) {
        e.stopImmediatePropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      sheetStack.splice(sheetStack.indexOf(id), 1);
      if (!sheetStack.length) document.documentElement.classList.remove('sheet-open');
      if (opener?.isConnected && !opener.matches(TEXT_FIELD)) opener.focus({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;
  return createPortal(
    <div className="fixed inset-0 z-50 flex items-end sm:items-center justify-center" role="dialog" aria-modal="true" aria-label={title || label}>
      <div className="absolute inset-0 bg-slate-950/70 backdrop-blur-sm animate-fade-in" onClick={onClose} />
      <div
        ref={panelRef}
        tabIndex={-1}
        className={`relative w-full ${wide ? 'sm:max-w-2xl' : 'sm:max-w-lg'} ${full ? 'h-[92dvh]' : 'max-h-[92dvh]'} flex flex-col bg-slate-900 border border-slate-800 sm:rounded-3xl rounded-t-3xl shadow-2xl animate-sheet-up sm:animate-pop-in overscroll-contain outline-none`}
      >
        <div {...grip} className="touch-none">
          <div className="sm:hidden flex justify-center pt-2.5 pb-2.5" aria-hidden="true">
            <div className="w-10 h-1.5 rounded-full bg-slate-700" />
          </div>
          {title && (
            <div className="flex items-center gap-3 px-5 pt-0.5 sm:pt-5 pb-3 border-b border-slate-800/80">
              {icon && <div className="shrink-0 text-amber-400">{icon}</div>}
              <div className="min-w-0 flex-1">
                <h2 className="text-base font-black text-white truncate">{title}</h2>
                {subtitle && <p className="text-xs text-slate-400 truncate">{subtitle}</p>}
              </div>
              {actions}
              <button onClick={onClose} className="icon-btn -mr-2" aria-label="Fermer">
                <X className="w-5 h-5" />
              </button>
            </div>
          )}
        </div>
        <div ref={bodyRef} className="flex-1 overflow-y-auto overscroll-contain px-5 py-4">{children}</div>
        {footer && <div className="px-5 pt-3 pb-safe-4 border-t border-slate-800/80 bg-slate-900 sm:rounded-b-3xl">{footer}</div>}
        {!footer && <div className="pb-safe" />}
      </div>
    </div>,
    document.body
  );
}
