import { useLayoutEffect, useRef, useState } from 'react';
import { Star, Timer, ExternalLink, Sparkles, ShieldAlert, Crown, Trash2, Plus, Lock, ListPlus } from 'lucide-react';
import { useActions, useAppState, useStoreApi } from '../../state/StoreProvider.jsx';
import { quickAddFields } from '../../domain/catch.js';
import { selectCatchesByKey } from '../../state/selectors.js';
import { otherForms } from '../../domain/family.js';
import { huntTotal } from '../../domain/hunt.js';
import { useNav } from '../../state/nav.jsx';
import { getPokemon, gamesFor, VARIANT_LABELS } from '../../data/pokedex.js';
import { GAME_BY_ID, isLockedIn } from '../../data/games.js';
import { fmtNumber, ofUnit } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import CopyCard from './CopyCard.jsx';
import { SpareNotice } from './Evolution.jsx';
import PokemonHero from './PokemonHero.jsx';
import SheetBar from './SheetBar.jsx';
import { useRemoveCopies } from './useRemoveCopies.js';
import BoxPlace from '../boxes/BoxPlace.jsx';
import EncountersSection from './EncountersSection.jsx';
import BestOptions from './BestOptions.jsx';
import ListsSheet from '../lists/ListsSheet.jsx';
import { Sheet, TypeBadge, Sprite } from '../../ui/index.js';

const NONE = [];

export default function PokemonSheet({ pokemonKey, onClose }) {
  const p = pokemonKey ? getPokemon(pokemonKey) : null;
  // Une forme touchée en bas de la fiche s'ouvre par le haut, sur son image et son nom.
  const body = useRef(/** @type {HTMLElement | null} */ (null));
  const title = useRef(/** @type {HTMLElement | null} */ (null));
  useLayoutEffect(() => { body.current?.scrollTo({ top: 0 }); }, [p?.key]);
  return (
    <Sheet open={!!p} onClose={onClose} label={p?.name} wide bodyRef={body}>
      {p && (
        <>
          <SheetBar key={`barre-${p.key}`} p={p} body={body} title={title} onClose={onClose} />
          <PokemonDetails key={p.key} p={p} titleRef={title} onClose={onClose} />
        </>
      )}
    </Sheet>
  );
}

