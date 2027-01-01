import { useEffect, useState } from 'react';
import { Clock } from 'lucide-react';
import { useActions, useStoreApi } from '../../state/StoreProvider.jsx';
import { shortMethodName, unitOf } from '../../data/methods.js';
import { huntElapsed, timedCount } from '../../domain/hunt.js';
import { countForDuration, secondsPerUnit } from '../../domain/pace.js';
import { countOf, fmtNumber, formatDuration, unitFor } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { Sheet, Field, NumberInput, Toggle } from '../../ui/index.js';

const MIN = 60000;
const PRESETS = [[15, '15 min'], [30, '30 min'], [60, '1 h'], [120, '2 h']];
const decimal = v => parseFloat(String(v).replace(',', '.')) || 0;
const short = ms => formatDuration(ms, { short: true });

/**
 * « J'ai fait des resets pendant 1 h sans compter » : le compteur gagne le nombre estimé d'après
 * le temps moyen par reset (celui de la chasse, sinon ton rythme, sinon l'estimation), modifiable.
 */
export default function AddTimeSheet({ open, onClose, hunt }) {
  const store = useStoreApi();
  const { addHuntTime } = useActions();
  // `seconds` : temps moyen saisi à la main (null tant qu'on garde la moyenne calculée).
  const [form, setForm] = useState(null);
  useEffect(() => { if (open) setForm({ hours: 1, minutes: 0, seconds: null, timer: true }); }, [open]);
  if (!open || !form) return null;

  const unit = unitOf(hunt);
  const set = patch => setForm(f => ({ ...f, ...patch }));
  const ms = (form.hours * 60 + form.minutes) * MIN;
  // Chrono déjà lancé pendant ce temps : la moyenne se calcule sur le reste, sinon elle paraîtrait bien trop lente.
  const uncounted = form.timer ? 0 : ms;
  const avg = secondsPerUnit(hunt, store.getState().hunts, Date.now(), uncounted);
  const seconds = form.seconds ?? String(Math.round(avg.seconds * 10) / 10).replace('.', ',');
  const count = countForDuration(ms, decimal(seconds));
  const elapsed = huntElapsed(hunt);
  const method = shortMethodName(hunt.method);
  const sourceHint = {
    hunt: `Ta moyenne sur cette chasse (${short(elapsed - uncounted)} pour ${countOf(timedCount(hunt), unit)}).`,
    mine: `Ta moyenne en ${method}, d'après tes chasses chronométrées.`,
    estimate: `Estimation pour ${method}\u00a0: ajuste-la à ton rythme (elle deviendra celle de la chasse).`
  }[avg.source];
  const submit = () => {
    addHuntTime(hunt.id, { count, ms: form.timer ? ms : 0 }, `+${countOf(count, unit)} (${short(ms)})`);
    feedback.tap();
    onClose();
  };

  return (
    <Sheet open={open} onClose={onClose} title="Ajouter du temps" subtitle="Chassé sans compter&nbsp;? Indique la durée."
      icon={<Clock className="w-5 h-5" />}
      footer={(
        <div className="flex gap-3">
          <button className="btn-secondary flex-1" onClick={onClose}>Annuler</button>
          <button className="btn-primary flex-1" disabled={!count} onClick={submit}>Ajouter {countOf(count, unit)}</button>
        </div>
      )}>
      <div className="space-y-4">
        <div className="grid grid-cols-4 gap-2" role="group" aria-label="Durée rapide">
          {PRESETS.map(([mins, label]) => (
            <button key={mins} type="button" onClick={() => set({ hours: Math.floor(mins / 60), minutes: mins % 60 })} aria-pressed={ms === mins * MIN}
              className={`min-h-11 rounded-xl border text-sm font-bold ${ms === mins * MIN ? 'bg-amber-500/15 border-amber-500/50 text-amber-300' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
              {label}
            </button>
          ))}
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Heures"><NumberInput max={99} value={form.hours} onChange={hours => set({ hours })} /></Field>
          <Field label="Minutes"><NumberInput max={59} value={form.minutes} onChange={minutes => set({ minutes })} /></Field>
        </div>
        <Field label={`Temps moyen par ${unitFor(1, unit)} (secondes)`} hint={sourceHint}>
          <input type="text" inputMode="decimal" className="input font-mono" value={seconds} onChange={e => set({ seconds: e.target.value.replace(/[^\d.,]/g, '') })} />
        </Field>
        <div className="card p-4 text-center" aria-live="polite">
          <div className="text-3xl font-black font-mono text-amber-300">+{fmtNumber(count)}</div>
          <div className="text-xs text-slate-400 mt-1">
            {unitFor(count, unit)} en {short(ms)} · compteur {fmtNumber(hunt.count)} → {fmtNumber(hunt.count + count)}
          </div>
        </div>
        <div className="card px-4">
          <Toggle checked={form.timer} onChange={timer => set({ timer })} label="Ajouter aussi ce temps au chrono"
            desc={form.timer ? `Chrono\u00a0: ${short(elapsed)} → ${short(elapsed + ms)}` : 'Le chrono ne change pas (tu l\'avais déjà lancé).'} />
        </div>
      </div>
    </Sheet>
  );
}
