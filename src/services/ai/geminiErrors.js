// Erreurs du SDK et de l'API Gemini, traduites : ce qui se passe et quoi faire. Jamais l'erreur brute.
import { ApiError } from '@google/genai';
import { AssistantError, LOST_CONNECTION, NO_CONNECTION, REJECTED, TOO_LONG } from './errors.js';

export const isAbort = err => err?.name === 'AbortError' || /aborted/i.test(err?.message || '');

const isTooLong = err => err.status === 400 && /token count|exceeds the maximum number of tokens/i.test(err.message);

/**
 * Message à afficher (null : arrêt demandé par l'utilisateur).
 * @param {any} err
 * @returns {string | null}
 */
export function describeError(err) {
  if (err instanceof AssistantError) return err.message;
  if (isAbort(err)) return null;
  if (err instanceof ApiError) {
    const { status, message } = err;
    if (status === 401 || (status === 400 && /api[ _]key/i.test(message))) return 'Clé Gemini refusée\u00a0: vérifie-la dans les réglages de l\'assistant.';
    if (isTooLong(err)) return TOO_LONG;
    if (status === 400 && /location is not supported|free tier is not available/i.test(message)) return 'Gemini n\'est pas disponible dans ta région (ou avec ton VPN)\u00a0: essaie sans VPN, ou passe à Claude.';
    if (status === 403) return 'Cette clé n\'a pas accès à l\'API Gemini (vérifie qu\'elle vient bien de Google AI Studio).';
    if (status === 404) return 'Modèle Gemini introuvable\u00a0: choisis-en un autre dans les réglages.';
    if (status === 429) return 'Quota gratuit atteint (par minute ou pour la journée\u00a0; il repart à zéro vers 9 h). Essaie un modèle Flash-Lite, ou attends un peu.';
    if (status === 503) return 'Gemini est surchargé en ce moment\u00a0: réessaie dans un instant.';
    if (status >= 500) return 'Gemini a un problème en ce moment\u00a0: réessaie dans un instant.';
    return REJECTED;
  }
  return err instanceof TypeError ? NO_CONNECTION : LOST_CONNECTION;
}

/**
 * Faut-il ouvrir une nouvelle conversation pour la suite ?
 * @param {any} err
 * @returns {'long' | null}
 */
export const needsNewChat = err => (err instanceof ApiError && isTooLong(err) ? 'long' : null);
