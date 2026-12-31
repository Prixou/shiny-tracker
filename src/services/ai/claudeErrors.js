// Erreurs du SDK et de l'API Claude, traduites : ce qui se passe et quoi faire. Jamais l'erreur brute.
import Anthropic from '@anthropic-ai/sdk';
import { AssistantError, LOST_CONNECTION, NO_CONNECTION, REJECTED, TOO_LONG } from './errors.js';

/**
 * Le modèle a écrit des arguments d'outil illisibles : seul cas où relancer la même requête a un sens. Le SDK signale
 * aussi une coupure de réseau par une erreur « simple », d'où la lecture du message.
 */
export const isBadToolJson = err => err instanceof Anthropic.AnthropicError && !(err instanceof Anthropic.APIError)
  && /Unable to parse tool parameter JSON/.test(err.message);

/** Type et message d'une erreur de l'API. En cours de réponse, il n'y a pas de code HTTP : seul le type la distingue. */
function details(err) {
  const body = /** @type {any} */ (err.error)?.error;
  return { status: err.status, type: err.type || body?.type || '', message: String(body?.message || ''), code: body?.details?.error_code || '' };
}

const isTooLong = ({ status, type, message }) => type === 'request_too_large' || status === 413 || /prompt is too long|context (window|limit)|too many (input )?tokens/i.test(message);
// Réflexion d'un ancien échange refusée (outils ou instructions modifiés depuis).
const isStale = ({ message }) => /thinking|signature/i.test(message);

const NO_CREDIT = 'Crédits Claude épuisés, ou moyen de paiement à vérifier\u00a0: regarde la page «\u00a0Billing\u00a0» de la console Anthropic. En attendant, Gemini est gratuit (réglages de l\'assistant).';
const OVERLOADED = 'Claude est surchargé en ce moment\u00a0: réessaie dans un instant.';

/** Erreur 400 : sa cause n'est donnée que par son message. */
function describeBadRequest(message) {
  if (/credit balance|purchase credits/i.test(message)) return NO_CREDIT;
  if (/usage limit|spend(ing)? limit/i.test(message)) return 'Tu as atteint la limite de dépenses de ton compte Anthropic\u00a0: change-la dans la console, ou attends le mois prochain.';
  if (/web search|web_search|web fetch|web_fetch/i.test(message)) return 'La recherche web est désactivée sur ton compte Anthropic\u00a0: active-la dans la console, ou coupe-la dans les réglages de l\'assistant.';
  if (/retention/i.test(message)) return 'Ce modèle demande une conservation des données que ton compte n\'autorise pas\u00a0: choisis-en un autre dans les réglages.';
  return REJECTED;
}

/**
 * Message à afficher (null : arrêt demandé par l'utilisateur).
 * @param {any} err
 * @returns {string | null}
 */
export function describeError(err) {
  if (err instanceof Anthropic.APIUserAbortError) return null;
  if (err instanceof AssistantError) return err.message;
  if (err instanceof Anthropic.APIConnectionError) return NO_CONNECTION;
  if (isBadToolJson(err)) return 'Claude s\'est trompé en consultant l\'app\u00a0: réessaie.';
  if (!(err instanceof Anthropic.APIError)) return LOST_CONNECTION;
  const d = details(err);
  if (isTooLong(d)) return TOO_LONG;
  if (d.type === 'billing_error' || d.status === 402) return NO_CREDIT;
  if (d.type === 'authentication_error' || d.status === 401) {
    return /CORS/.test(d.message)
      ? 'Ton organisation Anthropic bloque les appels depuis un téléphone ou un navigateur\u00a0: utilise une clé d\'un autre compte.'
      : 'Clé API Claude refusée\u00a0: vérifie-la dans les réglages de l\'assistant.';
  }
  if (d.type === 'permission_error' || d.status === 403) return 'Cette clé n\'a pas accès à ce modèle.';
  if (d.type === 'not_found_error' || d.status === 404) return 'Modèle introuvable\u00a0: choisis-en un autre dans les réglages.';
  if (d.type === 'rate_limit_error' || d.status === 429) {
    return d.code === 'enforced_spend_limit_reached' ? describeBadRequest('spend limit') : 'Trop de demandes d\'un coup\u00a0: réessaie dans une minute.';
  }
  if (d.type === 'overloaded_error' || d.status === 529) return OVERLOADED;
  if (d.type === 'invalid_request_error' || d.status === 400) return isStale(d) ? 'Cette conversation ne peut plus continuer\u00a0: ta prochaine question en ouvrira une nouvelle.' : describeBadRequest(d.message);
  return 'Claude a un problème en ce moment\u00a0: réessaie dans un instant.';
}

/**
 * Faut-il ouvrir une nouvelle conversation pour la suite ? « long » : historique trop long ; « stale » : plus accepté.
 * @param {any} err
 * @returns {'long' | 'stale' | null}
 */
export function needsNewChat(err) {
  if (!(err instanceof Anthropic.APIError)) return null;
  const d = details(err);
  if (isTooLong(d)) return 'long';
  return (d.type === 'invalid_request_error' || d.status === 400) && isStale(d) ? 'stale' : null;
}
