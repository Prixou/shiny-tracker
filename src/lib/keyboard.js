// Clavier ou télécommande Bluetooth. Un bouton atteint au clavier (Tab) s'active avec Entrée et Espace ; un bouton
// simplement touché du doigt garde lui aussi le focus, mais ces touches restent alors libres pour compter.

const BUTTON = 'button, a[href]';

/** Boutons touchés du doigt (ou cliqués) depuis la dernière navigation au clavier. */
let touched = new WeakSet();

if (typeof window !== 'undefined') {
  window.addEventListener('pointerdown', e => {
    const button = e.target instanceof Element ? e.target.closest(BUTTON) : null;
    if (button) touched.add(button);
  }, { capture: true, passive: true });
  window.addEventListener('keydown', e => { if (e.key === 'Tab') touched = new WeakSet(); }, { capture: true });
}

/**
 * Bouton ou lien visé au clavier ; null s'il n'y en a pas, ou s'il n'a été que touché du doigt.
 * @returns {Element | null}
 */
export function keyboardTarget() {
  const button = document.activeElement?.closest(BUTTON) || null;
  return button && !touched.has(button) ? button : null;
}
