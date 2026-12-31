import { describe, it, expect, beforeAll } from 'vitest';
import { runSteps, spreadSteps } from '../../src/lib/steps.js';
import { loadEncounters } from '../../src/services/encounters.js';
import { bankPriorities, bankSteps } from '../../src/domain/bank.js';
import { huntIndexSteps, huntMethodIndex, knownHuntIndex } from '../../src/domain/huntIndex.js';
import { tonightCandidates, tonightSteps } from '../../src/domain/tonight.js';

function* sum(n) {
  let total = 0;
  for (let i = 1; i <= n; i++) { total += i; yield; }
  return total;
}
function* slow(n, ms) {
  for (let i = 0; i < n; i++) {
    const end = performance.now() + ms;
    while (performance.now() < end); // calcul
    yield;
  }
  return 'fini';
}

describe('calcul long par étapes', () => {
  it('même résultat d\'une traite ou réparti', async () => {
    expect(runSteps(sum(1000))).toBe(500500);
    await expect(spreadSteps(sum(1000))).resolves.toBe(500500);
  });

  it('rend la main entre deux tranches', async () => {
    let turns = 0;
    const timer = setInterval(() => { turns++; });
    await expect(spreadSteps(slow(12, 5))).resolves.toBe('fini'); // 60 ms de calcul
    clearInterval(timer);
    expect(turns).toBeGreaterThan(2);
  });

  it('s\'arrête quand l\'écran est fermé, et remonte les erreurs', async () => {
    let done = 0;
    function* steps() { for (;;) { done++; yield; } }
    let checks = 0;
    await expect(spreadSteps(steps(), () => ++checks > 2)).resolves.toBeUndefined();
    const before = done;
    await new Promise(r => { setTimeout(r, 20); });
    expect(done).toBe(before);
    await expect(spreadSteps((function* () { yield; throw new Error('raté'); })())).rejects.toThrow('raté');
  });
});

describe('calculs des écrans : par étapes ou d\'une traite', () => {
  let data;
  beforeAll(async () => { data = await loadEncounters(); });
  const keys = list => list.map(e => e.p.key);

  it('« Que chasser ce soir ? », plan Banque et méthodes de chasse', async () => {
    const now = Date.parse('2026-10-08T20:00:00Z');
    const prefs = { owns: g => ['usum', 'sv'].includes(g) };
    const options = { shinies: {}, prefs, now };
    expect(keys(await spreadSteps(tonightSteps(data, options)))).toEqual(keys(tonightCandidates(data, options)));

    const split = await spreadSteps(bankSteps(data, { shinies: {}, prefs }));
    const whole = bankPriorities(data, { shinies: {}, prefs });
    expect(keys(split.only)).toEqual(keys(whole.only));
    expect(keys(split.easier)).toEqual(keys(whole.easier));

    const index = await spreadSteps(huntIndexSteps(data));
    expect(knownHuntIndex(data)).toBe(index);
    expect(huntMethodIndex(data)).toBe(index); // gardé : plus rien à calculer
  });
});
