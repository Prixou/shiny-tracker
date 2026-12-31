import { AlertTriangle, Info } from 'lucide-react';
import { useActions, useStoreApi } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { BALL_BY_ID } from '../../data/constants.js';
import { GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID, unitOf } from '../../data/methods.js';
import { getPokemon } from '../../data/pokedex.js';
import { countOf, formatDate, frSpaces } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { BallIcon, Sprite } from '../../ui/index.js';
import { applyCard } from './cardStatus.js';
import CardFooter from './CardFooter.jsx';

/** Capture dictée à l'assistant : montre tout ce qui sera enregistré, et n'écrit rien avant « Enregistrer ». */
export default function CaptureCard({ action, onChange }) {
  const store = useStoreApi();
  const { addCatch } = useActions();
  const { openPokemon } = useNav();
  const p = getPokemon(action.key);
  if (!p) return null;
  const { count, date, nickname, provisional, ball = 'pokeball' } = action.extra;
  const game = GAME_BY_ID[action.extra.game];
  const save = () => {
    onChange(applyCard(store, () => addCatch(action.key, action.extra, 'Capture enregistrée')));
    feedback.success();
  };
  return (
    <div className={`mt-2 p-3 rounded-2xl border space-y-3 ${action.status === 'done' ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-slate-950 border-amber-500/30'}`}>
      <div className="label-caps">Enregistrer la capture</div>
      <div className="flex items-center gap-3">
        <Sprite pokemon={p} className="w-12 h-12 shrink-0" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-black text-white break-words">{p.name}{nickname && ` «\u00a0${nickname}\u00a0»`}</div>
          <div className="text-xs text-slate-400">{game?.icon} {game?.short} · {METHOD_BY_ID[action.extra.method]?.name}</div>
          <div className="text-xs text-slate-400">{count ? countOf(count, unitOf(action.extra)) : 'Compteur non précisé'} · <span className="whitespace-nowrap">{date ? formatDate(date) : 'Date inconnue'}</span></div>
        </div>
        <div className="shrink-0 w-16 flex flex-col items-center gap-0.5 text-center text-[11px] leading-tight font-bold text-slate-300">
          <BallIcon id={ball} className="w-7 h-7" /> {BALL_BY_ID[ball]?.name}
        </div>
      </div>
      {provisional && <p className="text-xs text-sky-200">Provisoire&nbsp;: à remplacer par un shiny à ton ID dès qu'il sera chassable.</p>}
      {action.status !== 'done' && action.warnings?.map(w => (
        <div key={w} className="flex gap-1.5 text-xs text-amber-300"><AlertTriangle className="w-4 h-4 shrink-0" /> <span className="min-w-0">{frSpaces(w)}</span></div>
      ))}
      <CardFooter action={action} applyLabel="Enregistrer" doneLabel="Capture enregistrée" onApply={save} onDismiss={() => onChange({ status: 'dismissed' })}>
        <button className="btn-secondary min-h-11 flex-1" onClick={() => openPokemon(p.key)}><Info className="w-4 h-4" /> Fiche</button>
      </CardFooter>
    </div>
  );
}
