import { useMemo, useState } from 'react';
import { Check, ChevronDown, Info, ListPlus, Star, Timer } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID } from '../../data/methods.js';
import { getPokemon } from '../../data/pokedex.js';
import { EXCLUSIVE_NOTES, MIN_GAIN, bankSteps, groupByMethod, viaBank } from '../../domain/bank.js';
import { actionOdds } from '../../domain/bestOptions.js';
import { huntPrefs } from '../../domain/settings.js';
import { feedback } from '../../lib/feedback.js';
import { fmtOdds, plural } from '../../lib/format.js';
import { useSteps } from '../../lib/useSteps.js';
import { useActions, useAppState, useShinies } from '../../state/StoreProvider.jsx';
import { useEncounters } from '../../state/encounters.js';
import { useNav } from '../../state/nav.jsx';
import { RetryNotice, Segmented, Sprite } from '../../ui/index.js';

const LIST_NAME = 'Avant la Banque';

const gainLabel = e => {
  if (Number.isFinite(e.gain)) return `×${e.gain >= 10 ? Math.round(e.gain) : e.gain.toFixed(1).replace('.', ',')}`;
  return e.switchElsewhere ? 'hors tes jeux' : 'seul moyen';
};

function PriorityRow({ e, wish }) {
  const { openNewHunt, openPokemon } = useNav();
  const game = GAME_BY_ID[e.best.game];
  const target = e.best.via ? getPokemon(e.best.via) : null;
  const note = EXCLUSIVE_NOTES[e.p.key];
  return (
    <li>
      <div className="flex items-center gap-2">
        <button onClick={() => openPokemon(e.p.key)} className="flex-1 min-w-0 flex items-center gap-2.5 min-h-12 text-left rounded-2xl active:bg-slate-800/60">
          <Sprite pokemon={e.p} className="w-11 h-11 shrink-0" />
          <span className="min-w-0">
            <span className="flex items-center gap-1 text-sm font-bold text-slate-100">
              {wish && <Star className="w-3.5 h-3.5 shrink-0 fill-amber-400 text-amber-400" />}<span className="leading-snug">{e.p.name}</span>
            </span>
            <span className="block text-[11px] text-slate-400">
              {game?.short} {fmtOdds(actionOdds(e.best))}{e.notOwned ? ' (pas à toi)' : ''}{e.switchBest ? ` · Switch ${fmtOdds(actionOdds(e.switchBest))}` : ''}{target ? ` · chasse ${target.name}` : ''}{e.masked ? ' · méthode masquée' : ''}
            </span>
          </span>
        </button>
        <span className={`shrink-0 px-2 py-1 rounded-lg text-[11px] font-black ${Number.isFinite(e.gain) ? 'bg-sky-500/15 text-sky-300' : 'bg-amber-500/20 text-amber-300'}`}>{gainLabel(e)}</span>
        <button onClick={() => openNewHunt(e.best.via || e.p.key, e.best.cfg, e.p.key)} className="icon-btn bg-slate-950 border border-slate-800" aria-label={`Chasser ${(target || e.p).name}`}>
          <Timer className="w-4 h-4" />
        </button>
      </div>
      {note && <p className="pl-14 pb-1 text-[11px] text-slate-400">{note}</p>}
    </li>
  );
}

function Group({ group, open, onToggle, wishlist, onAddToList }) {
  const game = GAME_BY_ID[group.game];
  const items = [...group.items].sort((a, b) => (wishlist[b.p.key] ? 1 : 0) - (wishlist[a.p.key] ? 1 : 0));
  return (
    <section className="rounded-2xl bg-slate-950 border border-slate-800">
      <button onClick={onToggle} aria-expanded={open} className="w-full flex items-center gap-3 min-h-14 px-3 py-2 text-left">
        <span className="text-xl shrink-0" aria-hidden="true">{game?.icon}</span>
        <span className="flex-1 min-w-0">
          <span className="block text-sm font-black text-white">{game?.short} · {METHOD_BY_ID[group.method]?.name}</span>
          <span className="block text-xs text-slate-400">{group.items.length} Pokémon · jusqu'à {fmtOdds(actionOdds(group.best))}</span>
        </span>
        <ChevronDown className={`w-4 h-4 shrink-0 text-slate-400 transition-transform ${open ? 'rotate-180' : ''}`} />
      </button>
      {open && (
        <div className="px-3 pb-3 space-y-2">
          <ul className="space-y-1">{items.map(e => <PriorityRow key={e.p.key} e={e} wish={!!wishlist[e.p.key]} />)}</ul>
          <button onClick={() => onAddToList(group.items.map(e => e.p.key))} className="btn-secondary w-full min-h-11 text-xs">
            <ListPlus className="w-4 h-4" /> Ajouter à ma liste «&nbsp;{LIST_NAME}&nbsp;»
          </button>
        </div>
      )}
    </section>
  );
}

