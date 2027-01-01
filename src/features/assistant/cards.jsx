// Cartes affichées sous une réponse : chasse à lancer, modification à appliquer (et capture : CaptureCard.jsx).
import { AlertTriangle, Timer, Info, Star, ListPlus, PauseCircle } from 'lucide-react';
import { useActions, useStoreApi } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { getPokemon } from '../../data/pokedex.js';
import { GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID, shortMethodName } from '../../data/methods.js';
import { oddsAt } from '../../data/odds.js';
import { frSpaces, ofUnit } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { longestWord } from '../../lib/text.js';
import { Sprite, useToast } from '../../ui/index.js';
import { OptionOdds, describeOption } from '../pokemon/OptionCard.jsx';
import { applyCard } from './cardStatus.js';
import CardFooter from './CardFooter.jsx';

/** Carte « Chasser » proposée par l'assistant. */
export function HuntCard({ action }) {
  const { openNewHunt, openPokemon } = useNav();
  const p = getPokemon(action.key);
  if (!p) return null;
  // Pokémon voulu, quand la carte fait chasser sa pré-évolution.
  const wanted = action.evolveTo && getPokemon(action.evolveTo);
  const { cfg, versions, way = shortMethodName(cfg.method) } = action;
  const game = GAME_BY_ID[cfg.game];
  const odds = oddsAt(cfg, METHOD_BY_ID[cfg.method]?.chain || 0);
  return (
    <div className="mt-2 p-3 rounded-2xl bg-slate-950 border border-amber-500/30 space-y-3">
      <div className="flex items-center gap-3">
        <Sprite pokemon={p} className="w-12 h-12 shrink-0" />
        <div className="min-w-0 flex-1 @container">
          <div style={{ '--letters': longestWord(p.name) }} className="text-[min(0.875rem,139cqw/var(--letters))] font-black text-white leading-snug break-words">{p.name}</div>
          <div className="text-xs text-slate-400">{game?.icon} {game?.short} · {describeOption({ label: way, cfg })}</div>
          {versions && <div className="text-xs font-bold text-amber-300">{versions.join(' / ')} seulement</div>}
        </div>
        <div className="shrink-0 text-right">
          <div className="text-[11px] font-bold uppercase text-slate-400">Taux</div>
          <OptionOdds option={{ cfg, odds }} className="text-sm text-amber-400" />
        </div>
      </div>
      {action.label && <p className="text-xs text-slate-300">{frSpaces(action.label)}</p>}
      {wanted && <p className="text-xs text-sky-200">Plus simple à trouver&nbsp;: tu le fais évoluer ensuite en {wanted.name}.</p>}
      {action.confirmed === false && (
        <div className="flex gap-1.5 text-xs text-amber-300"><AlertTriangle className="w-4 h-4 shrink-0" /> <span className="min-w-0">Non confirmée par l'app&nbsp;: vérifie si {p.name} s'obtient bien ainsi.</span></div>
      )}
      <div className="flex flex-wrap gap-2 *:flex-1">
        <button className="btn-primary min-h-11" onClick={() => openNewHunt(p.key, cfg, action.evolveTo)}><Timer className="w-4 h-4" /> Chasser</button>
        <button className="btn-secondary min-h-11" onClick={() => openPokemon(p.key)}><Info className="w-4 h-4" /> Fiche</button>
      </div>
    </div>
  );
}

const CHANGE_TEXT = {
  ajouter_objectifs: a => ({ icon: Star, title: `Ajouter ${a.keys.length} Pokémon à tes objectifs` }),
  retirer_objectifs: a => ({ icon: Star, title: `Retirer ${a.keys.length} Pokémon de tes objectifs` }),
  creer_liste: a => ({ icon: ListPlus, title: `Créer la liste ${a.emoji} ${a.name}${a.keys.length ? ` (${a.keys.length} Pokémon)` : ''}` }),
  ajouter_a_liste: a => ({ icon: ListPlus, title: `Ajouter ${a.keys.length} Pokémon à ${a.emoji} ${a.name}` }),
  retirer_de_liste: a => ({ icon: ListPlus, title: `Retirer ${a.keys.length} Pokémon de ${a.emoji} ${a.name}` }),
  pause_chasse: a => ({ icon: PauseCircle, title: `Mettre en pause le chrono ${ofUnit(getPokemon(a.keys[0])?.name || 'la chasse')}` })
};

/** Carte de modification proposée par l'assistant : rien n'est fait avant « Appliquer ». */
export function ChangeCard({ action, onChange }) {
  const store = useStoreApi();
  const { setWishes, createList, setInList, toggleTimer, stopIdleTimers } = useActions();
  const toast = useToast();
  const text = CHANGE_TEXT[action.kind]?.(action);
  if (!text) return null;
  const Icon = text.icon;
  const pokemons = action.keys.map(getPokemon).filter(Boolean);
  const run = () => {
    switch (action.kind) {
      case 'ajouter_objectifs': return setWishes(action.keys, true);
      case 'retirer_objectifs': return setWishes(action.keys, false);
      case 'creer_liste': return createList({ name: action.name, emoji: action.emoji, keys: Object.fromEntries(action.keys.map(k => [k, true])) });
      case 'pause_chasse':
        // Chrono oublié (une nuit…) : arrêté comme dans « Chasses », où la chasse propose de retirer ce temps.
        stopIdleTimers();
        return store.getState().hunts.find(h => h.id === action.huntId)?.startedAt && toggleTimer(action.huntId);
      default: return setInList(action.listId, action.keys, action.kind === 'ajouter_a_liste');
    }
  };
  const apply = () => {
    if (action.listId && !store.getState().lists.some(l => l.id === action.listId)) { toast('Cette liste n\'existe plus', { type: 'error' }); return; }
    onChange(applyCard(store, run));
    feedback.success();
  };
  return (
    <div className={`mt-2 p-3 rounded-2xl border space-y-3 ${action.status === 'done' ? 'bg-emerald-500/5 border-emerald-500/30' : 'bg-slate-950 border-sky-500/30'}`}>
      <div className="flex items-start gap-2.5">
        <Icon className="w-5 h-5 shrink-0 text-sky-300 mt-0.5" />
        <div className="min-w-0 flex-1">
          <div className="text-sm font-black text-white">{text.title}</div>
          {action.label && <div className="text-xs text-slate-400 mt-0.5">{frSpaces(action.label)}</div>}
        </div>
      </div>
      {pokemons.length > 0 && action.kind !== 'pause_chasse' && (
        <div className="flex flex-wrap gap-1">
          {pokemons.slice(0, 10).map(p => <Sprite key={p.key} pokemon={p} className="w-9 h-9" />)}
          {pokemons.length > 10 && <span className="self-center text-xs font-bold text-slate-400">+{pokemons.length - 10}</span>}
        </div>
      )}
      <CardFooter action={action} applyLabel="Appliquer" doneLabel="Fait" onApply={apply} onDismiss={() => onChange({ status: 'dismissed' })} />
    </div>
  );
}
