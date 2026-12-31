import { Info } from 'lucide-react';
import { useAppState } from '../../../state/StoreProvider.jsx';
import { oddsAt } from '../../../data/methods.js';
import { hasCharm } from '../../../domain/settings.js';
import { fmtOdds } from '../../../lib/format.js';
import { charmNote } from './parts.jsx';

/** Donuts de Légendes Z-A (Méga-Dimension) : ce qui est sûr, et ce qui reste aléatoire. */
export default function DonutsTab() {
  const charm = useAppState(s => hasCharm(s.settings, 'za'));
  const odds = sparkling => fmtOdds(oddsAt({ game: 'za', method: 'za_wild', opts: { sparkling }, charm }));
  return (
    <>
      <div className="card p-4 space-y-2 text-sm text-slate-300 leading-relaxed">
        <p>
          Dans l'extension <strong className="text-amber-300">Méga-Dimension</strong>, un donut peut donner l'<strong>Aura Brillance</strong> d'un type&nbsp;:
          +1 à +3 tirages shiny, seulement pour les Pokémon de ce type. {charmNote(charm)}&nbsp;: {odds(1)} au Nv. 1, {odds(2)} au Nv. 2 et {odds(3)} au Nv. 3.
        </p>
        <p>
          Avec Brillance Nv. 3, le premier Pokémon du type du donut qui apparaît en arrivant dans une dimension sauvage d'Extra Illumis est forcément shiny.
        </p>
      </div>
      <div className="card p-4 space-y-2">
        <div className="label-caps">Faire un donut Brillance</div>
        <ul className="text-sm text-slate-300 space-y-1.5 list-disc pl-5">
          <li>Les donuts surtout <strong>sucrés</strong> ont le plus de chances de donner Brillance&nbsp;: utilise des Extra Baies très sucrées.</li>
          <li>Les guides proposent par exemple 8 Extra Baies Panga ou 8 Extra Baies Fraigo.</li>
          <li>Le résultat reste <strong>aléatoire</strong>&nbsp;: Brillance Nv. 3, un niveau plus bas ou pas de Brillance. Vérifie le donut obtenu et recommence si besoin.</li>
        </ul>
      </div>
      <p className="flex gap-1.5 text-xs text-slate-400">
        <Info className="w-3.5 h-3.5 shrink-0 mt-0.5" /> Aucune recette de donut ne garantit Brillance Nv. 3 dans le jeu. Les fossiles ne profitent ni du Charme ni des donuts.
      </p>
    </>
  );
}
