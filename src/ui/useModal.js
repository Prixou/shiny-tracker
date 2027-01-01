import { useLayoutEffect, useRef } from 'react';

// Fenêtres ouvertes, de la plus ancienne à celle du dessus.
/** @type {HTMLElement[]} */
const stack = [];

/** Éléments qui rouvriraient le clavier du téléphone : on ne leur rend pas le focus à la fermeture. */
const TEXT_FIELD = 'input, textarea, select';

/** Seule la fenêtre du dessus répond : le reste de la page ne prend ni focus, ni toucher, ni lecture d'écran. */
function update() {
  const top = stack.at(-1);
  document.documentElement.classList.toggle('sheet-open', !!top);
  const page = document.getElementById('root');
  if (page) page.inert = !!top;
  for (const node of stack) node.inert = node !== top;
}

/**
 * Fenêtre posée par-dessus la page (panneau, « Félicitations ! ») : le focus y entre à l'ouverture et revient au
 * bouton d'origine à la fermeture, le reste de la page est inerte, et Échap ferme celle du dessus.
 * @param {boolean} open
 * @param {() => void} onClose
 * @param {{ frame: { current: HTMLElement | null }, focus: { current: HTMLElement | null } }} refs
 *   `frame` : la fenêtre entière, attachée au corps de la page ; `focus` : l'élément qui reçoit le focus.
 */
export function useModal(open, onClose, { frame, focus }) {
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  // Bouton qui a ouvert la fenêtre, relevé avant qu'un champ (autoFocus) ne prenne le focus.
  const openerRef = useRef(/** @type {HTMLElement | null} */ (null));
  if (open && !openerRef.current) openerRef.current = /** @type {HTMLElement | null} */ (document.activeElement);
  if (!open) openerRef.current = null;

  // Dès l'affichage : sans cela, une touche frappée juste après l'ouverture ou la fermeture se perdrait.
  useLayoutEffect(() => {
    const node = frame.current;
    if (!open || !node) return;
    // Panneau échangé contre un autre (fiche → « Chasser ») : son bouton a disparu avec lui, mais il vient de rendre le focus au sien.
    const active = /** @type {HTMLElement | null} */ (document.activeElement);
    const opener = openerRef.current?.isConnected || node.contains(active) ? openerRef.current : active;
    stack.push(node);
    update();
    if (!node.contains(active)) focus.current?.focus({ preventScroll: true });
    const onKey = e => {
      if (e.key === 'Escape' && stack.at(-1) === node) {
        e.stopImmediatePropagation();
        onCloseRef.current?.();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.removeEventListener('keydown', onKey);
      stack.splice(stack.indexOf(node), 1);
      update();
      if (opener?.isConnected && !opener.matches(TEXT_FIELD)) opener.focus({ preventScroll: true });
    };
  }, [open, frame, focus]);
}
