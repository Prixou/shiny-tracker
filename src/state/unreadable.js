// Données illisibles à l'ouverture (stockage du téléphone abîmé) : leur texte est mis de côté, sinon le premier
// changement l'effacerait pour de bon.
const SUFFIX = '-illisible';

/**
 * Met de côté le texte de cette clé s'il n'est plus lisible ; la clé est alors libre.
 * @param {string} key
 * @returns {boolean} Vrai si le texte était illisible.
 */
export function setAside(key) {
  try {
    const raw = localStorage.getItem(key);
    if (raw == null) return false;
    try { JSON.parse(raw); return false; } catch { /* illisible */ }
    // Libérer la place d'abord : il n'y en a pas forcément pour deux textes.
    localStorage.removeItem(key);
    if (raw.length >= (localStorage.getItem(key + SUFFIX) || '').length) localStorage.setItem(key + SUFFIX, raw);
    return true;
  } catch { return false; }
}

/**
 * Textes mis de côté, par clé d'origine.
 * @returns {Record<string, string>}
 */
export function textsAside() {
  try {
    return Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.endsWith(SUFFIX)).map(([key, raw]) => [key.slice(0, -SUFFIX.length), raw]));
  } catch { return {}; }
}

/** Oublie les textes mis de côté. */
export const forgetAside = () => Object.keys(textsAside()).forEach(key => localStorage.removeItem(key + SUFFIX));
