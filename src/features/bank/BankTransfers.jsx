import { useMemo, useState } from 'react';
import { Check, Send } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { getPokemon } from '../../data/pokedex.js';
import { viaBank } from '../../domain/bank.js';
import { formatDate, plural } from '../../lib/format.js';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { Sprite } from '../../ui/index.js';

const SHOWN = 5;

/** Shiny capturés sur DS / 3DS et pas encore marqués comme transférés dans HOME. */
export default function BankTransfers() {
  const catches = useAppState(s => s.catches);
  const { markInHome } = useActions();
  const [showAll, setShowAll] = useState(false);
  const waiting = useMemo(() => catches.filter(c => viaBank(c.game) && !c.inHome).sort((a, b) => a.timestamp - b.timestamp), [catches]);
  if (!waiting.length) return null;
  const rest = waiting.length - SHOWN;
  return (
    <section className="space-y-2">
      <div className="flex items-center justify-between gap-2">
        <h3 className="label-caps flex items-center gap-1.5"><Send className="w-4 h-4" /> À transférer ({waiting.length})</h3>
        <button onClick={() => markInHome(waiting.map(c => c.id), true)} className="btn-ghost min-h-11 px-2 text-xs text-amber-400">Tout marquer transféré</button>
      </div>
      <p className="text-xs text-slate-400">Tes shiny capturés sur DS/3DS qui ne sont pas encore marqués comme transférés dans HOME.</p>
      <ul className="space-y-1.5">
        {waiting.slice(0, showAll ? waiting.length : SHOWN).map(c => {
          const p = getPokemon(c.key);
          return (
            <li key={c.id} className="flex items-center gap-2.5 py-0.5 pl-1 pr-1.5 rounded-2xl bg-slate-950 border border-slate-800">
              <Sprite pokemon={p} className="w-11 h-11 shrink-0" />
              <span className="flex-1 min-w-0">
                <span className="block text-sm font-bold text-slate-100 leading-snug break-words">{p?.name || c.key}{c.nickname ? ` «\u00a0${c.nickname}\u00a0»` : ''}</span>
                <span className="block text-[11px] text-slate-400">{GAME_BY_ID[c.game]?.short}{c.date ? ` · ${formatDate(c.date)}` : ''}</span>
              </span>
              <button onClick={() => markInHome([c.id], true)} aria-label={`${p?.name || c.key} est transféré`}
                className="shrink-0 min-h-11 px-3 rounded-xl bg-slate-800 border border-slate-700 text-xs font-bold text-slate-100 flex items-center gap-1.5">
                <Check className="w-3.5 h-3.5" /> Transféré
              </button>
            </li>
          );
        })}
      </ul>
      {rest > 0 && (
        <button onClick={() => setShowAll(v => !v)} aria-expanded={showAll} className="btn-ghost w-full min-h-11 text-xs">
          {showAll ? 'Afficher moins' : plural(rest, 'Voir l\'autre', `Voir les ${rest} autres`)}
        </button>
      )}
    </section>
  );
}
