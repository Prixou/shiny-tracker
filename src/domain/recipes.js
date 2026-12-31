// Recettes : libellés des auras, provenance et taux, les mêmes dans l'onglet Recettes et pour l'assistant.
/** @import { MealPower } from '../data/sandwiches.js' */
import { TYPE_BY_ID } from '../data/constants.js';
import { oddsAt } from '../data/methods.js';
import { fmtOdds } from '../lib/format.js';

/** @type {Record<string, string>} */
const POWERS = {
  rencontre: 'Rencontre', capture: 'Capture', geante: 'Géante', minuscule: 'Minuscule', raid: 'Raid',
  experience: 'Expérience', echantillons: 'Échantillons', oeuf: 'Œuf', insigne: 'Insigne', brillance: 'Brillance'
};

/** Qui donne une recette du jeu. @type {Record<string, string>} */
export const RECIPE_FROM = {
  sandwicherie: 'donnée par un homme dans une sandwicherie',
  maman: 'donnée par ta mère, à la maison',
  sushi: 'donnée par un amateur de sushis, au Lac Asrol'
};

/** « Rencontre Électrik Nv. 2 » @param {MealPower} p @returns {string} */
export const powerText = p => `${POWERS[p.power] || p.power}${p.type ? ` ${TYPE_BY_ID[p.type]?.name || p.type}` : ''} Nv. ${p.level}`;

/**
 * Taux en apparition massive d'ÉV après 60 KO, calculé par le moteur de l'app (jamais écrit à la main).
 * @param {{ charm?: boolean, sparkling?: number }} options
 * @returns {string}
 */
export const outbreakOdds = ({ charm = false, sparkling = 0 }) => fmtOdds(oddsAt({ game: 'sv', method: 'sv_wild', opts: { outbreak: true, sparkling }, charm }, 60));
