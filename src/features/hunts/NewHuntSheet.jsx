import { useEffect, useMemo, useRef, useState } from 'react';
import { PlusCircle, Sparkles, RefreshCw, ShieldAlert } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useEncounters } from '../../state/encounters.js';
import { useNav } from '../../state/nav.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { METHOD_BY_ID, unitOf } from '../../data/methods.js';
import { encountersFor } from '../../data/odds.js';
import { hasCharm } from '../../domain/settings.js';
import { canHuntWith, huntMethodIn, huntWarning, newHuntConfig, quickOptions } from '../../domain/newHunt.js';
import { huntNotes } from '../../domain/shares.js';
import { capitalize, countOf } from '../../lib/format.js';
import { useBackClose } from '../../lib/hooks.js';
import { longestWord } from '../../lib/text.js';
import PokemonPicker from '../pokemon/PokemonPicker.jsx';
import OddsConfig from './OddsConfig.jsx';
import QuickOptions from './QuickOptions.jsx';
import { Sheet, Field, NumberInput, Sprite, TypeBadge } from '../../ui/index.js';

const defaultStep = method => METHOD_BY_ID[method]?.step || 1;

/**
 * Nouvelle chasse : le Pokémon, puis le jeu, la méthode et les réglages. `initialTarget` : Pokémon déjà choisi ;
 * `preset` : réglages venant d'une fiche, d'un tuto, de « Que chasser ce soir ? »… ; `wantedKey` : le Pokémon voulu, quand on chasse
 * sa pré-évolution.
 */
export default function NewHuntSheet({ initialTarget, preset, wantedKey, onClose }) {
  const settings = useAppState(s => s.settings);
  const { createHunt } = useActions();
  const { goTo } = useNav();
  const places = useEncounters();
  const data = places?.error ? null : places;
  const [target, setTarget] = useState(() => (initialTarget ? getPokemon(initialTarget) : null));
  // Chasser Pikachu pour avoir Raichu : on dit comment le faire évoluer.
  const [wanted, setWanted] = useState(() => (wantedKey ? getPokemon(wantedKey) : null));
  const [picking, setPicking] = useState(!target);
  // Ce que l'utilisateur a choisi ; le reste suit la proposition, affinée quand les lieux sont chargés.
  const [edits, setEdits] = useState(/** @type {any} */ ({}));
  // « Changer de Pokémon », puis Retour : on retrouve celui d'avant.
  useBackClose(picking && !!target, () => setPicking(false));
  // Pokémon choisi : la liste disparaît avec le bouton touché, le lecteur d'écran continue à partir du nom.
  const name = useRef(/** @type {HTMLDivElement | null} */ (null));
  useEffect(() => { if (!picking && document.activeElement === document.body) name.current?.focus({ preventScroll: true }); }, [picking]);

  const exact = !!target && target.key === String(initialTarget);
  const proposed = useMemo(() => newHuntConfig(target, { data, settings, preset, exact }), [target, data, settings, preset, exact]);
  const choices = useMemo(() => (target && data ? quickOptions(target, data, settings) : null), [target, data, settings]);
  const form = { count: 0, step: defaultStep(proposed.method), ...proposed, ...edits };
  const { game, method, opts, charm, customOdds } = form;
  const update = patch => setEdits(e => ({ ...e, ...patch }));
  // Un réglage changé fige les autres : une proposition affinée plus tard n'y touche plus.
  const updateOdds = patch => update({ game, method, opts, charm, customOdds, ...patch });

  const pick = p => {
    // Réglages choisis pour le Pokémon précédent : gardés s'ils conviennent au nouveau.
    setEdits(e => (e.method && canHuntWith(p, e, data) === false ? { count: e.count || 0 } : e));
    setTarget(p);
    setWanted(null);
    setPicking(false);
  };
  // Option d'une pré-évolution (« Draco : …, puis évolution ») : c'est elle qu'il faut chasser.
  const pickOption = o => {
    if (o.via) { setWanted(w => w || target); setTarget(getPokemon(o.via)); }
    update({ customOdds: null, ...o.cfg, step: defaultStep(o.cfg.method) });
  };
  const start = () => {
    createHunt({ targetId: target.key, ...form });
    onClose();
    goTo('hunts');
  };

  const warnings = target && places ? [
    // Méthode d'un tuto qui ne convient pas au Pokémon choisi : dire pourquoi elle a changé.
    preset?.method && !edits.method && preset.method !== method && `${huntWarning(target, { ...proposed, ...preset }, data)} Une autre méthode est proposée.`,
    huntWarning(target, form, data)
  ].filter(Boolean) : [];
  const unit = unitOf(form);

  return (
    <Sheet
      open
      onClose={onClose}
      title="Nouvelle chasse"
      icon={<PlusCircle className="w-5 h-5" />}
      full={picking}
      footer={!target ? null : picking ? (
        <button className="btn-secondary w-full" onClick={() => setPicking(false)}>Garder {target.name}</button>
      ) : (
        <button className="btn-primary w-full" onClick={start}><Sparkles className="w-4 h-4" /> Lancer la chasse</button>
      )}
    >
      {picking ? <PokemonPicker onPick={pick} /> : (
        <div className="space-y-5">
          <div className="flex items-center gap-3 p-3 rounded-3xl bg-gradient-to-r from-amber-500/10 to-slate-950 border border-amber-500/30">
            <Sprite pokemon={target} className="w-20 h-20" />
            <div className="flex-1 min-w-0 @container">
              <div ref={name} tabIndex={-1} style={{ '--letters': longestWord(target.name) }}
                className="text-[min(1.125rem,139cqw/var(--letters))] font-black text-white leading-tight break-words outline-none">{target.name}</div>
              <div className="flex flex-wrap gap-1 mt-1">{target.types.map(t => <TypeBadge key={t} type={t} small />)}</div>
            </div>
            <button onClick={() => setPicking(true)} className="icon-btn bg-slate-900 border border-slate-800" aria-label="Changer de Pokémon">
              <RefreshCw className="w-4 h-4" />
            </button>
          </div>

          {!places?.error && <QuickOptions choices={choices} value={form} onPick={pickOption} />}

          {warnings.map(w => (
            <p key={w} className="flex gap-2 text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3">
              <ShieldAlert className="w-4 h-4 shrink-0" /> {w}
            </p>
          ))}

          <OddsConfig charmFor={id => hasCharm(settings, id)} methodFor={(id, current) => huntMethodIn(target, id, { data, settings, current })} value={form} onChange={updateOdds} />

          <div className="grid grid-cols-2 gap-3">
            <Field label={`${capitalize(unit)} par appui`}>
              <NumberInput min={1} max={100} value={form.step} onChange={step => update({ step })} />
            </Field>
            <Field label="Compteur de départ">
              <NumberInput value={form.count} onChange={count => update({ count })} />
            </Field>
          </div>

          <p className="text-xs text-slate-400 leading-relaxed">
            50&nbsp;% de chances d'avoir le shiny après <strong className="text-slate-200">{countOf(encountersFor(form, 0.5), unit)}</strong>,
            90&nbsp;% après <strong className="text-slate-200">{countOf(encountersFor(form, 0.9), unit)}</strong>.
          </p>
          {huntNotes(target, form, wanted).map(note => <p key={note} className="text-xs text-amber-200 leading-relaxed">{note}</p>)}
        </div>
      )}
    </Sheet>
  );
}
