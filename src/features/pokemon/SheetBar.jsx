import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import { Sprite } from '../../ui/index.js';

/**
 * Haut de la fiche : la croix, posée sur la grande image ; une fois le nom (`title`) sorti de l'écran, une barre pleine
 * avec le sprite et le nom, pour que la croix ne recouvre jamais ce qui défile dessous (Balls, champs…).
 */
export default function SheetBar({ p, body, title, onClose }) {
  const [scrolled, setScrolled] = useState(false);
  useEffect(() => {
    const io = new IntersectionObserver(entries => {
      const last = entries.at(-1);
      setScrolled(!last.isIntersecting && last.boundingClientRect.top < last.rootBounds.top);
    }, { root: body.current });
    io.observe(title.current);
    return () => io.disconnect();
  }, [body, title]);
  return (
    // Marges négatives : la barre va jusqu'aux bords du panneau, par-dessus ses marges intérieures. Son ombre la prolonge
    // d'un pixel vers le haut : aux densités qui ne tombent pas juste (2,625), un fil de ce qui défile y passait.
    <div className="sticky -top-4 z-20 h-0 -mx-5">
      <div className={`flex items-center gap-2 h-14 pl-5 pr-7 ${scrolled ? 'bg-slate-900 border-b border-slate-800 shadow-[0_-1px_0_var(--color-slate-900)]' : 'pointer-events-none -mt-1'}`}>
        {scrolled && (
          <span className="flex flex-1 min-w-0 items-center gap-2 animate-fade-in" aria-hidden="true">
            <Sprite pokemon={p} alt="" className="w-10 h-10 shrink-0" />
            <span className="line-clamp-2 text-base font-black text-white leading-tight">{p.name}</span>
          </span>
        )}
        <button onClick={onClose} aria-label="Fermer" className={`icon-btn ml-auto shrink-0 pointer-events-auto border ${scrolled ? 'border-transparent' : 'bg-slate-900/90 border-slate-800'}`}><X className="w-5 h-5" /></button>
      </div>
    </div>
  );
}
