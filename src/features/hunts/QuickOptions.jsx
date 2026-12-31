import { Trophy } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { charmAvailable } from '../../data/methods.js';
import { sameHuntConfig } from '../../domain/newHunt.js';
import { fmtOdds } from '../../lib/format.js';

/**
 * Meilleures options du Pokémon choisi : un appui remplit le jeu, la méthode et les réglages.
 * `choices` : résultat de quickOptions (null pendant le chargement des lieux).
 */
export default function QuickOptions({ choices, value, onPick }) {
  if (!choices) return <div className="h-56 rounded-3xl bg-slate-950 border border-slate-800 animate-pulse" aria-hidden="true" />;
  const { options, mine } = choices;
  if (!options.length) return <p className="text-xs text-slate-400 leading-relaxed">Aucune méthode connue pour lui&nbsp;: évolution, échange ou distribution. Choisis la tienne.</p>;
  return (
    <section className="space-y-2" aria-label="Meilleures options">
      <h3 className="flex items-center gap-2 label-caps text-amber-400"><Trophy className="w-4 h-4 shrink-0" /> Meilleures options{mine ? '' : ' (jeux que tu n\'as pas)'}</h3>
      {options.map(o => {
        const game = GAME_BY_ID[o.game];
        const active = sameHuntConfig(value, o.cfg);
        return (
          <button key={o.game} type="button" onClick={() => onPick(o.cfg)} aria-pressed={active}
            className={`w-full flex items-center gap-3 px-3 py-2 min-h-14 rounded-2xl border text-left ${active ? 'bg-amber-500/15 border-amber-500' : 'bg-slate-950 border-slate-800 active:bg-slate-800'}`}>
            <span className="w-6 text-center text-xl leading-none shrink-0" aria-hidden="true">{game?.icon}</span>
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-black text-slate-100 leading-snug">{game?.name}</span>
              <span className="block text-xs text-slate-400 leading-snug">{o.label}{o.cfg.charm && charmAvailable(o.game, o.cfg.method) ? ' · Charme Chroma' : ''}</span>
            </span>
            <span className="shrink-0 text-base font-black font-mono text-amber-300">{fmtOdds(o.odds)}</span>
          </button>
        );
      })}
    </section>
  );
}
