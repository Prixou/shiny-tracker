// Compte et synchro cloud, pour les écrans : connexion, échanges au bon moment, décision à prendre.
import { createContext, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { useStore } from 'zustand';
import { useDisk, useStoreApi } from './StoreProvider.jsx';
import { createCloudSync } from './cloudSync.js';
import { keepPoint } from './restorePoints.js';
import { useLink } from '../lib/hooks.js';
import { TABLE } from '../services/cloud.js';
import { cloudError, getClient, getCloudConfig, resetClient, saveCloudConfig, signInByLink, signOutHere, storedUser } from '../services/cloudAccount.js';

const CloudContext = createContext({ config: null, status: 'off' });
export const useCloud = () => useContext(CloudContext);

/** Lien de connexion reçu par e-mail : la session qu'il apporte, ou `isRefused` s'il a expiré ou déjà servi. */
function signInLink(url) {
  const link = new URLSearchParams(url.split('#')[1]);
  const [access_token, refresh_token] = [link.get('access_token'), link.get('refresh_token')];
  if (access_token && refresh_token) return { access_token, refresh_token };
  return link.has('error_code') ? { isRefused: true } : null;
}

/** Erreurs du serveur dites en français. */
const checked = async answer => {
  const { error } = await answer;
  if (error) throw new Error(cloudError(error));
};

export function CloudProvider({ children }) {
  const store = useStoreApi();
  const disk = useDisk();
  const [sync] = useState(() => createCloudSync(store, { disk, keepPoint }));
  const view = useStore(sync.view);
  const [config, setConfigState] = useState(getCloudConfig);
  const [client, setClient] = useState(null);
  const [user, setUser] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [deciding, setDeciding] = useState(false);
  const [link, setLink] = useLink(signInLink);
  /** Connexion qui vient d'être demandée : une question éventuelle se pose tout de suite. */
  const signingIn = useRef(false);

  // Client Supabase chargé seulement si la synchro est configurée.
  useEffect(() => {
    if (!config) return;
    let alive = true;
    let sub = null;
    getClient(config).then(c => {
      if (!alive) return;
      const readUser = () => setUser(was => { const next = storedUser(c); return next?.id === was?.id ? was : next; });
      setClient(c);
      readUser();
      sub = c.auth.onAuthStateChange(() => { if (alive) readUser(); }).data.subscription;
    }).catch(e => { if (alive) setLoadError(cloudError(e)); });
    return () => {
      alive = false;
      sub?.unsubscribe();
      setClient(null);
      setUser(null);
      setLoadError(null);
    };
  }, [config]);

  const userId = user?.id;
  useEffect(() => {
    if (!client || !link || (link.isRefused && !userId)) return;
    setLink(null);
    if (link.isRefused) return; // déjà connecté : rien à dire
    signingIn.current = true;
    signInByLink(client, link).then(isDone => { if (!isDone) setLink({ isRefused: true }); });
  }, [client, link, setLink, userId]);

  // Échanges à la connexion, au retour dans l'app ou du réseau, à la mise en arrière-plan, et dès qu'un autre appareil écrit.
  useEffect(() => {
    if (!client || !userId) return;
    sync.connect(client, userId);
    sync.run().then(action => {
      if (action === 'conflict' && signingIn.current) setDeciding(true);
      signingIn.current = false;
    });
    const onNetwork = () => { sync.run(); };
    const onVisibility = () => { if (document.visibilityState === 'visible') sync.run(); else sync.push(); };
    document.addEventListener('visibilitychange', onVisibility);
    window.addEventListener('online', onNetwork);
    window.addEventListener('offline', onNetwork);
    const channel = client.channel(`shiny-${userId}`)
      .on('postgres_changes', { event: '*', schema: 'public', table: TABLE, filter: `user_id=eq.${userId}` }, payload => { sync.notify(payload.new?.client_stamp); })
      .subscribe();
    return () => {
      document.removeEventListener('visibilitychange', onVisibility);
      window.removeEventListener('online', onNetwork);
      window.removeEventListener('offline', onNetwork);
      client.removeChannel(channel);
      sync.disconnect();
    };
  }, [client, userId, sync]);

  const value = useMemo(() => ({
    config,
    user,
    status: !config ? 'off' : loadError ? 'error' : !client ? 'loading' : !user ? 'signedOut' : view.status,
    error: loadError || view.error,
    /** Panne qui dure ; compte perdu sans qu'on l'ait demandé. */
    isStuck: !!user && view.isStuck,
    isCutOff: !!client && !user && sync.isCutOff(),
    /** Le lien de connexion qu'on vient d'ouvrir ne marche plus. */
    hasBadLink: !!link?.isRefused && !!client && !user,
    forgetLink: () => setLink(null),
    lastSync: view.lastSync,
    /** À décider : { reason, remote } ; la synchro attend. */
    conflict: view.conflict,
    deciding: deciding && !!view.conflict,
    openDecision: () => setDeciding(true),
    closeDecision: () => setDeciding(false),
    /** Vrai si le choix a été appliqué ; sinon, `error` dit pourquoi. */
    async resolve(choice) {
      const isDone = !!await sync.resolve(choice);
      if (isDone) setDeciding(false);
      return isDone;
    },
    setConfig(cfg) {
      saveCloudConfig(cfg);
      resetClient();
      setConfigState(getCloudConfig());
    },
    sendCode: email => checked(client.auth.signInWithOtp({ email, options: { emailRedirectTo: window.location.origin + window.location.pathname } })),
    async verifyCode(email, token) {
      signingIn.current = true;
      await checked(client.auth.verifyOtp({ email, token, type: 'email' }));
    },
    /** `forget` : à la prochaine connexion, cet appareil repart de zéro. */
    async signOut({ forget = false } = {}) {
      // La synchro s'arrête d'abord : rien de ce qui suit ne part vers le cloud.
      sync.disconnect({ isWanted: true, forget });
      setDeciding(false);
      const loaded = client || await getClient(config).catch(() => null);
      if (loaded) await signOutHere(loaded);
      setUser(null);
    },
    /** Vrai si l'échange a eu lieu. */
    async syncNow() {
      if (loadError) { setConfigState(getCloudConfig()); return false; }
      const action = await sync.run();
      if (action === 'conflict') setDeciding(true);
      return !!action;
    },
    eraseEverywhere: () => sync.eraseEverywhere()
  }), [config, user, client, loadError, view, deciding, link, setLink, sync]);

  return <CloudContext.Provider value={value}>{children}</CloudContext.Provider>;
}
