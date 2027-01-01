// Copie de la conversation sur l'appareil : jamais dans les sauvegardes ni la synchronisation cloud.
/** @import { Chat } from './chat.js' */
import { cutTurn } from './chat.js';

const KEY = 'shp:ai-chat';

/**
 * Conversation relue : une réponse restée en cours (app fermée) devient une réponse interrompue.
 * @param {any} raw
 * @returns {Chat | null}
 */
export function restoreChat(raw) {
  if (!Array.isArray(raw?.items) || !Array.isArray(raw.native)) return null;
  const last = raw.items.at(-1);
  return last?.pending ? cutTurn(raw, last.id, { end: 'closed' }) : raw;
}

/** @returns {Chat | null} */
export function loadChat() {
  try {
    return restoreChat(JSON.parse(localStorage.getItem(KEY) || 'null'));
  } catch {
    return null;
  }
}

/** @returns {boolean} Vrai si une conversation est enregistrée (elle a pu être effacée avec les données de l'app). */
export function isChatSaved() {
  try {
    return localStorage.getItem(KEY) != null;
  } catch {
    return false;
  }
}

/**
 * @param {Chat | null} chat null : efface la conversation.
 * @returns {boolean} Faux si l'appareil n'a plus de place.
 */
export function saveChat(chat) {
  try {
    if (chat) localStorage.setItem(KEY, JSON.stringify(chat));
    else localStorage.removeItem(KEY);
    return true;
  } catch {
    // Stockage plein ou indisponible : la conversation reste à l'écran et rend sa place aux données de chasse.
    try { localStorage.removeItem(KEY); } catch { /* stockage indisponible */ }
    return false;
  }
}
