import { Play, Pause, Settings2, Sun } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID, activeOptions, chainText, shortMethodName } from '../../data/methods.js';
import { isDynamic, nextTier, oddsContext } from '../../data/odds.js';
import { huntOdds } from '../../domain/hunt.js';
import { fmtOdds, formatDuration, ofUnit } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { longestWord } from '../../lib/text.js';
import { Sprite } from '../../ui/index.js';

/** En-tête de la chasse affichée : Pokémon, jeu, méthode, taux et options, chrono. */
export default function HuntCard({ hunt, elapsed, wakeLocked, onSettings }) {
  const { toggleTimer } = useActions();
  const { openPokemon } = useNav();
  const p = getPokemon(hunt.targetId);
  const name = p?.name || 'Pokémon inconnu';
  const game = GAME_BY_ID[hunt.game];
  const ctx = oddsContext(hunt);
  const tier = nextTier(hunt, hunt.count);
  const chips = [
    ...(ctx.custom ? ['Taux perso'] : [...(ctx.x.charm ? ['Charme ✦'] : []), ...activeOptions(hunt)]),
    ...(hunt.step > 1 ? [`+${hunt.step} par appui`] : [])
  ];
  return (
    <div className="card p-4 space-y-3">
      <div className="flex items-start gap-3">
        <button onClick={() => openPokemon(hunt.targetId)} className="shrink-0 rounded-2xl bg-slate-950 border border-slate-800 p-1" aria-label={`Fiche ${ofUnit(p?.name)}`}>
          <Sprite pokemon={p} className="w-16 h-16 drop-shadow-[0_0_10px_rgba(245,158,11,0.4)]" />
        </button>
        <div className="flex-1 min-w-0 @container">
          {/* Le texte passe sous ce bouton dès qu'il a plus de deux lignes : méthode et taux tiennent sur moins de hauteur. */}
          <button onClick={onSettings} className="float-right -mt-1 ml-2 icon-btn bg-slate-950 border border-slate-800" aria-label="Paramètres de la chasse">
            <Settings2 className="w-5 h-5" />
          </button>
          {/* Un nom long s'écrit plus petit : le compteur, dessous, garde sa place, et aucun mot n'est coupé en deux à côté du bouton (13 pas). */}
          <h2 style={{ '--full': name.length > 20 ? '1rem' : '1.25rem', '--letters': longestWord(name) }}
            className="text-[min(var(--full),(100cqw-var(--spacing)*13)*1.39/var(--letters))] font-black text-white leading-tight break-words">{name}</h2>
          <div className="text-xs text-slate-400 leading-snug mt-0.5">{game?.icon} {game?.short} · {(METHOD_BY_ID[hunt.method] || METHOD_BY_ID.other).icon} {shortMethodName(hunt.method)}</div>
          <div className="text-sm font-mono font-bold text-amber-400 leading-snug mt-0.5">
            {fmtOdds(huntOdds(hunt))}
            {isDynamic(ctx) && <span className="text-xs font-sans font-semibold text-slate-400"> · {chainText(hunt, hunt.count)}{tier ? ` · ${tier === ctx.method.chain ? 'maximum' : 'bonus'}\u00a0à\u00a0${tier}` : ' · au\u00a0maximum'}</span>}
          </div>
        </div>
      </div>
      {chips.length > 0 && (
        <div className="flex flex-wrap gap-1.5">
          {chips.map(c => <span key={c} className="px-2 py-0.5 rounded-md bg-amber-500/10 border border-amber-500/25 text-[11px] font-bold text-amber-200">{c}</span>)}
        </div>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <button onClick={() => { toggleTimer(hunt.id); feedback.tap(); }}
          className={`flex-1 flex items-center justify-center gap-2 min-h-12 rounded-2xl border font-mono text-lg font-bold ${hunt.startedAt ? 'bg-emerald-500/10 border-emerald-500/40 text-emerald-300' : 'bg-slate-950 border-slate-800 text-slate-300'}`}
          aria-label={`${hunt.startedAt ? 'Mettre le chrono en pause' : 'Démarrer le chrono'}\u00a0: ${formatDuration(elapsed)}`}>
          {hunt.startedAt ? <Pause className="w-4 h-4" /> : <Play className="w-4 h-4" />}
          {formatDuration(elapsed)}
        </button>
        {wakeLocked && (
          <span className="shrink-0 flex items-center gap-1 px-3 min-h-12 rounded-2xl bg-slate-950 border border-slate-800 text-[11px] font-bold text-amber-300" title="L'écran reste allumé" role="img" aria-label="L'écran reste allumé">
            <Sun className="w-4 h-4" />
          </span>
        )}
      </div>
    </div>
  );
}
