// Formes partagées par les fournisseurs d'IA (claude.js, gemini.js) et la conversation (chat.js).
// Pour les outils : voir tools/types.js.

/** @typedef {{ url: string, title: string | null }} Source Page citée par la recherche web. */

/**
 * Consommation, telle que les fournisseurs la renvoient.
 * @typedef {object} Usage
 * @property {number} requests Requêtes envoyées (le quota gratuit de Gemini se compte en requêtes).
 * @property {number} input Jetons envoyés, hors cache.
 * @property {number} cacheRead Jetons relus dans le cache.
 * @property {number} cacheWrite Jetons écrits dans le cache.
 * @property {number} output Jetons reçus, réflexion comprise.
 * @property {number} searches Recherches web.
 * @property {number} context Jetons du dernier envoi : la taille de la conversation.
 * @property {number | null} cost Coût en dollars (null : tarif du modèle inconnu, ou offre gratuite).
 */

/**
 * Une question, envoyée au modèle avec l'historique de la conversation.
 * @typedef {object} TurnOptions
 * @property {string} apiKey
 * @property {string} model
 * @property {string} system Instructions, identiques pendant toute la conversation.
 * @property {any[]} history Échanges précédents, au format du fournisseur : complétés, jamais modifiés.
 * @property {string} userText
 * @property {string | null} [note] Informations de l'app jointes à la question (voir context.js).
 * @property {(name: string, args: Record<string, any>) => Promise<object>} execTool
 * @property {(delta: string) => void} onText
 * @property {(name: string) => void} onTool
 * @property {(round: number) => void} [onRound] Une nouvelle requête part.
 * @property {() => void} [onRestart] La requête est relancée : le texte reçu depuis le dernier `onRound` est à effacer.
 * @property {(progress: { usage: Usage, sources: Source[] }) => void} [onProgress] Après chaque requête, même coupée.
 * @property {AbortSignal} [signal]
 * @property {boolean} [webSearch] Claude seulement.
 */

/**
 * @typedef {object} TurnResult
 * @property {any[]} history Historique complété (sans réponse si elle est vide ou refusée).
 * @property {boolean} [refused] Le fournisseur refuse de répondre.
 * @property {boolean} [truncated] Réponse coupée à la limite de longueur.
 * @property {boolean} [empty] Aucun texte reçu.
 * @property {Source[]} sources
 * @property {Usage} usage
 */

export {};
