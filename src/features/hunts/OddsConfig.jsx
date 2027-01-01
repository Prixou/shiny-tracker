import { Info } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { gameMethods, leastValue, METHOD_BY_ID, methodOptions } from '../../data/methods.js';
import { charmAvailable, oddsAt, oddsContext, isDynamic } from '../../data/odds.js';
import { fmtOdds } from '../../lib/format.js';
import { Field, NumberInput, Toggle, GameOptions } from '../../ui/index.js';

/**
 * Choix jeu + méthode + options + Charme, avec calcul du taux en direct. `methodFor(jeu, méthode)` : méthode à garder ou
 * à proposer en changeant de jeu, quand on connaît le Pokémon chassé. `note` : à savoir, écrit sous le taux.
 */
export default function OddsConfig({ value, onChange, allowCustom = true, charmFor, methodFor, note }) {
  const game = GAME_BY_ID[value.game] || GAME_BY_ID.other;
  const methods = gameMethods(game.id);
  // Une méthode retirée de la liste du jeu reste affichée pour les chasses déjà créées avec.
  if (value.method && METHOD_BY_ID[value.method] && !methods.some(m => m.id === value.method)) methods.push(METHOD_BY_ID[value.method]);
  const method = METHOD_BY_ID[value.method] || methods[0];
  const ctx = oddsContext(value);
  const dynamic = isDynamic(ctx);
  const opts = value.opts || {};
  const setOpt = (id, v) => onChange({ opts: { ...opts, [id]: v } });
  const options = methodOptions(game.id, method.id);
  const withCharm = charmAvailable(game.id, method.id, opts);
  const least = o => leastValue(o, withCharm && value.charm);
  const chosen = o => Math.max(least(o), opts[o.id] ?? o.default ?? 0);

  const changeGame = id => {
    const ms = gameMethods(id);
    const next = methodFor ? methodFor(id, value.method) : ms.some(m => m.id === value.method) ? value.method : ms[0].id;
    onChange({ game: id, method: next, opts: {}, step: METHOD_BY_ID[next]?.step || 1, ...(charmFor ? { charm: charmFor(id) } : {}) });
  };

  return (
    <div className="space-y-4">
      <Field label="Jeu" hint={game.tip ? `💡 ${game.tip}` : null}>
        <select className="input" value={game.id} onChange={e => changeGame(e.target.value)}>
          <GameOptions />
        </select>
      </Field>

      <Field label="Méthode">
        <select className="input" value={method.id} onChange={e => onChange({ method: e.target.value, opts: {}, step: METHOD_BY_ID[e.target.value]?.step || 1 })}>
          {methods.map(m => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
        </select>
      </Field>

      {(options.length > 0 || withCharm) && (
        <div className="card px-4 py-1 divide-y divide-slate-800">
          {withCharm && (
            <Toggle checked={!!value.charm} onChange={charm => onChange({ charm })} label="Charme Chroma" desc={`+${game.charm} tirage${game.charm > 1 ? 's' : ''} shiny dans ce jeu`} />
          )}
          {options.map(o => o.type === 'toggle' ? (
            <Toggle key={o.id} checked={!!opts[o.id]} onChange={v => setOpt(o.id, v)} label={o.label} />
          ) : (
            <div key={o.id} className="py-3 space-y-2">
              <div className="text-sm font-bold text-slate-100">{o.label}</div>
              <div className={o.values.length > 4 ? 'grid grid-cols-3 gap-1.5' : 'flex gap-1.5'}>
                {o.values.filter(([v]) => v >= least(o)).map(([v, label]) => (
                  <button key={v} type="button" onClick={() => setOpt(o.id, v)} aria-pressed={chosen(o) === v}
                    className={`flex-1 min-h-11 rounded-xl border text-xs font-bold ${chosen(o) === v ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
                    {label}
                  </button>
                ))}
              </div>
            </div>
          ))}
        </div>
      )}

      <div className="flex flex-wrap items-start gap-3 p-3 rounded-2xl bg-slate-950 border border-amber-500/30">
        <div className="shrink-0 text-center">
          <div className="text-[10px] font-bold uppercase text-slate-400">{dynamic ? 'Départ' : 'Taux'}</div>
          <div className="text-lg font-black font-mono text-amber-400">{fmtOdds(oddsAt(value, 0))}</div>
        </div>
        {dynamic && (
          <div className="shrink-0 text-center">
            <div className="text-[10px] font-bold uppercase text-slate-400">Max ({method.chain}+)</div>
            <div className="text-lg font-black font-mono text-emerald-400">{fmtOdds(oddsAt(value, method.chain))}</div>
          </div>
        )}
        {/* Sous les taux quand le texte agrandi n'a plus 7rem à côté d'eux. */}
        {method.note && <p className="min-w-0 flex-1 basis-[7rem] text-xs text-slate-400 flex gap-1.5"><Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /><span className="min-w-0 break-words">{method.note}</span></p>}
      </div>
      {note && <p role="status" className="text-xs text-sky-200 bg-sky-500/10 border border-sky-500/30 rounded-2xl p-3">{note}</p>}

      {allowCustom && (
        <Field label="Taux personnalisé (facultatif)" hint="Remplace le calcul automatique, par exemple pour un évènement.">
          <NumberInput value={value.customOdds} blankZero placeholder="Automatique" onChange={v => onChange({ customOdds: v || null })} />
        </Field>
      )}
    </div>
  );
}
