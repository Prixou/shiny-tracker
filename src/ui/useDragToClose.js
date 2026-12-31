import { useRef } from 'react';

/** Distance (px) ou vitesse (px/ms) à partir desquelles le panneau se ferme au lâcher. */
const FAR = 120;
const FAST = 0.5;
const SLIDE = 180;

/**
 * Panneau glissant qu'on ferme en le tirant vers le bas par sa poignée ou son en-tête (au doigt seulement).
 * Renvoie les gestionnaires à poser sur la zone de prise, qui doit avoir `touch-action: none`.
 * @param {{ current: HTMLElement | null }} panelRef
 * @param {() => void} onClose
 */
export function useDragToClose(panelRef, onClose) {
  const drag = useRef(/** @type {{ id: number, y: number, at: number, dy: number } | null} */ (null));
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;

  const move = (dy, animated) => {
    const panel = panelRef.current;
    if (!panel) return;
    panel.style.transition = animated ? `transform ${SLIDE}ms ease-out` : 'none';
    panel.style.transform = dy ? `translateY(${typeof dy === 'number' ? `${dy}px` : dy})` : '';
  };

  const release = e => {
    const d = drag.current;
    if (!d || d.id !== e.pointerId) return;
    drag.current = null;
    const speed = d.dy / Math.max(1, e.timeStamp - d.at);
    if (e.type === 'pointerup' && (d.dy > FAR || (d.dy > 24 && speed > FAST))) {
      move('100%', true);
      setTimeout(() => {
        onCloseRef.current();
        // Fermeture refusée (choix obligatoire) : le panneau revient.
        setTimeout(() => move(0, true), SLIDE);
      }, SLIDE);
    } else {
      move(0, true);
    }
  };

  return {
    onPointerDown(e) {
      // Les boutons de l'en-tête restent de simples boutons ; à la souris, on ferme avec la croix.
      if (e.pointerType === 'mouse' || drag.current || e.target.closest('button, a, input, select, textarea')) return;
      drag.current = { id: e.pointerId, y: e.clientY, at: e.timeStamp, dy: 0 };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove(e) {
      const d = drag.current;
      if (!d || d.id !== e.pointerId) return;
      d.dy = Math.max(0, e.clientY - d.y);
      move(d.dy, false);
    },
    onPointerUp: release,
    onPointerCancel: release
  };
}
