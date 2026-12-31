import { RotateCcw, Repeat } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { unitOf } from '../../data/methods.js';
import { huntTotal } from '../../domain/hunt.js';
import { countOf, fmtNumber } from '../../lib/format.js';
import { Sheet } from '../../ui/index.js';

/** Rouvrir une chasse terminée : ce n'était pas le bon shiny, ou on en veut un deuxième. */
export default function ResumeSheet({ hunt, onClose, onDone }) {
  const { resumeHunt, repeatHunt } = useActions();
  const { goTo } = useNav();
  const caught = useAppState(s => (hunt ? s.catches.some(c => c.huntId === hunt.id) : false));
  if (!hunt) return null;
  const name = getPokemon(hunt.targetId)?.name || 'ce Pokémon';
  const total = huntTotal(hunt);
  const done = countOf(total, unitOf(hunt));
  const restart = hunt.phases.length ? `${fmtNumber(hunt.count)} (${fmtNumber(total)} au total)` : done;
  const run = action => { action(); onDone(); goTo('hunts'); };
  return (
    <Sheet open onClose={onClose} title={`${name}\u00a0: reprendre\u00a0?`} subtitle={`Chasse terminée à ${done}`} icon={<RotateCcw className="w-5 h-5" />}>
      <div className="space-y-3">
        <Choice icon={<RotateCcw className="w-5 h-5" />} title="Continuer cette chasse" onClick={() => run(() => resumeHunt(hunt.id, { dropCatch: caught }))}>
          {caught ? `Ce n'était pas le bon\u00a0: ce shiny quitte ta collection et le compteur repart de ${restart}.` : `Le compteur repart de ${restart}.`}
        </Choice>
        <Choice icon={<Repeat className="w-5 h-5" />} title="En chercher un autre" onClick={() => run(() => repeatHunt(hunt.id))}>
          Nouvelle chasse avec les mêmes réglages, compteur à 0.{caught ? ' Le premier shiny reste dans ta collection.' : ''}
        </Choice>
      </div>
    </Sheet>
  );
}

const Choice = ({ icon, title, children, onClick }) => (
  <button onClick={onClick} className="w-full flex items-start gap-3 p-4 text-left rounded-2xl bg-slate-950 border border-slate-800 active:bg-slate-800">
    <span className="shrink-0 mt-0.5 text-amber-400">{icon}</span>
    <span className="min-w-0">
      <span className="block text-sm font-black text-slate-100">{title}</span>
      <span className="block text-xs text-slate-400 leading-relaxed mt-1">{children}</span>
    </span>
  </button>
);
