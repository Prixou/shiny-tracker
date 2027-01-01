import { useMemo, useState } from 'react';
import { Star, Check } from 'lucide-react';
import { useAppState, useShinies } from '../../state/StoreProvider.jsx';
import { POKEDEX, getPokemon } from '../../data/pokedex.js';
import { closestNames, searchPokemon } from '../../domain/search.js';
import { countOf, padId } from '../../lib/format.js';
import { useDebouncedValue } from '../../lib/hooks.js';
import { SearchField, Sprite } from '../../ui/index.js';

const MAX_RESULTS = 60;

/** Choix d'un Pokémon : recherche dans tout le Pokédex (variantes comprises) ; sans recherche, les objectifs ou des suggestions. */
export default function PokemonPicker({ onPick, autoFocus = true, placeholder = 'Rechercher le Pokémon ciblé…' }) {
  const shinies = useShinies();
  const wishlist = useAppState(s => s.wishlist);
  const [query, setQuery] = useState('');
  const search = useDebouncedValue(query.trim(), 100);

  const results = useMemo(() => {
    if (!search) {
      const wishes = Object.keys(wishlist).map(getPokemon).filter(Boolean);
      return wishes.length ? { title: 'Mes objectifs', list: wishes } : { title: 'Suggestions (non capturés)', list: POKEDEX.filter(p => !shinies[p.key] && !p.isShinyLocked).slice(0, 30) };
    }
    const list = searchPokemon(POKEDEX, search);
    if (list.length) return { title: countOf(list.length, 'résultats'), list: list.slice(0, MAX_RESULTS) };
    // Nom mal écrit (« loklass ») : ceux qui lui ressemblent.
    const similar = closestNames(POKEDEX, search);
    return { title: similar.length ? 'Aucun Pokémon de ce nom. Tu cherchais peut-être\u00a0:' : 'Aucun Pokémon trouvé', list: similar };
  }, [search, wishlist, shinies]);

  return (
    <div className="space-y-3">
      <SearchField value={query} onChange={setQuery} label="Rechercher un Pokémon" placeholder={placeholder} autoFocus={autoFocus} />
      <div className="label-caps">{results.title}</div>
      <div className="grid grid-cols-1 gap-1.5">
        {results.list.map(p => (
          <button key={p.key} type="button" onClick={() => onPick(p)}
            className="flex items-center gap-3 p-2 pr-3 rounded-2xl bg-slate-950 border border-slate-800 active:bg-slate-800 text-left">
            <Sprite pokemon={p} className="w-12 h-12" />
            <span className="flex-1 min-w-0">
              <span className="block text-sm font-bold text-slate-100 leading-snug">{p.name}</span>
              <span className="block text-xs text-slate-400 font-mono">{padId(p.id)}</span>
            </span>
            {wishlist[p.key] && <Star className="w-4 h-4 text-amber-400 fill-amber-400" />}
            {shinies[p.key] && <Check className="w-4 h-4 text-emerald-400" />}
          </button>
        ))}
      </div>
    </div>
  );
}
