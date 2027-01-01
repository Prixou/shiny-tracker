// Objectifs (⭐) changés sur deux appareils hors ligne : toutes les paires de gestes, puis la synchro.
import { describe, it, expect } from 'vitest';
import { mergeData } from '../../src/domain/sync.js';
import { linked } from './cloudLab.js';

const DRACO = '148';
const DRACOLOSSE = '149';
const copies = d => d.get().catches.filter(c => c.key === DRACO);
/** Gestes possibles : chacun répond s'il a pu se faire. */
const GESTURES = {
  ajoute: d => !!d.a.addCatch(DRACO),
  'retire le premier': d => copies(d)[0] && (d.a.removeCatch(copies(d)[0].id), true),
  'retire le dernier': d => copies(d)[1] && (d.a.removeCatch(copies(d).at(-1).id), true),
  décoche: d => copies(d)[0] && (d.a.removeCatchesOf(DRACO), true),
  'fait évoluer le premier': d => copies(d)[0] && (d.a.evolveCatch(copies(d)[0].id, DRACOLOSSE), true),
  'fait évoluer le dernier': d => copies(d)[1] && (d.a.evolveCatch(copies(d).at(-1).id, DRACOLOSSE), true),
  'donne un surnom': d => copies(d)[0] && (d.a.updateCatch(copies(d)[0].id, { nickname: 'Azur' }), true)
};
const STARTS = {
  'objectif pas encore atteint': a => a.toggleWish(DRACO),
  'une capture': a => { a.toggleWish(DRACO); a.addCatch(DRACO); },
  'deux captures, la plus ancienne était l\'objectif': a => { a.toggleWish(DRACO); a.addCatch(DRACO); a.addCatch(DRACO); },
  'deux captures, la plus récente était l\'objectif': a => { a.addCatch(DRACO); a.toggleWish(DRACO); a.addCatch(DRACO); }
};
const names = Object.keys(GESTURES);
const SEQUENCES = [[], ...names.map(x => [x]), ...names.flatMap(x => names.map(y => [x, y]))];

/** Ce qui ne va pas après la synchro, en une phrase par défaut. */
function defects({ phone, pc, before, after, evolved }) {
  const { catches, wishlist } = phone.get();
  const left = catches.filter(c => c.key === DRACO);
  const has = (list, id) => list.some(c => c.id === id);
  // Personne n'a touché à cet exemplaire, sauf l'appareil qui l'a supprimé.
  const isUntouched = (list, was) => { const c = list.find(x => x.id === was.id); return !c || (c.key === was.key && c.nickname === was.nickname); };
  const deleted = before.filter(c => after.some(list => !has(list, c.id)));
  const added = after.flat().filter(c => !has(before, c.id));
  return [
    JSON.stringify([catches, wishlist]) !== JSON.stringify([pc.get().catches, pc.get().wishlist]) && 'les appareils diffèrent',
    deleted.some(c => has(catches, c.id) && after.every(list => isUntouched(list, c))) && 'une capture supprimée revient',
    added.some(c => !has(catches, c.id)) && 'une capture ajoutée se perd',
    left.length > 0 && wishlist[DRACO] && 'une étoile sur un Pokémon capturé',
    !evolved && !left.length && !wishlist[DRACO] && 'l\'objectif se perd',
    !evolved && left.length > 0 && !left.some(c => c.wished) && 'aucun exemplaire ne se souvient de l\'objectif',
    (wishlist[DRACOLOSSE] || catches.some(c => c.key === DRACOLOSSE && c.wished)) && 'l\'évolution devient un objectif'
  ].filter(Boolean);
}

describe('objectifs sur deux appareils', () => {
  it.each(Object.entries(STARTS))('%s : rien ne se perd ni ne revient, quels que soient les gestes de chacun', async (_, fill) => {
    const found = [];
    let tried = 0;
    for (const mine of SEQUENCES) for (const theirs of SEQUENCES.filter(x => x.length + mine.length < 4)) {
      const { phone, pc } = await linked(a => { a.addCatch('1'); fill(a); });
      const before = phone.get().catches;
      if (!mine.every(x => GESTURES[x](phone)) || !theirs.every(x => GESTURES[x](pc))) continue;
      const after = [phone.get().catches, pc.get().catches];
      for (let i = 0; i < 2; i++) for (const d of [phone, pc]) await d.exchange();
      tried++;
      const evolved = [...mine, ...theirs].some(x => x.startsWith('fait évoluer'));
      for (const what of defects({ phone, pc, before, after, evolved })) found.push(`${what} : téléphone ${mine.join(', ') || '—'} ; PC ${theirs.join(', ') || '—'}`);
    }
    expect(tried).toBeGreaterThan(20);
    expect(found).toEqual([]);
  });

  it('version commune réduite à ses dates : l\'objectif retiré à la main sur un appareil l\'est partout', () => {
    const T = Date.UTC(2026, 11, 1);
    const copy = { id: 'a', key: DRACO, timestamp: T, date: '2026-12-01', updatedAt: T, wished: true };
    const data = (catches, wishlist = {}) => ({ catches, hunts: [], lists: [], wishlist });
    const base = { catches: { a: T }, hunts: {}, lists: {}, wishlist: {} };
    // Supprimée ici, avec son étoile rendue puis enlevée ; inchangée là-bas.
    for (const sides of [[data([]), data([copy])], [data([copy]), data([])]]) expect(mergeData(...sides, base, T + 9)).toEqual(data([]));
    for (const sides of [[data([], { [DRACO]: true }), data([copy])], [data([copy]), data([], { [DRACO]: true })]]) {
      expect(mergeData(...sides, base, T + 9)).toEqual(data([], { [DRACO]: true }));
    }
  });
});
