import { useState } from 'react';
import { ChevronDown } from 'lucide-react';
import { POKEMON_TYPES, NATURES } from '../../data/constants.js';
import { METHOD_BY_ID } from '../../data/methods.js';
import { BANK_DEADLINE_SHORT, viaBank } from '../../domain/bank.js';
import { captureMethods, methodFor } from '../../domain/catchOrigin.js';
import { fmtOdds } from '../../lib/format.js';
import { Field, NumberInput, BallPicker, Toggle, GameOptions } from '../../ui/index.js';
import CaptureDate from './CaptureDate.jsx';

/**
 * Détails d'une capture. `onChange` reçoit seulement les champs modifiés.
 * `suggestedOdds` : taux calculé à proposer quand celui de la capture ne correspond pas à sa méthode.
 */
export default function CaptureForm({ value, onChange, showCounts = true, showProvisional = true, suggestedOdds = null }) {
  const [more, setMore] = useState(() => !!(value.nature || value.ability || value.level || value.alpha || value.mark || value.teraType));
  // Méthode et taux d'avant « Provisoire », retrouvés si on le décoche (dans le même jeu).
  const [beforeGift, setBeforeGift] = useState(null);
  const set = key => e => onChange({ [key]: e.target.value });
  const offered = captureMethods(value.game);
  const current = METHOD_BY_ID[value.method];
  const methods = current && !offered.includes(current) ? [...offered, current] : offered;

  // Provisoire : reçu par distribution, la méthode est toute trouvée.
  const setProvisional = provisional => {
    if (provisional) {
      const { game, method, opts, odds, luck, customOdds = null } = value;
      setBeforeGift({ game, method, opts, odds, luck, customOdds });
      onChange({ provisional, method: 'event' });
    } else {
      onChange({ provisional, ...(value.method === 'event' && beforeGift?.game === value.game ? beforeGift : null) });
      setBeforeGift(null);
    }
  };

  return (
    <div className="space-y-4">
      <BallPicker value={value.ball} game={value.game} onChange={ball => onChange({ ball })} />

      {/* Texte agrandi : la date passe au-dessus du sexe plutôt que d'être coupée. */}
      <div className="grid grid-cols-[repeat(auto-fit,minmax(min(100%,11rem),1fr))] gap-3">
        <CaptureDate value={value} onChange={onChange} />
        <Field group label="Sexe">
          <div className="flex gap-1.5">
            {[{ id: 'm', label: '♂', cls: 'text-sky-400' }, { id: 'f', label: '♀', cls: 'text-pink-400' }, { id: '', label: '—', cls: 'text-slate-400' }].map(g => (
              <button key={g.id || 'none'} type="button" onClick={() => onChange({ gender: g.id })} aria-pressed={value.gender === g.id}
                className={`flex-1 min-h-12 rounded-2xl border text-lg font-black ${g.cls} ${value.gender === g.id ? 'bg-slate-800 border-amber-500' : 'bg-slate-950 border-slate-800'}`}>
                {g.label}
              </button>
            ))}
          </div>
        </Field>
      </div>

      <Field label="Jeu">
        <select className="input" value={value.game || ''} onChange={e => onChange({ game: e.target.value, method: methodFor(e.target.value, value.method) })}>
          <option value="">Non précisé</option>
          <GameOptions />
        </select>
      </Field>

      {viaBank(value.game) && (
        <div className="card px-4">
          <Toggle checked={!!value.inHome} onChange={inHome => onChange({ inHome })} label="Transféré dans Pokémon HOME" desc={`Via la Banque Pokémon (possible jusqu'au ${BANK_DEADLINE_SHORT})`} />
        </div>
      )}

      {showProvisional && (
        <div className="card px-4">
          <Toggle checked={!!value.provisional} onChange={setProvisional} label="Provisoire (distribution)"
            desc="Shiny Lock reçu par distribution&nbsp;: à remplacer par un shiny à ton ID dès qu'il sera chassable" />
        </div>
      )}

      <Field label="Méthode">
        <select className="input" value={value.method} onChange={set('method')}>
          {methods.map(m => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
        </select>
      </Field>

      {showCounts && (
        <div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Rencontres">
              <NumberInput value={value.count} blankZero placeholder="0" onChange={count => onChange({ count, luck: null })} />
            </Field>
            <Field label="Taux (1/x)">
              <NumberInput value={value.odds} blankZero placeholder="4096" onChange={odds => onChange({ odds, luck: null })} />
            </Field>
          </div>
          {suggestedOdds && (
            <button type="button" className="min-h-11 text-left text-xs font-bold text-amber-400" onClick={() => onChange({ odds: suggestedOdds, luck: null })}>
              Utiliser le taux de cette méthode&nbsp;: {fmtOdds(suggestedOdds)}
            </button>
          )}
        </div>
      )}

      <Field label="Surnom">
        <input type="text" className="input" value={value.nickname || ''} maxLength={24} placeholder="Facultatif" onChange={set('nickname')} />
      </Field>

      <button type="button" onClick={() => setMore(m => !m)} className="w-full flex items-center justify-between min-h-11 px-1 text-sm font-bold text-slate-300" aria-expanded={more}>
        Nature, talent, niveau, Baron…
        <ChevronDown className={`w-4 h-4 transition-transform ${more ? 'rotate-180' : ''}`} />
      </button>
      {more && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 gap-3">
            <Field label="Nature">
              <select className="input" value={value.nature || ''} onChange={set('nature')}>
                <option value="">—</option>
                {NATURES.map(n => <option key={n} value={n}>{n}</option>)}
              </select>
            </Field>
            <Field label="Niveau">
              <NumberInput value={value.level} max={100} blankZero placeholder="—" onChange={level => onChange({ level: level || '' })} />
            </Field>
          </div>
          <div className="grid grid-cols-2 gap-3">
            <Field label="Talent">
              <input type="text" className="input" value={value.ability || ''} maxLength={30} placeholder="—" onChange={set('ability')} />
            </Field>
            <Field label="Type Téracristal">
              <select className="input" value={value.teraType || ''} onChange={set('teraType')}>
                <option value="">—</option>
                {POKEMON_TYPES.map(t => <option key={t.id} value={t.id}>{t.name}</option>)}
                <option value="stellar">Stellaire</option>
              </select>
            </Field>
          </div>
          <Field label="Insigne ou ruban">
            <input type="text" className="input" value={value.mark || ''} maxLength={40} placeholder="Ex.&nbsp;: Insigne Rareté" onChange={set('mark')} />
          </Field>
          <div className="card px-4">
            <Toggle checked={!!value.alpha} onChange={alpha => onChange({ alpha })} label="Baron (Alpha)" desc="Pokémon Baron de Légendes Arceus ou Z-A" />
          </div>
        </div>
      )}

      <Field label="Notes">
        <textarea className="input py-3 min-h-24 resize-y" value={value.notes || ''} placeholder="Lieu, anecdote…" onChange={set('notes')} />
      </Field>
    </div>
  );
}
