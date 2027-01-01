// Clés de Pokémon (« 25 », « 37-alola », « v-charizard-mega-x ») et ensembles de clés ({ clé: true }) : objectifs, listes.
import { currentKey } from '../data/pokedex.js';
import { asText, isObject } from '../lib/json.js';

/**
 * Clé lue dans une fiche, une liste ou un fichier : un numéro, ou des mots séparés par des tirets ; '' si elle est mal
 * formée. Une clé absente du Pokédex est acceptée (elle vient peut-être d'un appareil plus à jour) ; un nom réservé de
 * JavaScript (« constructor ») ou un contenu quelconque, non. Une clé d'une ancienne version devient la clé actuelle.
 * @param {unknown} value
 * @returns {string}
 */
export function readKey(value) {
  const key = asText(value);
  return key.length <= 80 && /^(\d+|[a-z0-9]+(-[a-z0-9]+)+)$/i.test(key) ? currentKey(key) : '';
}

/**
 * Ensemble de clés relu depuis l'extérieur : objet { clé: vrai } ou simple tableau de clés.
 * @param {unknown} input
 * @returns {Record<string, boolean>}
 */
export function normalizeKeys(input) {
  const keys = Array.isArray(input) ? input : isObject(input) ? Object.keys(input).filter(k => input[k]) : [];
  return Object.fromEntries(keys.map(readKey).filter(Boolean).map(k => [k, true]));
}
