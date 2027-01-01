// @vitest-environment jsdom
import { act } from 'react';
import { createRoot } from 'react-dom/client';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';
import { useChat } from '../../src/features/assistant/useChat.js';
import { applyCard } from '../../src/features/assistant/cardStatus.js';
import { block, claudeError, claudeReply, claudeText, claudeTool, messageStart, mockApi, streamed } from './aiStreams.js';

globalThis.IS_REACT_ACT_ENVIRONMENT = true;
const CFG = { provider: 'claude', keys: { claude: 'cle' }, models: {}, webSearch: false, profile: '' };
const stored = () => JSON.parse(localStorage.getItem('shp:ai-chat'));

let unmount = null;
/** Hook monté dans l'app : `chat.current` est sa dernière valeur. */
async function mount({ cfg = CFG, store = createAppStore() } = {}) {
  const chat = { current: null };
  const Probe = ({ cfg: c, open }) => { chat.current = useChat(c, open); return null; };
  const root = createRoot(document.createElement('div'));
  const render = (c, open = true) => act(async () => root.render(<StoreProvider store={store}><Probe cfg={c} open={open} /></StoreProvider>));
  await render(cfg);
  unmount = () => act(async () => root.unmount());
  return { chat, store, setCfg: render, setOpen: open => render(cfg, open) };
}
const last = chat => chat.current.items.at(-1);
/** Attend qu'une condition soit vraie, en laissant React se mettre à jour. */
const until = check => vi.waitFor(async () => { await act(async () => { await new Promise(r => setTimeout(r, 5)); }); expect(check()).toBeTruthy(); }, { timeout: 4000 });
const ask = async (chat, text) => {
  await act(async () => { chat.current.send(text); });
  await until(() => !chat.current.busy);
};
/** Début de réponse, puis plus rien jusqu'à l'arrêt. */
const hanging = text => ({ init }) => streamed([messageStart(), block(0, { type: 'text', text })], { signal: init.signal });
const texts = body => body.messages.map(m => `${m.role}: ${typeof m.content === 'string' ? m.content : m.content.map(b => b.text ?? b.type).join(' + ')}`);

beforeEach(() => localStorage.clear());
afterEach(async () => {
  await unmount?.();
  unmount = null;
  vi.useRealTimers();
  vi.unstubAllGlobals();
});

describe('assistant : question et réponse', () => {
  it('la question est enregistrée dès l\'envoi, puis la réponse', async () => {
    mockApi(claudeText('Il est dans la Forêt de Jade.'));
    const { chat } = await mount();
    let saved;
    await act(async () => { chat.current.send('Où est Pikachu ?'); saved = stored(); });
    expect(saved.items.map(i => i.text)).toEqual(['Où est Pikachu ?', '']);
    await until(() => !chat.current.busy);
    expect(last(chat)).toMatchObject({ text: 'Il est dans la Forêt de Jade.', pending: false, usage: { requests: 1 } });
    expect(stored().items.at(-1).text).toBe('Il est dans la Forêt de Jade.');
  });

  it('un double appui n\'envoie qu\'une question', async () => {
    const calls = mockApi(claudeText('Oui'));
    const { chat } = await mount();
    await act(async () => { chat.current.send('Q'); chat.current.send('Q'); });
    await until(() => !chat.current.busy);
    expect(calls).toHaveLength(1);
    expect(chat.current.items).toHaveLength(2);
  });

  it('arrêtée aussitôt : rien n\'est envoyé, donc rien n\'est payé', async () => {
    const calls = mockApi(() => claudeText('Oui'));
    const { chat } = await mount();
    await act(async () => { chat.current.send('Q'); chat.current.stop(); });
    expect(last(chat)).toMatchObject({ text: '', end: 'stopped' });
    await ask(chat, 'Finalement, oui');
    expect(calls).toHaveLength(1);
    expect(texts(calls[0].body)).toEqual(['user: Q', 'user: Finalement, oui']);
  });

  it('arguments d\'outil illisibles : la relance n\'affiche pas le texte deux fois', async () => {
    mockApi(
      () => claudeReply([{ type: 'text', text: 'Je regarde.' }, { type: 'tool_use', id: 't', name: 'mes_chasses', json: '{"limite": }' }], { stop: 'tool_use' }),
      () => claudeReply([{ type: 'text', text: 'Je regarde.' }, { type: 'tool_use', id: 't', name: 'mes_chasses', json: '{}' }], { stop: 'tool_use' }),
      () => claudeText('Aucune chasse.')
    );
    const { chat } = await mount();
    await ask(chat, 'Mes chasses ?');
    expect(last(chat).text).toBe('Je regarde.\n\nAucune chasse.');
  });

  it('réponse coupée à la limite, ou vide : signalée', async () => {
    mockApi(claudeText('Voici la li', { stop: 'max_tokens' }), claudeReply([]));
    const { chat } = await mount();
    await ask(chat, 'Liste');
    expect(last(chat)).toMatchObject({ text: 'Voici la li', end: 'truncated' });
    await ask(chat, 'Encore');
    expect(last(chat)).toMatchObject({ text: '', end: 'empty' });
  });
});

