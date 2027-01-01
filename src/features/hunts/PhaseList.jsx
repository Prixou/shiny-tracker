import { memo } from 'react';
import { GitBranch, Trash2 } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { fmtNumber, formatDate, isoFromTimestamp, plural } from '../../lib/format.js';
import { Sprite } from '../../ui/index.js';

/**
 * Phases précédentes de la chasse (`dynamic` : une chaîne à chaque fois, et c'est le mot qu'on emploie). Redessinée
 * seulement quand une phase change, pas à chaque rencontre ni à chaque seconde du chrono.
 */
const PhaseList = memo(function PhaseList({ huntId, phases, dynamic }) {
  const { removePhase } = useActions();
  const word = dynamic ? 'Chaîne' : 'Phase';
  return (
    <div className="card p-4 space-y-2">
      <div className="label-caps">{plural(phases.length, word, `${word}s`)} ({phases.length})</div>
      {phases.map((ph, i) => {
        const p = ph.key ? getPokemon(ph.key) : null;
        return (
          <div key={i} className="flex items-center gap-3 p-2 rounded-2xl bg-slate-950 border border-slate-800">
            {p ? <Sprite pokemon={p} className="w-10 h-10" /> : <span className="w-10 h-10 flex items-center justify-center text-slate-400"><GitBranch className="w-4 h-4" /></span>}
            <div className="flex-1 min-w-0">
              <div className="text-sm font-bold text-slate-200 leading-snug">{word} {i + 1}{p ? ` · ${p.name}` : ''}</div>
              <div className="text-xs text-slate-400 leading-snug">{fmtNumber(ph.count)} · {formatDate(isoFromTimestamp(ph.at))}{ph.note ? ` · ${ph.note}` : ''}</div>
            </div>
            <button onClick={() => removePhase(huntId, i, `${word} ${i + 1} supprimée`)} className="icon-btn text-slate-400" aria-label={`Supprimer la ${word.toLowerCase()} ${i + 1}`}><Trash2 className="w-4 h-4" /></button>
          </div>
        );
      })}
    </div>
  );
});

export default PhaseList;
