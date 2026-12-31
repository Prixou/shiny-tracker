import { describe, it, expect } from 'vitest';
import { initialTab, takeStart } from '../../src/app/navigation.js';

/** Page ouverte à cette adresse ; `address` : adresse affichée ensuite. */
function pageAt(path) {
  const page = {
    location: { href: `https://exemple.fr${path}` },
    history: {
      state: { step: 1 },
      replaceState(state, _, url) { page.history.state = state; page.location.href = new URL(url, page.location.href).href; }
    },
    get address() { return page.location.href.replace('https://exemple.fr', ''); }
  };
  return page;
}

describe('adresse d\'ouverture (raccourcis de l\'icône)', () => {
  it('lit l\'onglet et le panneau demandés, puis les retire de l\'adresse', () => {
    const page = pageAt('/shiny-tracker/?tab=hunts&ouvrir=ce-soir');
    expect(takeStart(page)).toEqual({ tab: 'hunts', panel: 'ce-soir' });
    expect(page.address).toBe('/shiny-tracker/');
    // Un rechargement ne rejoue pas la demande, et l'étape du bouton retour est intacte.
    expect(takeStart(page)).toEqual({ tab: null, panel: null });
    expect(page.history.state).toEqual({ step: 1 });
  });

  it('garde le reste de l\'adresse, dont un lien d\'import', () => {
    const page = pageAt('/?tab=journal&source=partage#import=abc');
    expect(takeStart(page).tab).toBe('journal');
    expect(page.address).toBe('/?source=partage#import=abc');
  });

  it('ignore ce qu\'il ne connaît pas', () => {
    const page = pageAt('/?tab=inconnu&ouvrir=tout');
    expect(takeStart(page)).toEqual({ tab: null, panel: null });
    expect(page.address).toBe('/');
  });

  it('sans demande : dernier onglet utilisé, sinon le Pokédex', () => {
    expect(initialTab({ tab: 'journal' }, null)).toBe('journal');
    expect(initialTab({ tab: 'journal' }, 'hunts')).toBe('hunts');
    expect(initialTab({ tab: 'ancien' }, null)).toBe('dex');
    expect(initialTab({}, null)).toBe('dex');
  });
});
