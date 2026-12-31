// Recettes vérifiées : sandwichs d'Écarlate / Violet, et donuts de Légendes Z-A.
/** @import { SandwichRecipe, SandwichIngredient, MealPower } from '../../../data/sandwiches.js' */
/** @import { Tool } from './types.js' */
import { TYPE_BY_ID } from '../../../data/constants.js';
import { oddsAt } from '../../../data/methods.js';
import { EGG_SANDWICHES, ENCOUNTER_SANDWICHES, SPARKLING_SANDWICHES } from '../../../data/sandwiches.js';
import { hasCharm } from '../../../domain/settings.js';
import { fmtOdds } from '../../../lib/format.js';
import { resolveType } from './resolve.js';

// Mêmes libellés que l'écran Recettes (features/tools/recipes/parts.jsx).
const POWERS = {
  rencontre: 'Rencontre', capture: 'Capture', geante: 'Géante', minuscule: 'Minuscule', raid: 'Raid',
  experience: 'Expérience', echantillons: 'Échantillons', oeuf: 'Œuf', insigne: 'Insigne', brillance: 'Brillance'
};
const WHERE = {
  sandwicherie: 'donnée par un homme dans une sandwicherie',
  maman: 'donnée par la mère du joueur, à la maison',
  sushi: 'donnée par un amateur de sushis, au Lac Asrol'
};
const SOURCE = { tested: 'testée en jeu', computed: 'calculée avec la formule du jeu' };

const typeName = id => TYPE_BY_ID[id]?.name || id;
/** @param {SandwichIngredient[]} items */
const amounts = items => items.map(i => `${i.n} × ${i.name}`).join(', ');
/** @param {MealPower[]} powers */
const auras = powers => powers.map(p => `${POWERS[p.power] || p.power}${p.type ? ` ${typeName(p.type)}` : ''} Nv. ${p.level}`);
/** @param {SandwichRecipe} r */
const recipe = r => ({
  ...(r.kind === 'official' ? { numero: r.number, nom: r.name, provenance: `recette du jeu, ${WHERE[r.where]}` } : { provenance: SOURCE[r.kind] }),
  garnitures: amounts(r.fillings),
  condiments: amounts(r.condiments),
  auras: auras(r.powers)
});
const outbreak = (sparkling, charm) => fmtOdds(oddsAt({ game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling }, charm }, 60));

/** @type {Record<string, (types: (list: any[]) => any[], charm: (game: string) => boolean) => object>} */
const TOPICS = {
  brillance: (types, charm) => ({
    sandwich: 'Aura Brillance Nv. 3 du type (Écarlate / Violet)',
    recettes: types(SPARKLING_SANDWICHES).map(r => ({
      type: typeName(r.type), garnitures: amounts(r.fillings), epices_au_choix: r.pairs.map(pair => pair.join(' + ')), auras: auras(r.powers)
    })),
    charme_chroma: charm('sv'),
    taux_apparition_massive_60_ko: outbreak(3, charm('sv')),
    a_savoir: 'Pose tous les morceaux de la garniture, puis une seule des paires d\'Épices indiquées : les autres ne marchent pas. Les Épices Secrètes s\'obtiennent dans les raids 5★ et 6★.'
  }),
  rencontre: (types, charm) => ({
    sandwich: 'Aura Rencontre Nv. 2 du type, sans Épice Secrète (Écarlate / Violet)',
    recettes: types(ENCOUNTER_SANDWICHES).map(e => ({ type: typeName(e.type), recette_du_jeu: e.official ? recipe(e.official) : undefined, libre: recipe(e.free) })),
    charme_chroma: charm('sv'),
    taux_apparition_massive_60_ko: outbreak(0, charm('sv')),
    a_savoir: 'Plus de Pokémon du type apparaissent, mais le taux shiny ne change pas. « libre » : pose toutes les garnitures en entier, sans recette.'
  }),
  oeuf: () => ({
    sandwich: 'Aura Œuf Nv. 2, pour la méthode Masuda au pique-nique (Écarlate / Violet)',
    recettes: EGG_SANDWICHES.map(recipe),
    a_savoir: 'Beaucoup plus d\'œufs dans le panier du pique-nique. Aucune recette libre simple n\'atteint le Nv. 2.'
  }),
  donut: (types, charm) => ({
    donut: 'Aura Brillance d\'un type (Légendes Z-A, extension Méga-Dimension) : seulement pour les Pokémon de ce type',
    charme_chroma: charm('za'),
    taux: [1, 2, 3].map(sparkling => ({ niveau: sparkling, taux: fmtOdds(oddsAt({ game: 'za', method: 'za_wild', opts: { sparkling }, charm: charm('za') })) })),
    recette: 'Extra Baies très sucrées, par exemple 8 Extra Baies Panga ou 8 Extra Baies Fraigo.',
    a_savoir: 'Le résultat est aléatoire : aucune recette ne garantit Brillance Nv. 3, il faut vérifier le donut obtenu. Avec Brillance Nv. 3, le premier Pokémon de ce type qui apparaît en arrivant dans une dimension sauvage d\'Extra Illumis est forcément shiny. Les fossiles ne profitent ni du Charme ni des donuts.'
  })
};

/** @type {Tool} */
export const recettes = {
  name: 'recettes',
  description: 'Recettes vérifiées de l\'app. Sujets : brillance (sandwich Aura Brillance Nv. 3 d\'Écarlate / Violet, avec 2 Épices Secrètes), rencontre (sandwich sans Épice qui fait venir un type), oeuf (sandwich pour la méthode Masuda), donut (Aura Brillance de Légendes Z-A). « charme_chroma » dit si les taux comptent son Charme Chroma. N\'invente jamais une autre recette.',
  schema: {
    type: 'object',
    properties: {
      sujet: { type: 'string', enum: Object.keys(TOPICS), description: 'Recette cherchée' },
      type: { type: 'string', description: 'Type du Pokémon visé (brillance, rencontre) ; sans type : toutes les recettes' }
    },
    required: ['sujet']
  },
  async run(args, { s }) {
    const type = args.type ? resolveType(args.type).id : null;
    return TOPICS[args.sujet](list => list.filter(r => !type || r.type === type), game => hasCharm(s.settings, game));
  }
};
