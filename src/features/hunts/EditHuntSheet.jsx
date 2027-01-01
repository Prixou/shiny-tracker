import { useEffect, useState } from 'react';
import { Settings2, RotateCcw, Trash2 } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useEncounters } from '../../state/encounters.js';
import { unitOf } from '../../data/methods.js';
import { getPokemon } from '../../data/pokedex.js';
import { changesOdds, huntTotal } from '../../domain/hunt.js';
import { huntMethodIn } from '../../domain/newHunt.js';
import { hasCharm } from '../../domain/settings.js';
import { capitalize, fmtNumber } from '../../lib/format.js';
import { Sheet, Field, NumberInput, useConfirm } from '../../ui/index.js';
import OddsConfig from './OddsConfig.jsx';

/** Réglages d'une chasse : jeu, méthode, taux, pas, compteur, chrono, notes ; remise à zéro et suppression. */
export default function EditHuntSheet({ open, onClose, hunt, elapsed }) {
  const { updateHunt, deleteHunt } = useActions();
  const settings = useAppState(s => s.settings);
  const places = useEncounters(open);
  const target = getPokemon(hunt.targetId);
  const confirm = useConfirm();
  // `initial` : valeurs à l'ouverture. Seuls les champs modifiés sont enregistrés : le compteur (écouteurs) et le
  // chrono continuent d'avancer pendant que le panneau est ouvert.
  const [{ form, initial }, setState] = useState({ form: null, initial: null });
  useEffect(() => {
    if (!open) return;
    const mins = Math.floor(elapsed / 60000);
    const values = { game: hunt.game, method: hunt.method, opts: hunt.opts || {}, charm: hunt.charm, customOdds: hunt.customOdds, step: hunt.step, count: hunt.count, hours: Math.floor(mins / 60), minutes: mins % 60, notes: hunt.notes || '' };
    setState({ form: values, initial: values });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);
  if (!form) return null;
  const set = patch => setState(s => ({ ...s, form: { ...s.form, ...patch } }));
  const save = () => {
    const { hours, minutes, ...fields } = Object.fromEntries(Object.entries(form).filter(([k, v]) => v !== initial[k]));
    const timeChanged = hours !== undefined || minutes !== undefined;
    if (timeChanged || Object.keys(fields).length) {
      updateHunt(hunt.id, h => ({
        ...fields,
        // Compteur corrigé seul : ces rencontres n'ont pas été chronométrées. Temps saisi : il vaut pour toute la chasse.
        ...(fields.count !== undefined ? { offTimer: Math.max(0, (h.offTimer || 0) + fields.count - h.count) } : {}),
        ...(timeChanged ? { elapsedMs: (form.hours * 60 + form.minutes) * 60000, startedAt: h.startedAt ? Date.now() : null, offTimer: 0, idleMs: 0 } : {})
      }), 'Chasse modifiée');
    }
    onClose();
  };
  const remove = async () => {
    const ok = await confirm({ title: 'Supprimer cette chasse\u00a0?', message: `Le compteur (${fmtNumber(huntTotal(hunt))}) et le chrono seront supprimés. Tu pourras annuler juste après.`, confirmLabel: 'Supprimer', danger: true });
    if (ok) { onClose(); deleteHunt(hunt.id); }
  };
  const reset = async () => {
    const ok = await confirm({ title: 'Remettre à zéro\u00a0?', message: 'Le compteur, les phases et le chronomètre repartent de zéro.', confirmLabel: 'Remettre à zéro', danger: true });
    if (ok) { updateHunt(hunt.id, { count: 0, phases: [], elapsedMs: 0, startedAt: null, offTimer: 0, idleMs: 0 }, 'Chasse remise à zéro'); onClose(); }
  };
  return (
    <Sheet open={open} onClose={onClose} title="Paramètres de la chasse" icon={<Settings2 className="w-5 h-5" />}
      footer={<div className="flex gap-3"><button className="btn-secondary flex-1" onClick={onClose}>Annuler</button><button className="btn-primary flex-1" onClick={save}>Enregistrer</button></div>}>
      <div className="space-y-4">
        <OddsConfig value={form} onChange={set} charmFor={id => hasCharm(settings, id)}
          note={changesOdds(hunt, form) && 'Ce taux vaut pour toute la chasse, rencontres déjà faites comprises.'}
          methodFor={target && ((id, current) => huntMethodIn(target, id, { data: places?.error ? null : places, settings, current }))} />
        <div className="grid grid-cols-2 gap-3">
          <Field label={`${capitalize(unitOf(form))} par appui`}><NumberInput min={1} max={100} value={form.step} onChange={step => set({ step })} /></Field>
          <Field label="Compteur"><NumberInput value={form.count} onChange={count => set({ count })} /></Field>
        </div>
        <div className="grid grid-cols-2 gap-3">
          <Field label="Heures"><NumberInput max={9999} value={form.hours} onChange={hours => set({ hours })} /></Field>
          <Field label="Minutes"><NumberInput max={59} value={form.minutes} onChange={minutes => set({ minutes })} /></Field>
        </div>
        <Field label="Notes"><textarea className="input py-3 min-h-20" value={form.notes} onChange={e => set({ notes: e.target.value })} placeholder="Lieu, sandwich utilisé…" /></Field>
        <div className="grid grid-cols-2 gap-3 pt-2">
          <button className="btn-secondary" onClick={reset}><RotateCcw className="w-4 h-4" /> Remettre à 0</button>
          <button className="btn-secondary text-rose-300" onClick={remove}><Trash2 className="w-4 h-4" /> Supprimer</button>
        </div>
      </div>
    </Sheet>
  );
}
