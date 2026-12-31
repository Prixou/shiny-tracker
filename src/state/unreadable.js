// Données illisibles à l'ouverture (stockage du téléphone abîmé) : leur texte est mis de côté, sinon le premier
// changement l'effacerait pour de bon.
import { createStore } from 'zustand/vanilla';

/** Clé du texte mis de côté : aussi longue que celle d'origine, pour qu'il tienne à sa place même si le stockage est plein. */
const asideOf = key => key.replace('shp:', 'ill:');

/**
 * Met de côté le texte de cette clé, qui est alors libre. S'il y en avait déjà un, le plus long reste.
 * @param {string} key
 */
export function setAside(key) {
  try {
    const raw = localStorage.getItem(key);
    localStorage.removeItem(key); // La place d'abord : il n'y en a pas forcément pour deux textes.
    if (raw.length >= (localStorage.getItem(asideOf(key)) || '').length) localStorage.setItem(asideOf(key), raw);
    asideStore.setState(textsAside(), true);
  } catch (e) { console.error('Texte illisible perdu', e); }
}

/**
 * Textes mis de côté, par clé d'origine.
 * @returns {Record<string, string>}
 */
export function textsAside() {
  try {
    return Object.fromEntries(Object.entries({ ...localStorage }).filter(([key]) => key.startsWith('ill:')).map(([key, raw]) => [key.replace('ill:', 'shp:'), raw]));
  } catch { return {}; }
}

/** Les mêmes, suivis par l'écran. */
export const asideStore = createStore(() => textsAside());

/** Oublie les textes mis de côté. */
export function forgetAside() {
  Object.keys(textsAside()).forEach(key => localStorage.removeItem(asideOf(key)));
  asideStore.setState({}, true);
}
