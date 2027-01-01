import { useMemo, useState } from 'react';
import { AlertTriangle, CalendarDays, ChevronDown, Info, Sparkles } from 'lucide-react';
import { useNav } from '../../state/nav.jsx';
import { EVENTS, EVENTS_UPDATED } from '../../data/events.js';
import { agendaGroups, agendaIsOld } from '../../domain/agenda.js';
import { formatDate } from '../../lib/format.js';
import { useNow } from '../../lib/hooks.js';
import EventCard from './agenda/EventCard.jsx';
import GiftSheet from './agenda/GiftSheet.jsx';

const SECTIONS = [
  { id: 'shiny', status: 'live', title: 'Shiny en ce moment' },
  { id: 'live', status: 'live', title: 'Aussi en cours' },
  { id: 'soon', status: 'soon', title: 'À venir' }
];

export default function AgendaTool() {
  const { openAssistant } = useNav();
  // À la minute : l'app peut rester ouverte plusieurs jours sur cet écran.
  const now = useNow(true, 60000);
  const groups = useMemo(() => agendaGroups(EVENTS, now), [now]);
  const [showPast, setShowPast] = useState(false);
  const [gift, setGift] = useState(null);
  const cards = (list, status) => list.map(e => <EventCard key={e.id} event={e} status={status} now={now} onGift={setGift} />);
  const sections = SECTIONS.filter(s => groups[s.id].length);

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-3">
        <div className="flex items-center gap-2 label-caps text-amber-400"><CalendarDays className="w-4 h-4" /> Agenda des jeux</div>
        <p className="text-sm text-slate-400 leading-relaxed">
          Shiny offerts, raids, codes et dates limites. Mis à jour le {formatDate(EVENTS_UPDATED)}&nbsp;: vérifie la source avant de te lancer.
        </p>
        {agendaIsOld(EVENTS_UPDATED, now) && (
          <p className="flex gap-2 text-sm text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3">
            <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> Cet agenda date de plus d'un mois&nbsp;: il manque sûrement des évènements.
          </p>
        )}
        <button onClick={openAssistant} className="btn-secondary w-full"><Sparkles className="w-4 h-4" /> Demander l'actualité à l'assistant</button>
      </div>

      {sections.map(s => (
        <section key={s.id} aria-labelledby={`agenda-${s.id}`} className="space-y-3">
          <h3 id={`agenda-${s.id}`} className="label-caps px-1 pt-1">{s.title} ({groups[s.id].length})</h3>
          {cards(groups[s.id], s.status)}
        </section>
      ))}
      {!sections.length && <p className="flex gap-2 text-sm text-slate-400 p-4"><Info className="w-4 h-4 shrink-0 mt-0.5" /> Rien de connu pour le moment.</p>}

      {groups.past.length > 0 && (
        <section className="space-y-3">
          <button onClick={() => setShowPast(v => !v)} aria-expanded={showPast} className="w-full flex items-center justify-between min-h-11 px-1 text-sm font-bold text-slate-300">
            Évènements passés ({groups.past.length})
            <ChevronDown className={`w-4 h-4 transition-transform ${showPast ? 'rotate-180' : ''}`} />
          </button>
          {showPast && cards(groups.past, 'past')}
        </section>
      )}

      {gift && <GiftSheet gift={gift} onClose={() => setGift(null)} />}
    </div>
  );
}
