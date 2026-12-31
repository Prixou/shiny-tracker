import { describe, it, expect, vi, afterEach } from 'vitest';
import { runTurn, describeError, needsNewChat, listModels } from '../../src/services/ai/claude.js';
import { describeUsage } from '../../src/services/ai/usage.js';
import { block, claudeError, claudeReply, claudeText, claudeTool, ev, jsonResponse, messageEnd, messageStart, mockApi, streamed, turnOptions } from './aiStreams.js';

afterEach(() => vi.unstubAllGlobals());

const run = async (patch = {}) => {
  const { seen, options } = turnOptions(patch);
  const res = await runTurn(options);
  return { res, seen };
};
const fail = async (patch = {}) => {
  const { seen, options } = turnOptions(patch);
  const err = await runTurn(options).then(() => null, e => e);
  return { err, seen, text: describeError(err) };
};

describe('Claude : reprise d\'une réponse', () => {
  it('pause_turn : la réponse est renvoyée telle quelle, sans message ajouté, avec le conteneur et les mêmes outils', async () => {
    const search = [
      { type: 'text', text: 'Je cherche.' },
      { type: 'server_tool_use', id: 'srv_1', name: 'web_search', input: { query: 'raid shiny' } }
    ];
    const calls = mockApi(claudeReply(search, { stop: 'pause_turn', container: 'ctr_1' }), claudeText('Voilà.'));
    const { res, seen } = await run({ webSearch: true });
    expect(calls).toHaveLength(2);
    expect(calls[0].body.container).toBeUndefined();
    expect(calls[1].body.container).toBe('ctr_1');
    expect(calls[1].body.messages).toHaveLength(2);
    expect(calls[1].body.messages[1]).toMatchObject({ role: 'assistant', content: search });
    expect(calls[1].body.tools).toEqual(calls[0].body.tools);
    expect(seen.tools).toEqual(['web_search']);
    expect(res.history).toHaveLength(3);
  });

  it('arguments d\'outil illisibles : le même tour est relancé et son texte effacé, pas répété', async () => {
    const broken = () => claudeReply([{ type: 'text', text: 'Je regarde.' }, { type: 'tool_use', id: 't1', name: 'mes_chasses', json: '{"limite": }' }], { stop: 'tool_use' });
    const calls = mockApi(broken, claudeTool('mes_chasses'), claudeText('Rien en cours.'));
    const { res, seen } = await run();
    expect(calls).toHaveLength(3);
    expect(calls[1].body.messages).toEqual(calls[0].body.messages);
    expect(seen.restarts).toBe(1);
    expect(seen.text).toBe('Rien en cours.');
    expect(res.history).toHaveLength(4);
  });

  it('arguments toujours illisibles : deux relances au plus, puis un message clair', async () => {
    const calls = mockApi(() => claudeTool('mes_chasses', {}, { json: '{"limite": }' }));
    const { text } = await fail();
    expect(calls).toHaveLength(3);
    expect(text).toMatch(/réessaie/);
    expect(text).not.toMatch(/JSON|parse/);
  });

  it.each([
    ['connexion perdue', { cut: true }],
    ['réponse terminée sans sa fin', { cut: false }]
  ])('%s en cours de réponse : une seule requête, un message clair', async (_, options) => {
    const calls = mockApi(() => streamed([messageStart(), ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }), ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: 'Le début' } })], options));
    const { text, seen } = await fail();
    expect(calls).toHaveLength(1);
    expect(seen.text).toBe('Le début');
    expect(seen.restarts).toBe(0);
    expect(text).toMatch(/Connexion coupée/);
  });

  it('arrêt demandé : aucune erreur à afficher', async () => {
    const ctl = new AbortController();
    mockApi(({ init }) => streamed([messageStart(), block(0, { type: 'text', text: 'Début' })], { signal: init.signal }));
    const { err, text } = await fail({ signal: ctl.signal, onText: () => ctl.abort() });
    expect(err).toBeTruthy();
    expect(text).toBe(null);
  });
});

