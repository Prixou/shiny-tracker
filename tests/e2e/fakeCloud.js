import { test as base, expect } from './fixtures.js';

// Faux Supabase : une seule ligne (un seul compte), écriture conditionnelle, connexion par code et temps réel.

const UID = '11111111-1111-4111-8111-111111111111';
const SERVER = 'https://fakeproj.supabase.co';
const CORS = { 'access-control-allow-origin': '*', 'access-control-allow-headers': '*', 'access-control-allow-methods': '*' };

const part = o => Buffer.from(JSON.stringify(o)).toString('base64url');
function session() {
  const expires = Math.floor(Date.now() / 1000) + 30 * 86400;
  return {
    access_token: `${part({ alg: 'HS256', typ: 'JWT' })}.${part({ sub: UID, exp: expires, role: 'authenticated' })}.${part('signature')}`,
    refresh_token: 'r', token_type: 'bearer', expires_in: 30 * 86400, expires_at: expires,
    user: { id: UID, aud: 'authenticated', role: 'authenticated', email: 'joueur@example.com', app_metadata: {}, user_metadata: {}, created_at: '2026-01-01T00:00:00Z' }
  };
}
/** Adresse de retour du lien reçu par e-mail. */
export function signInLink() {
  const { access_token, refresh_token, expires_in, expires_at } = session();
  return `#${new URLSearchParams({ access_token, refresh_token, expires_in, expires_at, token_type: 'bearer', type: 'magiclink' })}`;
}
/** Le même, quand il a expiré. */
export const EXPIRED_LINK = '#error=access_denied&error_code=otp_expired&error_description=Email+link+is+invalid+or+has+expired';

/** Stockage local d'un appareil relié au serveur, déjà connecté ou non. */
export const linked = ({ signedIn = true } = {}) => ({
  'cloud-config': { url: SERVER, key: 'k'.repeat(40) },
  ...(signedIn ? { 'sb-fakeproj-auth-token': session() } : {})
});

/** Remplit le stockage avant le premier chargement de la page. */
const fill = (page, data) => page.addInitScript(entries => {
  if (sessionStorage.getItem('seeded')) return;
  for (const [k, v] of entries) localStorage.setItem(k, JSON.stringify(v));
  sessionStorage.setItem('seeded', '1');
}, Object.entries(data).map(([k, v]) => [/^(shp:|sb-)/.test(k) ? k : `shp:${k}`, v]));

/** @typedef {{ row: any, down: boolean, replyAfter: number, signedOut: string[], attach: (page: import('@playwright/test').Page) => Promise<void>, put: (doc: object) => void }} FakeCloud */

/** @returns {FakeCloud} */
function createCloud() {
  const sockets = new Set();
  const cloud = {
    row: null, down: false, signedOut: [],
    /** La prochaine écriture est faite et annoncée tout de suite, mais sa réponse met ce temps (ms) à revenir. */
    replyAfter: 0,
    /** Contenu du cloud, comme écrit par un autre appareil. */
    put(doc) {
      const stamp = (cloud.row?.client_stamp || Date.now()) + 1;
      cloud.row = { user_id: UID, doc: { v: 3, catches: [], hunts: [], wishlist: {}, lists: [], ...doc }, client_stamp: stamp, updated_at: new Date(stamp).toISOString() };
      announce();
    },
    async attach(page) {
      await page.routeWebSocket(/fakeproj\.supabase\.co/, onSocket);
      await page.route(/^https:\/\/fakeproj\.supabase\.co\//, onRequest);
    }
  };
  function announce() {
    for (const s of sockets) for (const [topic, join] of s.topics) {
      const data = { schema: 'public', table: 'shiny_data', commit_timestamp: new Date().toISOString(), type: 'UPDATE', columns: [{ name: 'client_stamp', type: 'int8' }], record: { client_stamp: cloud.row.client_stamp }, old_record: {}, errors: null };
      s.ws.send(JSON.stringify([join, null, topic, 'postgres_changes', { ids: [1], data }]));
    }
  }
  function onSocket(ws) {
    const s = { ws, topics: new Map() };
    sockets.add(s);
    ws.onClose(() => sockets.delete(s));
    ws.onMessage(raw => {
      const [join, ref, topic, event, payload] = JSON.parse(raw);
      const reply = response => ws.send(JSON.stringify([join, ref, topic, 'phx_reply', { status: 'ok', response }]));
      if (event === 'phx_join') {
        s.topics.set(topic, join);
        reply({ postgres_changes: (payload.config?.postgres_changes || []).map((c, i) => ({ id: i + 1, ...c })) });
      } else {
        if (event === 'phx_leave') s.topics.delete(topic);
        reply({});
      }
    });
  }
  async function onRequest(route) {
    const req = route.request();
    const url = new URL(req.url());
    const answer = (status, json) => route.fulfill({ status, headers: { ...CORS, 'content-type': 'application/json' }, body: json === undefined ? '' : JSON.stringify(json) });
    if (req.method() === 'OPTIONS') return answer(204);
    if (cloud.down) return route.abort();
    if (url.pathname === '/auth/v1/verify') return answer(200, session());
    if (url.pathname === '/auth/v1/user') return answer(200, session().user);
    if (url.pathname === '/auth/v1/logout') { cloud.signedOut.push(url.searchParams.get('scope')); return answer(204); }
    if (url.pathname.startsWith('/auth/v1/')) return answer(200, {});
    if (req.method() === 'GET') return answer(200, cloud.row ? [cloud.row] : []);
    const isFirst = req.method() === 'POST';
    if (isFirst && cloud.row) return answer(409, { code: '23505', message: 'duplicate key value violates unique constraint' });
    if (!isFirst && url.searchParams.get('client_stamp') !== `eq.${cloud.row?.client_stamp}`) return answer(200, []);
    cloud.row = req.postDataJSON();
    announce();
    const late = cloud.replyAfter;
    cloud.replyAfter = 0;
    if (late) await new Promise(done => { setTimeout(done, late); });
    return answer(isFirst ? 201 : 200, [{ client_stamp: cloud.row.client_stamp }]);
  }
  return cloud;
}

/** `cloud` : le serveur ; `otherDevice(data)` : un deuxième appareil, avec son propre stockage. */
export const test = base.extend({
  seed: async ({ page }, use) => { await use(data => fill(page, data)); },
  cloud: async ({ page }, use) => {
    const cloud = createCloud();
    await cloud.attach(page);
    await use(cloud);
  },
  otherDevice: async ({ browser, cloud }, use) => {
    const contexts = [];
    await use(async (data = {}) => {
      const context = await browser.newContext();
      contexts.push(context);
      const page = await context.newPage();
      await page.route(/^https?:\/\/(?!127\.0\.0\.1|localhost)/, route => route.abort());
      await cloud.attach(page);
      await fill(page, { ...linked(), ...data });
      return page;
    });
    for (const context of contexts) await context.close();
  }
});

export { expect };
