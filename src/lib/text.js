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