describe('Claude : outils', () => {
  it('une erreur d\'outil est renvoyée au modèle, qui peut se corriger', async () => {
    const calls = mockApi(claudeTool('infos_jeu', { jeu: 'z' }), claudeText('Corrigé.'));
    const { res } = await run({ execTool: async () => { throw new Error('Jeu inconnu : z.'); } });
    expect(calls[1].body.messages[2].content[0]).toEqual({ type: 'tool_result', tool_use_id: 'toolu_infos_jeu', is_error: true, content: 'Jeu inconnu : z.' });
    expect(res.empty).toBeFalsy();
  });

  it('dernier tour : la réponse est demandée sans outil, au lieu de tout perdre', async () => {
    const calls = mockApi(({ body }) => (body.tool_choice?.type === 'none' ? claudeText('Voici ma conclusion.') : claudeTool('mes_chasses')));
    const { res, seen } = await run();
    expect(calls.length).toBeLessThanOrEqual(8);
    expect(calls.slice(0, -1).every(c => !c.body.tool_choice)).toBe(true);
    expect(calls.at(-1).body.tools).toEqual(calls[0].body.tools);
    expect(seen.text).toBe('Voici ma conclusion.');
    expect(res.history.at(-1).role).toBe('assistant');
  });

  it('recherche web : 3 au plus par question, comptées par l\'API d\'une requête à l\'autre', async () => {
    const calls = mockApi(claudeTool('mes_chasses'), claudeText('ok'));
    await run({ webSearch: true });
    const web = calls[0].body.tools.filter(t => /^web_/.test(t.name));
    expect(web.map(t => t.max_uses)).toEqual([3, 3]);
    // Sans appel direct, les recherches des requêtes précédentes ne sont pas décomptées.
    expect(web.every(t => t.allowed_callers.join() === 'direct')).toBe(true);
    // Les outils ne changent jamais d'une requête à l'autre : l'historique de Claude serait refusé.
    expect(calls[1].body.tools).toEqual(calls[0].body.tools);
  });

  it('un autre modèle a pris le relais en cours de réponse : ce qu\'il n\'a pas lu n\'est pas renvoyé', async () => {
    const calls = mockApi(claudeReply([
      { type: 'thinking', signature: 's1' },
      { type: 'text', text: 'Début. ' },
      { type: 'tool_use', id: 'avant', name: 'mes_chasses' },
      { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: 'claude-opus-4-8' } },
      { type: 'tool_use', id: 'apres', name: 'captures_recentes' }
    ], { stop: 'tool_use' }), claudeText('Fin.'));
    const { seen } = await run();
    expect(calls[1].body.messages[1].content.map(b => b.id || b.type)).toEqual(['text', 'fallback', 'apres']);
    expect(calls[1].body.messages[2].content.map(b => b.tool_use_id)).toEqual(['apres']);
    expect(seen.tools).toEqual(['captures_recentes']);
  });
});

describe('Claude : fin de réponse', () => {
  it.each(['max_tokens', 'model_context_window_exceeded'])('réponse coupée (%s) : signalée et gardée', async stop => {
    mockApi(claudeText('Une phrase cou', { stop }));
    const { res } = await run();
    expect(res.truncated).toBe(true);
    expect(res.history).toHaveLength(2);
  });

  it.each([
    ['rien', []],
    ['réflexion seule', [{ type: 'thinking', signature: 's' }]],
    ['texte vide', [{ type: 'text', text: ' \n' }]]
  ])('réponse vide (%s) : signalée, aucun message vide dans l\'historique', async (_, blocks) => {
    mockApi(claudeReply(blocks));
    const { res } = await run();
    expect(res.empty).toBe(true);
    expect(res.history).toEqual([{ role: 'user', content: 'Question ?' }]);
  });

  it('informations de l\'app : dans un bloc à part, avant la question', async () => {
    const calls = mockApi(claudeText('ok'));
    await run({ note: 'Nous sommes le 1 janvier.' });
    expect(calls[0].body.messages[0].content).toEqual([{ type: 'text', text: 'Nous sommes le 1 janvier.' }, { type: 'text', text: 'Question ?' }]);
  });
});