describe('assistant : date, collection et profil à jour', () => {
  it('trois semaines plus tard : la date et le profil du jour partent avec la question', async () => {
    vi.useFakeTimers({ toFake: ['Date'] });
    vi.setSystemTime(new Date('2026-12-10T19:00:00'));
    const calls = mockApi(() => claudeText('Ok'));
    const { chat, store, setCfg } = await mount({ cfg: { ...CFG, profile: 'Je joue le soir' } });
    await ask(chat, 'Un');
    vi.setSystemTime(new Date('2026-12-31T19:00:00'));
    store.getState().actions.addCatch('25');
    await setCfg({ ...CFG, profile: 'Je joue le matin' });
    await ask(chat, 'Qu\'est-ce que je chasse ce soir ?');

    expect(calls[1].body.system).toBe(calls[0].body.system);
    expect(calls[1].body.messages.slice(0, 2)).toEqual([...calls[0].body.messages, { role: 'assistant', content: [{ type: 'text', text: 'Ok' }] }]);
    const sent = calls[1].body.messages.at(-1).content;
    expect(sent[0].text).toMatch(/jeudi 31 décembre 2026[\s\S]*Collection shiny : 1\/[\s\S]*Je joue le matin/);
    expect(sent[1].text).toBe('Qu\'est-ce que je chasse ce soir ?');
    expect(chat.current.items.at(-2).text).toBe('Qu\'est-ce que je chasse ce soir ?');
  });
});

