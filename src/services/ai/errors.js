// Erreurs dont le message, en français, s'affiche tel quel.
export class AssistantError extends Error {}

export const LOST_CONNECTION = 'Connexion coupée pendant la réponse\u00a0: réessaie quand tu as du réseau.';
export const NO_CONNECTION = 'Connexion impossible\u00a0: vérifie ta connexion internet.';
export const TOO_LONG = 'Conversation trop longue pour ce modèle\u00a0: ta prochaine question en ouvrira une nouvelle.';
export const REJECTED = 'Question refusée par le modèle\u00a0: ouvre une nouvelle conversation ou choisis un autre modèle dans les réglages.';
