// Forme d'un outil de l'assistant (voir index.js pour en ajouter un).

/**
 * Schéma JSON des arguments (sous-ensemble compris par Claude et Gemini).
 * @typedef {object} ToolSchema
 * @property {'object'} type
 * @property {Record<string, { type: 'string' | 'integer' | 'boolean' | 'array', description?: string, enum?: string[], items?: object }>} properties
 * @property {string[]} [required]
 */

/**
 * Carte affichée sous la réponse : chasse à lancer, modification à appliquer ou capture à enregistrer.
 * `way` : la façon de le chasser, comme sur sa fiche (« Poké Radar (chaîne 40) ») ; `confirmed` : l'app sait qu'il s'obtient
 * ainsi ; `evolveTo` : le Pokémon voulu, quand on chasse sa pré-évolution ; `versions` : les seules versions du jeu où il se
 * trouve ; `warnings` : à vérifier avant d'enregistrer.
 * `status`, `undoId` (son entrée d'annulation) et `madeId` (ce qu'elle a créé) sont ajoutés par l'écran une fois la carte
 * appliquée (voir features/assistant/cardStatus.js). `kept` : appliquée avant « Réessayer », elle reste affichée.
 * @typedef {({ type: 'hunt', key: string, evolveTo?: string, cfg: import('../../../domain/types.js').OddsConfig, way?: string,
 *     versions?: string[], confirmed?: boolean }
 *   | { type: 'change', kind: string, keys: string[], [extra: string]: unknown }
 *   | { type: 'capture', key: string, extra: Partial<import('../../../domain/types.js').Catch>, warnings: string[] })
 *   & { label: string | null, status?: 'done' | 'dismissed' | 'undone', undoId?: string, madeId?: string, kept?: boolean }} ToolAction
 */

/**
 * @typedef {object} ToolContext
 * @property {import('../../../domain/types.js').Snapshot} s État de l'app au moment de l'appel.
 * @property {(action: ToolAction) => void} onAction
 */

/**
 * @typedef {object} Tool
 * @property {string} name Identifiant vu par le modèle (snake_case, en français).
 * @property {string} description Quand et pourquoi l'appeler.
 * @property {ToolSchema} schema
 * @property {(args: Record<string, any>, ctx: ToolContext) => Promise<object>} run Renvoie un objet sérialisable ; lève une erreur lisible par le modèle.
 */

export {};
