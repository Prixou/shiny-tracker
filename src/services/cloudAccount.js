// Serveur Supabase et compte connecté sur cet appareil.
const CONFIG_KEY = 'shp:cloud-config';

export function getCloudConfig() {
  const env = { url: import.meta.env?.VITE_SUPABASE_URL, key: import.meta.env?.VITE_SUPABASE_ANON_KEY };
  if (env.url && env.key) return { ...env, source: 'build' };
  try {
    const saved = JSON.parse(localStorage.getItem(CONFIG_KEY) || 'null');
    if (saved?.url && saved?.key) return { ...saved, source: 'local' };
  } catch { /* ignoré */ }
  return null;
}
export const saveCloudConfig = cfg => (cfg ? localStorage.setItem(CONFIG_KEY, JSON.stringify(cfg)) : localStorage.removeItem(CONFIG_KEY));

/** Un réseau qui ne répond plus ne doit pas bloquer les synchros suivantes. */
const TIMEOUT = 60_000;
const fetchInTime = (url, init) => fetch(url, { ...init, signal: init?.signal || AbortSignal.timeout?.(TIMEOUT) });

let clientPromise = null;
export function getClient(cfg) {
  if (!cfg) return null;
  clientPromise ||= import('@supabase/supabase-js').then(({ createClient }) => createClient(cfg.url, cfg.key, {
    // Le lien de l'e-mail est lu par l'app : Supabase le laisserait dans l'historique, où « retour » le relirait.
    auth: { persistSession: true, autoRefreshToken: true, detectSessionInUrl: false },
    global: { fetch: fetchInTime }
  })).catch(e => { clientPromise = null; throw e; });
  return clientPromise;
}
export const resetClient = () => { clientPromise = null; };

/**
 * Compte connecté, d'après la session gardée sur l'appareil : connu aussi hors ligne, quand elle ne peut pas être
 * renouvelée.
 * @param {any} client
 * @returns {{ id: string, email: string } | null}
 */
export function storedUser(client) {
  try {
    const { user } = JSON.parse(localStorage.getItem(client.auth.storageKey) || '{}');
    return user?.id ? { id: user.id, email: user.email || '' } : null;
  } catch { return null; }
}

/**
 * Ouvre la session apportée par le lien de l'e-mail. Vérifiée d'abord : un vieux lien ne déconnecte pas l'appareil.
 * @param {any} client
 * @param {{ access_token: string, refresh_token: string }} session
 * @returns {Promise<boolean>} Faux si le lien ne marche plus.
 */
export async function signInByLink(client, session) {
  const { error } = await client.auth.getUser(session.access_token);
  return !error && !(await client.auth.setSession(session)).error;
}

/** Le serveur n'a pas répondu à la déconnexion : on n'attend pas plus longtemps. */
const SIGN_OUT_PATIENCE = 5000;
/**
 * Déconnecte cet appareil, et lui seul. Hors ligne, sa session est oubliée quand même.
 * @param {any} client
 */
export async function signOutHere(client) {
  const answer = client.auth.signOut({ scope: 'local' }).catch(() => {});
  await Promise.race([answer, new Promise(resolve => setTimeout(resolve, SIGN_OUT_PATIENCE))]);
  localStorage.removeItem(client.auth.storageKey);
}

/** Le script du serveur, dans l'app. */
const SCRIPT_PLACE = '(Outils → Données → Configurer le serveur)';
/**
 * Erreur du serveur, en clair.
 * @param {any} e
 * @returns {string}
 */
export function cloudError(e) {
  const text = e?.message || String(e);
  if (/fetch|network|load failed|timed? ?out|abort/i.test(text)) return 'Le serveur ne répond pas';
  if (e?.code === 'otp_expired' || /token has expired or is invalid/i.test(text)) return 'Code faux ou expiré\u00a0: vérifie-le, ou demandes-en un autre';
  if (e?.status === 429 || /rate limit|security purposes/i.test(text)) return 'Trop de demandes à la suite\u00a0: attends une minute';
  if (/invalid api key/i.test(text)) return 'Clé publique refusée par le serveur\u00a0: vérifie-la';
  if (/supabaseurl/i.test(text)) return 'Adresse du projet invalide\u00a0: vérifie-la';
  // Session perdue, ou table créée sans les droits que Supabase ne donne plus d'office.
  if (e?.code === '42501') return `Accès refusé par le cloud\u00a0: reconnecte-toi, ou relance le script ${SCRIPT_PLACE}`;
  if (e?.code === 'PGRST205' || e?.code === '42P01') return `Ton projet Supabase n'est pas encore prêt\u00a0: lances-y le script ${SCRIPT_PLACE}`;
  if (e?.code === 'PGRST301' || /jwt/i.test(text)) return 'Ta connexion a expiré\u00a0: déconnecte-toi, puis reconnecte-toi';
  return text;
}
