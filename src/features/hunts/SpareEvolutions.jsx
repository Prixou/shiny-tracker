import { useMemo, useState } from 'react';
import { TrendingUp } from 'lucide-react';
import { useCatchesByKey } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { evolvableSpares } from '../../domain/spares.js';
import { Sprite } from '../../ui/index.js';

const SHOWN = 4;

/** Shiny manquants à obtenir sans chasser, en faisant évoluer un doublon. Un toucher ouvre la fiche du Pokémon en double. */
export default function SpareEvolutions() {
  const { openPokemon } = useNav();
  const catchesByKey = useCatchesByKey();
  const items = useMemo(() => evolvableSpares(catchesByKey), [catchesByKey]);
  const [all, setAll] = useState(false);
  if (!items.length) return null;
  const hidden = items.length - SHOWN;
  return (
    <section className="card p-4 space-y-3" aria-label="Sans chasser">
      <div className="flex items-start gap-3">
        <TrendingUp className="w-5 h-5 mt-0.5 shrink-0 text-emerald-400" />
        <div>
          <h3 className="text-sm font-black text-white leading-snug">Sans chasser&nbsp;: {items.length} shiny</h3>
          <p className="text-xs text-slate-400 leading-snug">Fais évoluer un exemplaire que tu as en double.</p>
        </div>
      </div>
      <div className="flex flex-wrap gap-1.5">
        {(all ? items : items.slice(0, SHOWN)).map(({ p, from }) => (
          <button key={p.key} onClick={() => openPokemon(from.key)} aria-label={`Faire évoluer ${from.name} en ${p.name}`}
            className="flex items-center gap-1 pl-0.5 pr-2.5 min-h-11 max-w-full rounded-xl bg-slate-950 border border-slate-800 text-left active:bg-slate-800">
            <Sprite pokemon={p} className="w-9 h-9 shrink-0" alt="" />
            <span className="min-w-0">
              <span className="block text-xs font-bold text-slate-200 truncate">{p.name}</span>
              <span className="block text-[11px] leading-tight text-slate-400 truncate">{from.name} en double</span>
            </span>
          </button>
        ))}
        {hidden > 0 && (
          <button onClick={() => setAll(a => !a)} aria-expanded={all} className="min-h-11 px-3 rounded-xl border border-dashed border-slate-700 text-xs font-bold text-slate-400">
            {all ? 'Moins' : `+${hidden} autre${hidden > 1 ? 's' : ''}`}
          </button>
        )}
      </div>
    </section>
  );
}
