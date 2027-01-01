// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { cloudError, signInByLink, signOutHere, storedUser } from '../../src/services/cloudAccount.js';

const KEY = 'sb-projet-auth-token';
const clientWith = signOut => ({ auth: { storageKey: KEY, signOut } });
beforeEach(() => { localStorage.setItem(KEY, JSON.stringify({ access_token: 'x', expires_at: 1, user: { id: 'u1', email: 'joueur@example.com', role: 'authenticated' } })); });
afterEach(() => { vi.useRealTimers(); });

describe('compte connecté sur cet appareil', () => {
  it('connu d\'après la session gardée, même expirée ; aucun sans session lisible', () => {
    const client = clientWith(async () => ({}));
    expect(storedUser(client)).toEqual({ id: 'u1', email: 'joueur@example.com' });
    localStorage.setItem(KEY, '{"user":');
    expect(storedUser(client)).toBe(null);
    localStorage.removeItem(KEY);
    expect(storedUser(client)).toBe(null);
  });

  it('lien de l\'e-mail : sa session s\'ouvre ; s\'il ne marche plus, rien n\'est touché sur un appareil connecté', async () => {
    const link = { access_token: 'a', refresh_token: 'r' };
    const auth = { getUser: vi.fn(async () => ({ error: null })), setSession: vi.fn(async () => ({ error: null })) };
    expect(await signInByLink({ auth }, link)).toBe(true);
    expect(auth.setSession).toHaveBeenCalledWith(link);
    auth.setSession.mockClear();
    auth.getUser.mockResolvedValue({ error: new Error('invalid JWT') });
    expect(await signInByLink({ auth }, link)).toBe(false);
    expect(auth.setSession).not.toHaveBeenCalled();
  });

  it('déconnexion de cet appareil seulement', async () => {
    const signOut = vi.fn(async () => ({ error: null }));
    await signOutHere(clientWith(signOut));
    expect(signOut).toHaveBeenCalledWith({ scope: 'local' });
    expect(localStorage.getItem(KEY)).toBe(null);
  });

  it('serveur muet ou hors ligne : la session est oubliée quand même', async () => {
    vi.useFakeTimers();
    const done = vi.fn();
    signOutHere(clientWith(() => new Promise(() => {}))).then(done);
    await vi.advanceTimersByTimeAsync(4000);
    expect(done).not.toHaveBeenCalled();
    await vi.advanceTimersByTimeAsync(2000);
    expect(done).toHaveBeenCalled();
    expect(localStorage.getItem(KEY)).toBe(null);
    localStorage.setItem(KEY, '{}');
    await signOutHere(clientWith(async () => { throw new TypeError('Failed to fetch'); }));
    expect(localStorage.getItem(KEY)).toBe(null);
  });

  it('erreurs du serveur dites en français', () => {
    const say = (message, more) => cloudError(Object.assign(new Error(message), more));
    expect(say('TypeError: Failed to fetch')).toBe('Le serveur ne répond pas');
    expect(say('The operation timed out.')).toBe('Le serveur ne répond pas');
    expect(say('Token has expired or is invalid', { code: 'otp_expired', status: 403 })).toContain('Code faux ou expiré');
    expect(say('For security purposes, you can only request this after 45 seconds.', { status: 429 })).toContain('attends une minute');
    expect(say('Invalid API key')).toContain('Clé publique refusée');
    expect(say('Could not find the table \'public.shiny_data\' in the schema cache', { code: 'PGRST205' })).toMatch(/pas encore prêt.*le script \(Outils → Données → Configurer le serveur\)/);
    expect(say('permission denied for table shiny_data', { code: '42501' })).toMatch(/relance le script \(Outils → Données → Configurer le serveur\)/);
    expect(say('Invalid supabaseUrl: Provided URL is malformed.')).toContain('Adresse du projet invalide');
    expect(say('JWT expired', { code: 'PGRST303' })).toContain('connexion a expiré');
    expect(cloudError('autre chose')).toBe('autre chose');
  });
});
