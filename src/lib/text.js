/**
 * Texte de recherche : sans accents, casse ni ponctuation (« Type:0 », « type 0 » et « TYPE-0 » se valent).
 * @param {unknown} s
 * @returns {string}
 */
export const normalize = s => String(s || '')
  .normalize('NFD')
  .replace(/[\u0300-\u036f]/g, '')
  .toLowerCase()
  .replace(/œ/g, 'oe')
  .replace(/[^\p{L}\p{N}♀♂]+/gu, ' ')
  .trim();

// Tri avec prise en compte des accents français.
export const collator = new Intl.Collator('fr', { sensitivity: 'base', numeric: true });

/**
 * Lettres du mot le plus long d'un nom : elles disent jusqu'où l'écrire plus petit pour qu'aucun mot ne soit coupé en deux.
 * @param {string} name
 * @returns {number}
 */
export const longestWord = name => Math.max(...name.split(/[\s-]+/).map(word => word.length));

/**
 * Début d'un texte, sans laisser la moitié d'un emoji : la base du cloud refuserait toute la sauvegarde.
 * @param {string} text
 * @param {number} max
 * @returns {string}
 */
export const clip = (text, max) => text.slice(0, max).replace(/[\uD800-\uDBFF]$/, '');
