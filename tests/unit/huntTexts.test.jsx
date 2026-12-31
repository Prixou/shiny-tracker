import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getPokemon } from '../../src/data/pokedex.js';
import { createHunt } from '../../src/domain/hunt.js';
import HuntCard from '../../src/features/hunts/HuntCard.jsx';
import HuntStats from '../../src/features/hunts/HuntStats.jsx';
import PhaseList from '../../src/features/hunts/PhaseList.jsx';
import TonightSession from '../../src/features/hunts/TonightSession.jsx';
import { NavContext } from '../../src/state/nav.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';

/** Texte affiché, sans les balises ; espaces insécables lues comme des espaces. */
const text = node => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

/** Composant qui se sert des actions de l'app ou de sa navigation. */
const inApp = node => <NavContext.Provider value={/** @type {any} */ ({})}><StoreProvider store={createAppStore()}>{node}</StoreProvider></NavContext.Provider>;

describe('textes des chasses', () => {
  it('palier suivant de la chaîne : « bonus », ou « maximum » si c\'est le dernier', () => {
    const card = (game, method, count) => text(inApp(<HuntCard hunt={{ ...createHunt({ targetId: '133', game, method }), count }} elapsed={0} />));
    expect(card('usum', 'sos', 12)).toContain('chaîne 12 · bonus à 21');
    expect(card('usum', 'sos', 21)).toContain('chaîne 21 · maximum à 31');
    expect(card('xy', 'radar', 12)).toContain('chaîne 12 · maximum à 40'); // le taux monte à chaque maillon
    expect(card('xy', 'radar', 40)).toContain('chaîne 40 · au maximum');
  });

  it('phases d\'une chasse : « Chaîne » pour une méthode à chaîne, « Phase » sinon', () => {
    const phases = [41, 12].map(count => ({ count, at: 1, key: '', note: '' }));
    const list = (dynamic, n = 2) => text(inApp(<PhaseList hunt={{ id: 'h1', phases: phases.slice(0, n) }} dynamic={dynamic} />));
    expect(list(false)).toMatch(/^ Phases \(2\).* Phase 1 .* Phase 2 /);
    expect(list(false, 1)).toMatch(/^ Phase \(1\)/);
    expect(list(true)).toMatch(/^ Chaînes \(2\).* Chaîne 1 .* Chaîne 2 /);
    expect(list(true)).not.toContain('hase');
  });

  it('au-delà du taux : dit en français, et sans faute d\'accord pour des œufs', () => {
    const hunt = { targetId: '133', game: 'sv', method: 'masuda', opts: {}, charm: true, customOdds: null, count: 5000, step: 1, phases: [] };
    expect(text(<HuntStats hunt={hunt} elapsed={0} />)).toMatch(/Progression vers le taux 9,77× le taux/);
    expect(text(<HuntStats hunt={{ ...hunt, count: 100 }} elapsed={0} />)).toMatch(/Progression vers le taux 20 %.*Pour 90 % 1 079 de plus/);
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
