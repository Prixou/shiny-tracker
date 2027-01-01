import { describe, it, expect, vi, afterEach } from 'vitest';
import { BANK_DEADLINE } from '../../src/domain/bank.js';
import { buildContext, fingerprints, stateLines, stateNote } from '../../src/services/ai/context.js';
import { cutTurn, finishTurn, MAX_NATIVE, openChat, patchItem, renewReason, rewind, startTurn } from '../../src/services/ai/chat.js';
import { loadChat, restoreChat, saveChat } from '../../src/services/ai/chatStorage.js';
import { toolsFingerprint } from '../../src/services/ai/toolset.js';

const DAY1 = new Date('2026-10-08T10:00:00');
const DAY2 = new Date('2026-10-09T10:00:00');
const state = (patch = {}) => ({
  shinies: { 25: { key: '25' } }, catchesByKey: {}, wishlist: {}, hunts: [], lists: [], ui: {},
  catches: [{ id: 'c1', key: '25', date: '2026-10-01', game: 'sv' }],
  settings: { defaultGame: 'sv', charm: true, myGames: [], charmGames: {}, hiddenMethods: [] },
  ...patch
});
const target = (patch = {}) => ({ provider: 'claude', model: 'claude-opus-5-5', webSearch: false, tools: 'outils-1', ...patch });
const open = (chat, patch, lines = stateLines(state(), '', DAY1)) => openChat(chat, target(patch), { lines, system: () => 'instructions' });
/** Une question et sa réponse. */
const exchange = (chat, text, answer, lines = stateLines(state(), '', DAY1)) => {
  const t = startTurn(chat, text, lines);
  return finishTurn(t.chat, t.id, { history: [...t.chat.native, { role: 'assistant', content: [{ type: 'text', text: answer }] }], sources: [], usage: null }, answer);
};

