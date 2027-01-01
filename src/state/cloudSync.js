// Synchro de cet appareil avec le cloud, sans React : quand échanger, que faire de la réponse, que dire à l'écran.
/** @import { AppStore } from './store.js' */
/** @import { AppData } from '../domain/types.js' */
/** @import { PointReason } from '../domain/restorePoints.js' */
/** @import { SyncBase } from '../domain/sync.js' */
/** @import { CloudMemory, SentVersion } from '../services/cloudMemory.js' */
import { createStore } from 'zustand/vanilla';
import { NO_DATA, dataOf } from '../domain/appData.js';
import { isBigLoss } from '../domain/sync.js';
import { syncCycle } from '../services/cloud.js';
import { cloudError } from '../services/cloudAccount.js';
import { createCloudMemory } from '../services/cloudMemory.js';
import { inTurn } from '../services/cloudTurn.js';

/** Envoi peu après la dernière modification, sans attendre plus d'une minute quand on compte en continu. */
const AFTER_CHANGE = 2500;
const AT_LATEST = 60_000;
/** Nouvel essai après une erreur ; `STUCK_AFTER` après le premier échec, la panne se voit sur tous les écrans. */
const RETRY = 60_000;
const STUCK_AFTER = 10 * 60_000;

/**
 * Ce que l'écran affiche.
 * @typedef {object} SyncView
 * @property {'idle' | 'syncing' | 'offline' | 'error' | 'conflict'} status `conflict` : en pause, à décider.
 * @property {string | null} error
 * @property {boolean} isStuck Panne qui dure.
 * @property {number | null} lastSync
 * @property {{ reason: 'first' | 'empty', remote: AppData } | null} conflict
 */
/** @typedef {'merge' | 'cloud' | 'local'} Choice Fusionner, garder seulement le cloud, remplacer le cloud. */

/**
 * @param {AppStore} store
 * @param {object} env
 * @param {{ flush: () => void, refresh: () => void }} env.disk Stockage de l'appareil : écrire, relire.
 * @param {(reason: PointReason, state: AppData) => void} env.keepPoint Garde une copie avant de remplacer le cloud.
 * @param {ReturnType<typeof createCloudMemory>} [env.memory]
 * @param {() => number} [env.now]
 * @param {() => boolean} [env.isOnline]
 * @param {typeof inTurn} [env.alone] Fait un échange sans qu'un autre onglet en fasse un.
 */
