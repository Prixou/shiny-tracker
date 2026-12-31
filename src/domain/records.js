// Lecture prudente d'une fiche (capture, chasse) venue de l'extérieur : fichier, lien, cloud, version plus récente de l'app.
import { BALL_BY_ID } from '../data/constants.js';
import { GAME_BY_ID, gameIdFrom } from '../data/games.js';
import { LEGACY_METHODS, METHOD_BY_ID } from '../data/methods.js';
import { asCount, asText, asTime, inTable, isObject } from '../lib/json.js';
import { readKey } from './keys.js';

/** Identifiant connu de cette version de l'app, sinon ''. */
const KNOWN = {
  game: id => (inTable(GAME_BY_ID, gameIdFrom(id)) ? gameIdFrom(id) : ''),
  method: id => (inTable(METHOD_BY_ID, id) || inTable(LEGACY_METHODS, id) ? id : ''),
  ball: id => (inTable(BALL_BY_ID, id) ? id : '')
};

/**
 * Jeu, méthode et Ball d'une fiche. Une valeur inconnue vient d'une version plus récente de l'app : elle est remplacée
 * pour l'affichage, mais gardée dans `later`, puis reprise dès que l'app la connaît. Sans cela, un appareil en retard
 * d'une version l'effacerait partout à la synchro suivante.
 * @template {string} F
 * @param {Record<string, any>} rec
 * @param {Record<F, string>} fallbacks Valeur de remplacement de chaque champ.
 * @returns {{ values: Record<F, string>, later: Record<string, string> }}
 */
export function readChoices(rec, fallbacks) {
  const kept = isObject(rec.later) ? rec.later : {};
  /** @type {Record<string, string>} */
  const values = {};
  /** @type {Record<string, string>} */
  const later = {};
  for (const [field, fallback] of Object.entries(fallbacks)) {
    const read = KNOWN[field];
    const asked = asText(rec[field]);
    const known = read(asked);
    // Un vrai choix, fait ici ou ailleurs, remplace ce qui attendait.
    const waiting = known && known !== fallback ? '' : known ? asText(kept[field]) : asked || asText(kept[field]);
    values[field] = read(waiting) || known || fallback;
    if (waiting && !read(waiting)) later[field] = waiting;
  }
  return { values: /** @type {Record<F, string>} */ (values), later };
}

/**
 * Options de la méthode : nombres, oui / non ou textes, jamais d'objet.
 * @param {unknown} opts
 * @returns {Record<string, any>}
 */
export const readOptions = opts => (isObject(opts)
  ? Object.fromEntries(Object.entries(opts).filter(([k, v]) => k !== '__proto__' && isScalar(v)))
  : {});

/** Valeur simple : texte, nombre ou oui / non. */
export const isScalar = v => ['string', 'boolean'].includes(typeof v) || Number.isFinite(v);

/**
 * Phases d'une chasse ; celles qui sont illisibles sont écartées.
 * @param {unknown} phases
 * @returns {import('./types.js').Phase[]}
 */
export const readPhases = phases => (Array.isArray(phases) ? phases.filter(isObject) : []).map(p => ({
  ...p,
  count: asCount(p.count),
  at: asTime(p.at),
  key: readKey(p.key),
  note: asText(p.note)
}));
