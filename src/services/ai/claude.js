// Connexion à Claude (API Anthropic) depuis le navigateur, avec la clé de l'utilisateur.
/** @import { TurnOptions, TurnResult } from './types.js' */
import Anthropic from '@anthropic-ai/sdk';
import { AssistantError, LOST_CONNECTION } from './errors.js';
import { isBadToolJson } from './claudeErrors.js';
import { userMessage } from './messages.js';
import { claudeTools, isHaiku } from './toolset.js';
import { addUsage, claudeUsage, emptyUsage } from './usage.js';

export { describeError, needsNewChat } from './claudeErrors.js';

const MAX_ROUNDS = 8;
const MAX_JSON_RETRIES = 2;

const client = apiKey => new Anthropic({ apiKey, dangerouslyAllowBrowser: true, maxRetries: 2 });

/** Sources citées (ou, à défaut, trouvées) par la recherche web dans un message. */
function collectSources(content, into) {
  for (const block of content) {
    if (block.type === 'text') {
      for (const c of block.citations || []) if (c.url) into.set(c.url, c.title || null);
    }
  }
  if (!into.size) {
    for (const block of content) {
      if (block.type === 'web_search_tool_result' && Array.isArray(block.content)) {
        for (const r of block.content.slice(0, 4)) if (r.url) into.set(r.url, r.title || null);
      }
    }
  }
}

/**
 * Refus en cours de réponse, puis relais par un autre modèle (bloc « fallback ») : du premier, on ne renvoie que ce que
 * le second a lu, le texte et les recherches web terminées.
 */
function withoutDeclined(content) {
  const last = content.findLastIndex(b => b.type === 'fallback');
  if (last < 0) return content;
  const answered = new Set(content.map(b => b.tool_use_id).filter(Boolean));
  return content.filter((b, i) => i >= last || b.type === 'text' || b.type === 'fallback' || b.tool_use_id || (b.type === 'server_tool_use' && answered.has(b.id)));
}

const hasText = content => content.some(b => b.type === 'text' && b.text.trim());

/**
 * Une question : envoie l'historique (format Anthropic, jamais modifié, seulement complété), exécute les outils
 * demandés et recommence jusqu'à la réponse finale.
 * @param {TurnOptions} options
 * @returns {Promise<TurnResult>}
 */
export async function runTurn({ apiKey, model, system, history, userText, note = null, execTool, onText, onTool, onRound, onRestart, onProgress, signal, webSearch = false }) {
  const anthropic = client(apiKey);
  const tools = claudeTools(model, webSearch);
  const messages = [...history, userMessage('claude', userText, note)];
  const sources = new Map();
  let usage = emptyUsage();
  const progress = () => ({ usage, sources: [...sources].map(([url, title]) => ({ url, title })) });
  // Une réponse coupée compte aussi : ce qui a été envoyé est facturé.
  const count = message => {
    if (!message) return;
    usage = addUsage(usage, claudeUsage(message));
    collectSources(message.content, sources);
    onProgress?.(progress());
  };

  const ask = async params => {
    for (let attempt = 0; ; attempt++) {
      const stream = anthropic.beta.messages.stream(params, { signal });
      let live = true;
      stream.on('text', delta => { if (live) onText(delta); });
      // Les outils web s'exécutent côté serveur : on l'indique dès le début du bloc.
      stream.on('streamEvent', event => {
        if (live && event.type === 'content_block_start' && event.content_block.type === 'server_tool_use') onTool(event.content_block.name);
      });
      try {
        const message = await stream.finalMessage();
        count(message);
        return message;
      } catch (err) {
        live = false;
        count(stream.currentMessage);
        // Même erreur du SDK pour une connexion impossible et pour une réponse interrompue : seul son début les distingue.
        if (stream.currentMessage && err instanceof Anthropic.APIConnectionError) throw new AssistantError(LOST_CONNECTION);
        if (!isBadToolJson(err) || attempt >= MAX_JSON_RETRIES) throw err;
        stream.abort();
        onRestart?.();
      }
    }
  };

  /** @type {string | null} */
  let container = null;
  for (let round = 0; round < MAX_ROUNDS; round++) {
    onRound?.(round);
    // Dernière requête : sans outil, pour conclure avec ce qui a déjà été trouvé.
    const conclude = round === MAX_ROUNDS - 1 && messages.at(-1).role === 'user';
    const message = await ask({
      model,
      max_tokens: 16000,
      system,
      tools,
      messages: [...messages],
      cache_control: { type: /** @type {const} */ ('ephemeral') }, // met en cache le début de la conversation
      output_config: { effort: /** @type {const} */ ('medium') },
      ...(container ? { container } : {}),
      ...(conclude ? { tool_choice: { type: /** @type {const} */ ('none') } } : {}),
      ...(isHaiku(model) ? {} : { betas: ['server-side-fallback-2026-07-01'], fallbacks: /** @type {const} */ ('default') })
    });
    container = message.container?.id ?? container;
    if (message.stop_reason === 'refusal') return { history: messages, refused: true, ...progress() };

    const content = withoutDeclined(message.content);
    if (message.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content });
      continue;
    }
    const cut = message.stop_reason === 'max_tokens' || message.stop_reason === 'model_context_window_exceeded';
    const calls = content.filter(b => b.type === 'tool_use');
    if (!calls.length) {
      // Un message sans texte n'est pas gardé : l'API le refuserait à la question suivante.
      if (!hasText(content)) return { history: messages, empty: true, ...progress() };
      return { history: [...messages, { role: 'assistant', content }], truncated: cut, ...progress() };
    }
    if (cut) throw new AssistantError('Réponse coupée pendant une consultation de l\'app\u00a0: réessaie avec une question plus simple.');

    messages.push({ role: 'assistant', content });
    const results = await Promise.all(calls.map(async call => {
      onTool(call.name);
      try {
        const output = await execTool(call.name, call.input);
        return { type: 'tool_result', tool_use_id: call.id, content: JSON.stringify(output) };
      } catch (e) {
        return { type: 'tool_result', tool_use_id: call.id, is_error: true, content: e.message };
      }
    }));
    messages.push({ role: 'user', content: results });
  }
  throw new AssistantError('Trop de recherches pour cette question\u00a0: pose-la autrement, ou demande une réponse plus courte.');
}

/** Famille d'un modèle (« opus », « haiku »…) lue dans son identifiant, quand l'API ne la donne pas. */
const lineOf = id => id.match(/^claude-(?:\d+-)*([a-z]+)/)?.[1] || null;

/**
 * Modèles Claude utilisables avec cette clé, du plus récent au plus ancien. Vérifie la clé au passage.
 * @param {string} apiKey
 * @returns {Promise<Array<{ id: string, name: string, line: string }>>}
 */
export async function listModels(apiKey) {
  const models = [];
  for await (const m of client(apiKey).models.list({ limit: 100 })) {
    const line = m.line === undefined ? lineOf(m.id) : m.line;
    if (!line || (m.lifecycle && m.lifecycle !== 'active') || m.capabilities?.effort?.supported === false) continue;
    models.push({ id: m.id, name: m.display_name || m.id, line, at: Date.parse(m.created_at) || 0 });
  }
  return models.sort((a, b) => b.at - a.at).map(({ id, name, line }) => ({ id, name, line }));
}