describe('Claude : consommation', () => {
  const usage = { input_tokens: 1000, cache_creation_input_tokens: 2000, cache_read_input_tokens: 10000, output_tokens: 500 };

  it('additionne les jetons et le coût de chaque requête, recherches web comprises', async () => {
    mockApi(claudeTool('mes_chasses', {}, { usage }), claudeText('ok', { usage: { ...usage, server_tool_use: { web_search_requests: 2, web_fetch_requests: 0 } } }));
    const { res, seen } = await run();
    expect(res.usage).toMatchObject({ requests: 2, input: 2000, cacheWrite: 4000, cacheRead: 20000, output: 1000, searches: 2 });
    // Son tarif, par million de jetons : 4 $ en entrée, 5 $ en écriture du cache, 0,20 $ en lecture, 20 $ en sortie ; et 0,01 $ par recherche.
    expect(res.usage.cost).toBeCloseTo(0.008 + 0.02 + 0.004 + 0.02 + 0.02, 6);
    expect(seen.progress).toHaveLength(2);
  });

  /** Un envoi au modèle parmi ceux d'une même requête, comme l'API les détaille. */
  const sending = (patch = {}) => ({ type: 'message', model: 'claude-opus-5-5', input_tokens: 0, output_tokens: 0, cache_read_input_tokens: 0, cache_creation_input_tokens: 0, ...patch });

  it('recherches web : tous les envois comptent, mais seul le dernier donne la taille de la conversation', async () => {
    const iterations = Array.from({ length: 4 }, () => sending({ input_tokens: 1000, cache_read_input_tokens: 20000, output_tokens: 100 }));
    mockApi(claudeText('ok', { usage: { input_tokens: 4000, cache_read_input_tokens: 80000, output_tokens: 400, server_tool_use: { web_search_requests: 3, web_fetch_requests: 0 }, iterations } }));
    const { res } = await run();
    expect(res.usage).toMatchObject({ requests: 1, input: 4000, cacheRead: 80000, output: 400, searches: 3, context: 21000 });
    expect(res.usage.cost).toBeCloseTo(0.016 + 0.016 + 0.008 + 0.03, 6);
    expect(describeUsage(res.usage).long).toBe(false);
  });

  it('relais par un autre modèle en cours de réponse : chaque modèle compte, à son tarif', async () => {
    const relayed = served => streamed([
      messageStart({ usage: { input_tokens: 1000 } }), // au nom du modèle demandé, même si un autre termine
      block(0, { type: 'text', text: 'Début. ' }),
      block(1, { type: 'fallback', from: { model: 'claude-opus-5-5' }, to: { model: served } }),
      block(2, { type: 'text', text: 'Fin.' }),
      messageEnd('end_turn', {
        input_tokens: 2000, output_tokens: 300,
        iterations: [sending({ input_tokens: 1000, output_tokens: 100 }), sending({ type: 'fallback_message', model: served, input_tokens: 2000, output_tokens: 300 })]
      })
    ]);
    mockApi(relayed('claude-sonnet-5-5'));
    const known = (await run()).res.usage;
    expect(known).toMatchObject({ requests: 1, input: 3000, output: 400, context: 2000 });
    expect(known.cost).toBeCloseTo(0.004 + 0.002 + 0.004 + 0.003, 6);
    mockApi(relayed('claude-inconnu-9'));
    expect((await run()).res.usage).toMatchObject({ input: 3000, output: 400, cost: null });
  });

  it('modèle au tarif inconnu : les jetons sans le coût', async () => {
    mockApi(claudeText('ok', { model: 'claude-inconnu-9', usage }));
    const { res } = await run();
    expect(res.usage.output).toBe(500);
    expect(res.usage.cost).toBe(null);
  });

  it('réponse coupée : ce qui a été envoyé est compté', async () => {
    mockApi(() => streamed([messageStart({ usage }), block(0, { type: 'text', text: 'Début' })], { cut: true }));
    const { seen } = await fail();
    expect(seen.progress.at(-1).usage).toMatchObject({ requests: 1, input: 1000, cacheRead: 10000 });
  });
});

