// @vitest-environment jsdom
import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest';
import { shareFile } from '../../src/lib/share.js';
import { BACKUP_DAYS, backupAge, buildExport, daysSinceBackup, parseImport } from '../../src/domain/backup.js';
import { normalizeCatch } from '../../src/domain/catch.js';
import { DEFAULT_SETTINGS } from '../../src/domain/settings.js';

/** Chrome sur Android : ni l'extension ni le type JSON ne sont permis, et `canShare` répond oui quand même. */
const chrome = async ({ files: [file] }) => {
  if (!/\.(txt|csv|png|pdf)$/.test(file.name) || !/^(text|image)\//.test(file.type)) throw new DOMException('Permission denied', 'NotAllowedError');
};
const TEXT = JSON.stringify(buildExport({ catches: [normalizeCatch({ key: '25', id: 'c1', notes: 'été' })], hunts: [], wishlist: {}, lists: [], settings: DEFAULT_SETTINGS }));
let downloads;

beforeEach(() => {
  downloads = [];
  URL.createObjectURL = vi.fn(() => 'blob:x');
  URL.revokeObjectURL = vi.fn();
  vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function click() { downloads.push(this.download); });
  navigator.canShare = vi.fn(() => true);
  navigator.share = vi.fn(chrome);
});
afterEach(() => { vi.restoreAllMocks(); delete navigator.canShare; delete navigator.share; });

describe('partager une sauvegarde', () => {
  it('en .txt, accepté par Chrome sur Android ; le contenu se réimporte tel quel', async () => {
    expect(await shareFile('shiny-hunter-2026-10-08.json', TEXT)).toBe('shared');
    const [file] = navigator.share.mock.lastCall[0].files;
    expect([file.name, file.type]).toEqual(['shiny-hunter-2026-10-08.txt', 'text/plain']);
    expect(parseImport(await file.text()).catches).toMatchObject([{ id: 'c1', key: '25', notes: 'été' }]);
    expect(downloads).toEqual([]);
  });

  it('refusé ou absent : le fichier est téléchargé ; abandonné : rien', async () => {
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    navigator.share = vi.fn(async () => { throw new DOMException('Permission denied', 'NotAllowedError'); });
    expect(await shareFile('sauvegarde.json', TEXT)).toBe('downloaded');
    expect(downloads).toEqual(['sauvegarde.json']);
    navigator.canShare = () => false;
    expect(await shareFile('sauvegarde.json', TEXT)).toBe('downloaded');
    delete navigator.canShare;
    expect(await shareFile('sauvegarde.json', TEXT)).toBe('downloaded');
    expect(downloads).toHaveLength(3);
    navigator.canShare = () => true;
    navigator.share = vi.fn(async () => { throw new DOMException('Share canceled', 'AbortError'); });
    expect(await shareFile('sauvegarde.json', TEXT)).toBe('cancelled');
    expect(downloads).toHaveLength(3);
  });
});

describe('dernière sauvegarde', () => {
  it('en jours du calendrier, sans date absurde', () => {
    const now = new Date(2026, 11, 31, 0, 30).getTime();
    const age = at => backupAge(daysSinceBackup(at, now));
    expect(age(undefined)).toBe('aucune connue');
    expect(age('hier')).toBe('aucune connue');
    expect(age(now - 60_000)).toBe('aujourd\'hui');
    expect(age(new Date(2026, 11, 30, 23, 0).getTime())).toBe('hier');
    expect(age(new Date(2026, 11, 19, 12, 0).getTime())).toBe('il y a 12 jours');
    expect(age(now + 3 * 86_400_000)).toBe('aujourd\'hui'); // horloge reculée depuis
    expect(BACKUP_DAYS).toBe(30);
  });
});
