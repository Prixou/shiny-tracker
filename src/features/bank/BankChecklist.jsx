import { Check } from 'lucide-react';
import { BANK_NAME, TRANSPORTER_NAME } from '../../domain/bank.js';
import { feedback } from '../../lib/feedback.js';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';

const NONE = {};
const CHECKLIST = [
  { id: 'apps', label: `La ${BANK_NAME} et ${TRANSPORTER_NAME} sont installés sur ma 3DS`, desc: 'Une console qui ne les a jamais eus ne peut plus les télécharger\u00a0: ne les supprime pas.' },
  { id: 'premium', label: 'Abonnement Premium de HOME prévu pour les mois de transfert', desc: 'Obligatoire pour faire passer la Banque vers HOME.' },
  { id: 'test', label: 'Un premier transfert Banque → HOME a été fait', desc: 'Pour vérifier que tout fonctionne bien avant la dernière ligne droite.' },
  { id: 'backup', label: 'Mes cartouches et sauvegardes sont copiées (PKSM, Checkpoint)', desc: 'Pour garder ce qui restera sur 3DS après la fermeture.' },
  { id: 'monthly', label: 'Je transfère au fur et à mesure (une fois par mois)', desc: 'Pas tout en février\u00a0: les serveurs risquent d\'être saturés.' }
];

/** Préparatifs avant la fermeture, cochés un par un (gardés sur l'appareil). */
export default function BankChecklist() {
  const done = useAppState(s => s.ui.bankChecklist || NONE);
  const { setUiValue } = useActions();
  const toggle = id => {
    setUiValue('bankChecklist', { ...done, [id]: !done[id] });
    feedback.tap();
  };
  return (
    <section className="space-y-2">
      <h3 className="label-caps flex items-center justify-between">Check-list <span className="normal-case text-slate-400">{CHECKLIST.filter(c => done[c.id]).length}/{CHECKLIST.length}</span></h3>
      <ul className="space-y-1.5">
        {CHECKLIST.map(c => (
          <li key={c.id}>
            <button onClick={() => toggle(c.id)} aria-pressed={!!done[c.id]} className="w-full flex items-start gap-3 min-h-12 p-3 rounded-2xl bg-slate-950 border border-slate-800 text-left">
              <span className={`w-6 h-6 shrink-0 rounded-lg border flex items-center justify-center mt-0.5 ${done[c.id] ? 'bg-emerald-500 border-emerald-400 text-slate-950' : 'border-slate-500'}`}>
                {done[c.id] && <Check className="w-4 h-4" strokeWidth={3} />}
              </span>
              <span className="min-w-0">
                <span className={`block text-sm font-bold ${done[c.id] ? 'text-slate-400 line-through' : 'text-slate-100'}`}>{c.label}</span>
                <span className="block text-xs text-slate-400">{c.desc}</span>
              </span>
            </button>
          </li>
        ))}
      </ul>
    </section>
  );
}
