// Conversation avec l'assistant : historique envoyé au modèle, messages affichés, reprise après un arrêt ou une
// coupure. Logique pure ; sa copie sur l'appareil est dans chatStorage.js, l'écran dans features/assistant/useChat.js.
/** @import { Source, TurnResult, Usage } from './types.js' */
/** @import { ToolAction } from './tools/types.js' */
/** @import { StateLine } from './context.js' */
import { uid } from '../../lib/id.js';
import { PROVIDERS } from './config.js';
import { fingerprints, stateNote } from './context.js';
import { replyMessage, userMessage } from './messages.js';

/** Taille de l'historique (en caractères) au-delà de laquelle une nouvelle conversation s'ouvre. */
export const MAX_NATIVE = 1_000_000;
const MAX_ITEMS = 200;

/**
 * Message affiché.
 * @typedef {object} Item
 * @property {'user' | 'assistant' | 'note'} role
 * @property {string} text
 * @property {string} [id] Réponses seulement.
 * @property {boolean} [pending] Réponse en cours.
 * @property {string | null} [tool] Outil en cours d'utilisation.
 * @property {ToolAction[]} [actions] Cartes proposées.
 * @property {string | null} [error]
 * @property {'truncated' | 'empty' | 'refused' | 'stopped' | 'closed' | null} [end] Fin anormale (« closed » : app fermée).
 * @property {Source[]} [sources]
 * @property {Usage} [usage]
 */

/**
 * À qui on parle, et avec quels outils : un changement ouvre une nouvelle conversation.
 * @typedef {{ provider: string, model: string, webSearch: boolean, tools: string }} Target
 */

/**
 * @typedef {Target & {
 *   system: string,
 *   sent: Record<string, string>,
 *   native: any[],
 *   items: Item[],
 *   cut?: boolean,
 *   full?: 'long' | 'stale',
 *   before?: { native: number, sent: Record<string, string>, cut?: boolean }
 * }} Chat
 * `system` : instructions, figées ; `sent` : empreintes de l'état déjà donné au modèle ; `native` : historique au format
 * du fournisseur ; `cut` : la dernière réponse a été interrompue ; `full` : la prochaine question ouvre une nouvelle
 * conversation ; `before` : où revenir pour reposer la dernière question.
 */

const RENEWED = {
  settings: t => `Nouvelle conversation avec ${PROVIDERS[t.provider].name}`,
  tools: () => 'Nouvelle conversation\u00a0: l\'assistant a été mis à jour',
  stale: () => 'Nouvelle conversation\u00a0: la précédente ne pouvait plus continuer',
  long: () => 'Nouvelle conversation\u00a0: la précédente était trop longue'
};

/**
 * Pourquoi la prochaine question doit ouvrir une nouvelle conversation (null : l'actuelle continue).
 * @param {Chat | null} chat
 * @param {Target} target
 * @returns {'first' | 'settings' | 'tools' | 'stale' | 'long' | null}
 */
export function renewReason(chat, target) {
  if (!chat) return 'first';
  if (chat.provider !== target.provider || chat.model !== target.model || !!chat.webSearch !== target.webSearch) return 'settings';
  if (chat.tools !== target.tools) return 'tools';
  if (chat.full) return chat.full;
  return JSON.stringify(chat.native).length > MAX_NATIVE ? 'long' : null;
}

/**
 * Conversation où poser la prochaine question : l'actuelle, ou une nouvelle (les messages affichés restent).
 * @param {Chat | null} chat
 * @param {Target} target
 * @param {{ lines: StateLine[], system: () => string }} context
 * @returns {Chat}
 */
export function openChat(chat, target, { lines, system }) {
  const reason = renewReason(chat, target);
  if (!reason) return chat;
  /** @type {Item[]} */
  const items = chat?.items.length && reason !== 'first' ? [...chat.items, { role: 'note', text: RENEWED[reason](target) }] : [];
  return { ...target, system: system(), sent: fingerprints(lines), native: [], items };
}

