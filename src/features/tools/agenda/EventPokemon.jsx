import { Timer } from 'lucide-react';
import { useAppState, useCatchesByKey } from '../../../state/StoreProvider.jsx';
import { useNav } from '../../../state/nav.jsx';
import { eventHunt, eventPokemon, isReceived } from '../../../domain/agenda.js';
import { fmtOdds } from '../../../lib/format.js';
import { Sprite } from '../../../ui/index.js';

// Sous le nom, à droite, quand le texte agrandi ne leur laisse plus la place de tenir côte à côte.
const ACTION = 'shrink-0 ml-auto my-1.5 flex items-center justify-center gap-1.5 min-h-11 px-3 rounded-xl text-xs font-black';

/** Pokémon d'un évènement : leur fiche d'un toucher et, selon le cas, « Chasser » ou « Je l'ai reçu ». */
export default function EventPokemon({ event: e, status, onGift }) {
  const settings = useAppState(s => s.settings);
  const copies = useCatchesByKey();
  const { openNewHunt, openPokemon } = useNav();
  const list = eventPokemon(e);
  if (!list.length) return null;
  const hunt = status !== 'past' ? eventHunt(e, settings) : null;

  // Rien à faire de plus qu'ouvrir la fiche : pastilles côte à côte.
  if (!hunt && !e.gifts) {
    return (
      <ul className="flex flex-wrap gap-2">
        {list.map(({ p }) => (
          <li key={p.key}>
            <button onClick={() => openPokemon(p.key)} className="flex items-center gap-1.5 min-h-11 pl-1.5 pr-3 rounded-2xl bg-slate-950 border border-slate-800 text-left text-sm font-bold text-slate-100 active:bg-slate-800">
              <Sprite pokemon={p} alt="" className="w-9 h-9 shrink-0" /> {p.name}
            </button>
          </li>
        ))}
      </ul>
    );
  }
  return (
    <ul className="grid grid-cols-1 gap-2">
      {list.map(({ p, gift }) => (
        <li key={p.key} className="flex flex-wrap items-center gap-x-2 pr-2 rounded-2xl bg-slate-950 border border-slate-800">
          <button onClick={() => openPokemon(p.key)} className="flex-1 basis-[8rem] min-w-0 flex items-center gap-2 min-h-14 py-1.5 pl-1.5 rounded-2xl text-left active:bg-slate-800">
            <Sprite pokemon={p} alt="" className="w-11 h-11 shrink-0" />
            <span className="min-w-0 break-words">
              <span className="block text-sm font-bold text-slate-100">{p.name}</span>
              {gift?.note && <span className="block text-xs text-slate-400 leading-snug">{gift.note}</span>}
            </span>
          </button>
          {gift && (isReceived(gift, copies[p.key], e.start)
            ? <span className={`${ACTION} text-emerald-300`}>Reçu ✓</span>
            : status !== 'soon' && (
              <button onClick={() => onGift(gift)} aria-label={`Je l'ai reçu, ${p.name}`} className={`${ACTION} bg-slate-800 border border-slate-700 text-slate-100 active:bg-slate-700`}>
                Je l'ai reçu
              </button>
            ))}
          {hunt && !gift && (
            <button onClick={() => openNewHunt(p.key, hunt.cfg)} aria-label={`Chasser ${p.name}, ${fmtOdds(hunt.odds)}`} className={`${ACTION} bg-amber-500 text-slate-950 active:bg-amber-400`}>
              <Timer className="w-4 h-4" /> Chasser <span className="font-mono">{fmtOdds(hunt.odds)}</span>
            </button>
          )}
        </li>
      ))}
    </ul>
  );
}
