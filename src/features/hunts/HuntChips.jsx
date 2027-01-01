import { useEffect, useRef } from 'react';
import { Plus } from 'lucide-react';
import { getPokemon } from '../../data/pokedex.js';
import { huntTotal } from '../../domain/hunt.js';
import { fmtNumber } from '../../lib/format.js';
import { useHeightVar } from '../../lib/hooks.js';
import { Sprite } from '../../ui/index.js';

/** Chasses en cours : une rangée qui défile, la chasse choisie toujours visible, et « Nouvelle » toujours à portée. */
export default function HuntChips({ hunts, selectedId, onSelect, onNew }) {
  const rowRef = useRef(null);
  const selectedRef = useRef(null);
  const chips = useHeightVar('--chips');
  // Amène la chasse choisie au milieu de la rangée, sans faire défiler la page.
  useEffect(() => {
    const row = rowRef.current;
    const chip = selectedRef.current;
    if (row && chip) row.scrollLeft = chip.offsetLeft - (row.clientWidth - chip.offsetWidth) / 2;
  }, [selectedId]);
  return (
    <div ref={chips} className="flex items-center gap-2">
      {hunts.length > 0 && (
        <div ref={rowRef} role="group" aria-label="Chasses en cours"
          className="relative min-w-0 -ml-4 pl-4 flex items-center gap-2 overflow-x-auto no-scrollbar scroll-smooth">
          {hunts.map(h => {
            const p = getPokemon(h.targetId);
            const selected = h.id === selectedId;
            return (
              <button key={h.id} ref={selected ? selectedRef : null} onClick={() => onSelect(h.id)} aria-pressed={selected}
                className={`shrink-0 flex items-center gap-1.5 pl-1 pr-3 min-h-12 rounded-2xl border transition ${selected ? 'bg-amber-500/15 border-amber-500/60' : 'bg-slate-900 border-slate-800'}`}>
                <Sprite pokemon={p} className="w-10 h-10" alt="" />
                <span className="text-left leading-tight">
                  <span className={`block text-xs font-bold max-w-[7rem] ${selected ? 'text-amber-200' : 'text-slate-300'}`}>{p?.name}</span>
                  <span className="flex items-center gap-1 text-[11px] font-mono text-slate-400">
                    {h.startedAt && <span className="w-1.5 h-1.5 rounded-full bg-emerald-400 animate-blink" role="img" aria-label="chrono en marche" />}
                    {fmtNumber(huntTotal(h))}
                  </span>
                </span>
              </button>
            );
          })}
        </div>
      )}
      <button onClick={onNew} className="shrink-0 flex items-center gap-1.5 px-4 h-12 rounded-2xl border border-dashed border-amber-500/50 text-amber-400 text-sm font-bold active:bg-amber-500/10">
        <Plus className="w-4 h-4" /> Nouvelle
      </button>
    </div>
  );
}