function PokemonDetails({ p, titleRef, onClose }) {
  const { copies, wished, lists, animatedSprites } = useAppState(s => ({
    copies: selectCatchesByKey(s)[p.key] || NONE,
    wished: !!s.wishlist[p.key],
    lists: s.lists,
    animatedSprites: s.settings.animatedSprites
  }));
  // Tableau comparé élément par élément : pas de nouveau rendu tant que ces chasses ne changent pas.
  const relatedHunts = useAppState(s => s.hunts.filter(h => h.targetId === p.key && h.status === 'active'));
  const store = useStoreApi();
  const { addCatch, toggleWish, toggleInList, setUiValue } = useActions();
  const { openNewHunt, goTo, openPokemon } = useNav();
  const removeCopies = useRemoveCopies();
  const [showLists, setShowLists] = useState(false);
  const family = otherForms(p);
  const available = gamesFor(p);

  const onAdd = () => {
    addCatch(p.key, quickAddFields(store.getState().settings), copies.length ? `Exemplaire ${ofUnit(p.name)} ajouté` : `${p.name} shiny capturé ✨`);
    feedback.success();
  };

  return (
    <div className="space-y-5 -mt-1">
      <PokemonHero p={p} startAnimated={animatedSprites} />

      <div className="space-y-2">
        <div className="flex items-start justify-between gap-3">
          <div className="min-w-0">
            <h2 ref={titleRef} className="text-2xl font-black text-white leading-tight">{p.name}</h2>
            <p className="text-sm text-slate-400">{p.enName}</p>
          </div>
          <button onClick={() => { toggleWish(p.key); feedback.tap(); }} className={`icon-btn border ${wished ? 'bg-amber-500/15 border-amber-500/50 text-amber-400' : 'bg-slate-950 border-slate-800'}`} aria-label={wished ? 'Retirer des objectifs' : 'Ajouter aux objectifs'} aria-pressed={wished}>
            <Star className={`w-5 h-5 ${wished ? 'fill-amber-400' : ''}`} />
          </button>
        </div>
        <div className="flex flex-wrap gap-1.5">
          {p.types.map(t => <TypeBadge key={t} type={t} />)}
          {p.isVariant && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-violet-500/15 text-violet-300 border border-violet-500/30">{VARIANT_LABELS[p.variantKind]}</span>}
          {p.isLegendary && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-yellow-500/15 text-yellow-300 border border-yellow-500/30"><Crown className="w-3.5 h-3.5" />Légendaire</span>}
          {p.isMythical && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-fuchsia-500/15 text-fuchsia-300 border border-fuchsia-500/30">Fabuleux</span>}
          {p.isStarter && <span className="px-2.5 py-1 rounded-full text-xs font-bold bg-emerald-500/15 text-emerald-300 border border-emerald-500/30">Starter</span>}
          {p.isShinyLocked && <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold bg-rose-500/15 text-rose-300 border border-rose-500/30"><ShieldAlert className="w-3.5 h-3.5" />Shiny Lock</span>}
        </div>
      </div>

      <div className="grid grid-cols-2 gap-3">
        <button onClick={onAdd} className={copies.length ? 'btn-secondary' : 'btn-primary'}>
          {copies.length ? <><Plus className="w-4 h-4" /> Un de plus</> : <><Sparkles className="w-4 h-4" /> Capturé ✨</>}
        </button>
        <button onClick={() => { onClose(); openNewHunt(p.key); }} className="btn-secondary">
          <Timer className="w-4 h-4" /> Chasser
        </button>
      </div>

      {copies.every(c => c.provisional) && <SpareNotice p={p} />}

      <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5">
        {lists.map(l => {
          const on = !!l.keys[p.key];
          return (
            <button key={l.id} onClick={() => toggleInList(l.id, p.key)} aria-pressed={on} className={`chip shrink-0 min-h-11 text-xs ${on ? 'chip-on' : 'chip-off'}`}>
              {l.emoji} {l.name}
            </button>
          );
        })}
        <button onClick={() => setShowLists(true)} className="chip chip-off shrink-0 min-h-11 text-xs border-dashed"><ListPlus className="w-3.5 h-3.5" /> {lists.length ? 'Listes' : 'Créer une liste'}</button>
      </div>

      <BoxPlace p={p} />

      {relatedHunts.map(h => (
        <button key={h.id} onClick={() => { setUiValue('activeHuntId', h.id); onClose(); goTo('hunts'); }}
          className="w-full flex items-center justify-between gap-3 p-3 rounded-2xl bg-emerald-500/10 border border-emerald-500/30 text-left">
          <span className="flex items-center gap-2 text-sm font-bold text-emerald-300"><Timer className="w-4 h-4" /> Chasse en cours · {GAME_BY_ID[h.game]?.short}</span>
          <span className="text-sm font-mono font-black text-emerald-200">{fmtNumber(huntTotal(h))}</span>
        </button>
      ))}

      {copies.length > 0 && (
        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <h3 className="label-caps">Mes exemplaires ({copies.length})</h3>
            <button onClick={() => removeCopies(p, copies.length)} className="min-h-11 -my-2 -mr-2 px-3 text-xs font-bold text-rose-300 rounded-xl active:bg-slate-800 flex items-center gap-1"><Trash2 className="w-3.5 h-3.5" /> Tout retirer</button>
          </div>
          {copies.map((c, i) => <CopyCard key={c.id} copy={c} defaultOpen={copies.length === 1 && i === 0} replaced={copies.some(x => !x.provisional)} />)}
        </section>
      )}

      {available.length > 0 && (
        <section className="space-y-2">
          <h3 className="label-caps">Disponible dans</h3>
          <div className="flex flex-wrap gap-1.5">
            {available.map(g => {
              const locked = isLockedIn(p, g.id);
              return (
                <span key={g.id} title={locked ? 'Shiny Lock probable dans ce jeu' : g.name}
                  className={`inline-flex items-center gap-1 px-2.5 py-1 rounded-full text-xs font-bold border ${locked ? 'bg-slate-950 border-rose-500/30 text-rose-300/80 line-through' : 'bg-slate-950 border-slate-800 text-slate-300'}`}>
                  {g.icon} {g.short}{locked && <Lock className="w-3 h-3" aria-label="Shiny Lock probable" />}
                </span>
              );
            })}
          </div>
          {available.some(g => isLockedIn(p, g.id)) && <p className="text-xs text-slate-400">Barré&nbsp;: Shiny Lock probable</p>}
        </section>
      )}

      {family.length > 0 && (
        <section className="space-y-2">
          <h3 className="label-caps">Formes et variantes</h3>
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-5 px-5 pb-1">
            {family.map(f => (
              <button key={f.key} onClick={() => openPokemon(f.key)} className="shrink-0 w-22 flex flex-col items-center gap-1 p-1.5 rounded-2xl bg-slate-950 border border-slate-800 active:bg-slate-800">
                <Sprite pokemon={f} className="w-14 h-14" />
                <span className="w-full text-[11px] font-bold text-slate-300 text-center leading-tight">{f.name}</span>
              </button>
            ))}
          </div>
        </section>
      )}

      <BestOptions pokemon={p} onHunt={(cfg, key) => { onClose(); openNewHunt(key, cfg, p.key); }}
        provisional={copies.length > 0 && copies.every(c => c.provisional)} />

      <EncountersSection pokemon={p} />

      <a href={`https://www.pokepedia.fr/${encodeURIComponent((getPokemon(String(p.baseId))?.name || p.name).replace(/ /g, '_'))}`} target="_blank" rel="noopener noreferrer"
        className="btn-ghost w-full">
        <ExternalLink className="w-4 h-4" /> Voir sur Poképédia
      </a>

      <ListsSheet open={showLists} onClose={() => setShowLists(false)} />
    </div>
  );
}
