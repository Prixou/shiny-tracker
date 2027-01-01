import { useState } from 'react';
import { ChevronDown, MapPin, Timer } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { charmAvailable } from '../../data/odds.js';
import { getPokemon } from '../../data/pokedex.js';
import { actionOdds, perAction } from '../../domain/bestOptions.js';
import { shareText } from '../../domain/shares.js';
import { fmtOdds } from '../../lib/format.js';

const MEDALS = ['🥇', '🥈', '🥉'];
const PLACES = 3;

/** « Expédition Dynamax · Épée seulement · Charme Chroma » */
export const describeOption = o => [
  o.label,
  o.versions && `${o.versions.join(' / ')} seulement`,
  o.cfg.charm && charmAvailable(o.cfg.game, o.cfg.method, o.cfg.opts) && 'Charme Chroma'
].filter(Boolean).join(' · ');

/** Lieux d'une option : les premiers, puis tous d'un appui. */
function Places({ names }) {
  const [open, setOpen] = useState(false);
  if (!names.length) return null;
  const extra = names.length - PLACES;
  const text = (
    <>
      <MapPin className="w-3.5 h-3.5 shrink-0 mt-0.5" />
      <span>{(open ? names : names.slice(0, PLACES)).join(' · ')}{extra > 0 && <strong className="text-amber-400"> {open ? 'Réduire' : `+ ${extra}\u00a0${extra > 1 ? 'lieux' : 'lieu'}`}</strong>}</span>
    </>
  );
  if (extra <= 0) return <div className="flex gap-1.5 text-xs text-slate-400">{text}</div>;
  return <button onClick={() => setOpen(v => !v)} aria-expanded={open} className="w-full min-h-11 flex items-center gap-1.5 text-left text-xs text-slate-400">{text}</button>;
}

/** Taux d'une option ; pour une horde, la chance par horde. Il passe sous le texte (`min-w-min`) quand le mot le plus long ne lui laisse plus de place. */
export function OptionOdds({ option, className = '' }) {
  return (
    <span className="shrink-0 ml-auto text-right">
      <span className={`block font-black font-mono ${className}`}>{fmtOdds(actionOdds(option))}</span>
      {perAction(option) > 1 && <span className="block text-[11px] text-slate-400">par horde</span>}
    </span>
  );
}

/** Sur une ligne, sans sa remarque : « Méthode Masuda · un shiny sur 100 convient » */
export const describeInLine = o => [describeOption(o), shareText(o.share)].filter(Boolean).join(' · ');

/** Option sur une ligne (autre méthode, jeu non possédé, Pokémon GO) : un appui prépare la chasse. */
export function OptionRow({ option, onHunt, title = null }) {
  return (
    <button onClick={() => onHunt(option)} className="w-full flex flex-wrap items-center gap-x-3 px-3 py-2 min-h-11 rounded-2xl bg-slate-900 border border-slate-800 text-left active:bg-slate-800">
      <span className="flex-1 min-w-min text-xs text-slate-300">{title && <strong className="text-slate-100">{title} · </strong>}{describeInLine(option)}</span>
      <OptionOdds option={option} className="text-sm text-slate-200" />
    </button>
  );
}

/** Meilleure option d'un jeu : taux, lieux (`places`), conseils, chasse pré-réglée et autres méthodes du même jeu. */
export default function OptionCard({ option, places, rank, onHunt }) {
  const [showMore, setShowMore] = useState(false);
  const game = GAME_BY_ID[option.game];
  const first = rank === 0;
  const more = option.more || [];
  return (
    <div className={`rounded-2xl border p-3 space-y-2 ${first ? 'bg-amber-500/10 border-amber-500/40' : 'bg-slate-900 border-slate-800'}`}>
      <div className="flex flex-wrap items-start gap-x-3">
        <span className="text-lg leading-none mt-0.5 w-[1.5rem] text-center shrink-0">{MEDALS[rank] || <span className="text-sm font-black text-slate-400">{rank + 1}.</span>}</span>
        <div className="flex-1 min-w-min">
          <div className="text-sm font-black text-slate-100">{game?.icon} {game?.name}</div>
          <div className="text-xs text-slate-300">{describeOption(option)}</div>
        </div>
        <OptionOdds option={option} className={`text-lg ${first ? 'text-amber-300' : 'text-slate-100'}`} />
      </div>
      <div className="pl-9 space-y-2">
        <Places names={places} />
        {option.note && <p className="text-xs text-slate-400">💡 {option.note}</p>}
        <button onClick={() => onHunt(option)} className="btn-secondary min-h-11 w-full text-xs">
          <Timer className="w-4 h-4" /> {option.via ? `Chasser ${getPokemon(option.via)?.name}` : 'Chasser avec ces réglages'}
        </button>
        {more.length > 0 && (
          <button onClick={() => setShowMore(v => !v)} aria-expanded={showMore} className="btn-ghost w-full min-h-11 text-xs">
            {more.length === 1 ? 'Une autre méthode' : `${more.length} autres méthodes`} dans ce jeu
            <ChevronDown className={`w-4 h-4 transition-transform ${showMore ? 'rotate-180' : ''}`} />
          </button>
        )}
        {showMore && more.map(o => <OptionRow key={`${o.cfg.method}-${o.via || ''}-${o.label}`} option={o} onHunt={onHunt} />)}
      </div>
    </div>
  );
}
