// Ce qu'il faut savoir d'une chasse : part des shiny qui conviennent, quand le genre, une évolution fixée d'avance ou une forme tirée
// au hasard en décide, et conditions de l'évolution.
/** @import { Pokemon } from '../data/pokedex.js' */
import { femaleOdds, femaleShare } from '../data/females.js';
import { drawOdds, formDraw } from '../data/formDraws.js';
import { isLockedIn } from '../data/games.js';
import { METHOD_BY_ID } from '../data/methods.js';
import { frSpaces } from '../lib/format.js';
import { eggOf, evolutionPath, huntedSpecies } from './family.js';

/** Sept shiny sur huit : les espèces presque toutes femelles. */
const MOSTLY_FEMALE = 8 / 7;

/**
 * « un shiny sur 100 convient », « 7 shiny sur 8 conviennent », « 30 % des shiny conviennent » ('' : tous conviennent).
 * @param {number} [share] Un individu sur combien convient.
 * @returns {string}
 */
export function shareText(share = 1) {
  if (share <= 1) return '';
  if (share === MOSTLY_FEMALE) return '7 shiny sur 8 conviennent';
  return Number.isInteger(share) ? `un shiny sur ${share} convient` : `${Math.round(100 / share)}\u00a0% des shiny conviennent`;
}

/**
 * Pourquoi un shiny de cette chasse n'est pas toujours celui qu'on cherche, une phrase par raison : la chance annoncée est
 * celle d'un shiny, quel qu'il soit.
 * @param {Pokemon | null | undefined} p
 * @param {{ game: string, method: string, opts?: Record<string, any> }} cfg
 * @returns {string[]}
 */
export function shareNotes(p, cfg) {
  if (!p || isLockedIn(p, cfg.game)) return []; // jamais shiny dans ce jeu : rien à partager (Évoli ♀ en 2G)
  const egg = METHOD_BY_ID[cfg.method]?.eggs ? eggOf(p, cfg.game) : null;
  const females = femaleShare(p, cfg);
  const drawn = formDraw(p, cfg)?.share || 1;
  return [
    ...((egg && evolutionPath(egg, p, cfg.game)?.rare) || []), ...(females > 1 ? [femaleOdds(females)] : []), ...(drawn > 1 ? [drawOdds(drawn)] : [])
  ].map(frSpaces);
}

/**
 * Comment faire évoluer ce que donne la chasse (l'œuf, ou la pré-évolution chassée à la place de `wanted`), puis la part des shiny
 * qui conviennent : une phrase par raison.
 * @param {Pokemon | null | undefined} p Le Pokémon chassé.
 * @param {{ game: string, method: string, opts?: Record<string, any> }} cfg
 * @param {Pokemon | null} [wanted] Celui qu'on veut, quand on chasse sa pré-évolution.
 * @returns {string[]}
 */
export function huntNotes(p, cfg, wanted) {
  if (!p) return [];
  const target = huntedSpecies(p);
  const goal = wanted ? huntedSpecies(wanted) : target;
  if (isLockedIn(goal, cfg.game)) return [];
  const from = METHOD_BY_ID[cfg.method]?.eggs ? eggOf(goal, cfg.game) : target;
  const steps = (from && evolutionPath(from, goal, cfg.game)?.notes) || [];
  return [...new Set([...steps.map(frSpaces), ...shareNotes(goal, cfg)])];
}
