import { Search, X } from 'lucide-react';

/**
 * Champ de recherche (Pokédex, Journal, Carte, Recettes, choix d'un Pokémon) : la touche Entrée range le clavier, et
 * une vraie croix efface le texte (celle du navigateur, trop petite pour le doigt, est masquée).
 */
export default function SearchField({ value, onChange, label, placeholder, autoFocus = false }) {
  return (
    <div className="relative flex-1 min-w-0">
      <Search className="w-5 h-5 absolute left-3.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
      <input type="search" inputMode="search" enterKeyHint="search" autoComplete="off" autoCorrect="off" spellCheck="false" autoFocus={autoFocus}
        value={value} onChange={e => onChange(e.target.value)} onKeyDown={e => { if (e.key === 'Enter') e.currentTarget.blur(); }}
        placeholder={placeholder} aria-label={label} className={`input pl-11 ${value ? 'pr-12' : 'pr-3'} [&::-webkit-search-cancel-button]:hidden`} />
      {/* mousedown bloqué : le champ garde (ou non) le focus, donc le clavier ne s'ouvre ni ne se ferme. */}
      {value && (
        <button type="button" onMouseDown={e => e.preventDefault()} onClick={() => onChange('')} className="absolute right-0.5 top-1/2 -translate-y-1/2 icon-btn" aria-label="Effacer">
          <X className="w-4 h-4" />
        </button>
      )}
    </div>
  );
}
