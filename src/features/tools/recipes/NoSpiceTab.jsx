import { useAppState } from '../../../state/StoreProvider.jsx';
import { TYPE_BY_ID } from '../../../data/constants.js';
import { ENCOUNTER_SANDWICHES, EGG_SANDWICHES } from '../../../data/sandwiches.js';
import { hasCharm } from '../../../domain/settings.js';
import { TypeBadge } from '../../../ui/index.js';
import { outbreakOdds } from '../../../domain/recipes.js';
import { Ingredients, NoRecipe, Powers, RecipeName, SourceBadge, charmNote, matches } from './parts.jsx';

/** Une recette (du jeu, ou libre) avec sa provenance. */
function Recipe({ recipe, target }) {
  return (
    <div className="space-y-1.5">
      <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5">
        {recipe.kind !== 'official' && <span className="text-xs font-black text-slate-200">Mode libre</span>}
        <SourceBadge recipe={recipe} />
      </div>
      {recipe.kind === 'official' && <RecipeName recipe={recipe} />}
      <Ingredients fillings={recipe.fillings} condiments={recipe.condiments} />
      <Powers powers={recipe.powers} target={target} />
    </div>
  );
}

/** Sandwichs utiles sans Épice secrète : Aura Rencontre Nv. 2 par type, et Aura Œuf pour la méthode Masuda. */
export default function NoSpiceTab({ query }) {
  const charm = useAppState(s => hasCharm(s.settings, 'sv'));
  const list = ENCOUNTER_SANDWICHES.filter(e => matches(query, e.type, e.free.fillings, e.free.condiments, e.official?.fillings || [], e.official?.condiments || []));
  return (
    <>
      <div className="card p-4 space-y-2 text-sm text-slate-300 leading-relaxed">
        <p>
          <strong className="text-amber-300">Aura Rencontre Nv. 2</strong>&nbsp;: bien plus de Pokémon du type apparaissent autour de toi, donc plus de rencontres
          à l'heure. Sans Épice secrète, pas d'Aura Brillance&nbsp;: le taux shiny ne change pas. {charmNote(charm)}, après 60 KO en apparition massive&nbsp;: {outbreakOdds({ charm })}.
        </p>
        <p className="text-xs text-slate-400">
          Recette du jeu&nbsp;: à choisir dans ton livre de recettes une fois débloquée (effets fixes). Mode libre&nbsp;: sans recette, pose
          toutes les garnitures en entier, puis le pain. «&nbsp;Testée en jeu&nbsp;»&nbsp;: relevée par des joueurs&nbsp;; «&nbsp;calculée&nbsp;»&nbsp;: formule du jeu,
          validée sur 147 sandwichs réels, avec le même résultat si un morceau ou le pain tombe.
        </p>
      </div>
      {!list.length && <NoRecipe />}
      <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
        {list.map(e => (
          <article key={e.type} className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800 space-y-3" aria-label={`Rencontre ${TYPE_BY_ID[e.type].name}`}>
            <TypeBadge type={e.type} />
            {e.official && <Recipe recipe={e.official} target="rencontre" />}
            <Recipe recipe={e.free} target="rencontre" />
          </article>
        ))}
      </div>

      {!query && (
        <section className="space-y-2">
          <h3 className="label-caps pt-2">Aura Œuf Nv. 2 (pique-nique, méthode Masuda)</h3>
          <p className="text-xs text-slate-400">Beaucoup plus d'œufs dans le panier du pique-nique. Aucune recette libre simple n'atteint le Nv. 2&nbsp;: prends l'une de ces recettes du jeu.</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {EGG_SANDWICHES.map(r => (
              <article key={r.number} className="p-3 rounded-2xl bg-slate-900/80 border border-slate-800">
                <Recipe recipe={r} target="oeuf" />
              </article>
            ))}
          </div>
        </section>
      )}
    </>
  );
}
