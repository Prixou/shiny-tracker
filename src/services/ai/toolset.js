// Outils réellement envoyés aux modèles : ceux de l'app (tools/) et, avec Claude, la recherche web.
import { TOOL_DEFS } from './tools/index.js';
import { fingerprint } from './fingerprint.js';

/** Haiku : ni relais par un autre modèle en cas de refus, ni outils web récents. */
export const isHaiku = model => /haiku/.test(model);

const claudeAppTools = TOOL_DEFS.map(t => ({
  name: t.name,
  description: t.description,
  input_schema: t.schema,
  eager_input_streaming: true // les arguments arrivent au fil de l'eau ; on les valide avant d'exécuter l'outil
}));

export const geminiTools = TOOL_DEFS.map(t => ({ name: t.name, description: t.description, parametersJsonSchema: t.schema }));

// Recherche et lecture web, exécutées par Anthropic (≈ 0,01 $ par recherche). Appelées directement (« direct »), elles
// comptent toutes dans `max_uses`, d'une requête à l'autre : 3 recherches au plus par question. Lancées par le code de
// filtrage de Claude, celles des requêtes précédentes ne compteraient pas.
function webTools(model) {
  const recent = !isHaiku(model);
  const search = recent
    ? { type: /** @type {const} */ ('web_search_20260209'), name: /** @type {const} */ ('web_search'), allowed_callers: [/** @type {const} */ ('direct')] }
    : { type: /** @type {const} */ ('web_search_20250305'), name: /** @type {const} */ ('web_search') };
  const fetch = recent
    ? { type: /** @type {const} */ ('web_fetch_20260209'), name: /** @type {const} */ ('web_fetch'), allowed_callers: [/** @type {const} */ ('direct')] }
    : { type: /** @type {const} */ ('web_fetch_20250910'), name: /** @type {const} */ ('web_fetch') };
  return [
    { ...search, max_uses: 3, user_location: { type: /** @type {const} */ ('approximate'), country: 'FR', timezone: 'Europe/Paris' } },
    { ...fetch, max_uses: 3, max_content_tokens: 8000 }
  ];
}

/**
 * Outils envoyés à Claude. Ils ne doivent pas changer pendant une conversation : l'historique serait refusé.
 * @param {string} model
 * @param {boolean} webSearch
 */
export const claudeTools = (model, webSearch) => (webSearch ? [...claudeAppTools, ...webTools(model)] : claudeAppTools);

/**
 * Empreinte des outils (noms, descriptions, schémas) : si elle a changé depuis le début de la conversation
 * (mise à jour de l'app), il faut en ouvrir une nouvelle.
 * @param {{ provider: string, model: string, webSearch: boolean }} target
 * @returns {string}
 */
export const toolsFingerprint = ({ provider, model, webSearch }) => fingerprint(JSON.stringify(provider === 'claude' ? claudeTools(model, webSearch) : geminiTools));
