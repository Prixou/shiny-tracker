// Noms officiels français des formes, là où le nom d'une fiche ne les donne pas en entier (PokéAPI, pokemon_form_names.csv) :
// « Flabébé Bleu » a la Fleur Bleue, et « Flabébé » tout court la Fleur Rouge.
/** @import { Pokemon } from './pokedex.js' */

/**
 * Forme de base d'une espèce dont d'autres formes ont leur fiche : la sienne ne dit que le nom de l'espèce. Ni les formes prises
 * en combat (Ceriflor Temps Couvert), ni le mâle, que la recherche déduit de la fiche de la femelle.
 * @type {Record<string, string>}
 */
export const BASE_FORMS = {
  201: 'A', 386: 'Forme Normale', 412: 'Cape Plante', 413: 'Cape Plante', 422: 'Mer Occident', 423: 'Mer Occident', 479: 'Forme de Motisma',
  487: 'Forme Alternative', 492: 'Forme Terrestre', 493: 'Normal', 550: 'Motif Rouge', 585: 'Forme Printemps', 586: 'Forme Printemps',
  641: 'Forme Avatar', 642: 'Forme Avatar', 645: 'Forme Avatar', 646: 'Forme de Kyurem', 647: 'Aspect Normal', 666: 'Motif Floraison',
  669: 'Fleur Rouge', 670: 'Fleur Rouge', 671: 'Fleur Rouge', 676: 'Forme Sauvage', 710: 'Taille Normale', 711: 'Taille Normale',
  718: 'Forme 50\u00a0%', 720: 'Hoopa Enchaîné', 741: 'Style Flamenco', 745: 'Forme Diurne', 773: 'Type\u00a0: Normal', 774: 'Forme Météore',
  849: 'Forme Aigüe', 854: 'Forme Contrefaçon', 855: 'Forme Contrefaçon', 869: 'Lait Vanille Fraise en Sucre', 892: 'Style Poing Final',
  905: 'Forme Avatar', 925: 'Famille de Quatre', 931: 'Plumage Vert', 978: 'Forme Courbée', 982: 'Forme Double', 999: 'Forme Coffre',
  1012: 'Forme Imitation', 1013: 'Forme Médiocre', 1017: 'Masque Turquoise'
};

/**
 * Mot commun aux formes d'une espèce, quand ce n'est pas le premier du nom de sa forme de base : « Module Aqua », « Coupe Cœur »,
 * « Race Combative », « type Feu » pour Arceus, « Forme Originelle » pour Dialga, que sa forme de base n'a pas. Charmilly n'en a
 * pas : « Lait » la distingue déjà des « Mélanges ».
 * @type {Record<string, string>}
 */
export const FORM_WORDS = { 128: 'race', 483: 'forme', 484: 'forme', 493: 'type', 649: 'module', 676: 'coupe', 869: '' };

/**
 * Nom d'une fiche avec sa forme de base : « Salarsen Forme Aigüe » pour « Salarsen ». Les autres fiches disent déjà la leur.
 * @param {Pokemon} p
 * @returns {string}
 */
export function fullName(p) {
  const form = BASE_FORMS[p.key];
  if (!form) return p.name;
  return form.includes(p.name) ? form : `${p.name} ${form}`;
}
