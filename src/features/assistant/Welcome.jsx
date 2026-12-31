import { KeyRound, Sparkles } from 'lucide-react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { selectShinies } from '../../state/selectors.js';
import { POKEDEX } from '../../data/pokedex.js';
import { bankOpen } from '../../domain/bank.js';

/** Premier écran : l'assistant n'a pas encore de clé. */
export function Setup({ onConfigure }) {
  return (
    <div className="flex flex-col items-center text-center gap-4 py-8">
      <div className="w-16 h-16 rounded-3xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 flex items-center justify-center"><Sparkles className="w-8 h-8" /></div>
      <div className="space-y-2">
        <h3 className="text-lg font-black text-white">Ton assistant de chasse</h3>
        <p className="text-sm text-slate-400 max-w-xs">Il connaît ta collection, tes chasses et les meilleurs lieux pour chaque shiny. Pour l'activer, colle une clé API&nbsp;: gratuite avec Gemini, ou payante à l'usage avec Claude.</p>
      </div>
      <button className="btn-primary w-full max-w-xs" onClick={onConfigure}><KeyRound className="w-4 h-4" /> Configurer l'assistant</button>
    </div>
  );
}

/** Conversation vide : ce qu'il sait faire et des questions toutes prêtes. */
export function Suggestions({ onAsk, online }) {
  // Premier objectif à chasser.
  const missingWish = useAppState(s => {
    const shinies = selectShinies(s);
    return POKEDEX.find(p => s.wishlist[p.key] && !shinies[p.key] && !p.isShinyLocked)?.name;
  });
  const suggestions = [
    'Qu\'est-ce que je chasse ce soir\u00a0?',
    bankOpen() && 'Quelles chasses 3DS faire en priorité avant la fermeture de la Banque Pokémon\u00a0?',
    missingWish ? `Comment obtenir ${missingWish} shiny le plus facilement\u00a0?` : 'Quel est le shiny le plus facile qu\'il me manque\u00a0?',
    'Fais le point sur mes chasses en cours.'
  ].filter(Boolean);
  return (
    <div className="space-y-4 py-2">
      <p className="text-sm text-slate-400">Demande-moi quoi chasser, où trouver un shiny, ou fais le point sur ta collection. Je peux aussi préparer une chasse que tu lances d'un geste, ou une capture à enregistrer&nbsp;: «&nbsp;J'ai eu Évoli en 312 œufs dans Violet&nbsp;».</p>
      <div className="space-y-2">
        {suggestions.map(text => (
          <button key={text} onClick={() => onAsk(text)} disabled={!online}
            className="w-full text-left min-h-12 px-4 py-3 rounded-2xl bg-slate-950 border border-slate-800 text-sm font-semibold text-slate-200 active:bg-slate-800 disabled:opacity-50">
            {text}
          </button>
        ))}
      </div>
    </div>
  );
}