describe('assistant : arrêt, coupure, reprise', () => {
  it('Arrêter puis « Continue » : le modèle retrouve la question et le début de réponse', async () => {
    const calls = mockApi(hanging('Pikachu se trouve'), claudeText('dans la Forêt de Jade.'));
    const { chat } = await mount();
    await act(async () => { chat.current.send('Où est Pikachu ?'); });
    await until(() => last(chat).text);
    await act(async () => { chat.current.stop(); });
    expect(chat.current.busy).toBe(false);
    expect(last(chat)).toMatchObject({ text: 'Pikachu se trouve', end: 'stopped', pending: false });
    await ask(chat, 'Continue');
    expect(texts(calls[1].body)).toEqual(['user: Où est Pikachu ?', 'assistant: Pikachu se trouve', expect.stringMatching(/^user: .*interrompue.* \+ Continue$/s)]);
    // Ce que la réponse arrêtée a coûté reste connu.
    expect(chat.current.items[1].usage).toMatchObject({ requests: 1 });
    expect(chat.current.items[1].text).toBe('Pikachu se trouve');
  });

  it('connexion coupée : le texte reste, l\'erreur est claire et « Réessayer » repose la question', async () => {
    const calls = mockApi(streamed([messageStart(), block(0, { type: 'text', text: 'Pikachu' })], { cut: true }), claudeText('Dans la forêt.'));
    const { chat } = await mount();
    await ask(chat, 'Où est Pikachu ?');
    expect(calls).toHaveLength(1);
    expect(last(chat)).toMatchObject({ text: 'Pikachu', error: expect.stringMatching(/Connexion coupée/) });
    expect(chat.current.canRetry).toBe(true);
    await act(async () => { chat.current.retry(); });
    await until(() => !chat.current.busy);
    expect(calls[1].body.messages).toEqual(calls[0].body.messages);
    expect(chat.current.items.map(i => i.text)).toEqual(['Où est Pikachu ?', 'Dans la forêt.']);
  });

  it('« Continuer » : demande la suite, ou repose la question si une nouvelle conversation s\'ouvre', async () => {
    const calls = mockApi(hanging('Pikachu se trouve'), () => claudeText('dans la Forêt de Jade.'));
    const { chat, setCfg } = await mount();
    const interrupted = async () => {
      await act(async () => { chat.current.send('Où est Pikachu ?'); });
      await until(() => last(chat).text);
      await act(async () => { chat.current.stop(); });
    };
    await interrupted();
    await act(async () => { chat.current.goOn(); });
    await until(() => !chat.current.busy);
    expect(texts(calls[1].body)).toHaveLength(3);
    expect(texts(calls[1].body).at(-1)).toMatch(/Continue ta réponse\.$/);

    // Un autre modèle ne connaît pas le début de la réponse.
    await act(async () => { chat.current.newChat(); });
    await interrupted();
    await setCfg({ ...CFG, models: { claude: 'claude-haiku-5-5' } });
    await act(async () => { chat.current.goOn(); });
    await until(() => !chat.current.busy);
    expect(calls.at(-1).body.model).toBe('claude-haiku-5-5');
    expect(texts(calls.at(-1).body)).toEqual(['user: Où est Pikachu ?']);
    expect(chat.current.items.map(i => i.text)).toEqual(['Où est Pikachu ?', 'dans la Forêt de Jade.']);
  });

  it('app fermée pendant la réponse : question et texte reçu retrouvés au retour', async () => {
    const calls = mockApi(hanging('Pikachu se trouve'), claudeText('Forêt de Jade.'));
    const first = await mount();
    await act(async () => { first.chat.current.send('Où est Pikachu ?'); });
    await until(() => last(first.chat).text);
    window.dispatchEvent(new Event('pagehide'));
    const kept = localStorage.getItem('shp:ai-chat');
    await unmount();
    localStorage.setItem('shp:ai-chat', kept); // l'app a été tuée : rien n'a pu être écrit après
    const { chat } = await mount();
    expect(chat.current.items).toMatchObject([{ text: 'Où est Pikachu ?' }, { text: 'Pikachu se trouve', end: 'closed', pending: false }]);
    await ask(chat, 'Continue');
    expect(texts(calls[1].body)[1]).toBe('assistant: Pikachu se trouve');
  });

  it('assistant retiré de l\'écran pendant une réponse : elle s\'arrête et reste enregistrée', async () => {
    mockApi(hanging('Pikachu se trouve'));
    const { chat } = await mount();
    await act(async () => { chat.current.send('Où ?'); });
    await until(() => last(chat).text);
    await unmount();
    expect(stored().items.at(-1)).toMatchObject({ text: 'Pikachu se trouve', end: 'closed', pending: false });
  });

  it('conversation refusée par Claude : la suivante repart de zéro, avec la même question', async () => {
    const calls = mockApi(claudeText('Un'), claudeError('invalid_request_error', 'messages.1.content.0: Invalid `signature` in `thinking` block', 400), claudeText('Deux'));
    const { chat } = await mount();
    await ask(chat, 'Q1');
    await ask(chat, 'Q2');
    expect(last(chat).error).toMatch(/en ouvrira une nouvelle/);
    await act(async () => { chat.current.retry(); });
    await until(() => !chat.current.busy);
    expect(texts(calls[2].body)).toEqual(['user: Q2']);
    expect(chat.current.items.map(i => i.role)).toEqual(['user', 'assistant', 'note', 'user', 'assistant']);
  });

  it('conversation effacée avec les données de l\'app : elle quitte aussi l\'écran', async () => {
    mockApi(claudeText('Un'));
    const { chat, setOpen } = await mount();
    await ask(chat, 'Q1');
    await setOpen(false);
    await setOpen(true);
    expect(chat.current.items).toHaveLength(2);
    await setOpen(false);
    localStorage.clear(); // « Tout effacer »
    await setOpen(true);
    expect(chat.current.items).toEqual([]);
  });

  it('stockage plein : la conversation reste à l\'écran, même après avoir fermé l\'assistant', async () => {
    mockApi(claudeText('Un'));
    const { chat, setOpen } = await mount();
    const full = vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => { throw new DOMException('Plein', 'QuotaExceededError'); });
    await ask(chat, 'Q1');
    full.mockRestore();
    expect(stored()).toBe(null);
    await setOpen(false);
    await setOpen(true);
    expect(chat.current.items).toHaveLength(2);
  });

  it('nouvelle conversation pendant une réponse : la réponse en retard n\'y revient pas', async () => {
    mockApi(hanging('Début'));
    const { chat } = await mount();
    await act(async () => { chat.current.send('Q'); });
    await until(() => last(chat).text);
    await act(async () => { chat.current.newChat(); });
    await act(async () => { await new Promise(r => setTimeout(r, 40)); });
    expect(chat.current.items).toEqual([]);
    expect(chat.current.busy).toBe(false);
    expect(stored()).toBe(null);
  });
});

