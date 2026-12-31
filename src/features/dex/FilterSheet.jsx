import { useState } from 'react';
import { SlidersHorizontal, ListPlus, ShieldAlert } from 'lucide-react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { MAIN_DEX } from '../../data/pokedex.js';
import { POKEMON_TYPES, REGIONS, POKE_BALLS } from '../../data/constants.js';
import { PLATFORMS, gamesOnPlatform } from '../../data/games.js';
import { METHODS } from '../../data/methods.js';
import { CATEGORIES, DEFAULT_FILTERS } from '../../domain/dexFilter.js';
import { prefersDarkText } from '../../lib/contrast.js';
import { Sheet, RegionIcon, TypeIcon, GameOptions } from '../../ui/index.js';
import ListsSheet from '../lists/ListsSheet.jsx';
import HuntMethodSelect from './HuntMethodSelect.jsx';

const toggleIn = (list, id) => (list.includes(id) ? list.filter(x => x !== id) : [...list, id]);

/** Région ou type : contour de sa couleur, fond de sa couleur une fois choisi (texte foncé si elle est claire). */
function ColorChoice({ color, on, icon, onClick, children }) {
  const dark = on && prefersDarkText(color);
  return (
    <button onClick={onClick} aria-pressed={on} style={{ backgroundColor: on ? color : undefined, borderColor: on ? color : `${color}66` }}
      className={`flex items-center gap-1.5 min-h-11 px-2.5 rounded-xl border text-xs font-bold transition active:scale-95 ${on ? 'ring-2 ring-white/40' : 'bg-slate-950'} ${dark ? 'text-slate-950' : on ? 'text-white' : 'text-slate-300'}`}>
      {icon(dark)} {children}
    </button>
  );
}

/** Panneau des filtres du Pokédex. */
export default function FilterSheet({ open, onClose, filters, setFilters, resultCount }) {
  const [showLists, setShowLists] = useState(false);
  const { lists, myGames } = useAppState(s => ({ lists: s.lists, myGames: s.settings.myGames }));
  return (
    <Sheet
      open={open}
      onClose={onClose}
      title="Filtres"
      icon={<SlidersHorizontal className="w-5 h-5" />}
      wide
      footer={
        <div className="flex gap-3">
          <button className="btn-secondary" onClick={() => setFilters({ ...DEFAULT_FILTERS, status: filters.status, sort: filters.sort })}>Effacer</button>
          <button className="btn-primary flex-1" onClick={onClose}>Voir {resultCount} Pokémon</button>
        </div>
      }
    >
      <div className="space-y-6">
        <section className="space-y-2">
          <div className="label-caps">Régions</div>
          <div className="grid grid-cols-3 gap-2">
            {REGIONS.filter(r => MAIN_DEX.some(p => p.region === r.id)).map(r => (
              <ColorChoice key={r.id} color={r.color} on={filters.regions.includes(r.id)} onClick={() => setFilters({ regions: toggleIn(filters.regions, r.id) })}
                icon={() => <RegionIcon region={r} mono className="w-5 h-5" />}>
                {r.name}
              </ColorChoice>
            ))}
          </div>
        </section>

        <section className="space-y-2">
          <div className="label-caps">Types <span className="normal-case font-semibold">(2 max. = double type)</span></div>
          <div className="grid grid-cols-3 gap-2">
            {POKEMON_TYPES.map(t => {
              const on = filters.types.includes(t.id);
              return (
                <ColorChoice key={t.id} color={t.color} on={on} onClick={() => setFilters({ types: on ? filters.types.filter(x => x !== t.id) : [...filters.types.slice(-1), t.id] })}
                  icon={dark => <TypeIcon type={t.id} className={`w-4 h-4 ${dark ? 'brightness-0' : ''}`} />}>
                  {t.name}
                </ColorChoice>
              );
            })}
          </div>
        </section>

        <section className="space-y-2">
          <div className="flex items-center justify-between">
            <div className="label-caps">Mes listes</div>
            <button onClick={() => setShowLists(true)} className="min-h-11 -my-2 -mr-2 px-3 text-xs font-bold text-amber-400 rounded-xl active:bg-slate-800 flex items-center gap-1"><ListPlus className="w-3.5 h-3.5" /> Gérer</button>
          </div>
          <div className="flex flex-wrap gap-2">
            {lists.map(l => (
              <button key={l.id} onClick={() => setFilters({ lists: toggleIn(filters.lists, l.id) })} aria-pressed={filters.lists.includes(l.id)}
                className={`chip min-h-11 max-w-full ${filters.lists.includes(l.id) ? 'chip-on' : 'chip-off'}`}>
                <span className="truncate">{l.emoji} {l.name}</span> <span className="text-xs opacity-75">{Object.keys(l.keys).length}</span>
              </button>
            ))}
            {lists.length === 0 && <p className="text-xs text-slate-400">Crée des listes («&nbsp;À faire en Z-A&nbsp;», «&nbsp;Préférés&nbsp;»…) depuis ici ou depuis la fiche d'un Pokémon.</p>}
          </div>
        </section>

        <section className="space-y-2">
          <div className="label-caps">Catégories</div>
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map(c => (
              <button key={c.id} onClick={() => setFilters({ categories: toggleIn(filters.categories, c.id) })} aria-pressed={filters.categories.includes(c.id)}
                className={`chip min-h-11 ${filters.categories.includes(c.id) ? 'chip-on' : 'chip-off'}`}>
                {c.label}
              </button>
            ))}
          </div>
        </section>

        <section className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <label className="block space-y-1.5">
            <span className="label-caps">Disponible dans le jeu</span>
            <select className="input" value={filters.game} onChange={e => setFilters({ game: e.target.value })}>
              <option value="all">🎮 Tous les jeux</option>
              {myGames?.length > 0 && <option value="mine">⭐ Dans mes jeux ({myGames.length})</option>}
              <optgroup label="Par console">
                {PLATFORMS.filter(pl => gamesOnPlatform(pl.id).some(g => g.dexes)).map(pl => <option key={pl.id} value={`platform:${pl.id}`}>🎮 Disponible sur {pl.name}</option>)}
              </optgroup>
              <GameOptions filter={g => !!g.dexes} />
            </select>
          </label>
          <HuntMethodSelect value={filters.hunt} onChange={hunt => setFilters({ hunt })} enabled={open} />
          <label className="block space-y-1.5">
            <span className="label-caps">Méthode de capture (tes shiny)</span>
            <select className="input" value={filters.method} onChange={e => setFilters({ method: e.target.value })}>
              <option value="all">Toutes les méthodes</option>
              {METHODS.map(m => <option key={m.id} value={m.id}>{m.icon} {m.name}</option>)}
            </select>
          </label>
          <label className="block space-y-1.5 sm:col-span-2">
            <span className="label-caps">Poké Ball</span>
            <select className="input" value={filters.ball} onChange={e => setFilters({ ball: e.target.value })}>
              <option value="all">Toutes les Balls</option>
              {POKE_BALLS.map(b => <option key={b.id} value={b.id}>{b.name}</option>)}
            </select>
          </label>
        </section>
        <p className="text-xs text-slate-400">
          <ShieldAlert className="w-3.5 h-3.5 inline text-rose-400" /> = Shiny Lock (dans le jeu choisi) · ◆ = forme régionale · ✦ = variante.
          La disponibilité vient des Pokédex régionaux de chaque jeu.
        </p>
      </div>
      <ListsSheet open={showLists} onClose={() => setShowLists(false)} />
    </Sheet>
  );
}
