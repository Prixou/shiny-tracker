// Réglages lus dans une sauvegarde : contrôle, et choix de ceux qu'une fusion reprend.
/** @import { Settings } from './settings.js' */
import { GAME_BY_ID } from '../data/games.js';
import { inTable, isObject, sameJson } from '../lib/json.js';
import { DEFAULT_SETTINGS } from './settings.js';

/** Réglages qui n'acceptent pas toutes les valeurs de leur type. */
const RULES = {
  density: v => [3, 4, 5].includes(v),
  quickAddDate: v => ['today', 'unknown'].includes(v),
  boxForms: v => ['after', 'end'].includes(v),
  boxFirst: v => Number.isInteger(v) && v >= 1,
  defaultGame: v => inTable(GAME_BY_ID, v),
  myGames: v => Array.isArray(v) && v.every(id => typeof id === 'string'),
  hiddenMethods: v => Array.isArray(v) && v.every(id => typeof id === 'string'),
  charmGames: v => isObject(v) && Object.values(v).every(on => typeof on === 'boolean')
};

/**
 * Réglages connus et bien formés. Tout le reste est écarté : une clé d'API glissée dans un fichier n'entre pas dans
 * les réglages, et une valeur illisible ne bloque pas les écrans.
 * @param {unknown} raw
 * @returns {Partial<Settings>}
 */
export function knownSettings(raw) {
  if (!isObject(raw)) return {};
  const isValid = k => Object.hasOwn(raw, k) && (RULES[k] ? RULES[k](raw[k]) : typeof raw[k] === typeof DEFAULT_SETTINGS[k]);
  return Object.fromEntries(Object.keys(DEFAULT_SETTINGS).filter(isValid).map(k => [k, raw[k]]));
}

/** Réglages du joueur, valables sur tous ses appareils ; les autres (vibrations, affichage…) dépendent de l'appareil. */
const PLAYER = {
  myGames: 'tes jeux', charm: 'tes Charmes Chroma', charmGames: 'tes Charmes Chroma', hiddenMethods: 'tes méthodes masquées',
  defaultGame: 'ton jeu par défaut', boxFirst: 'le rangement des boîtes HOME', boxForms: 'le rangement des boîtes HOME'
};

/**
 * Réglages qu'une fusion reprend du fichier : ceux du joueur encore à leur valeur par défaut ici ; tous, sur un
 * appareil neuf (aucune donnée, aucun réglage changé).
 * @param {Settings} current
 * @param {unknown} raw Réglages du fichier.
 * @param {boolean} isNew Aucune donnée sur cet appareil.
 * @returns {Partial<Settings>}
 */
export function settingsToTake(current, raw, isNew) {
  const all = isNew && sameJson(current, DEFAULT_SETTINGS);
  return Object.fromEntries(Object.entries(knownSettings(raw))
    .filter(([k, v]) => (all || k in PLAYER) && sameJson(current[k], DEFAULT_SETTINGS[k]) && !sameJson(v, current[k])));
}

/**
 * Noms de réglages repris, pour l'écran d'import.
 * @param {Partial<Settings>} taken
 * @returns {string[]}
 */
export const settingNames = taken => [...new Set([...Object.keys(PLAYER), ...Object.keys(taken)].filter(k => k in taken).map(k => PLAYER[k] || 'l\'affichage'))];
