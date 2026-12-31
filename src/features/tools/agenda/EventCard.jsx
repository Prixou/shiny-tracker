import { Copy, ExternalLink, Hourglass } from 'lucide-react';
import { useNav } from '../../../state/nav.jsx';
import { EVENT_TYPES } from '../../../data/events.js';
import { GAME_BY_ID } from '../../../data/games.js';
import { eventBadge, eventCountdown, eventPeriod } from '../../../domain/agenda.js';
import { feedback } from '../../../lib/feedback.js';
import { useToast } from '../../../ui/index.js';
import EventPokemon from './EventPokemon.jsx';

/** Où ça se passe : un jeu, Pokémon HOME, ou plusieurs jeux à la fois. */
const placeOf = e => {
  if (e.game === 'other') return e.home ? '🏠 Pokémon HOME' : 'Plusieurs jeux';
  const game = GAME_BY_ID[e.game];
  return `${game.icon} ${game.short}`;
};

const siteOf = url => new URL(url).hostname.replace(/^www\./, '');

function CodeButton({ code }) {
  const toast = useToast();
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(code);
      feedback.tap();
      toast(`Code ${code} copié`);
    } catch {
      toast('Copie impossible\u00a0: écris le code à la main', { type: 'error' });
    }
  };
  return (
    <button onClick={copy} aria-label={`Copier le code ${code}`}
      className="flex items-center gap-2 min-h-11 px-3 rounded-xl bg-slate-950 border border-slate-700 font-mono text-sm font-bold text-amber-300 active:bg-slate-800">
      {code} <Copy className="w-4 h-4 text-slate-400" />
    </button>
  );
}

/** Un évènement : dates, codes à copier, Pokémon concernés et lien vers la source. */
export default function EventCard({ event: e, status, now, onGift }) {
  const { openBankPlan } = useNav();
  const badge = eventBadge(e);
  const countdown = eventCountdown(e, status, now);
  return (
    <article className={`card p-4 space-y-3 ${e.important && status !== 'past' ? 'border-amber-500/40' : ''}`}>
      <div className="flex items-start gap-3">
        <span className="text-2xl leading-none mt-0.5" aria-hidden="true">{EVENT_TYPES[e.type].icon}</span>
        <div className="min-w-0 flex-1">
          <div className="flex flex-wrap items-center gap-1.5 mb-1.5 text-[11px] font-black">
            <span className={`px-2 py-0.5 rounded-full ${badge.shiny ? 'bg-amber-500/20 text-amber-300' : 'bg-slate-800 text-slate-200'}`}>{badge.label}</span>
            {e.approx && <span className="px-2 py-0.5 rounded-full border border-slate-700 text-slate-300">À confirmer</span>}
            <span className="uppercase tracking-wider text-slate-400">{placeOf(e)}</span>
          </div>
          <h3 className="text-[15px] font-black text-white leading-snug">{e.title}</h3>
          <p className="flex flex-wrap gap-x-2 text-xs text-slate-400 mt-1">
            <span>{eventPeriod(e, status)}</span>
            {countdown && <span className={`font-bold ${status === 'live' ? 'text-emerald-400' : 'text-sky-300'}`}>{countdown}</span>}
          </p>
        </div>
      </div>
      <p className="text-sm text-slate-300 leading-relaxed">{e.desc}</p>
      {e.codes && status !== 'past' && <div className="flex flex-wrap gap-2">{e.codes.map(code => <CodeButton key={code} code={code} />)}</div>}
      <EventPokemon event={e} status={status} onGift={onGift} />
      {e.plan && status !== 'past' && (
        <button onClick={openBankPlan} className="btn-primary w-full"><Hourglass className="w-4 h-4" /> Mon plan avant la fermeture</button>
      )}
      <a href={e.url} target="_blank" rel="noopener noreferrer" className="inline-flex items-center gap-1.5 min-h-11 -mb-2 text-xs font-bold text-amber-400">
        <ExternalLink className="w-3.5 h-3.5" /> Source&nbsp;: {siteOf(e.url)}
      </a>
    </article>
  );
}
