import { describe, it, expect } from 'vitest';
import { claudeChoices, CLAUDE_MODELS, modelName, PROVIDERS, readApiKey } from '../../src/services/ai/config.js';
import { claudeUsage, describeUsage } from '../../src/services/ai/usage.js';

const cfg = (patch = {}) => ({ provider: 'claude', keys: {}, models: {}, ...patch });
const API = [{ id: 'claude-haiku-9', name: 'Claude Haiku 9', line: 'haiku' }, { id: 'claude-nova-1', name: 'Claude Nova 1', line: 'nova' }, { id: 'claude-opus-9', name: 'Claude Opus 9', line: 'opus' }];

describe('assistant : modèles Claude proposés', () => {
  it('sans liste lue avec la clé : les modèles connus de l\'app, avec leur tarif', () => {
    const list = claudeChoices(cfg());
    expect(list.map(m => m.id)).toEqual(CLAUDE_MODELS.map(m => m.id));
    expect(list[0].desc.replace(/\s/g, ' ')).toBe('Pour les questions difficiles · 4 $ par million de jetons envoyés, 20 $ reçus');
    expect(list[2].desc).toMatch(/0,1\s\$ par million de jetons envoyés, 0,5\s\$ reçus/);
  });

  it('liste lue avec la clé : ces modèles, et celui qui est choisi n\'est jamais remplacé', () => {
    const c = cfg({ claudeModels: API, models: { claude: 'claude-opus-5-5' } });
    const list = claudeChoices(c);
    expect(list.map(m => m.id)).toEqual(['claude-opus-9', 'claude-opus-5-5', 'claude-haiku-9', 'claude-nova-1']);
    expect(list[0].desc).toMatch(/tarif sur la console/);
    expect(list[1].desc).toMatch(/4\s\$ par million.*plus récent/);
    expect(modelName(c)).toBe('Claude Opus 5.5');
    expect(modelName(cfg({ claudeModels: API, models: { claude: 'claude-opus-9' } }))).toBe('Claude Opus 9');
    // Modèle inconnu de la liste et de l'app : gardé, sous son identifiant.
    expect(claudeChoices(cfg({ claudeModels: API, models: { claude: 'claude-perso' } })).map(m => m.name)).toContain('claude-perso');
  });

  it('le plus récent de chaque famille ; un ancien choix garde son nom et le dit, même inconnu de l\'app', () => {
    const models = [{ id: 'claude-opus-9-1', name: 'Claude Opus 9.1', line: 'opus' }, { id: 'claude-opus-9', name: 'Claude Opus 9', line: 'opus' }, { id: 'claude-haiku-9', name: 'Claude Haiku 9', line: 'haiku' }];
    expect(claudeChoices(cfg({ claudeModels: models, models: { claude: 'claude-haiku-9' } })).map(m => m.id)).toEqual(['claude-opus-9-1', 'claude-haiku-9']);
    const old = cfg({ claudeModels: models, models: { claude: 'claude-opus-9' } });
    expect(claudeChoices(old).map(m => m.id)).toEqual(['claude-opus-9-1', 'claude-opus-9', 'claude-haiku-9']);
    expect(claudeChoices(old)[1]).toMatchObject({ name: 'Claude Opus 9', desc: expect.stringMatching(/plus récent/) });
    expect(modelName(old)).toBe('Claude Opus 9');
  });

  it('Gemini : un nom lisible, celui de l\'API dès que la liste est lue', () => {
    const gemini = patch => modelName(cfg({ provider: 'gemini', ...patch }));
    const { defaultModel } = PROVIDERS.gemini;
    expect(gemini()).toBe('Gemini Flash-Lite');
    expect(gemini({ models: { gemini: defaultModel }, geminiModels: [{ id: 'autre', name: 'Autre' }] })).toBe('Gemini Flash-Lite');
    expect(gemini({ models: { gemini: 'autre' }, geminiModels: [{ id: 'autre', name: 'Autre' }] })).toBe('Autre');
    // Inconnu de la liste et de l'app : sous son identifiant.
    expect(gemini({ models: { gemini: 'ancien' } })).toBe('ancien');
  });

  it('clés Gemini : les deux débuts possibles', () => {
    expect(PROVIDERS.gemini.keyHint).toMatch(/AIza.*AQ\./);
  });
});

describe('assistant : clé collée', () => {
  it('espaces et caractères invisibles retirés', () => {
    for (const text of ['sk-ant-abc', ' sk-ant-abc\n', 'sk-ant-abc\u200b', '\ufeffsk-ant\u00a0-abc', 'sk-ant-\r\nabc\u2060']) expect(readApiKey(text)).toEqual({ key: 'sk-ant-abc', odd: undefined });
    expect(readApiKey(' \u200b ').key).toBe('');
  });

  it('caractère qu\'une clé ne contient jamais : cité', () => {
    for (const [text, odd] of [['sk-ant-api03-abc…xyz', '…'], ['’sk-ant-abc’', '’'], ['AIzaSyé', 'é'], ['sk-ant-🔑', '🔑']]) expect(readApiKey(text).odd).toBe(odd);
    expect(readApiKey('AQ.Ab8_x-Y/+=').odd).toBeUndefined();
  });
});

describe('assistant : consommation affichée', () => {
  const usage = (patch = {}) => ({ requests: 1, input: 0, output: 0, cacheRead: 0, cacheWrite: 0, searches: 0, context: 0, cost: null, ...patch });

  it('jetons, et coût seulement s\'il est connu', () => {
    expect(describeUsage(usage({ requests: 3, input: 2000, cacheRead: 10000, output: 400, cost: 0.0421, searches: 2 })).text.replace(/\s/g, ' ')).toBe('3 requêtes · 12 400 jetons · ≈ 0,042 $ · 2 recherches web');
    expect(describeUsage(usage({ input: 900, output: 100 })).text.replace(/\s/g, ' ')).toBe('1 requête · 1 000 jetons');
    expect(describeUsage(usage({ input: 900, cost: 0.0004, searches: 1 })).text).toMatch(/<\s0,001\s\$ · 1 recherche web/);
    expect(describeUsage(usage({ input: 900, cost: 1.234 })).text).toMatch(/≈\s1,23\s\$/);
    expect(describeUsage(usage())).toBe(null);
    expect(describeUsage(undefined)).toBe(null);
  });

  it('conversation longue : signalée d\'après la dernière requête', () => {
    expect(describeUsage(usage({ input: 1000, context: 1000 })).long).toBe(false);
    expect(describeUsage(usage({ input: 90000, context: 90000 })).long).toBe(true);
  });

  it('Haiku : le tarif change au-delà de 100 000 jetons envoyés', () => {
    const cost = input_tokens => claudeUsage({ model: 'claude-haiku-5-5', usage: { input_tokens, output_tokens: 1000 } }).cost;
    expect(cost(100_000)).toBeCloseTo(0.01 + 0.0005, 6);
    expect(cost(100_001)).toBeCloseTo(0.05 + 0.0025, 5);
    // Avec des recherches web, la limite vaut pour chaque envoi, pas pour leur total.
    const iterations = [1, 2].map(() => ({ type: 'message', model: 'claude-haiku-5-5', input_tokens: 60_000, output_tokens: 500 }));
    expect(claudeUsage({ model: 'claude-haiku-5-5', usage: { input_tokens: 120_000, output_tokens: 1000, iterations } }).cost).toBeCloseTo(0.012 + 0.0005, 6);
  });
});
