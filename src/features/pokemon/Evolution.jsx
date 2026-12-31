import { useState } from 'react';
import { ChevronDown, ChevronRight, TrendingUp } from 'lucide-react';
import { useActions, useCatchesByKey } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { evolutionsOf } from '../../domain/family.js';
import { spareFor } from '../../domain/spares.js';
import { feedback } from '../../lib/feedback.js';
import { Sprite } from '../../ui/index.js';

/** « Il a évolué » : l'exemplaire passe à son évolution (à choisir quand il y en a plusieurs), dont la fiche s'ouvre. */
export function EvolveCopy({ copy }) {
  const { evolveCatch } = useActions();
  const { openPokemon } = useNav();
  const [open, setOpen] = useState(false);
  const next = evolutionsOf(getPokemon(copy.key));
  if (!next.length) return null;
  const evolve = p => {
    evolveCatch(copy.id, p.key);
    feedback.success();
    openPokemon(p.key);
  };
  if (next.length === 1) {
    return <button onClick={() => evolve(next[0])} className="btn-secondary w-full"><TrendingUp className="w-4 h-4" /> Il a évolué en {next[0].name}</button>;
  }
  return (
    <div className="space-y-2">
      <button onClick={() => setOpen(o => !o)} aria-expanded={open} className="btn-secondary w-full">
        <TrendingUp className="w-4 h-4" /> Il a évolué… <ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="grid grid-cols-3 gap-2">
          {next.map(p => (
            <button key={p.key} onClick={() => evolve(p)} aria-label={`Il a évolué en ${p.name}`} className="flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-slate-900 border border-slate-800 active:bg-slate-800">
              <Sprite pokemon={p} className="w-14 h-14" alt="" />
              <span className="w-full text-[11px] font-bold text-slate-300 text-center leading-tight line-clamp-2">{p.name}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** Pokémon manquant dont on a une pré-évolution en double : pas besoin de chasser. */
export function SpareNotice({ p }) {
  const { openPokemon } = useNav();
  const spare = spareFor(p, useCatchesByKey());
  if (!spare) return null;
  return (
    <button onClick={() => openPokemon(spare.from.key)} className="w-full flex items-center gap-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-left">
      <Sprite pokemon={spare.from} className="w-10 h-10 shrink-0" alt="" />
      <span className="flex-1 min-w-0 text-sm text-emerald-100">Tu as {spare.copies} {spare.from.name} shiny&nbsp;: fais-en évoluer un, sans chasser.</span>
      <ChevronRight className="w-4 h-4 shrink-0 text-emerald-300" />
    </button>
  );
}
