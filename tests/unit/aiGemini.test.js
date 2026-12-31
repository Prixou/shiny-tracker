import { describe, it, expect, vi, afterEach } from 'vitest';
import { runTurn, describeError, needsNewChat } from '../../src/services/ai/gemini.js';
import { chunk, geminiError, geminiText, geminiTool, mockApi, streamed, turnOptions } from './aiStreams.js';

afterEach(() => vi.unstubAllGlobals());

const run = async (patch = {}) => {
  const { seen, options } = turnOptions({ model: 'gemini-3.5-flash-lite', ...patch });
  return { res: await runTurn(options), seen };
};
const fail = async (patch = {}) => {
  const { seen, options } = turnOptions({ model: 'gemini-3.5-flash-lite', ...patch });
  const err = await runTurn(options).then(() => null, e => e);
  return { err, seen, text: describeError(err) };
};

describe('Gemini : fin de réponse', () => {
  it('blocage de sécurité : refus, jamais ajouté à l\'historique', async () => {
    mockApi(streamed([chunk([{ text: 'Début' }]), chunk([], { finishReason: 'PROHIBITED_CONTENT' })]));
    const { res } = await run();
    expect(res.refused).toBe(true);
    expect(res.history).toHaveLength(1);
  });

  it('question bloquée avant toute réponse : refus', async () => {
    mockApi(streamed([`data: ${JSON.stringify({ promptFeedback: { blockReason: 'SAFETY' } })}\r\n\r\n`]));
    expect((await run()).res.refused).toBe(true);
  });

  it('limite de longueur : réponse signalée comme coupée et gardée', async () => {
    mockApi(geminiText('Une phrase cou', { finishReason: 'MAX_TOKENS' }));
    const { res } = await run();
    expect(res.truncated).toBe(true);
    expect(res.history).toHaveLength(2);
  });

  it.each([
    ['rien', [chunk([], { finishReason: 'STOP' })]],
    ['réflexion seule', [chunk([{ text: 'je réfléchis', thought: true }], { finishReason: 'STOP' })]],
    ['appel mal formé', [chunk([], { finishReason: 'MALFORMED_FUNCTION_CALL' })]]
  ])('réponse vide (%s) : signalée, aucun message vide dans l\'historique', async (_, chunks) => {
    mockApi(streamed(chunks));
    const { res } = await run();
    expect(res.empty).toBe(true);
    expect(res.history).toHaveLength(1);
  });
});

describe('Gemini : outils et historique', () => {
  it('une erreur d\'outil est renvoyée au modèle', async () => {
    const calls = mockApi(geminiTool('infos_jeu', { jeu: 'z' }), geminiText('Corrigé.'));
    await run({ execTool: async () => { throw new Error('Jeu inconnu : z.'); } });
    expect(calls[1].body.contents[2].parts[0].functionResponse.response).toEqual({ error: 'Jeu inconnu : z.' });
  });

  it('dernier tour : la réponse est demandée sans outil, au lieu de dépenser le quota pour rien', async () => {
    const calls = mockApi(({ body }) => (body.toolConfig?.functionCallingConfig?.mode === 'NONE' ? geminiText('Conclusion.') : geminiTool('mes_chasses')));
    const { seen } = await run();
    expect(calls).toHaveLength(6);
    expect(seen.text).toBe('Conclusion.');
  });

  it('question restée sans réponse : réunie avec la suivante, les tours alternent toujours', async () => {
    const calls = mockApi(geminiText('ok'));
    const history = [{ role: 'user', parts: [{ text: 'Première question' }] }];
    const { res } = await run({ history, note: 'Info', userText: 'Suite' });
    expect(calls[0].body.contents).toEqual([{ role: 'user', parts: [{ text: 'Première question' }, { text: 'Info' }, { text: 'Suite' }] }]);
    // L'historique gardé, lui, est seulement complété.
    expect(res.history.slice(0, 1)).toEqual(history);
    expect(res.history).toHaveLength(3);
  });

  it('compte les requêtes (quota) et les jetons', async () => {
    const usage = { promptTokenCount: 1000, candidatesTokenCount: 50, thoughtsTokenCount: 30, cachedContentTokenCount: 400, totalTokenCount: 1080 };
    mockApi(geminiTool('mes_chasses'), geminiText('ok', { usage }));
    const { res, seen } = await run();
    expect(res.usage).toMatchObject({ requests: 2, input: 600, cacheRead: 400, output: 80, cost: null });
    expect(seen.progress).toHaveLength(2);
  });
});

describe('Gemini : messages d\'erreur', () => {
  it.each([
    [400, 'API key not valid. Please pass a valid API key.', /Clé Gemini refusée/],
    [401, 'Request had invalid authentication credentials. Expected OAuth 2 access token.', /Clé Gemini refusée/],
    [403, 'Generative Language API has not been used in project', /pas accès/],
    [404, 'models/x is not found for API version v1beta', /Modèle Gemini introuvable/],
    [429, 'Resource exhausted', /Quota gratuit atteint/],
    [500, 'An internal error has occurred', /réessaie/],
    [503, 'The model is overloaded. Please try again later.', /surchargé/],
    [400, 'User location is not supported for the API use.', /région/],
    [400, 'The input token count (1100000) exceeds the maximum number of tokens allowed (1048576).', /trop longue/],
    [400, 'Something odd happened', /nouvelle conversation|modèle/]
  ])('%i : dit quoi faire, sans anglais ni JSON (%s)', async (code, message, expected) => {
    mockApi(() => geminiError(code, message));
    const { text } = await fail();
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/[{}]|error|status/i);
  });

  it('connexion impossible, coupée ou arrêtée', async () => {
    mockApi(() => { throw new TypeError('Failed to fetch'); });
    expect((await fail()).text).toMatch(/Connexion impossible/);
    mockApi(() => streamed([chunk([{ text: 'Début' }])], { cut: true }));
    const cut = await fail();
    expect(cut.seen.text).toBe('Début');
    expect(cut.text).toMatch(/Connexion coupée/);
    mockApi(() => streamed([chunk([{ text: 'Début' }]), 'data: {"candidates": [']));
    expect((await fail()).text).toMatch(/Connexion coupée/);
    const ctl = new AbortController();
    mockApi(({ init }) => streamed([chunk([{ text: 'Début' }])], { signal: init.signal }));
    const stopped = await fail({ signal: ctl.signal, onText: () => ctl.abort() });
    expect(stopped.err).toBeTruthy();
    expect(stopped.text).toBe(null);
  });

  it('historique trop long : la prochaine question ouvre une nouvelle conversation', async () => {
    mockApi(() => geminiError(400, 'The input token count (2) exceeds the maximum number of tokens allowed (1).'));
    expect(needsNewChat((await fail()).err)).toBe('long');
  });
});
