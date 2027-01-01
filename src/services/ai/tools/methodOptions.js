// Réglages d'une méthode dits par l'utilisateur (« sandwich Brillance », « apparition massive », « Parfum »…), pour le
// moteur de taux.
/** @import { Game } from '../../../data/games.js' */
/** @import { Method, MethodOption } from '../../../data/methods.js' */
/** @import { Choice } from './resolve.js' */
import { methodOptions } from '../../../data/methods.js';
import { bare, matching, pick } from './resolve.js';

/** @typedef {Record<string, number | boolean>} Options */

/**
 * Une case à cocher, ou chaque valeur d'un choix. Un choix nommé sans sa valeur prend celle par défaut, sinon la plus
 * haute : « sandwich Brillance » vaut « Brillance Nv. 3 ».
 * @param {MethodOption} o
 * @returns {Array<Choice<Options>>}
 */
function choicesOf(o) {
  const short = o.short || o.label;
  const names = [short, o.label, bare(o.label)];
  if (o.type === 'toggle') return [{ item: { [o.id]: true }, id: o.id, label: short, names: [o.id, ...names] }];
  const usual = o.default ?? o.values.at(-1)[0];
  return o.values.filter(([v]) => v).map(([v, value]) => ({
    item: { [o.id]: v },
    id: `${o.id}=${v}`,
    label: `${short} ${value}`,
    names: [`${o.id}=${v}`, value, ...names.flatMap(n => [`${n} ${value}`, `${n} ${value.replace('Nv.', 'niveau')}`]), ...(v === usual ? names : [])]
  }));
}

/**
 * @param {string[]} asked
 * @param {Game} game
 * @param {Method} method
 * @param {string} [said] Nom donné à la méthode, qui contient parfois un réglage (« apparition massive » en ÉV).
 * @returns {Options}
 */
export function resolveMethodOptions(asked, game, method, said = '') {
  const choices = methodOptions(game.id, method.id).flatMap(choicesOf);
  if (asked.length && !choices.length) throw new Error(`« ${method.name} » n'a aucun réglage dans ${game.short} : précise la bonne « methode », ou retire « reglages ».`);
  const implied = matching(said, choices);
  return Object.assign({}, implied.length === 1 && implied[0].item, ...asked.map(q => pick(q, choices, { unknown: 'Réglage inconnu', vague: 'Réglage à préciser' })));
}
