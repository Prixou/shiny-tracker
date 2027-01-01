import { useState } from 'react';
import { UNKNOWN_DATE } from '../../domain/catch.js';
import { formatDate, timestampFromIso, todayIso } from '../../lib/format.js';

/** Champs d'une date connue : l'heure exacte pour aujourd'hui, midi pour un autre jour. */
const dated = iso => ({ date: iso, timestamp: iso === todayIso() ? Date.now() : timestampFromIso(iso) });

/**
 * Date de capture, ou « Inconnue » (historique saisi après coup : la capture ne fausse alors ni le journal ni les stats).
 * Le bouton touche presque le champ : un second appui remet la date effacée.
 */
export default function CaptureDate({ value, onChange }) {
  const [erased, setErased] = useState(/** @type {{ date: string, timestamp: number } | null} */ (null));
  const forget = () => {
    setErased(value.timestamp ? { date: value.date, timestamp: value.timestamp } : dated(value.date));
    onChange({ ...UNKNOWN_DATE });
  };
  return (
    <div>
      <span className="block text-xs font-bold text-slate-400 mb-1.5">Date de capture</span>
      {value.date ? (
        <input type="date" className="input" aria-label="Date de capture" value={value.date} max={todayIso()}
          onChange={e => (e.target.value ? onChange(dated(e.target.value)) : forget())} />
      ) : (
        <div className="input flex items-center text-slate-400">Inconnue</div>
      )}
      <button type="button" className="min-h-11 text-left text-xs font-bold text-amber-400" onClick={() => (value.date ? forget() : onChange(erased || dated(todayIso())))}>
        {value.date ? 'Date inconnue' : erased ? `Remettre le ${formatDate(erased.date)}` : 'Indiquer une date'}
      </button>
    </div>
  );
}
