import { BadgeCheck, Calculator, BookOpen } from 'lucide-react';
import { TYPE_BY_ID } from '../../../data/constants.js';
import { RECIPE_FROM, powerText } from '../../../domain/recipes.js';
import { normalize } from '../../../lib/text.js';

/** Charme compté ou non dans le taux qui suit, d'après les Réglages. */
export const charmNote = charm => (charm ? 'Avec ton Charme Chroma' : 'Sans Charme Chroma');

/** Une recette correspond-elle à la recherche (type ou ingrédient) ? */
export const matches = (query, typeId, ...lists) => !query || normalize(TYPE_BY_ID[typeId]?.name || '').includes(query)
  || lists.flat().some(i => normalize(i.name).includes(query));

const list = items => items.map(i => `${i.n} × ${i.name}`).join(' · ');

/** Garnitures et condiments, quantités comprises. */
export function Ingredients({ fillings, condiments }) {
  return (
    <div className="text-sm text-slate-100 leading-relaxed">
      <div><span className="text-xs font-bold text-slate-400">Garnitures&nbsp;: </span>{list(fillings)}</div>
      <div><span className="text-xs font-bold text-slate-400">Condiments&nbsp;: </span>{list(condiments)}</div>
    </div>
  );
}

/** Auras obtenues ; `target` met en avant celle qu'on cherche. */
export function Powers({ powers, target }) {
  return (
    <div className="flex flex-wrap gap-1">
      {powers.map(p => {
        const on = p.power === target;
        return (
          <span key={`${p.power}${p.type}`} className={`px-2 py-0.5 rounded-md text-[11px] font-bold ${on ? 'bg-amber-500/20 text-amber-200 border border-amber-500/40' : 'bg-slate-800 text-slate-300'}`}>
            {powerText(p)}
          </span>
        );
      })}
    </div>
  );
}

/** Origine de la recette : recette du jeu, testée en jeu, ou calculée avec la formule du jeu. */
export function SourceBadge({ recipe }) {
  if (recipe.kind === 'official') {
    return (
      <span className="inline-flex items-center gap-1 text-[11px] font-black text-amber-300">
        <BookOpen className="w-3.5 h-3.5 shrink-0" /> Recette du jeu n°&nbsp;{recipe.number}
      </span>
    );
  }
  if (recipe.kind === 'tested') {
    return <span className="inline-flex items-center gap-1 text-[11px] font-black text-emerald-300"><BadgeCheck className="w-3.5 h-3.5 shrink-0" /> Testée en jeu</span>;
  }
  return <span className="inline-flex items-center gap-1 text-[11px] font-black text-sky-300"><Calculator className="w-3.5 h-3.5 shrink-0" /> Calculée (formule du jeu)</span>;
}

/** Recherche sans résultat. */
export const NoRecipe = () => <p className="text-center text-sm text-slate-400 py-6">Aucune recette trouvée dans cet onglet.</p>;

/** Nom et provenance d'une recette du jeu. */
export const RecipeName = ({ recipe }) => (
  <div className="text-xs text-slate-400">«&nbsp;{recipe.name}&nbsp;», {RECIPE_FROM[recipe.where]}</div>
);