describe('assistant : état de l\'app joint aux questions', () => {
  const sent = fingerprints(stateLines(state(), 'Je joue le soir', DAY1));

  it('rien n\'a changé : rien n\'est ajouté', () => {
    expect(stateNote(sent, stateLines(state(), 'Je joue le soir', DAY1))).toBe(null);
  });

  it('le lendemain : la nouvelle date, sans répéter le reste', () => {
    const note = stateNote(sent, stateLines(state(), 'Je joue le soir', DAY2));
    expect(note).toMatch(/Nous sommes le vendredi 9 octobre 2026/);
    expect(note).toMatch(/pas par l'utilisateur/);
    expect(note).not.toMatch(/Collection|Je joue le soir/);
  });

  it('nouvelle capture : la collection à jour', () => {
    const s = state({ shinies: { 25: {}, 1: {} }, catches: [{ id: 'c1', key: '25' }, { id: 'c2', key: '1' }] });
    const note = stateNote(sent, stateLines(s, 'Je joue le soir', DAY1));
    expect(note).toMatch(/Collection shiny : 2\//);
    expect(note).not.toMatch(/Nous sommes/);
  });

  it('fermeture de la Banque : la conversation ouverte avant apprend qu\'elle est passée', () => {
    const at = time => stateLines(state(), 'Je joue le soir', new Date(time));
    expect(buildContext(state(), '', { now: DAY1 })).toMatch(/La Banque Pokémon ferme le 25 février 2027.*appelle priorites_banque/);
    expect(stateNote(sent, at(BANK_DEADLINE - 1000))).not.toMatch(/La Banque Pokémon/);
    expect(stateNote(sent, at(BANK_DEADLINE))).toMatch(/La Banque Pokémon a fermé le 25 février 2027/);
    expect(buildContext(state(), '', { now: new Date(BANK_DEADLINE) })).not.toMatch(/La Banque Pokémon ferme|priorites_banque/);
  });

  it('profil changé puis effacé', () => {
    expect(stateNote(sent, stateLines(state(), 'Je joue le matin', DAY1))).toMatch(/Je joue le matin/);
    const note = stateNote(sent, stateLines(state(), ' ', DAY1));
    expect(note).toMatch(/sache/);
    expect(note).toMatch(/rien de précisé/);
  });

  it('réponse précédente interrompue : le modèle le sait', () => {
    expect(stateNote(sent, stateLines(state(), 'Je joue le soir', DAY1), { cut: true })).toMatch(/interrompue/);
  });

  it('méthodes masquées : données au modèle avec la consigne', () => {
    expect(buildContext(state(), '')).not.toMatch(/Méthodes masquées/);
    const s = state({ settings: { ...state().settings, hiddenMethods: ['masuda', 'inconnue'] } });
    expect(buildContext(s, '')).toMatch(/Méthodes masquées par l'utilisateur : Méthode Masuda\./);
  });
});

describe('assistant : conversation', () => {
  it('la question est gardée dès l\'envoi, et les instructions ne changent pas', () => {
    const chat = open(null);
    const first = startTurn(chat, 'Bonjour', stateLines(state(), '', DAY1));
    expect(first.history).toEqual([]);
    expect(first.note).toBe(null);
    expect(first.chat.native).toEqual([{ role: 'user', content: 'Bonjour' }]);
    expect(first.chat.items.map(i => i.role)).toEqual(['user', 'assistant']);
    expect(first.chat.items[1]).toMatchObject({ id: first.id, pending: true, text: '' });

    const next = startTurn(exchange(chat, 'Bonjour', 'Salut !'), 'Et demain ?', stateLines(state(), '', DAY2));
    expect(next.chat.system).toBe('instructions');
    expect(next.note).toMatch(/9 octobre/);
    expect(next.chat.native.at(-1).content).toEqual([{ type: 'text', text: next.note }, { type: 'text', text: 'Et demain ?' }]);
    // La question affichée reste celle de l'utilisateur.
    expect(next.chat.items.at(-2).text).toBe('Et demain ?');
    // La date n'est donnée qu'une fois.
    expect(startTurn(next.chat, 'Encore', stateLines(state(), '', DAY2)).note).toBe(null);
  });

  it('réponse arrêtée ou coupée : la question et le début de réponse restent connus', () => {
    const t = startTurn(open(null), 'Où est Pikachu ?', stateLines(state(), '', DAY1));
    const partial = patchItem(t.chat, t.id, { text: 'Il est dans la ' });
    const cut = cutTurn(partial, t.id, { end: 'stopped' });
    expect(cut.native).toEqual([{ role: 'user', content: 'Où est Pikachu ?' }, { role: 'assistant', content: [{ type: 'text', text: 'Il est dans la' }] }]);
    expect(cut.items.at(-1)).toMatchObject({ pending: false, end: 'stopped', text: 'Il est dans la ' });
    expect(startTurn(cut, 'Continue', stateLines(state(), '', DAY1)).note).toMatch(/interrompue/);
    // Arrivée trop tard : une réponse déjà arrêtée ne bouge plus.
    expect(finishTurn(cut, t.id, { history: [], sources: [], usage: null }, 'autre')).toBe(cut);
    expect(cutTurn(cut, t.id, { error: 'x' })).toBe(cut);

    // Sans texte : seulement la question, jamais de message vide.
    const silent = cutTurn(t.chat, t.id, { error: 'Connexion coupée' });
    expect(silent.native).toEqual([{ role: 'user', content: 'Où est Pikachu ?' }]);
    expect(startTurn(silent, 'Suite', stateLines(state(), '', DAY1)).note).toBe(null);
  });

  it('Gemini : même suite, à son format', () => {
    const t = startTurn(open(null, { provider: 'gemini' }), 'Q', stateLines(state(), '', DAY2));
    expect(t.chat.native[0]).toEqual({ role: 'user', parts: [{ text: t.note }, { text: 'Q' }] });
    expect(cutTurn(t.chat, t.id, { text: 'Début' }).native[1]).toEqual({ role: 'model', parts: [{ text: 'Début' }] });
  });

  it('« Réessayer » : retour avant la question, avec l\'état à renvoyer', () => {
    const before = exchange(open(null), 'Un', 'Réponse 1');
    const t = startTurn(before, 'Deux', stateLines(state(), '', DAY2));
    const again = rewind(cutTurn(t.chat, t.id, { text: 'Début', error: 'Connexion coupée' }));
    expect(again.text).toBe('Deux');
    expect(again.chat.native).toEqual(before.native);
    expect(again.chat.items).toEqual(before.items);
    expect(startTurn(again.chat, again.text, stateLines(state(), '', DAY2)).chat.native.at(-1)).toEqual(t.chat.native.at(-1));
    expect(rewind(open(null))).toBe(null);
  });

  it('« Réessayer » : une carte déjà appliquée reste, les autres partent avec la réponse', () => {
    const done = { type: 'capture', key: '133', extra: {}, warnings: [], label: null, status: 'done', undoId: 'u1', madeId: 'c1' };
    const t = startTurn(open(null), 'J\'ai eu Évoli', []);
    const withCards = patchItem(t.chat, t.id, { actions: [done, { ...done, status: 'undone' }, { type: 'hunt', key: '25', cfg: {}, label: null }] });
    const again = rewind(cutTurn(withCards, t.id, { error: 'Connexion coupée' }));
    const next = startTurn(again.chat, again.text, [], again.kept);
    expect(next.chat.items.at(-1).actions).toMatchObject([done]);
    expect(next.chat.items).toHaveLength(2);
    // Elle ne remplace pas une réponse qui n'arrive pas.
    const empty = { history: [], empty: true, sources: [], usage: null };
    expect(finishTurn(next.chat, next.id, empty, '').items.at(-1).end).toBe('empty');
  });

  it('question refusée : retirée de l\'historique, sinon les suivantes seraient refusées aussi', () => {
    const before = exchange(open(null), 'Un', 'Réponse 1');
    const t = startTurn(before, 'Interdit', stateLines(state(), '', DAY2));
    const chat = finishTurn(t.chat, t.id, { history: t.chat.native, refused: true, sources: [], usage: null }, 'Je ne peux pas répondre.');
    expect(chat.native).toEqual(before.native);
    expect(chat.items.at(-1)).toMatchObject({ text: 'Je ne peux pas répondre.', end: 'refused' });
    // La nouvelle date, partie avec elle, sera redonnée.
    expect(startTurn(chat, 'Autre', stateLines(state(), '', DAY2)).note).toMatch(/9 octobre/);
  });

  it('réponse coupée à la limite ou vide : signalée', () => {
    const t = startTurn(open(null), 'Q', []);
    expect(finishTurn(t.chat, t.id, { history: [1, 2], truncated: true, sources: [{ url: 'https://a.fr', title: null }], usage: null }, 'Début').items.at(-1)).toMatchObject({ end: 'truncated', sources: [{ url: 'https://a.fr', title: null }] });
    const empty = { history: [1], empty: true, sources: [], usage: null };
    expect(finishTurn(t.chat, t.id, empty, '').items.at(-1).end).toBe('empty');
    // Une carte suffit comme réponse : rien n'invite à réessayer.
    const withCard = patchItem(t.chat, t.id, { actions: [{ type: 'hunt', key: '25', cfg: {}, label: null }] });
    expect(finishTurn(withCard, t.id, empty, '').items.at(-1).end).toBe(null);
  });

  it('nouvelle conversation seulement si les réglages ou les outils ont changé, ou si l\'historique est trop long', () => {
    const chat = exchange(open(null), 'Un', 'Réponse');
    expect(renewReason(chat, target())).toBe(null);
    expect(open(chat)).toBe(chat);
    expect(renewReason(chat, target({ model: 'claude-haiku-5-5' }))).toBe('settings');
    expect(renewReason(chat, target({ webSearch: true }))).toBe('settings');
    expect(renewReason(chat, target({ tools: 'outils-2' }))).toBe('tools');
    expect(renewReason({ ...chat, tools: undefined }, target())).toBe('tools');
    expect(renewReason({ ...chat, full: 'long' }, target())).toBe('long');
    expect(renewReason({ ...chat, native: ['x'.repeat(MAX_NATIVE)] }, target())).toBe('long');

    const renewed = open(chat, { model: 'claude-haiku-5-5' });
    expect(renewed.native).toEqual([]);
    expect(renewed.items).toHaveLength(3);
    expect(renewed.items.at(-1)).toEqual({ role: 'note', text: 'Nouvelle conversation avec Claude' });
    expect(open({ ...chat, full: 'long' }).items.at(-1).text).toMatch(/trop longue/);
    expect(open({ ...chat, full: 'long' }).full).toBeUndefined();
  });

  it('les plus anciens messages affichés sont oubliés au-delà de 200', () => {
    let chat = open(null);
    for (let i = 0; i < 105; i++) chat = exchange(chat, `Question ${i}`, 'ok');
    expect(chat.items).toHaveLength(200);
    expect(chat.items.at(-2).text).toBe('Question 104');
  });

  it('outils : l\'empreinte change avec eux et avec la recherche web', () => {
    const t = { provider: 'claude', model: 'claude-opus-5-5', webSearch: false };
    expect(toolsFingerprint(t)).toBe(toolsFingerprint({ ...t }));
    expect(toolsFingerprint(t)).not.toBe(toolsFingerprint({ ...t, webSearch: true }));
    expect(toolsFingerprint(t)).not.toBe(toolsFingerprint({ ...t, provider: 'gemini' }));
  });
});

describe('assistant : conversation gardée sur l\'appareil', () => {
  afterEach(() => vi.unstubAllGlobals());
  const storage = ({ full = false } = {}) => {
    const data = new Map();
    const api = {
      getItem: k => data.get(k) ?? null,
      setItem: (k, v) => { if (full) throw new DOMException('Plein', 'QuotaExceededError'); data.set(k, v); },
      removeItem: k => { data.delete(k); }
    };
    vi.stubGlobal('localStorage', api);
    return data;
  };

  it('app fermée pendant une réponse : la question et le texte déjà reçu sont repris', () => {
    storage();
    const t = startTurn(open(null), 'Q', []);
    expect(saveChat(patchItem(t.chat, t.id, { text: 'Début de', tool: 'mes_chasses' }))).toBe(true);
    const chat = loadChat();
    expect(chat.items.at(-1)).toMatchObject({ text: 'Début de', pending: false, tool: null, end: 'closed' });
    expect(chat.native).toHaveLength(2);
    expect(startTurn(chat, 'Continue', []).note).toMatch(/interrompue/);
  });

  it('données absentes, abîmées ou d\'une ancienne version', () => {
    storage();
    expect(loadChat()).toBe(null);
    localStorage.setItem('shp:ai-chat', '{oups');
    expect(loadChat()).toBe(null);
    expect(restoreChat({ items: 'non' })).toBe(null);
    const old = { provider: 'claude', model: 'claude-opus-5-5', webSearch: false, system: 'vieux', native: [{ role: 'user', content: 'a' }], items: [{ role: 'user', text: 'a' }, { role: 'assistant', text: 'b' }] };
    expect(restoreChat(old)).toEqual(old);
    // Elle s'affiche toujours, et la question suivante repart avec les outils du moment.
    expect(open(restoreChat(old)).items.map(i => i.role)).toEqual(['user', 'assistant', 'note']);
  });

  it('stockage plein : la conversation laisse la place aux données de chasse', () => {
    const data = storage({ full: true });
    data.set('shp:ai-chat', '{"ancienne":1}');
    expect(saveChat(exchange(open(null), 'Q', 'R'))).toBe(false);
    expect(data.has('shp:ai-chat')).toBe(false);
  });

  it('conversation effacée : rien ne reste sur l\'appareil', () => {
    const data = storage();
    saveChat(exchange(open(null), 'Q', 'R'));
    expect(data.has('shp:ai-chat')).toBe(true);
    saveChat(null);
    expect(data.has('shp:ai-chat')).toBe(false);
  });
});
