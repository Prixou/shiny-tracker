// Réponses simulées de Claude et de Gemini (flux SSE), partagées par les tests de l'assistant.
import { vi } from 'vitest';

const HEADERS = { 'content-type': 'text/event-stream' };

const aborted = () => new DOMException('This operation was aborted', 'AbortError');

/**
 * Réponse en flux. `cut` : la connexion tombe après le dernier morceau (sinon le flux se termine normalement) ;
 * `signal` : la réponse reste ouverte jusqu'à l'arrêt demandé, comme avec un vrai fetch.
 */
export function streamed(chunks, { cut = false, signal = null } = {}) {
  if (!cut && !signal) return new Response(chunks.join(''), { status: 200, headers: HEADERS });
  const encoder = new TextEncoder();
  let i = 0;
  return new Response(new ReadableStream({
    pull(controller) {
      if (i < chunks.length) controller.enqueue(encoder.encode(chunks[i++]));
      else if (cut) controller.error(new TypeError('network error'));
      else if (signal.aborted) controller.error(aborted());
      else return new Promise(resolve => { signal.addEventListener('abort', () => { controller.error(aborted()); resolve(); }); });
      return undefined;
    }
  }), { status: 200, headers: HEADERS });
}

// « x-should-retry » : le SDK de Claude ne relance pas la requête (sinon chaque erreur prend plusieurs secondes).
export const jsonResponse = (body, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'x-should-retry': 'false' } });

/** Remplace fetch : la requête n° i reçoit `replies[i]` (la dernière sert ensuite). Renvoie les requêtes reçues. */
export function mockApi(...replies) {
  const calls = [];
  vi.stubGlobal('fetch', vi.fn(async (url, init) => {
    const body = init?.body ? JSON.parse(init.body) : null;
    calls.push({ url: String(url), headers: new Headers(init?.headers), body });
    const reply = replies[Math.min(calls.length, replies.length) - 1];
    return typeof reply === 'function' ? reply({ url: String(url), init, body }) : reply;
  }));
  return calls;
}

/* ---------- Claude ---------- */
export const ev = (type, data = {}) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;

export const messageStart = ({ model = 'claude-opus-5-5', usage = {}, container } = {}) => ev('message_start', {
  message: {
    id: 'msg_test', type: 'message', role: 'assistant', model, content: [], stop_reason: null, stop_sequence: null,
    ...(container ? { container: { id: container, expires_at: '2026-10-08T11:00:00Z' } } : {}),
    usage: { input_tokens: 1, output_tokens: 1, ...usage }
  }
});

/** Évènements d'un bloc de contenu : texte, appel d'outil (`json` : arguments bruts) ou bloc tel quel. */
export function block(index, b) {
  const start = content_block => ev('content_block_start', { index, content_block });
  const delta = d => ev('content_block_delta', { index, delta: d });
  const stop = ev('content_block_stop', { index });
  if (b.type === 'text') return start({ type: 'text', text: '' }) + delta({ type: 'text_delta', text: b.text }) + stop;
  if (b.type === 'thinking') return start({ type: 'thinking', thinking: '', signature: '' }) + delta({ type: 'signature_delta', signature: b.signature }) + stop;
  if (b.type === 'tool_use') {
    const partial_json = b.json ?? JSON.stringify(b.input ?? {});
    return start({ type: 'tool_use', id: b.id, name: b.name, input: {} }) + delta({ type: 'input_json_delta', partial_json }) + stop;
  }
  return start(b) + stop;
}

export const messageEnd = (stop_reason = 'end_turn', usage = {}) => ev('message_delta', { delta: { stop_reason, stop_sequence: null }, usage: { output_tokens: 1, ...usage } }) + ev('message_stop');

/** Message complet de Claude. */
export const claudeReply = (blocks, { stop = 'end_turn', model, usage = {}, container } = {}) => streamed([
  messageStart({ model, usage, container }), ...blocks.map((b, i) => block(i, b)), messageEnd(stop, usage)
]);
export const claudeText = (text, options) => claudeReply([{ type: 'text', text }], options);
export const claudeTool = (name, input = {}, options = {}) => claudeReply([{ type: 'tool_use', id: `toolu_${name}`, name, input, json: options.json }], { stop: 'tool_use', ...options });
export const claudeError = (type, message, status) => jsonResponse({ type: 'error', error: { type, message } }, status);

/* ---------- Gemini ---------- */
export const chunk = (parts, extra = {}) => `data: ${JSON.stringify({ candidates: [{ content: { role: 'model', parts }, ...(extra.finishReason ? { finishReason: extra.finishReason } : {}) }], ...(extra.usage ? { usageMetadata: extra.usage } : {}) })}\r\n\r\n`;
export const geminiText = (text, extra) => streamed([chunk([{ text }], extra)]);
export const geminiTool = (name, args = {}) => streamed([chunk([{ functionCall: { name, args } }])]);
export const geminiError = (code, message, status = 'ERROR') => jsonResponse({ error: { code, message, status } }, code);

/** Options de runTurn pour les tests : tout ce qui est reçu est noté dans `seen`. */
export function turnOptions(patch = {}) {
  const seen = { text: '', tools: [], restarts: 0, rounds: 0, progress: [] };
  return {
    seen,
    options: {
      apiKey: 'cle', model: 'claude-opus-5-5', system: 'sys', history: [], userText: 'Question ?',
      execTool: async name => ({ outil: name }),
      onText: t => { seen.text += t; },
      onTool: n => { seen.tools.push(n); },
      onRound: () => { seen.rounds++; },
      onRestart: () => { seen.restarts++; seen.text = ''; },
      onProgress: p => { seen.progress.push(p); },
      ...patch
    }
  };
}
