import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getPokemon } from '../../src/data/pokedex.js';
import HuntStats from '../../src/features/hunts/HuntStats.jsx';
import TonightSession from '../../src/features/hunts/TonightSession.jsx';

/** Texte affiché, sans les balises ; espaces insécables lues comme des espaces. */
const text = node => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

describe('textes des chasses', () => {
  it('au-delà du taux : dit en français, et sans faute d\'accord pour des œufs', () => {
    const hunt = { targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 5000, step: 1, phases: [] };
    expect(text(<HuntStats hunt={hunt} elapsed={0} />)).toMatch(/Progression vers le taux 9,77× le taux/);
    expect(text(<HuntStats hunt={{ ...hunt, count: 100 }} elapsed={0} />)).toMatch(/Progression vers le taux 20 %.*Pour 90 % 1 079 de plus/);
  });

  it('femelle cherchée : la part des shiny qui en sont, sauf si le jeu l\'impose', () => {
    const hunt = { targetId: '133-f', game: 'xy', method: 'radar', opts: {}, charm: true, customOdds: null, count: 135, step: 1, phases: [] };
    const shown = extra => text(<HuntStats hunt={{ ...hunt, ...extra }} elapsed={0} />);
    expect(shown({})).toMatch(/Chance cumulée 65,1 %.* Un shiny sur 8 est une femelle\. /);
    expect(shown({ targetId: '668-f', method: 'friend_safari' })).toContain('7 shiny sur 8 sont des femelles.');
    expect(shown({ targetId: '133' })).not.toContain('femelle');
    // Mistigrix d'Épée / Bouclier : mâles dans l'un, femelles dans l'autre ; un œuf donne l'un ou l'autre.
    expect(shown({ targetId: '678-f', game: 'swsh', method: 'wild' })).not.toContain('femelle');
    expect(shown({ targetId: '678-f', game: 'swsh', method: 'masuda' })).toContain('Un shiny sur 2 est une femelle.');
    expect(shown({ targetId: '876-f', game: 'swsh', method: 'dynamax' })).not.toContain('femelle'); // Grand Antre : des mâles seulement
  });

  it('« Que chasser ce soir ? » : « +1 autre », « +2 autres »', () => {
    const option = { game: 'sv', cfg: { game: 'sv', method: 'masuda', opts: {} }, odds: 512, label: '' };
    const session = count => ({
      best: { option, chance: 0.2, avgHours: 3, pace: 100, mine: false },
      items: Array.from({ length: count }, (_, i) => ({ p: getPokemon(String(i + 1)), option }))
    });
    const shown = count => text(<TonightSession session={session(count)} hours={1} onHunt={() => {}} />);
    expect(shown(6)).not.toContain('autre');
    expect(shown(7)).toMatch(/\+1 autre /);
    expect(shown(8)).toMatch(/\+2 autres /);
  });
});
