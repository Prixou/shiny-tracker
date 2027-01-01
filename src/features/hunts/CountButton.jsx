import { useRef } from 'react';

/** Place prise autour du bouton, de l'en-tête à la barre du bas (petit écran : textes et bonus sur plus de lignes). */
const AROUND = '[--around:33rem] max-[380px]:[--around:35rem]';
const AROUND_WITH_NOTICE = '[--around:44rem]';

/**
 * Gros bouton +1 : 36 % de l'écran, ou moins pour que « Shiny trouvé ! », juste dessous, ne passe pas sous la barre du
 * bas. `hasNotice` : une question est affichée au-dessus.
 *
 * Chaque doigt qui se pose compte, tout de suite : un `click` se perdrait quand le deuxième pouce se
 * pose avant que le premier soit levé, ou quand le doigt glisse un peu. Un geste repris par le système (retour,
 * volet de notifications) rend son appui. `touch-none` : le doigt posé ici ne fait pas défiler la page.
 */
export default function CountButton({ onCount, onTakeBack, label, hasNotice, children }) {
  const fingers = useRef(new Set());
  const last = useRef(-Infinity);
  const down = e => {
    if (e.button !== 0) return;
    fingers.current.add(e.pointerId);
    last.current = e.timeStamp;
    onCount();
  };
  const up = e => {
    if (fingers.current.delete(e.pointerId)) last.current = e.timeStamp;
  };
  const cancel = e => {
    if (!fingers.current.delete(e.pointerId)) return;
    last.current = e.timeStamp;
    onTakeBack();
  };
  // Clavier et lecteur d'écran : un clic sans doigt posé juste avant.
  const click = e => { if (e.detail === 0 || e.timeStamp - last.current > 700) onCount(); };
  return (
    <button type="button" data-counter aria-label={label} onPointerDown={down} onPointerUp={up} onPointerCancel={cancel} onClick={click} onContextMenu={e => e.preventDefault()}
      className={`relative w-full overflow-hidden rounded-[2rem] bg-gradient-to-b from-amber-400 to-amber-600 text-slate-950 shadow-2xl shadow-amber-500/25 active:scale-[0.985] transition-transform select-none touch-none! ${hasNotice ? AROUND_WITH_NOTICE : AROUND} min-h-[clamp(7.5rem,100dvh-var(--safe-top)-var(--safe-bottom)-var(--around),36dvh)] flex flex-col items-center justify-center gap-1`}>
      {children}
    </button>
  );
}
