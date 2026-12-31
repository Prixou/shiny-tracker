import { useCallback, useLayoutEffect, useRef } from 'react';

/** En dessous de cette distance du bas (px), on considère que l'utilisateur lit la fin. */
const NEAR = 80;
/** Après un geste, laisse le temps à l'élan du défilement de démarrer (ms). */
const SETTLE = 150;

/**
 * Garde la fin de la conversation à l'écran pendant qu'une réponse arrive, sauf si l'utilisateur est remonté lire plus
 * haut ou a le doigt posé dessus.
 * @param {import('react').RefObject<HTMLElement | null>} bodyRef Zone qui défile.
 * @param {boolean} open
 * @param {unknown} content Change à chaque ajout.
 * @returns {() => void} À appeler pour revenir en bas (nouvelle question).
 */
export function useFollowBottom(bodyRef, open, content) {
  const following = useRef(true);
  const touching = useRef(false);
  /** Dernière position connue : dit si l'utilisateur remonte. */
  const lastTop = useRef(0);

  const stick = useCallback(() => {
    const el = bodyRef.current;
    if (!el || !following.current || touching.current) return;
    el.scrollTop = el.scrollHeight;
    lastTop.current = el.scrollTop;
  }, [bodyRef]);

  useLayoutEffect(() => {
    const el = bodyRef.current;
    if (!open || !el) return undefined;
    following.current = true;
    touching.current = false;
    let timer = 0;
    const onScroll = () => {
      const top = el.scrollTop;
      if (el.scrollHeight - top - el.clientHeight <= NEAR) following.current = true;
      // Le clavier qui s'ouvre éloigne aussi de la fin, mais sans remonter : seul l'utilisateur remonte.
      else if (top < lastTop.current) following.current = false;
      lastTop.current = top;
    };
    const onTouchStart = () => { clearTimeout(timer); touching.current = true; };
    const onTouchEnd = e => {
      if (e.touches.length) return;
      clearTimeout(timer);
      timer = setTimeout(() => { touching.current = false; stick(); }, SETTLE);
    };
    el.addEventListener('scroll', onScroll, { passive: true });
    el.addEventListener('touchstart', onTouchStart, { passive: true });
    el.addEventListener('touchend', onTouchEnd, { passive: true });
    el.addEventListener('touchcancel', onTouchEnd, { passive: true });
    // Clavier ouvert ou zone de saisie agrandie : la partie visible rétrécit.
    const resized = new ResizeObserver(stick);
    resized.observe(el);
    return () => {
      clearTimeout(timer);
      resized.disconnect();
      el.removeEventListener('scroll', onScroll);
      el.removeEventListener('touchstart', onTouchStart);
      el.removeEventListener('touchend', onTouchEnd);
      el.removeEventListener('touchcancel', onTouchEnd);
    };
  }, [bodyRef, open, stick]);

  useLayoutEffect(stick, [stick, open, content]);

  return useCallback(() => { following.current = true; }, []);
}
