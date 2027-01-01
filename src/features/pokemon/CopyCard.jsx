import { useState } from 'react';
import { ChevronDown, Trash2 } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { GAME_BY_ID } from '../../data/games.js';
import { shortMethodName, unitOf } from '../../data/methods.js';
import { detailsPatch, suggestedOdds } from '../../domain/catchOrigin.js';
import { catchRatio, getLuckTier } from '../../domain/luck.js';
import { countOf, fmtOdds, formatDate, formatDuration } from '../../lib/format.js';
import { BallIcon } from '../../ui/index.js';
import CaptureForm from './CaptureForm.jsx';
import { EvolveCopy } from './Evolution.jsx';

/**
 * Un exemplaire capturé : résumé, chance, détails modifiables.
 * `replaced` : exemplaire provisoire alors qu'on possède déjà son propre shiny.
 */
export default function CopyCard({ copy, defaultOpen, replaced = false }) {
  const { updateCatch, removeCatch } = useActions();
  const settings = useAppState(s => s.settings);
  const [open, setOpen] = useState(defaultOpen);
  const ratio = catchRatio(copy);
  const luck = getLuckTier(ratio);
  const game = GAME_BY_ID[copy.game];
  return (
    <div className={`rounded-2xl border ${open ? 'border-amber-500/40 bg-slate-950' : 'border-slate-800 bg-slate-950'}`}>
      <button onClick={() => setOpen(o => !o)} className="w-full flex items-center gap-3 p-3 text-left" aria-expanded={open}>
        <BallIcon id={copy.ball} className="w-7 h-7" />
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-bold text-slate-100 leading-snug break-words">
            {copy.nickname || formatDate(copy.date)}{copy.gender === 'm' ? ' ♂' : copy.gender === 'f' ? ' ♀' : ''}{copy.alpha ? ' · Baron' : ''}
            {copy.provisional && <span className="ml-1.5 px-1.5 py-0.5 rounded-md bg-sky-500/15 text-sky-300 text-[10px] font-black align-middle">Provisoire</span>}
          </span>
          <span className="block text-xs text-slate-400 leading-snug">
            {copy.nickname ? `${formatDate(copy.date)} · ` : ''}{game ? `${game.icon} ${game.short} · ` : ''}{shortMethodName(copy.method)}
            {copy.count ? ` · ${countOf(copy.count, unitOf(copy))}` : ''}
          </span>
        </span>
        <span className="text-lg" title={luck.name}>{luck.emoji}</span>
        <ChevronDown className={`w-4 h-4 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-3">
          {ratio != null && (
            <div className={`flex items-center gap-3 p-3 rounded-2xl border ${luck.bg}`}>
              <span className="text-2xl">{luck.emoji}</span>
              <div className="min-w-0">
                <div className={`text-sm font-black ${luck.color}`}>{luck.name}</div>
                <div className="text-xs text-slate-300">
                  {countOf(copy.count, unitOf(copy))} · {fmtOdds(copy.odds)}{copy.elapsedMs ? ` · ${formatDuration(copy.elapsedMs, { short: true })}` : ''}
                </div>
              </div>
            </div>
          )}
          {copy.provisional && replaced && (
            <p className="text-xs text-emerald-200 bg-emerald-500/10 border border-emerald-500/30 rounded-2xl p-3">
              Tu as maintenant ton propre exemplaire&nbsp;: tu peux supprimer celui-ci.
            </p>
          )}
          <CaptureForm value={copy} suggestedOdds={suggestedOdds(copy, settings)} onChange={patch => updateCatch(copy.id, detailsPatch(copy, patch, settings))} />
          <EvolveCopy copy={copy} />
          <button onClick={() => removeCatch(copy.id)} className="btn-ghost w-full text-rose-300"><Trash2 className="w-4 h-4" /> Supprimer cet exemplaire</button>
        </div>
      )}
    </div>
  );
}