export function createCloudSync(store, { disk, keepPoint, memory = createCloudMemory(), now = Date.now, isOnline = () => navigator.onLine, alone = inTurn }) {
  /** @type {SyncView} */
  const calm = { status: 'idle', error: null, isStuck: false, lastSync: null, conflict: null };
  const view = createStore(() => ({ ...calm, lastSync: memory.load().lastSync || null }));
  /** @type {{ client: any, userId: string } | null} Compte connecté. */
  let account = null;
  /** @type {Promise<any> | null} Échange en cours : un seul à la fois. */
  let current = null;
  let again = false;
  let timer;
  let waitingSince = 0;
  /** Annulation de « Garder seulement le cloud » : la décision est à reprendre. */
  let decisionId = null;
  /** Question dont le contenu du cloud a déjà été copié ici : un nouvel essai n'en garde pas une deuxième copie. */
  let copied = null;

  const isDirty = () => store.getState().stamp > (memory.load().pushedStamp || 0);
  /** @param {CloudMemory} next */
  const keep = next => memory.save(next, { isAhead: store.getState().saveFailed });

  function schedule(delay = AFTER_CHANGE) {
    if (!account || view.getState().conflict) return;
    waitingSince ||= Date.now();
    clearTimeout(timer);
    timer = setTimeout(() => {
      waitingSince = 0;
      if (isDirty() || view.getState().status === 'error') run();
    }, Math.max(0, Math.min(delay, waitingSince + AT_LATEST - Date.now())));
  }

  /** Données reçues ou fusionnées : reprises ici, puis tout est noté pour la fois suivante. */
  function accept(res, seen, force) {
    // Ce qu'un autre onglet a changé pendant l'échange n'est pas parti avec lui.
    disk.refresh();
    let pushedStamp = seen.stamp;
    if (res.doc) {
      const loss = force === 'cloud' ? { label: 'Données du cloud reprises', reason: 'cloud' }
        : isBigLoss(seen.data, res.doc) ? { label: 'Données retirées depuis un autre appareil', reason: 'remote' } : {};
      pushedStamp = store.getState().actions.replaceData(res.doc, seen.data, /** @type {any} */ (loss));
      if (force === 'cloud') decisionId = store.getState().undoStack.at(-1).id;
    }
    remember(res, pushedStamp);
  }

  /**
   * @param {{ action: string, stamp?: number, base?: SyncBase }} res
   * @param {number} pushedStamp
   */
  function remember({ action, stamp, base = memory.load().base }, pushedStamp) {
    // Les données d'abord : cette mémoire ne vaut qu'avec elles.
    disk.flush();
    const lastSync = now();
    const was = memory.load();
    const isCited = action === 'push' || action === 'merge' || (was.isCited && was.userId === account.userId);
    keep({ userId: account.userId, remoteStamp: stamp, pushedStamp, lastSync, base, sent: [], isCited });
    view.setState({ ...calm, lastSync });
    // Changé pendant l'échange : au suivant.
    if (isDirty()) schedule();
  }

  function fail(e) {
    const t = now();
    const { failingSince = t } = memory.load();
    if (failingSince === t) keep({ ...memory.load(), failingSince });
    view.setState(({ conflict }) => ({ status: conflict ? 'conflict' : 'error', error: cloudError(e), isStuck: t - failingSince > STUCK_AFTER }));
    schedule(RETRY);
  }

  /**
   * Retient un envoi qui part : les derniers, et toujours celui qui est arrivé (`arrived`), sur lequel le cloud s'appuie.
   * @param {SentVersion} next
   * @param {SentVersion} [arrived]
   */
  function keepSent(next, arrived) {
    const sent = memory.load().sent || [];
    const from = sent.findIndex(x => x.rev === arrived?.rev);
    keep({ ...memory.load(), sent: [...sent.slice(from, from + 1), ...[...sent.slice(from + 1), next].slice(-3)] });
  }

  async function cycle(force) {
    const link = account;
    if (!link) return null;
    const isPending = () => !!view.getState().conflict && !force;
    if (!isOnline()) {
      view.setState(({ conflict }) => (conflict ? { error: force && 'Tu es hors ligne' } : { status: 'offline', error: null }));
      return null;
    }
    if (!isPending()) view.setState({ status: 'syncing', error: null });
    let seen = null;
    try {
      const res = await syncCycle({
        ...link, force, now, remember: keepSent,
        read() {
          if (account !== link) throw new Error('Déconnecté');
          disk.flush();
          disk.refresh();
          const s = store.getState();
          seen = { data: dataOf(s), stamp: s.stamp };
          return { local: seen.data, dirty: isDirty(), memory: memory.load() };
        }
      });
      if (account !== link) return null;
      if (res.action === 'conflict') view.setState({ status: 'conflict', conflict: { reason: res.reason, remote: res.remote } });
      else accept(res, seen, force);
      return res.action;
    } catch (e) {
      if (account === link && !isPending()) fail(e);
      return null;
    }
  }

  /** Un seul échange à la fois ; `work` ne signale jamais d'erreur. */
  function only(work) {
    current = alone(work).finally(() => {
      current = null;
      if (again) { again = false; run(); }
    });
    return current;
  }

  /**
   * Un échange avec le cloud. Pendant qu'un autre est en cours : juste après lui, car le cloud a pu changer depuis.
   * @param {Choice | null} [force] Décision de l'utilisateur.
   * @returns {Promise<string | null>} Ce qui a été fait.
   */
  function run(force = null) {
    if (current && force) return current.then(() => run(force));
    if (current) { again = true; return current; }
    return only(() => cycle(force));
  }

  store.subscribe((s, prev) => {
    if (s.stamp === prev.stamp) return;
    const isIn = stack => stack.some(e => e.id === decisionId);
    if (decisionId && !isIn(s.undoStack)) {
      decisionId = null;
      // Annulée, et pas seulement poussée hors de la pile : ne pas écraser le cloud avec les données revenues.
      if (s.redoStack.length > prev.redoStack.length) memory.save({});
    }
    schedule();
  });

  return {
    view,
    run,
    /** Envoie tout de suite ce qui attend (l'app passe en arrière-plan). */
    push: () => (isDirty() ? run() : null),
    /** Cette version vient d'être écrite, par un autre appareil ou par celui-ci (l'annonce devance souvent la réponse). */
    async notify(stamp) {
      while (current) await current;
      if (Number(stamp) !== Number(memory.load().remoteStamp)) await run();
    },
    /** Compte connecté : les échanges peuvent commencer. */
    connect(client, userId) {
      account = { client, userId };
      if (memory.load().hasLeft) keep({ ...memory.load(), hasLeft: false });
    },
    /** Plus rien ne part ni n'arrive. `isWanted` : demandé par l'utilisateur ; `forget` : le lien avec le compte est oublié. */
    disconnect({ isWanted = false, forget = false } = {}) {
      account = null;
      clearTimeout(timer);
      waitingSince = 0;
      if (forget) memory.save({});
      else if (isWanted) keep({ ...memory.load(), hasLeft: true, failingSince: undefined });
      view.setState({ ...calm, lastSync: memory.load().lastSync || null });
    },
    /** Cet appareil devrait être connecté, et ne l'est plus (session expirée ou fermée d'ailleurs). */
    isCutOff: () => !account && !!memory.load().userId && !memory.load().hasLeft,
    /**
     * Réponse à « À décider ».
     * @param {Choice} choice
     */
    resolve(choice) {
      const { conflict } = view.getState();
      if (choice === 'local' && conflict && conflict !== copied) keepPoint('replaced', conflict.remote);
      if (choice === 'local') copied = conflict;
      return run(choice);
    },
    /**
     * Efface le cloud, puis cet appareil ; les autres appareils suivront. Rien n'est effacé ici si le cloud ne répond
     * pas. L'effacement lui était peut-être tout de même parvenu : il n'est pas retenu comme un envoi d'ici, et l'échange
     * suivant videra donc aussi cet appareil.
     */
    async eraseEverywhere() {
      while (current) await current;
      const link = account;
      if (!link || !isOnline()) throw new Error('Rien n\'a été effacé\u00a0: il faut une connexion pour effacer le cloud');
      let isSent = false;
      const erase = async () => {
        const res = await syncCycle({
          ...link, force: 'local', now, remember: () => { isSent = true; }, read: () => ({ local: NO_DATA, dirty: true, memory: memory.load() })
        });
        // Le cloud en savait plus que cet appareil : une copie en est gardée aussi.
        if (res.remote && isBigLoss(res.remote, dataOf(store.getState()))) keepPoint('replaced', res.remote);
        store.getState().actions.resetAll();
        if (account === link) remember(res, store.getState().stamp);
      };
      let error = null;
      await only(() => erase().catch(e => {
        if (!isSent) throw e;
        return erase();
      }).catch(e => {
        error = e;
        again ||= isSent;
      }));
      if (!error) return;
      throw new Error(isSent
        ? 'Le cloud n\'a pas répondu. S\'il a tout effacé, cet appareil suivra à la prochaine synchro.'
        : `Rien n'a été effacé\u00a0: ${cloudError(error)}`, { cause: error });
    }
  };
}
