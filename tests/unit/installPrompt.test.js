import { describe, it, expect, vi } from 'vitest';
import { createInstallPrompt } from '../../src/lib/installPrompt.js';

/** Proposition d'installation du navigateur, telle que Chrome l'envoie. */
function promptEvent(outcome = 'accepted') {
  const e = new Event('beforeinstallprompt', { cancelable: true });
  return Object.assign(e, { prompt: vi.fn(), userChoice: Promise.resolve({ outcome }) });
}

describe('bouton « Installer l\'application »', () => {
  it('la proposition reçue au démarrage est gardée jusqu\'à l\'ouverture de l\'écran qui l\'utilise', async () => {
    const target = new EventTarget();
    const install = createInstallPrompt({ target });
    const e = promptEvent();
    target.dispatchEvent(e);
    // L'écran Données n'est ouvert que plus tard.
    expect(e.defaultPrevented).toBe(true);
    expect(install.getState()).toEqual({ canInstall: true, installed: false });
    expect(await install.prompt()).toBe(true);
    expect(e.prompt).toHaveBeenCalledTimes(1);
  });

  it('prévient l\'écran ouvert, et une proposition ne sert qu\'une fois', async () => {
    const target = new EventTarget();
    const install = createInstallPrompt({ target });
    const changed = vi.fn();
    const off = install.subscribe(changed);
    const e = promptEvent('dismissed');
    target.dispatchEvent(e);
    expect(changed).toHaveBeenCalledTimes(1);
    expect(await install.prompt()).toBe(false);
    expect(install.getState().canInstall).toBe(false);
    expect(await install.prompt()).toBe(false);
    expect(e.prompt).toHaveBeenCalledTimes(1);
    off();
    changed.mockClear();
    target.dispatchEvent(promptEvent());
    expect(changed).not.toHaveBeenCalled();
  });

  it('app installée depuis le menu du navigateur : plus rien à proposer', () => {
    const target = new EventTarget();
    const install = createInstallPrompt({ target });
    target.dispatchEvent(promptEvent());
    target.dispatchEvent(new Event('appinstalled'));
    expect(install.getState()).toEqual({ canInstall: false, installed: true });
    expect(createInstallPrompt({ target, installed: true }).getState().installed).toBe(true);
  });
});
