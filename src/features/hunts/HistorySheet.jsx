import { useState } from 'react';
import { History, RotateCcw, Trash2 } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';
import { GAME_BY_ID } from '../../data/games.js';
import { getPokemon } from '../../data/pokedex.js';
import { shortMethodName, unitOf } from '../../data/methods.js';
import { huntLuck, huntTotal } from '../../domain/hunt.js';
import { getLuckTier } from '../../domain/luck.js';
import { countOf, formatDate, formatDuration, isoFromTimestamp, ofUnit } from '../../lib/format.js';
import { Sheet, Sprite } from '../../ui/index.js';
import ResumeSheet from './ResumeSheet.jsx';

/** Chasses terminées : les relire, les reprendre ou les supprimer. */
export default function HistorySheet({ open, onClose, hunts }) {
  const { deleteHunt } = useActions();
  const [resuming, setResuming] = useState(null);
  return (
    <>
      <Sheet open={open} onClose={onClose} title="Chasses terminées" icon={<History className="w-5 h-5" />}>
        {!hunts.length && <p className="py-6 text-sm text-slate-400 text-center">Plus aucune chasse terminée.</p>}
        <div className="space-y-2">
          {hunts.map(h => {
            const p = getPokemon(h.targetId);
            const total = huntTotal(h);
            const luck = getLuckTier(huntLuck(h));
            return (
              <div key={h.id} className="flex items-center gap-3 p-2 pr-1 rounded-2xl bg-slate-950 border border-slate-800">
                <Sprite pokemon={p} className="w-12 h-12" />
                <div className="flex-1 min-w-0">
                  <div className="text-sm font-bold text-slate-100 leading-snug">{p?.name} <span title={luck.name}>{luck.emoji}</span></div>
                  <div className="text-xs text-slate-400 leading-snug">{countOf(total, unitOf(h))} · {formatDuration(h.elapsedMs, { short: true })} · {formatDate(isoFromTimestamp(h.finishedAt))}</div>
                  <div className="text-xs text-slate-400 leading-snug">{GAME_BY_ID[h.game]?.short} · {shortMethodName(h.method)}</div>
                  {h.notes && <div className="text-xs text-slate-400 leading-snug mt-0.5 whitespace-pre-line line-clamp-3">{h.notes}</div>}
                </div>
                <button className="icon-btn text-slate-400" aria-label={`Reprendre la chasse ${ofUnit(p?.name)}`} onClick={() => setResuming(h)}><RotateCcw className="w-4 h-4" /></button>
                <button className="icon-btn text-slate-400" aria-label={`Supprimer la chasse ${ofUnit(p?.name)}`} onClick={() => deleteHunt(h.id)}><Trash2 className="w-4 h-4" /></button>
              </div>
            );
          })}
        </div>
      </Sheet>
      <ResumeSheet hunt={resuming} onClose={() => setResuming(null)} onDone={() => { setResuming(null); onClose(); }} />
    </>
  );
}
