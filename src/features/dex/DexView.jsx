import { useCallback, useMemo, useState } from 'react';
import { Search, SlidersHorizontal, X, Star, ArrowUpDown, Sparkles } from 'lucide-react';
import { useActions, useAppState, useCatchesByKey, useShinies, useStoreApi } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { isLockedIn } from '../../data/games.js';
import { DEFAULT_FILTERS, countActive, filterPokedex, singleGame, usableFilters } from '../../domain/dexFilter.js';
import { hasDetails, quickAddFields } from '../../domain/catch.js';
import { closestNames } from '../../domain/search.js';
import { useDebouncedValue, useProgressiveList } from '../../lib/hooks.js';
import { feedback } from '../../lib/feedback.js';
import { plural } from '../../lib/format.js';
import { Segmented, EmptyState, RetryNotice, SearchField } from '../../ui/index.js';
import { useRemoveCopies } from '../pokemon/useRemoveCopies.js';
import DexGrid, { BLOCK, DENSITY_CLASSES } from './DexGrid.jsx';
import PokemonCard from './PokemonCard.jsx';
import FilterSheet from './FilterSheet.jsx';
import SortSheet from './SortSheet.jsx';
import BankBanner from './BankBanner.jsx';
import ProvisionalBanner from './ProvisionalBanner.jsx';
import { filterChips } from './filterChips.jsx';
import { useHuntFilter } from './useHuntFilter.js';
import { useListTop } from './useListTop.js';

/** Onglet vide alors que rien n'est cherché ni filtré : comment le remplir. */
const EMPTY_TABS = {
  caught: { icon: <Sparkles className="w-7 h-7" />, title: 'Aucun shiny pour l\'instant', text: 'Dans «\u00a0Tous\u00a0», touche le rond d\'une carte pour noter ton premier shiny.' },
  missing: { icon: <Sparkles className="w-7 h-7" />, title: 'Il ne t\'en manque aucun', text: 'Tous les Pokémon affichés sont capturés\u00a0: bravo\u00a0!' },
  wish: { icon: <Star className="w-7 h-7" />, title: 'Aucun objectif', text: 'Touche l\'étoile sur une fiche pour en ajouter un.' }
};

