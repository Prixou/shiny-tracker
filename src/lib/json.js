// Données JSON : comparaison, et lecture prudente de ce qui vient de l'extérieur (fichier, lien, cloud, ancien stockage).

/**
 * Objet simple (ni tableau, ni null).
 * @param {unknown} v
 * @returns {v is Record<string, any>}
 */
export const isObject = v => !!v && typeof v === 'object' && !Array.isArray(v);

/** Un champ vide, nul ou absent se valent. */
const isBlank = v => v == null || v === '';

/**
 * Même contenu, quel que soit l'ordre des champs.
 * @param {any} a
 * @param {any} b
 * @returns {boolean}
 */
export function sameJson(a, b) {
  if (a === b || (isBlank(a) && isBlank(b))) return true;
  if (!a || !b || typeof a !== 'object' || typeof b !== 'object' || Array.isArray(a) !== Array.isArray(b)) return false;
  if (Array.isArray(a)) return a.length === b.length && a.every((x, i) => sameJson(x, b[i]));
  for (const k in a) if (!sameJson(a[k], b[k])) return false;
  for (const k in b) if (!(k in a) && !isBlank(b[k])) return false;
  return true;
}

/**
 * Texte lisible : un nombre est converti, tout autre contenu est écarté (l'afficher ferait planter l'écran). Moitiés d'emoji
 * et caractères nuls sont retirés : pour un seul, la base du cloud refuserait toute la sauvegarde.
 * @param {unknown} v
 * @returns {string}
 */
export const asText = v => (typeof v === 'string' ? v.replace(/\p{Cs}/gu, '').replaceAll('\0', '') : typeof v === 'number' ? String(v) : '');

/**
 * Nombre positif, 0 si illisible.
 * @param {unknown} v
 * @returns {number}
 */
export const asCount = v => {
  const n = Number(v);
  return n > 0 && Number.isFinite(n) ? n : 0;
};

/** Dernière date que JavaScript sait représenter. */
const MAX_TIME = 8.64e15;
/**
 * Horodatage en ms, 0 si illisible.
 * @param {unknown} v
 * @returns {number}
 */
export const asTime = v => {
  const n = asCount(v);
  return n <= MAX_TIME ? n : 0;
};

/**
 * Valeur d'une table repérée par identifiant ; « constructor » et les autres noms réservés n'en font jamais partie.
 * @param {Record<string, any>} table
 * @param {unknown} id
 * @returns {boolean}
 */
export const inTable = (table, id) => typeof id === 'string' && Object.hasOwn(table, id);

/** Au-delà, un champ inconnu n'est plus un détail d'une fiche : il ferait grossir chaque sauvegarde. */
const MAX_SIZE = 2000;
const RESERVED = new Set(['__proto__', 'constructor', 'prototype']);
const fits = v => typeof v === 'boolean' || (typeof v === 'number' ? Number.isFinite(v) : JSON.stringify(v).length <= MAX_SIZE);

/**
 * Champs que cette version de l'app ne connaît pas, gardés tels quels : ils viennent d'un appareil plus à jour, qui
 * les perdrait sinon à la synchro suivante.
 * @param {Record<string, any>} rec Fiche lue.
 * @param {Record<string, any>} known Fiche au format actuel.
 * @param {string[]} [ignored] Anciens champs, déjà repris sous un autre nom.
 * @returns {Record<string, any>}
 */
export function unknownFields(rec, known, ignored = []) {
  const entries = Object.entries(rec).filter(([k, v]) => !Object.hasOwn(known, k) && !RESERVED.has(k) && !ignored.includes(k)
    && v !== undefined && fits(v));
  return Object.fromEntries(entries);
}