/**
 * Pose une question : elle entre tout de suite dans l'historique, avec ce qui a changé dans l'app.
 * @param {Chat} chat
 * @param {string} text
 * @param {StateLine[]} lines État actuel de l'app.
 * @param {ToolAction[]} [kept] Cartes déjà appliquées, quand la question est reposée (voir `rewind`).
 * @returns {{ chat: Chat, id: string, note: string | null, history: any[] }} `history` : ce qui précède la question.
 */
export function startTurn(chat, text, lines, kept = []) {
  const id = uid();
  const note = stateNote(chat.sent, lines, { cut: chat.cut });
  /** @type {Item[]} */
  const items = [...chat.items, { role: 'user', text }, { role: 'assistant', id, text: '', actions: kept, pending: true }];
  return {
    id,
    note,
    history: chat.native,
    chat: {
      ...chat,
      before: { native: chat.native.length, sent: chat.sent, cut: chat.cut },
      sent: fingerprints(lines),
      cut: false,
      native: [...chat.native, userMessage(chat.provider, text, note)],
      items: items.slice(-MAX_ITEMS)
    }
  };
}

const findItem = (chat, id) => chat?.items.find(it => it.id === id);

/**
 * @param {Chat | null} chat
 * @param {string} id
 * @param {Partial<Item> | ((item: Item) => Partial<Item>)} patch
 * @returns {Chat | null}
 */
export const patchItem = (chat, id, patch) => (findItem(chat, id)
  ? { ...chat, items: chat.items.map(it => (it.id === id ? { ...it, ...(typeof patch === 'function' ? patch(it) : patch) } : it)) }
  : chat);

/**
 * Réponse complète. Refusée, la question sort de l'historique : elle ferait refuser les suivantes. Sans texte mais avec
 * une carte, c'est une réponse comme une autre.
 * @param {Chat | null} chat
 * @param {string} id
 * @param {TurnResult} res
 * @param {string} text
 * @returns {Chat | null}
 */
export function finishTurn(chat, id, res, text) {
  const item = findItem(chat, id);
  if (!item?.pending) return chat;
  const { before } = chat;
  const next = res.refused
    ? { ...chat, native: chat.native.slice(0, before.native), sent: before.sent, cut: before.cut }
    : { ...chat, native: res.history };
  return patchItem(next, id, {
    text, pending: false, tool: null, usage: res.usage,
    sources: res.sources.length ? res.sources : undefined,
    end: res.refused ? 'refused' : res.empty && !item.actions?.some(a => !a.kept) ? 'empty' : res.truncated ? 'truncated' : null
  });
}

/**
 * Réponse arrêtée ou coupée : la question et le texte déjà reçu restent dans l'historique, pour pouvoir continuer.
 * @param {Chat | null} chat
 * @param {string} id
 * @param {{ text?: string, end?: Item['end'], error?: string | null, full?: 'long' | 'stale' | null }} [how]
 * @returns {Chat | null}
 */
export function cutTurn(chat, id, { text = findItem(chat, id)?.text, end = null, error = null, full = null } = {}) {
  if (!findItem(chat, id)?.pending) return chat;
  const partial = text.trim();
  const next = { ...chat, cut: !!partial, native: partial ? [...chat.native, replyMessage(chat.provider, partial)] : chat.native };
  if (full) next.full = full;
  return patchItem(next, id, { text, pending: false, tool: null, end, error });
}

/**
 * Retour avant la dernière question, pour la reposer (« Réessayer »). Ce qui a déjà été appliqué reste affiché : `kept`.
 * @param {Chat | null} chat
 * @returns {{ chat: Chat, text: string, kept: ToolAction[] } | null}
 */
export function rewind(chat) {
  const last = chat?.items.findLastIndex(it => it.role === 'user') ?? -1;
  if (last < 0 || !chat.before) return null;
  const { before, ...rest } = chat;
  return {
    text: chat.items[last].text,
    kept: chat.items.slice(last).flatMap(it => it.actions || []).filter(a => a.status === 'done').map(a => ({ ...a, kept: true })),
    chat: { ...rest, native: chat.native.slice(0, before.native), sent: before.sent, cut: before.cut, items: chat.items.slice(0, last) }
  };
}
