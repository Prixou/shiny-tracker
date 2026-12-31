import { describe, it, expect } from 'vitest';
import { journalEntries, journalGroups, journalList } from '../../src/domain/journal.js';
import { computeStats } from '../../src/domain/stats.js';
import { createCatch, latestByKey } from '../../src/domain/catch.js';

describe('journal trié par numéro du Pokédex', () => {
  const catches = ['194-paldea', '58-hisui', '26-alola', '152', '26', '77-galar', '722'].map(key => createCatch(key));
  const list = journalList(journalEntries(catches), { sort: 'dex' });

  it('l\'ordre reste celui des numéros nationaux', () => {
    expect(list.map(e => e.key)).toEqual(['26', '26-alola', '58-hisui', '77-galar', '152', '194-paldea', '722']);
  });

  it('une forme régionale est rangée dans sa région, et les régions suivent l\'ordre des générations', () => {
    expect(journalGroups(list, 'dex').map(g => [g.label, g.items.map(e => e.key)])).toEqual([
      ['Kanto', ['26']],
      ['Johto', ['152']],
      ['Alola', ['26-alola', '722']],
      ['Galar', ['77-galar']],
      ['Hisui', ['58-hisui']],
      ['Paldea', ['194-paldea']]
    ]);
  });

  it('les Stats comptent les mêmes régions que le Journal', () => {
    const stats = computeStats({ shinies: latestByKey(catches), catches, hunts: [] });
    const caught = Object.fromEntries(stats.byRegion.filter(r => r.value).map(r => [r.name, r.value]));
    expect(caught).toEqual(Object.fromEntries(journalGroups(list, 'dex').map(g => [g.label, g.items.length])));
  });
});
