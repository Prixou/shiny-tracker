// Listes perso (« À faire en Z-A », « Préférés »…) : { id, name, emoji, keys: { clé: true } }.
/** @import { PokemonList } from './types.js' */
import { uid } from '../lib/id.js';
import { asText, asTime, isObject, unknownFields } from '../lib/json.js';
import { normalizeKeys } from './keys.js';

export const LIST_EMOJIS = ['📌', '⭐', '❤️', '🔥', '💎', '🎯', '🏆', '🌙', '🌊', '🌿', '⚡', '👻', '🐉', '🍇', '🗼', '🎮'];

/**
 * @param {{ name: string, emoji?: string, keys?: Record<string, boolean> }} fields
 * @param {number} [now]
 * @returns {PokemonList}
 */
export const createList = ({ name, emoji = '📌', keys = {} }, now = Date.now()) => ({
  id: uid(), name: String(name || '').trim().slice(0, 40) || 'Nouvelle liste', emoji, keys, updatedAt: now
});

/**
 * Ajoute (on) ou retire des clés d'un ensemble { clé: true }.
 * @param {Record<string, boolean>} map
 * @param {string[]} keys
 * @param {boolean} on
 * @returns {Record<string, boolean>}
 */
export function setKeys(map, keys, on) {
  const next = { ...map };
  for (const k of keys) { if (on) next[k] = true; else delete next[k]; }
  return next;
}

/**
 * Retire une clé (un objectif atteint). Elle n'y est pas : le même objet est renvoyé, rien n'a changé.
 * @param {Record<string, boolean>} map
 * @param {string} key
 * @returns {Record<string, boolean>}
 */
export const withoutKey = (map, key) => (map[key] ? setKeys(map, [key], false) : map);

/** Un emoji composé (drapeau, famille) tient en quelques caractères ; au-delà, ce n'en est pas un. */
const EMOJI_MAX = 16;

/**
 * @param {any} l Liste lue.
 * @returns {PokemonList | null}
 */
function normalizeList(l) {
  if (!isObject(l) || !asText(l.id)) return null;
  const emoji = asText(l.emoji);
  const out = {
    id: asText(l.id),
    name: asText(l.name).slice(0, 40) || 'Nouvelle liste',
    emoji: emoji && emoji.length <= EMOJI_MAX ? emoji : '📌',
    keys: normalizeKeys(l.keys),
    // Date inconnue : la plus ancienne possible, pour ne pas l'emporter à la fusion.
    updatedAt: asTime(l.updatedAt) || 1
  };
  return { ...unknownFields(l, out), ...out };
}

/**
 * @param {unknown} arr
 * @returns {PokemonList[]}
 */
export const normalizeLists = arr => (Array.isArray(arr) ? arr.map(normalizeList).filter(Boolean) : []);
