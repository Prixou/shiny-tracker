import { describe, it, expect, beforeAll } from 'vitest';
import { BANK_DEADLINE, bankOpen, bankDaysLeft, viaBank, bankPriorities, EXCLUSIVE_NOTES, groupByMethod, isBankOnly, MIN_GAIN } from '../../src/domain/bank.js';
import { loadEncounters } from '../../src/services/encounters.js';
import { bestOptions, optionRank } from '../../src/domain/bestOptions.js';
import { GAME_BY_ID } from '../../src/data/games.js';
import { getPokemon } from '../../src/data/pokedex.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });

describe('fermeture de la Banque Pokémon', () => {
  it('date officielle : 25 février 2027 à 19 h, heure du Pacifique', () => {
    expect(new Date(BANK_DEADLINE).toISOString()).toBe('2027-02-26T03:00:00.000Z');
    expect(bankOpen(Date.parse('2027-02-26T02:59:00Z'))).toBe(true);
    expect(bankOpen(Date.parse('2027-02-26T03:00:00Z'))).toBe(false);
    expect(bankDaysLeft(Date.parse('2027-02-25T03:00:00Z'))).toBe(1);
    expect(bankDaysLeft(Date.parse('2027-03-01T00:00:00Z'))).toBe(0);
  });

  it('seuls les jeux DS, 3DS et Console virtuelle passent par la Banque', () => {
    for (const g of ['xy', 'oras', 'sm', 'usum', 'bw', 'b2w2', 'dpp', 'hgss', 'gsc', 'rbj']) expect(viaBank(g)).toBe(true);
    for (const g of ['sv', 'za', 'pla', 'swsh', 'bdsp', 'letsgo', 'pogo', 'frlg', 'other', 'inconnu']) expect(viaBank(g)).toBe(false);
  });
});

describe('priorités avant la fermeture', () => {
  it('« seulement DS/3DS » : aucune option dans un jeu Switch', () => {
    const { only } = bankPriorities(data, { shinies: {} });
    // Rattata et Rattatac d'Alola (échange avec un personnage dans Let's Go), Celebi, Spinda, Type:0, Silvallié, Vémini, Mandrillon.
    expect(only.map(e => e.p.key).sort()).toEqual(['19-alola', '20-alola', '251', '327', '772', '773', '803', '804']);
    for (const e of only) {
      expect(viaBank(e.best.game)).toBe(true);
      expect(e.gain).toBe(Infinity);
      const onSwitch = bestOptions(e.p, data).main.filter(o => GAME_BY_ID[o.game].platform === 'switch' || GAME_BY_ID[o.game].onSwitch);
      // Seule exception : le Spinda de Diamant Étincelant / Perle Scintillante, refusé par HOME.
      expect(onSwitch.map(o => o.game), e.p.name).toEqual(e.p.key === '327' ? ['bdsp'] : []);
    }
    for (const key of Object.keys(EXCLUSIVE_NOTES)) expect(only.some(e => e.p.key === key), key).toBe(true);
  });

  it('un Pokémon qui évolue par une pré-évolution chassable sur Switch n\'est pas perdu', () => {
    // Serpang et Rosabyss : Coquiperl au Poké Radar ou en œuf, puis échange, dans Diamant Étincelant / Perle Scintillante.
    for (const key of ['367', '368', '276', '277']) {
      const p = getPokemon(key);
      expect(isBankOnly(p, data, bestOptions(p, data).main), p.name).toBe(false);
    }
  });

  it('Darkrai et Shaymin : jamais cités, leur rencontre sur Switch demande un objet qui n\'est plus distribué', () => {
    const { only, easier } = bankPriorities(data, { shinies: {} });
    expect([...only, ...easier].filter(e => ['491', '492'].includes(e.p.key))).toEqual([]);
  });

  it('méthode masquée : ignorée, sauf si c\'est le seul moyen', () => {
    const { only, easier } = bankPriorities(data, { shinies: {}, prefs: { hidden: new Set(['reset', 'radar']) } });
    expect(only.find(e => e.p.key === '251')).toMatchObject({ masked: true, best: { cfg: { method: 'reset' } } }); // Celebi
    expect(only.find(e => e.p.key === '19-alola').masked).toBe(false);
    expect(easier.some(e => ['reset', 'radar'].includes(e.best.cfg.method))).toBe(false);
  });

  it('jeux non possédés : l\'exclusivité reste signalée', () => {
    const { only } = bankPriorities(data, { shinies: {}, prefs: { owns: g => ['usum', 'sv'].includes(g) } });
    expect(only.find(e => e.p.key === '251')).toMatchObject({ notOwned: true });
    expect(only.find(e => e.p.key === '772')).toMatchObject({ notOwned: false, best: { game: 'usum' } });
  });

  it('« bien plus faciles » : au moins 3 fois mieux que sur Switch', () => {
    const { easier } = bankPriorities(data, { shinies: {} });
    expect(easier.length).toBeGreaterThan(0);
    for (const e of easier) {
      expect(viaBank(e.best.game)).toBe(true);
      if (Number.isFinite(e.gain)) expect(optionRank(e.switchBest) / optionRank(e.best)).toBeGreaterThanOrEqual(MIN_GAIN);
    }
  });

  it('ignorent les shiny déjà capturés', () => {
    const { only } = bankPriorities(data, { shinies: {} });
    const caught = only[0].p.key;
    const after = bankPriorities(data, { shinies: { [caught]: { key: caught } } });
    expect(after.only.some(e => e.p.key === caught)).toBe(false);
  });

  it('tiennent compte des jeux Switch possédés', () => {
    const owns = g => ['xy', 'sv'].includes(g);
    const { easier } = bankPriorities(data, { shinies: {}, prefs: { owns, charmFor: () => true } });
    expect(easier.some(e => e.switchElsewhere)).toBe(true);
    for (const e of easier) expect(owns(e.best.game)).toBe(true);
  });

  it('se regroupent par jeu et méthode', () => {
    const { easier } = bankPriorities(data, { shinies: {} });
    const groups = groupByMethod(easier);
    expect(groups.reduce((n, g) => n + g.items.length, 0)).toBe(easier.length);
    for (const g of groups) {
      for (const e of g.items) expect(`${e.best.game}|${e.best.cfg.method}`).toBe(g.id);
      expect(optionRank(g.best)).toBe(Math.min(...g.items.map(e => optionRank(e.best))));
    }
  });
});
