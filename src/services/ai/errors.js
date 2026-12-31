// Erreurs dont le message, en français, s'affiche tel quel.
export class AssistantError extends Error {}

export const LOST_CONNECTION = 'Connexion coupée pendant la réponse : réessaie quand tu as du réseau.';
export const NO_CONNECTION = 'Connexion impossible : vérifie ta connexion internet.';
export const TOO_LONG = 'Conversation trop longue pour ce modèle : ta prochaine question en ouvrira une nouvelle.';
export const REJECTED = 'Question refusée par le modèle : ouvre une nouvelle conversation ou choisis un autre modèle dans les réglages.';