export default function DexView() {
  const store = useStoreApi();
  const shinies = useShinies();
  const catchesByKey = useCatchesByKey();
  const { wishlist, lists, settings } = useAppState(s => ({ wishlist: s.wishlist, lists: s.lists, settings: s.settings }));
  const { setUiValue, addCatch } = useActions();
  const { openPokemon } = useNav();
  const removeCopies = useRemoveCopies();
  const [query, setQuery] = useState('');
  const debouncedQuery = useDebouncedValue(query, 120);
  const [savedFilters, setFiltersState] = useState(() => ({ ...DEFAULT_FILTERS, ...(store.getState().ui.dexFilters || {}) }));
  const filters = useMemo(() => usableFilters(savedFilters, { lists, myGames: settings.myGames }), [savedFilters, lists, settings.myGames]);
  const [showFilters, setShowFilters] = useState(false);
  const [showSort, setShowSort] = useState(false);

  const setFilters = useCallback(patch => {
    setFiltersState(f => {
      const next = { ...f, ...patch };
      setUiValue('dexFilters', next);
      return next;
    });
  }, [setUiValue]);

  const hunt = useHuntFilter(filters.hunt);
  const shown = useMemo(
    () => ({ filters, shinies, catchesByKey, wishlist, lists, hideLocked: settings.hideLocked, showVariants: settings.showVariants, myGames: settings.myGames, huntKeys: hunt.keys }),
    [filters, shinies, catchesByKey, wishlist, lists, settings.hideLocked, settings.showVariants, settings.myGames, hunt.keys]
  );
  const results = useMemo(() => filterPokedex({ ...shown, query: debouncedQuery }), [shown, debouncedQuery]);
  // Nom mal écrit (« dracofeu ») : ceux qui lui ressemblent, parmi les Pokémon que les filtres laissent voir.
  const similar = useMemo(
    () => (results.length || !debouncedQuery.trim() ? [] : closestNames(filterPokedex({ ...shown, query: '' }), debouncedQuery)),
    [results, shown, debouncedQuery]
  );
  const caughtInResults = useMemo(() => results.reduce((n, p) => n + (shinies[p.key] ? 1 : 0), 0), [results, shinies]);
  // Nouvelle recherche ou nouveaux filtres : on repart du haut de la liste.
  const listKey = `${JSON.stringify(filters)}|${debouncedQuery}`;
  const [limit, sentinel] = useProgressiveList({ page: BLOCK, resetKey: listKey });
  useListTop(listKey);

  const toggleCaught = useCallback(async p => {
    const { catches, settings: { confirmUncatch, quickAddDate } } = store.getState();
    const copies = catches.filter(c => c.key === p.key);
    if (copies.length) {
      const ask = confirmUncatch && (copies.length > 1 || copies.some(hasDetails));
      if (await removeCopies(p, copies.length, ask)) feedback.undo();
    } else {
      addCatch(p.key, quickAddFields({ quickAddDate }), `${p.name} shiny capturé ✨`);
      feedback.success();
    }
  }, [store, removeCopies, addCatch]);

  const activeCount = countActive(filters);
  const pct = results.length ? Math.round((caughtInResults / results.length) * 100) : 0;
  const density = DENSITY_CLASSES[settings.density] ? settings.density : 4;
  const lockGame = singleGame(filters.game);

  const emptyTab = !debouncedQuery.trim() && !activeCount && EMPTY_TABS[filters.status];
  const onlySearch = !activeCount && filters.status === DEFAULT_FILTERS.status;

  const activeChips = filterChips(filters, setFilters, lists);

  return (
    <div className="space-y-3">
      <div className="sticky z-20 top-[calc(--spacing(14)+var(--safe-top))] -mx-4 px-4 md:mx-0 md:px-0 pt-1 pb-2 bg-slate-950/90 backdrop-blur-xl space-y-2">
        <div className="flex gap-2">
          <SearchField value={query} onChange={setQuery} label="Rechercher un Pokémon" placeholder="Nom ou numéro…" />
          <button onClick={() => setShowFilters(true)} className={`relative icon-btn w-12 h-12 border ${activeCount ? 'bg-amber-500/15 border-amber-500/50 text-amber-400' : 'bg-slate-900 border-slate-800'}`}
            aria-label={activeCount ? `Filtres\u00a0: ${activeCount} ${plural(activeCount, 'actif', 'actifs')}` : 'Filtres'}>
            <SlidersHorizontal className="w-5 h-5" />
            {activeCount > 0 && <span className="absolute -top-1 -right-1 min-w-5 h-5 px-1 rounded-full bg-amber-500 text-slate-950 text-[11px] font-black flex items-center justify-center">{activeCount}</span>}
          </button>
          <button onClick={() => setShowSort(true)} className="icon-btn w-12 h-12 border bg-slate-900 border-slate-800" aria-label="Tri et affichage">
            <ArrowUpDown className="w-5 h-5" />
          </button>
        </div>

        {/* Texte agrandi : l'étoile laisse sa place, les quatre onglets restent entiers. */}
        <div className="@container">
          <Segmented
            size="sm"
            value={filters.status}
            onChange={status => setFilters({ status })}
            options={[
              { id: 'all', label: 'Tous' },
              { id: 'caught', label: 'Capturés' },
              { id: 'missing', label: 'Manquants' },
              { id: 'wish', label: 'Objectifs', icon: <Star className="w-3.5 h-3.5 @max-[19rem]:hidden" /> }
            ]}
          />
        </div>

        {activeChips.length > 0 && (
          <div className="flex gap-2 overflow-x-auto no-scrollbar -mx-4 px-4">
            {activeChips.map(c => (
              <button key={c.key} onClick={c.clear} className="chip chip-off min-h-11 text-xs shrink-0" style={c.color ? { borderColor: c.color } : undefined}>
                {c.label} <X className="w-3.5 h-3.5 text-slate-400" />
              </button>
            ))}
            <button onClick={() => setFilters({ ...DEFAULT_FILTERS, status: filters.status, sort: filters.sort })} className="chip min-h-11 text-xs border-transparent text-amber-400 shrink-0">
              Tout effacer
            </button>
          </div>
        )}
      </div>

      <div className="flex items-center gap-3 px-1">
        <div className="flex-1 h-2 bg-slate-800 rounded-full overflow-hidden">
          <div className="h-full bg-gradient-to-r from-amber-500 to-yellow-300 rounded-full transition-all duration-500" style={{ width: `${pct}%` }} />
        </div>
        <span className="text-xs font-bold font-mono text-slate-400 shrink-0">
          <span className="text-amber-400">{caughtInResults}</span>/{results.length} · {pct}&nbsp;%
        </span>
      </div>

      <BankBanner />
      <ProvisionalBanner />

      {hunt.status === 'loading' ? (
        <div className="py-16 flex justify-center"><Sparkles className="w-7 h-7 text-amber-400 animate-spin" aria-label="Chargement des lieux de capture" /></div>
      ) : hunt.status === 'error' ? (
        <RetryNotice onRetry={hunt.retry}>Les Pokémon de cette méthode n'ont pas pu se charger.</RetryNotice>
      ) : results.length === 0 && emptyTab ? (
        <EmptyState icon={emptyTab.icon} title={emptyTab.title}>{emptyTab.text}</EmptyState>
      ) : results.length === 0 ? (
        <EmptyState icon={<Search className="w-7 h-7" />} title="Aucun Pokémon trouvé"
          action={<>
            {similar.length > 0 && <div className="flex flex-wrap justify-center gap-2">{similar.map(p => <button key={p.key} className="chip chip-off" onClick={() => setQuery(p.name)}>{p.name}</button>)}</div>}
            <button className="btn-secondary" onClick={() => { setQuery(''); if (!onlySearch) setFilters(DEFAULT_FILTERS); }}>{onlySearch ? 'Effacer la recherche' : 'Réinitialiser les filtres'}</button>
          </>}>
          {similar.length ? 'Tu cherchais peut-être\u00a0:' : onlySearch ? 'Essaie un autre nom ou un numéro.' : 'Essaie un autre nom ou retire quelques filtres.'}
        </EmptyState>
      ) : (
        <DexGrid items={results.slice(0, limit)} density={density}>
          {p => (
            <PokemonCard
              key={p.key}
              p={p}
              rec={shinies[p.key]}
              copies={catchesByKey[p.key]?.length || 0}
              locked={isLockedIn(p, lockGame)}
              wished={!!wishlist[p.key]}
              compact={density === 5}
              colorUncaught={settings.colorUncaught}
              onOpen={openPokemon}
              onToggle={toggleCaught}
            />
          )}
        </DexGrid>
      )}
      {limit < results.length && <div ref={sentinel} className="h-20 flex items-center justify-center"><Sparkles className="w-5 h-5 text-slate-400 animate-pulse" /></div>}

      <FilterSheet open={showFilters} onClose={() => setShowFilters(false)} filters={filters} setFilters={setFilters} resultCount={results.length} />
      <SortSheet open={showSort} onClose={() => setShowSort(false)} sort={filters.sort} onSort={sort => setFilters({ sort })} density={density} />
    </div>
  );
}
