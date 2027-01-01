// Messages en texte simple, au format d'historique de chaque fournisseur.

/**
 * Question de l'utilisateur ; `note` (informations de l'app) la précède, dans un bloc à part.
 * @param {string} provider
 * @param {string} text
 * @param {string | null} [note]
 */
export function userMessage(provider, text, note = null) {
  if (provider === 'gemini') return { role: 'user', parts: note ? [{ text: note }, { text }] : [{ text }] };
  return { role: 'user', content: note ? [{ type: 'text', text: note }, { type: 'text', text }] : text };
}

/**
 * Début de réponse gardé après un arrêt ou une coupure.
 * @param {string} provider
 * @param {string} text
 */
export const replyMessage = (provider, text) => (provider === 'gemini'
  ? { role: 'model', parts: [{ text }] }
  : { role: 'assistant', content: [{ type: 'text', text }] });
