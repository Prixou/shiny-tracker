// Consommation réelle d'une réponse : jetons renvoyés par le fournisseur, et coût quand le tarif du modèle est connu.
/** @import { Usage } from './types.js' */
import { countOf } from '../../lib/format.js';
import { CLAUDE_MODELS, WEB_SEARCH_PRICE } from './config.js';

/** @returns {Usage} */
export const emptyUsage = () => ({ requests: 0, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0, context: 0, cost: 0 });

/**
 * @param {Usage} a
 * @param {Usage} b
 * @returns {Usage}
 */
export const addUsage = (a, b) => ({
  requests: a.requests + b.requests,
  input: a.input + b.input,
  output: a.output + b.output,
  cacheRead: a.cacheRead + b.cacheRead,
  cacheWrite: a.cacheWrite + b.cacheWrite,
  searches: a.searches + b.searches,
  context: b.context || a.context,
  cost: a.cost == null || b.cost == null ? null : a.cost + b.cost
});

/** Jetons envoyés, cache compris. */
const sent = u => u.input + u.cacheRead + u.cacheWrite;

/**
 * @param {string} model
 * @param {Pick<Usage, 'input' | 'output' | 'cacheRead' | 'cacheWrite'>} u
 * @returns {number | null} Coût en dollars (null : tarif inconnu).
 */
function claudeCost(model, u) {
  const known = CLAUDE_MODELS.find(m => m.id === model);
  if (!known) return null;
  const { price } = known;
  const rate = price.long && sent(u) > price.long.above ? price.long : price;
  return (u.input * rate.input + u.cacheWrite * rate.cacheWrite + u.cacheRead * rate.cacheRead + u.output * rate.output) / 1e6;
}

/**
 * Consommation d'une requête à Claude. Avec des recherches web, ou si un autre modèle prend le relais, elle regroupe
 * plusieurs envois (`iterations`) : chacun est payé au tarif de son modèle, et le dernier donne la taille de la
 * conversation. Les totaux de l'API ne comptent pas l'essai du modèle relayé.
 * @param {{ model: string, usage: any }} message
 * @returns {Usage}
 */
export function claudeUsage({ model, usage }) {
  const searches = usage?.server_tool_use?.web_search_requests || 0;
  const sends = usage?.iterations?.length ? usage.iterations : [usage];
  return sends.map(t => {
    const u = {
      input: t?.input_tokens || 0,
      output: t?.output_tokens || 0,
      cacheRead: t?.cache_read_input_tokens || 0,
      cacheWrite: t?.cache_creation_input_tokens || 0
    };
    return { ...emptyUsage(), ...u, context: sent(u), cost: claudeCost(t?.model || model, u) };
  }).reduce(addUsage, { ...emptyUsage(), requests: 1, searches, cost: searches * WEB_SEARCH_PRICE });
}

/**
 * Consommation d'une requête à Gemini (offre gratuite : pas de coût).
 * @param {any} meta `usageMetadata` du dernier morceau reçu.
 * @returns {Usage}
 */
export function geminiUsage(meta) {
  const cacheRead = meta?.cachedContentTokenCount || 0;
  const all = (meta?.promptTokenCount || 0) + (meta?.toolUsePromptTokenCount || 0);
  return {
    requests: 1,
    input: Math.max(0, all - cacheRead),
    output: (meta?.candidatesTokenCount || 0) + (meta?.thoughtsTokenCount || 0),
    cacheRead,
    cacheWrite: 0,
    searches: 0,
    context: all,
    cost: null
  };
}

/** Au-delà, une nouvelle conversation revient nettement moins cher : tout l'historique est renvoyé à chaque question. */
const LONG_CONTEXT = 60_000;

const fmtCost = n => (n < 0.001 ? '<\u00a00,001\u00a0$' : `≈\u00a0${n.toLocaleString('fr-FR', { minimumFractionDigits: n < 0.1 ? 3 : 2, maximumFractionDigits: n < 0.1 ? 3 : 2 })}\u00a0$`);

/**
 * Consommation affichée sous une réponse : « 3 requêtes · 12 400 jetons · ≈ 0,042 $ · 2 recherches web ».
 * @param {Usage | null | undefined} u
 * @returns {{ text: string, long: boolean } | null} `long` : conseiller une nouvelle conversation.
 */
export function describeUsage(u) {
  const tokens = u ? sent(u) + u.output : 0;
  if (!tokens) return null;
  return {
    text: [
      countOf(u.requests, 'requêtes'),
      countOf(tokens, 'jetons'),
      u.cost != null && fmtCost(u.cost),
      u.searches > 0 && (u.searches > 1 ? `${u.searches} recherches web` : '1 recherche web')
    ].filter(Boolean).join(' · '),
    long: u.context > LONG_CONTEXT
  };
}
