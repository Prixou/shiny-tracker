import { Clock } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';
import { formatDuration } from '../../lib/format.js';

/** Chrono arrêté tout seul, faute d'appui : on propose de retirer ce temps, qui n'était peut-être pas de la chasse. */
export default function IdleNotice({ hunt }) {
  const { settleIdleTime } = useActions();
  if (!hunt.idleMs) return null;
  const idle = formatDuration(hunt.idleMs, { short: true });
  return (
    <div className="card p-4 space-y-3 border-sky-500/40" role="status">
      <p className="flex gap-2.5 text-sm text-slate-200 leading-relaxed"><Clock className="w-5 h-5 shrink-0 text-sky-300" /> Chrono arrêté&nbsp;: rien compté depuis {idle}. Tu chassais sans compter, ou tu avais posé le téléphone&nbsp;?</p>
      <div className="grid grid-cols-2 gap-2">
        <button className="btn-secondary min-h-11 px-2" onClick={() => settleIdleTime(hunt.id, false)}>Garder ce temps</button>
        <button className="btn-primary min-h-11 px-2" onClick={() => settleIdleTime(hunt.id, true)}>Retirer {idle}</button>
      </div>
    </div>
  );
}
