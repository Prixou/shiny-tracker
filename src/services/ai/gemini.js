// Connexion à Gemini (API Google) depuis le navigateur, avec la clé gratuite de l'utilisateur.
/** @import { TurnOptions, TurnResult } from './types.js' */
import { GoogleGenAI, ApiError, FunctionCallingConfigMode } from '@google/genai';
import { AssistantError, LOST_CONNECTION } from './errors.js';
import { isAbort } from './geminiErrors.js';
import { userMessage } from './messages.js';
import { geminiTools } from './toolset.js';
import { addUsage, emptyUsage, geminiUsage } from './usage.js';

export { describeError, needsNewChat } from './geminiErrors.js';

const MAX_ROUNDS = 6; // chaque tour compte dans le quota quotidien gratuit
const BLOCKED = new Set(['SAFETY', 'PROHIBITED_CONTENT', 'BLOCKLIST', 'SPII', 'RECITATION']);

/** Modèles Flash utilisables avec cette clé, du plus économe en quota au plus puissant. */
export async function listModels(apiKey) {
  const ai = new GoogleGenAI({ apiKey });
  const pager = await ai.models.list({ config: { pageSize: 100 } });
  const names = [];
  for await (const m of pager) {
    const id = (m.name || '').replace(/^models\//, '');
    if (!/^gemini-.*flash/.test(id) || /image|tts|audio|live|embedding|exp/.test(id)) continue;
    if (m.supportedActions && !m.supportedActions.includes('generateContent')) continue;
    names.push({ id, name: m.displayName || id, preview: /preview/.test(id), lite: /lite/.test(id) });
  }
  const version = id => parseFloat((id.match(/gemini-(\d+(?:\.\d+)?)/) || [])[1]) || 0;
  return names.sort((a, b) => (b.lite - a.lite) || (a.preview - b.preview) || version(b.id) - version(a.id) || a.id.localeCompare(b.id));
}

/** Tours alternés, comme l'API les attend : une question restée sans réponse est réunie avec la suivante. */
const alternate = contents => contents.reduce((turns, c) => {
  const last = turns.at(-1);
  if (last?.role === 'user' && c.role === 'user') turns[turns.length - 1] = { ...last, parts: [...last.parts, ...c.parts] };
  else turns.push(c);
  return turns;
}, []);

/**
 * Une question. L'historique (format Gemini) est seulement complété, jamais réécrit.
 * @param {TurnOptions} options
 * @returns {Promise<TurnResult>}
 */
export async function runTurn({ apiKey, model, system, history, userText, note = null, execTool, onText, onTool, onRound, onProgress, signal }) {
  const ai = new GoogleGenAI({ apiKey });
  const contents = [...history, userMessage('gemini', userText, note)];
  let usage = emptyUsage();
  const sources = [];

  for (let round = 0; round < MAX_ROUNDS; round++) {
    onRound?.(round);
    // Dernière requête : sans outil, pour conclure avec ce qui a déjà été trouvé.
    const conclude = round === MAX_ROUNDS - 1;
    const stream = await ai.models.generateContentStream({
      model,
      contents: alternate(contents),
      config: {
        systemInstruction: system,
        tools: [{ functionDeclarations: geminiTools }],
        ...(conclude ? { toolConfig: { functionCallingConfig: { mode: FunctionCallingConfigMode.NONE } } } : {}),
        maxOutputTokens: 8192,
        abortSignal: signal
      }
    });
    // Les parties sont conservées telles quelles (signatures de réflexion comprises).
    const parts = [];
    let blocked = false;
    let truncated = false;
    let meta = null;
    try {
      for await (const chunk of stream) {
        const cand = chunk.candidates?.[0];
        if (chunk.promptFeedback?.blockReason || BLOCKED.has(cand?.finishReason)) blocked = true;
        if (cand?.finishReason === 'MAX_TOKENS') truncated = true;
        if (chunk.usageMetadata) meta = chunk.usageMetadata;
        for (const part of cand?.content?.parts || []) {
          parts.push(part);
          if (part.text && !part.thought) onText(part.text);
        }
      }
    } catch (err) {
      if (err instanceof ApiError || isAbort(err)) throw err;
      throw new AssistantError(LOST_CONNECTION, { cause: err });
    } finally {
      usage = addUsage(usage, geminiUsage(meta));
      onProgress?.({ usage, sources });
    }
    if (blocked) return { history: contents, refused: true, sources, usage };

    const calls = parts.filter(p => p.functionCall).map(p => p.functionCall);
    if (!calls.length) {
      // Une réponse sans texte n'est pas gardée : la suite repart de la question.
      if (!parts.some(p => p.text?.trim() && !p.thought)) return { history: contents, empty: true, sources, usage };
      return { history: [...contents, { role: 'model', parts }], truncated, sources, usage };
    }

    contents.push({ role: 'model', parts });
    const results = await Promise.all(calls.map(async call => {
      onTool(call.name);
      let response;
      try {
        response = { output: await execTool(call.name, call.args || {}) };
      } catch (e) {
        response = { error: e.message };
      }
      return { functionResponse: { ...(call.id ? { id: call.id } : {}), name: call.name, response } };
    }));
    contents.push({ role: 'user', parts: results });
  }
  throw new AssistantError('Trop de recherches pour cette question\u00a0: pose-la autrement, ou demande une réponse plus courte.');
}
