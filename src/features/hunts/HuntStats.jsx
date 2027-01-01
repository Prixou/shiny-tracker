import { Clock, TrendingUp, Target, Zap } from 'lucide-react';
import { METHOD_BY_ID, unitOf } from '../../data/methods.js';
import { oddsContext, isDynamic, oddsAt } from '../../data/odds.js';
import { getPokemon } from '../../data/pokedex.js';
import { huntChance, huntLeft, huntLuck, timedCount } from '../../domain/hunt.js';
import { getLuckTier } from '../../domain/luck.js';
import { shareNotes } from '../../domain/shares.js';
import { fmtNumber, fmtOdds, fmtRatio, fmtPercent, formatDuration } from '../../lib/format.js';

/** Sous le compteur : niveau de chance, progression vers le taux, chance cumulée, rythme et temps estimé. */
export default function HuntStats({ hunt, elapsed }) {
  const method = METHOD_BY_ID[hunt.method] || METHOD_BY_ID.other;
  const dynamic = isDynamic(oddsContext(hunt));
  const chance = huntChance(hunt);
  const measured = huntLuck(hunt); // null : rien compté, ou shiny assuré
  const ratio = measured ?? 0;
  const luck = getLuckTier(measured);
  const hours = elapsed / 3600000;
  const rate = hours > 0.01 ? timedCount(hunt) / hours : 0;
  const left = huntLeft(hunt, 0.9);

  return (
    <>
      {measured != null && (
        <div className={`flex items-center gap-3 p-3.5 rounded-2xl border ${luck.bg}`}>
          <span className="text-2xl">{luck.emoji}</span>
          <div className="min-w-0 flex-1">
            <div className={`text-sm font-black ${luck.color}`}>{luck.name}</div>
            <div className="text-xs text-slate-300">{luck.desc}</div>
          </div>
        </div>
      )}

      <div className="card p-4 space-y-3">
        <div className="flex items-center justify-between text-xs font-bold">
          <span className="text-slate-400">Progression vers le taux</span>
          <span className={ratio > 1 ? 'text-rose-400' : 'text-amber-400'}>{ratio > 1 ? `${fmtRatio(ratio)} le taux` : `${Math.round(ratio * 100)}\u00a0%`}</span>
        </div>
        <div className="h-2.5 bg-slate-800 rounded-full overflow-hidden">
          <div className={`h-full rounded-full transition-all ${ratio > 1 ? 'bg-rose-500' : 'bg-gradient-to-r from-amber-500 to-yellow-300'}`} style={{ width: `${Math.min(100, ratio * 100)}%` }} />
        </div>
        <div className="grid grid-cols-2 gap-2">
          <MiniStat icon={<Target className="w-4 h-4" />} label="Chance cumulée" value={fmtPercent(chance)} />
          <MiniStat icon={<TrendingUp className="w-4 h-4" />} label="Rythme" value={rate ? `${fmtNumber(rate)}/h` : '—'} sub={rate ? unitOf(hunt) : null} />
          <MiniStat icon={<Zap className="w-4 h-4" />} label="Pour 90&nbsp;%" value={fmtNumber(left)} sub="de plus" />
          <MiniStat icon={<Clock className="w-4 h-4" />} label="Temps estimé (90&nbsp;%)"
            value={rate && left ? formatDuration((left / rate) * 3600000, { short: true }) : '—'} />
        </div>
        {shareNotes(getPokemon(hunt.targetId), hunt).map(note => <p key={note} className="text-xs text-slate-400">{note}</p>)}
        {dynamic && (
          <p className="text-xs text-slate-400">
            Taux dynamique&nbsp;: {fmtOdds(oddsAt(hunt, 0))} au départ, {fmtOdds(oddsAt(hunt, method.chain))} à partir de {method.chain}. {method.note}
          </p>
        )}
      </div>
    </>
  );
}

const MiniStat = ({ icon, label, value, sub }) => (
  <div className="p-3 rounded-2xl bg-slate-950 border border-slate-800 @container">
    <div className="flex items-center gap-1.5 text-[11px] font-bold text-slate-400 [&>svg]:shrink-0">{icon}{label}</div>
    <div style={{ '--chars': String(value).length }} className="text-[min(1rem,160cqw/var(--chars))] leading-normal font-black font-mono text-slate-100 mt-0.5">{value} {sub && <span className="text-[11px] font-sans font-semibold text-slate-400">{sub}</span>}</div>
  </div>
);
