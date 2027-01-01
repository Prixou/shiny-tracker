import { describe, it, expect, vi } from 'vitest';
import { createBackStack } from '../../src/lib/backStack.js';

/** Historique de navigateur simulé : `go` est asynchrone, comme dans un vrai navigateur, et sans effet au-delà des bords. */
function browser(initial = [null]) {
  let entries = initial.map(state => ({ state, hash: '' }));
  let at = entries.length - 1;
  let pop = () => {};
  const page = { pathname: '/app/', search: '', get hash() { return entries[at].hash; } };
  const history = {
    get state() { return entries[at].state; },
    get length() { return entries.length; },
    pushState(state) { entries.splice(++at, Infinity, { ...entries[at - 1], state }); },
    replaceState(state, _title, url) { entries[at] = { state, hash: url.split('#')[1] || '' }; },
    go(n) { setTimeout(() => { if (entries[at + n]) { at += n; pop(); } }); }
  };
  const { open, closePanels } = createBackStack({ history, page, onPop: fn => { pop = fn; } });
  return {
    history, page, closePanels, back: () => { history.go(-1); return settle(); },
    /** Lien vers l'app ouvert pendant qu'elle est là. Android (`only`) vide l'historique d'une app installée. */
    link({ hash = '#import=abc', only = false } = {}) {
      entries = [...(only ? [] : entries.slice(0, at + 1)), { state: null, hash }];
      at = entries.length - 1;
      pop();
    },
    /** Panneau ouvert ; `refuses` : il ne se ferme pas quand on le lui demande ; `page` : un onglet, pas un panneau. */
    panel(refuses = false, page = false) {
      const p = { open: true, asked: 0, close: () => {} };
      const release = open(() => { p.asked++; if (!refuses) p.close(); }, { page });
      p.close = () => { if (p.open) { p.open = false; release(); } };
      return p;
    },
    get steps() { return at; }
  };
}
const settle = async () => { for (let i = 0; i < 4; i++) await new Promise(r => { setTimeout(r); }); };

describe('bouton retour : une étape par panneau', () => {
  it('trois niveaux ouverts : un retour ne ferme que celui du dessus', async () => {
    const b = browser();
    const [tab, sheet, sub] = [b.panel(), b.panel(), b.panel()];
    await settle();
    expect(b.steps).toBe(3);
    await b.back();
    expect([tab.open, sheet.open, sub.open]).toEqual([true, true, false]);
    await b.back();
    expect([tab.open, sheet.open]).toEqual([true, false]);
    await b.back();
    expect(tab.open).toBe(false);
    expect(b.steps).toBe(0);
  });

  it('fermetures par l\'interface : les étapes disparaissent, même plusieurs à la fois et dans n\'importe quel ordre', async () => {
    const b = browser();
    const [tab, sheet, sub] = [b.panel(), b.panel(), b.panel()];
    await settle();
    sheet.close();
    sub.close();
    await settle();
    expect(b.steps).toBe(1);
    await b.back();
    expect(tab.open).toBe(false);
  });

  it('un panneau en remplace un autre : l\'historique ne bouge pas', async () => {
    const b = browser();
    const first = b.panel();
    await settle();
    const go = vi.spyOn(b.history, 'go');
    first.close();
    const second = b.panel();
    await settle();
    expect(go).not.toHaveBeenCalled();
    expect(b.steps).toBe(1);
    await b.back();
    expect(second.open).toBe(false);
  });

  it('ouvert pendant que le navigateur recule encore : l\'étape est ajoutée ensuite', async () => {
    const b = browser();
    const first = b.panel();
    await settle();
    first.close();
    await Promise.resolve(); // recul demandé, pas encore fait
    const second = b.panel();
    await settle();
    expect(b.steps).toBe(1);
    await b.back();
    expect(second.open).toBe(false);
    expect(b.steps).toBe(0);
  });

  it('un panneau qui refuse de se fermer garde son étape : « retour » ne quitte pas l\'app', async () => {
    const b = browser();
    const stubborn = b.panel(true);
    await settle();
    await b.back();
    await b.back();
    expect(stubborn).toMatchObject({ open: true, asked: 2 });
    expect(b.steps).toBe(1);
  });

  it('aller à un autre écran ferme tous les panneaux d\'un coup, mais pas l\'onglet dessous', async () => {
    const b = browser();
    const [tab, bank, sheet, hunt] = [b.panel(false, true), b.panel(), b.panel(), b.panel()];
    await settle();
    b.closePanels();
    await settle();
    expect([tab.open, bank.open, sheet.open, hunt.open]).toEqual([true, false, false, false]);
    expect(tab.asked).toBe(0);
    expect(b.steps).toBe(1);
    await b.back();
    expect(tab.open).toBe(false);
    expect(b.steps).toBe(0);
  });

  it('un onglet ouvert après un panneau passe dessous : « retour » ferme d\'abord le panneau', async () => {
    const b = browser();
    const selection = b.panel(); // mode sélection du Journal, retrouvé en revenant sur l'onglet
    const tab = b.panel(false, true);
    await settle();
    await b.back();
    expect([selection.open, tab.open]).toEqual([false, true]);
    await b.back();
    expect(tab.open).toBe(false);
  });

  it.each([
    ['dans le navigateur', false], ['dans l\'app installée, dont Android vide l\'historique', true]
  ])('lien d\'import ouvert %s : il se pose par-dessus ce qui était ouvert, sans retour en trop', async (_where, only) => {
    const b = browser();
    const [tab, sheet] = [b.panel(false, true), b.panel()];
    await settle();
    b.link({ only });
    const imported = b.panel();
    await settle();
    expect([tab.open, sheet.open, imported.open]).toEqual([true, true, true]);
    expect(b.steps).toBe(3);
    expect(b.page.hash).toBe('');
    await b.back();
    expect([tab.open, sheet.open, imported.open]).toEqual([true, true, false]);
    await b.back();
    expect([tab.open, sheet.open]).toEqual([true, false]);
    await b.back();
    expect(tab.open).toBe(false);
    expect(b.steps).toBe(0);
  });

  it.each(['#access_token=abc&refresh_token=def', '#error=access_denied&error_code=otp_expired'])('lien de connexion reçu par e-mail (%s) : pareil, « retour » ne le relit pas', async hash => {
    const b = browser();
    const [tab, sheet] = [b.panel(false, true), b.panel()];
    await settle();
    b.link({ hash });
    await settle();
    expect([tab.open, sheet.open]).toEqual([true, true]);
    expect(b.page.hash).toBe('');
    await b.back();
    expect([tab.open, sheet.open, b.steps]).toEqual([true, false, 1]);
  });

  it('page rechargée avec des panneaux ouverts : les étapes restées dans l\'historique sont retirées', async () => {
    const b = browser([null, { step: 1 }, { step: 2 }]);
    const tab = b.panel(); // l'onglet, rouvert au démarrage
    await settle();
    expect(b.steps).toBe(1);
    await b.back();
    expect(tab.open).toBe(false);
  });
});