describe('assistant : cartes', () => {
  it('capture enregistrée, puis « Réessayer » : la carte reste, et la nouvelle prévient', async () => {
    const evoli = () => claudeTool('proposer_capture', { pokemon: 'Évoli', jeu: 'Violet' });
    mockApi(evoli, streamed([messageStart()], { cut: true }), evoli, claudeText('Appuie sur « Enregistrer ».'));
    const { chat, store } = await mount();
    await ask(chat, 'J\'ai eu Évoli dans Violet');
    expect(last(chat).error).toMatch(/Connexion coupée/);
    const { key, extra } = last(chat).actions[0];
    await act(async () => { chat.current.setAction(1, 0, applyCard(store, () => store.getState().actions.addCatch(key, extra))); });
    await act(async () => { chat.current.retry(); });
    await until(() => !chat.current.busy);
    expect(last(chat).actions.map(a => [a.status, a.warnings])).toEqual([['done', []], [undefined, ['Déjà enregistré aujourd\'hui dans ce jeu.']]]);
    expect(chat.current.items.map(i => i.role)).toEqual(['user', 'assistant']);
  });

  it('une carte appliquée le reste quand la suivante arrive, et suit l\'annulation', async () => {
    let next;
    const second = new Promise(resolve => { next = resolve; });
    mockApi(
      claudeTool('proposer_action', { action: 'ajouter_objectifs', pokemon: ['Pikachu'] }),
      async () => { await second; return claudeTool('proposer_action', { action: 'ajouter_objectifs', pokemon: ['Évoli'] }); },
      claudeText('Voilà.')
    );
    const { chat, store } = await mount();
    await act(async () => { chat.current.send('Ajoute-les'); });
    await until(() => last(chat).actions.length === 1);
    await act(async () => { chat.current.setAction(1, 0, applyCard(store, () => store.getState().actions.setWishes(['25'], true))); });
    next();
    await until(() => !chat.current.busy);
    expect(last(chat).actions.map(a => a.status)).toEqual(['done', undefined]);
    expect(stored().items.at(-1).actions[0].status).toBe('done');
    await act(async () => { store.getState().actions.undo(); });
    expect(last(chat).actions[0].status).toBe('undone');
    expect(stored().items.at(-1).actions[0].status).toBe('undone');
  });
});