describe('Claude : messages d\'erreur', () => {
  const describeApi = async (type, message, status) => {
    mockApi(() => claudeError(type, message, status));
    return fail();
  };

  it.each([
    [400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API. Please go to Plans & Billing to upgrade or purchase credits.', /[Cc]rédits.*épuisés/],
    [402, 'billing_error', 'There is an issue with your billing or payment information.', /[Cc]rédits|paiement/],
    [400, 'invalid_request_error', 'You have reached your specified API usage limits. You will regain access on 2027-01-01.', /limite de dépenses/],
    [400, 'invalid_request_error', 'prompt is too long: 1000001 tokens > 1000000 maximum', /trop longue/],
    [413, 'request_too_large', 'Request exceeds the maximum size', /trop longue/],
    [400, 'invalid_request_error', 'web search is not enabled for this organization', /recherche web/],
    [401, 'authentication_error', 'invalid x-api-key', /Clé API Claude refusée/],
    [401, 'authentication_error', 'CORS requests are not allowed for this Organization because of its settings', /organisation/],
    [403, 'permission_error', 'Your API key does not have permission', /pas accès/],
    [404, 'not_found_error', 'model: claude-x', /Modèle introuvable/],
    [429, 'rate_limit_error', 'Number of requests has exceeded your rate limit', /Trop de demandes/],
    [500, 'api_error', 'Internal server error', /réessaie/],
    [529, 'overloaded_error', 'Overloaded', /surchargé/],
    [400, 'invalid_request_error', 'messages.3.content.0: something odd', /nouvelle conversation|modèle/]
  ])('%i %s : dit quoi faire, sans anglais ni JSON (%s)', async (status, type, message, expected) => {
    const { text } = await describeApi(type, message, status);
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/[{}]|error|request|credit |balance/i);
  });

  it.each([
    ['overloaded_error', /surchargé/],
    ['api_error', /réessaie/],
    ['billing_error', /[Cc]rédits|paiement/]
  ])('erreur %s en cours de réponse : reconnue sans code HTTP', async (type, expected) => {
    mockApi(() => streamed([messageStart(), block(0, { type: 'text', text: 'Début' }), ev('error', { error: { type, message: 'Overloaded' } })]));
    const { text, seen } = await fail();
    expect(seen.text).toBe('Début');
    expect(text).toMatch(expected);
    expect(text).not.toMatch(/[{}]/);
  });

  it('historique trop long ou refusé : la prochaine question ouvre une nouvelle conversation', async () => {
    expect(needsNewChat((await describeApi('invalid_request_error', 'prompt is too long: 2 tokens > 1 maximum', 400)).err)).toBe('long');
    expect(needsNewChat((await describeApi('invalid_request_error', 'messages.1.content.0: Invalid `signature` in `thinking` block', 400)).err)).toBe('stale');
    expect(needsNewChat((await describeApi('authentication_error', 'invalid x-api-key', 401)).err)).toBe(null);
  });
});

describe('Claude : modèles proposés', () => {
  const model = (id, line, created_at, extra = {}) => ({ type: 'model', id, display_name: `Nom ${id}`, created_at, lifecycle: 'active', line, ...extra });

  it('les modèles utilisables, du plus récent au plus ancien, avec leur nom affiché', async () => {
    const calls = mockApi(jsonResponse({ data: [
      model('claude-opus-9-1', 'opus', '2027-02-01T00:00:00Z'),
      model('claude-haiku-9', 'haiku', '2026-11-01T00:00:00Z'),
      model('claude-opus-9', 'opus', '2026-12-01T00:00:00Z'),
      model('claude-vieux', 'sonnet', '2024-01-01T00:00:00Z', { lifecycle: 'deprecated' }),
      model('claude-interne', null, '2027-01-01T00:00:00Z')
    ], has_more: false, first_id: null, last_id: null }));
    const models = await listModels('sk-ant-test');
    expect(calls[0].url).toContain('/v1/models');
    expect(calls[0].headers.get('authorization')).toBe('Bearer sk-ant-test');
    expect(models).toEqual([
      { id: 'claude-opus-9-1', name: 'Nom claude-opus-9-1', line: 'opus' },
      { id: 'claude-opus-9', name: 'Nom claude-opus-9', line: 'opus' },
      { id: 'claude-haiku-9', name: 'Nom claude-haiku-9', line: 'haiku' }
    ]);
  });

  it('famille absente de la réponse : lue dans l\'identifiant', async () => {
    mockApi(jsonResponse({ data: [
      { type: 'model', id: 'claude-sonnet-9', display_name: 'Claude Sonnet 9', created_at: '2027-02-01T00:00:00Z' },
      { type: 'model', id: 'claude-3-5-sonnet-20241022', display_name: 'Ancien', created_at: '2024-10-22T00:00:00Z' }
    ], has_more: false, first_id: null, last_id: null }));
    expect((await listModels('k')).map(m => [m.id, m.line])).toEqual([['claude-sonnet-9', 'sonnet'], ['claude-3-5-sonnet-20241022', 'sonnet']]);
  });
});

// Une fin de message seule n'est pas une réponse : sert de garde-fou aux flux simulés ci-dessus.
it('flux simulé bien formé', async () => {
  mockApi(streamed([messageStart(), block(0, { type: 'text', text: 'ok' }), messageEnd()]));
  const { res, seen } = await run();
  expect(seen.text).toBe('ok');
  expect(res.history).toHaveLength(2);
});
