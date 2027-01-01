import { describe, it, expect, beforeAll } from 'vitest';
import { loadEncounters } from '../../src/services/encounters.js';
import { getPokemon, MAIN_DEX, POKEDEX } from '../../src/data/pokedex.js';
import { bestOptions } from '../../src/domain/bestOptions.js';
import { whyNoHunt } from '../../src/domain/tips.js';

let data;
beforeAll(async () => { data = await loadEncounters(); });

describe('pourquoi un Pokémon ne se chasse pas', () => {
  it('toujours une explication quand aucune option n\'existe', () => {
    for (const p of MAIN_DEX) {
      const { main, sure } = bestOptions(p, data);
      if (!main.length && !sure.length) expect(whyNoHunt(p), `${p.name} (${p.key})`).toBeTruthy();
    }
  });

  it('jamais « impossible à chasser » pour un Pokémon qui a des options', () => {
    for (const p of MAIN_DEX) if (bestOptions(p, data).main.length) expect(whyNoHunt(p) || '', p.name).not.toMatch(/aucun jeu/);
  });

  it('Shiny Lock, cadeau de HOME, fabuleux, Méga et Gigamax', () => {
    expect(whyNoHunt(getPokemon('1007'))).toMatch(/^Shiny Lock.*distribution/); // Koraidon
    expect(whyNoHunt(getPokemon('905'))).toMatch(/Shiny Lock.*HOME.*Hisui.*ID/); // Amovénus
    expect(whyNoHunt(getPokemon('808'))).toMatch(/HOME.*Kanto/); // Meltan
    expect(whyNoHunt(getPokemon('385'))).toMatch(/^Fabuleux/); // Jirachi
    expect(whyNoHunt(getPokemon('25'))).toBeNull();
    expect(whyNoHunt(null)).toBeNull();
    expect(whyNoHunt(POKEDEX.find(p => p.variantKind === 'mega'))).toMatch(/Méga-Évolution/);
    expect(whyNoHunt(POKEDEX.find(p => p.variantKind === 'gmax'))).toMatch(/Gigamaxer/);
  });
});
