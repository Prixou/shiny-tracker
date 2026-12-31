import { useCallback, useEffect, useRef, useState } from 'react';
import { useStoreApi } from '../../state/StoreProvider.jsx';
import { selectSnapshot } from '../../state/selectors.js';
import { activeModel, webSearchOn } from '../../services/ai/config.js';
import { loadProvider } from '../../services/ai/index.js';
import { runTool } from '../../services/ai/tools/index.js';
import { toolsFingerprint } from '../../services/ai/toolset.js';
import { buildContext, stateLines } from '../../services/ai/context.js';
import { cutTurn, finishTurn, openChat, patchItem, renewReason, rewind, startTurn } from '../../services/ai/chat.js';
import { isChatSaved, loadChat, saveChat } from '../../services/ai/chatStorage.js';
import { feedback } from '../../lib/feedback.js';
import { followUndo, patchAction } from './cardStatus.js';

const REFUSAL = 'Je ne peux pas répondre à cette demande. Reformule-la ou pose une autre question sur ta chasse.';
const NOT_LOADED = 'Impossible de charger l\'assistant\u00a0: vérifie ta connexion.';
const CONTINUE = 'Continue ta réponse.';

/** À qui s'adresse la prochaine question, d'après les réglages. */
function targetOf(cfg) {
  const to = { provider: cfg.provider, model: activeModel(cfg), webSearch: webSearchOn(cfg) };
  return { ...to, tools: toolsFingerprint(to) };
}

/**
 * Conversation avec l'assistant (conservée sur l'appareil) : envoi, réponse affichée au fil de l'eau, outils de l'app,
 * cartes d'action, arrêt et reprise. `cfg` : réglages de l'assistant (fournisseur, clé, modèle…) ; `open` : affiché.
 * Les règles de la conversation (historique, nouvelle conversation, reprise) sont dans services/ai/chat.js.
 */
export function useChat(cfg, open) {
  const store = useStoreApi();
  const [chat, setChat] = useState(loadChat);
  // Dernière version, à jour même entre deux rendus : c'est elle que la réponse en cours complète.
  const latest = useRef(chat);
  const saved = useRef(!!chat);
  /** Réponse en cours. */
  const running = useRef(/** @type {{ flush: () => void, stop: (end: 'stopped' | 'closed') => void } | null} */ (null));

  const save = useCallback(() => { saved.current = saveChat(latest.current) && !!latest.current; }, []);
  const update = useCallback((change, keep = false) => {
    const next = change(latest.current);
    if (next === latest.current) return;
    latest.current = next;
    setChat(next);
    if (keep) save();
  }, [save]);

  // Effacée de l'appareil avec le reste des données (« Tout effacer ») : elle quitte aussi l'écran.
  useEffect(() => {
    if (open && saved.current && !running.current && !isChatSaved()) update(() => null, true);
  }, [open, update]);

  // Android peut fermer l'app dès qu'elle passe en arrière-plan : le texte déjà reçu est enregistré à ce moment-là.
  useEffect(() => {
    const keep = () => {
      if (!running.current) return;
      running.current.flush();
      save();
    };
    const onVisibility = () => { if (document.visibilityState === 'hidden') keep(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('pagehide', keep);
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('pagehide', keep);
      running.current?.stop('closed');
    };
  }, [save]);

  useEffect(() => store.subscribe((s, prev) => update(c => followUndo(c, prev, s), true)), [store, update]);

  const send = async (text, kept = []) => {
    if (running.current) return;
    const target = targetOf(cfg);
    const { provider, model, webSearch } = target;
    const { profile } = cfg;
    const now = new Date();
    const snapshot = () => selectSnapshot(store.getState());
    const lines = stateLines(snapshot(), profile, now);
    const system = () => buildContext(snapshot(), profile, { webSearch, now });
    const { chat: started, id, history, note } = startTurn(openChat(latest.current, target, { lines, system }), text, lines, kept);
    update(() => started, true);

    let received = '';
    let roundStart = 0; // où commence, dans `received`, le texte de la requête en cours
    let tool = null;
    let frame = 0;
    const ctl = new AbortController();
    const patch = p => { if (!ctl.signal.aborted) update(c => patchItem(c, id, p)); };
    const flush = () => {
      cancelAnimationFrame(frame);
      frame = 0;
      patch({ text: received, tool });
    };
    // Complète, coupée ou arrêtée : la première fin compte, les suivantes ne changent plus rien.
    const end = change => {
      cancelAnimationFrame(frame);
      if (running.current === turn) running.current = null;
      update(change, true);
    };
    const turn = {
      flush,
      stop: how => {
        ctl.abort();
        end(c => cutTurn(c, id, { text: received, end: how }));
      }
    };
    running.current = turn;

    let mod;
    try {
      mod = await loadProvider(provider);
      const res = await mod.runTurn({
        apiKey: cfg.keys[provider], model, system: started.system, history, userText: text, note, webSearch, signal: ctl.signal,
        execTool: (name, args) => runTool(name, args, { s: snapshot(), onAction: a => patch(item => ({ actions: [...item.actions, a] })) }),
        // Le texte reçu est affiché au plus une fois par image (requestAnimationFrame).
        onText: delta => { received += delta; tool = null; frame ||= requestAnimationFrame(flush); },
        onTool: name => { tool = name; flush(); },
        onRound: () => {
          if (received && !received.endsWith('\n')) received += '\n\n';
          roundStart = received.length;
        },
        onRestart: () => { received = received.slice(0, roundStart); flush(); },
        // Compte aussi pour une réponse arrêtée : les jetons déjà reçus sont payés.
        onProgress: ({ usage, sources }) => update(c => patchItem(c, id, { usage, ...(sources.length ? { sources } : {}) }), ctl.signal.aborted)
      });
      end(c => finishTurn(c, id, res, res.refused ? REFUSAL : received));
      if (!res.refused && !ctl.signal.aborted) feedback.vibrate(8);
    } catch (err) {
      const error = mod ? mod.describeError(err) : NOT_LOADED;
      end(c => cutTurn(c, id, { text: received, error, end: error ? null : 'stopped', full: mod?.needsNewChat(err) }));
    }
  };

  const stop = useCallback(() => running.current?.stop('stopped'), []);
  const newChat = useCallback(() => {
    running.current?.stop('stopped');
    update(() => null, true);
  }, [update]);
  /** Repose la dernière question, à la place de la réponse ratée. */
  const retry = () => {
    const back = running.current ? null : rewind(latest.current);
    if (!back) return;
    update(() => back.chat);
    send(back.text, back.kept);
  };
  /** Demande la suite d'une réponse interrompue. Une nouvelle conversation n'en saurait rien : la question est reposée. */
  const goOn = () => (renewReason(latest.current, targetOf(cfg)) ? retry() : send(CONTINUE));
  const setAction = useCallback((itemIndex, actionIndex, patch) => update(c => patchAction(c, itemIndex, actionIndex, patch), true), [update]);

  const items = chat?.items || [];
  return { items, busy: !!items.at(-1)?.pending, canRetry: !!chat?.before, send, stop, retry, goOn, newChat, setAction };
}