const explain = view => (view === 'only'
  ? 'Les shiny qui te manquent et que tu ne peux chasser sur aucun jeu Switch\u00a0: après la fermeture, ils ne pourront plus rejoindre HOME.'
  : `Les shiny qui te manquent et qui sont au moins ${MIN_GAIN} fois plus faciles dans tes jeux DS/3DS que dans tes jeux Switch (ou absents de tes jeux Switch).`);

/** Shiny à chasser sur DS / 3DS avant la fermeture, regroupés par jeu et méthode. */
export default function BankPriorities({ open }) {
  const shinies = useShinies();
  const { wishlist, settings, lists } = useAppState(s => ({ wishlist: s.wishlist, settings: s.settings, lists: s.lists }));
  const { createList, setInList } = useActions();
  const data = useEncounters(open);
  const [view, setView] = useState('only');
  const [openGroups, setOpenGroups] = useState({});
  const ready = data && !data.error ? data : null;
  const priorities = useSteps(useMemo(() => (ready ? () => bankSteps(ready, { shinies, prefs: huntPrefs(settings) }) : null), [ready, shinies, settings]));
  const groups = useMemo(() => (priorities ? groupByMethod(priorities[view]) : []), [priorities, view]);
  // Le premier groupe est ouvert par défaut, pour chaque onglet.
  const openGroup = openGroups[view] !== undefined ? openGroups[view] : groups[0]?.id || null;
  const toggleGroup = id => setOpenGroups(o => ({ ...o, [view]: openGroup === id ? null : id }));
  // Sans jeu DS ni 3DS parmi les siens, « Bien plus faciles » est vide d'office : rien à féliciter.
  const noOldGame = view === 'easier' && settings.myGames?.length > 0 && !settings.myGames.some(viaBank);

  // Le toast d'annulation confirme l'ajout (« … dans « Avant la Banque » · Annuler »).
  const addToList = keys => {
    const list = lists.find(l => l.name === LIST_NAME);
    if (list) setInList(list.id, keys, true, `${keys.length} Pokémon ${plural(keys.length, 'ajouté', 'ajoutés')} à «\u00a0${LIST_NAME}\u00a0»`);
    else createList({ name: LIST_NAME, emoji: '⏳', keys: Object.fromEntries(keys.map(k => [k, true])) });
    feedback.success();
  };

  return (
    <section className="space-y-3">
      <h3 className="label-caps">Shiny à chasser en priorité</h3>
      {data?.error ? <RetryNotice onRetry={data.retry}>Priorités indisponibles&nbsp;: les lieux n'ont pas pu se charger.</RetryNotice> : !priorities ? (
        <div className="h-40 rounded-3xl bg-slate-950 border border-slate-800 animate-pulse" />
      ) : (
        <>
          <Segmented size="sm" value={view} onChange={setView}
            options={[{ id: 'only', label: `Seul moyen (${priorities.only.length})` }, { id: 'easier', label: `Bien plus faciles (${priorities.easier.length})` }]} />
          <p className="text-xs text-slate-400 leading-relaxed">
            {explain(view)}
            {settings.myGames?.length ? ' Selon tes jeux (Réglages → Mes jeux).' : ' Coche tes jeux dans Réglages → Mes jeux pour un plan sur mesure.'}
          </p>
          {groups.length > 0 ? groups.map(g => (
            <Group key={g.id} group={g} open={openGroup === g.id} onToggle={() => toggleGroup(g.id)} wishlist={wishlist} onAddToList={addToList} />
          )) : noOldGame ? (
            <p className="text-sm text-slate-400 p-3">Aucun jeu DS ou 3DS parmi tes jeux&nbsp;: rien à comparer.</p>
          ) : (
            <p className="flex gap-2 text-sm text-emerald-300 p-3"><Check className="w-4 h-4 shrink-0 mt-0.5" /> Rien à signaler ici&nbsp;: bravo&nbsp;!</p>
          )}
          <p className="flex gap-1.5 text-[11px] text-slate-400"><Info className="w-3.5 h-3.5 shrink-0 mt-0.5" />
            <span>À ton ID, d'après les lieux connus de l'app (échanges avec les personnages du jeu exclus). {plural(groups.length, 'La fiche', 'Chaque fiche')} détaille toutes les méthodes.</span>
          </p>
        </>
      )}
    </section>
  );
}
