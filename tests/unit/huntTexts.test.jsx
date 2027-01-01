import { renderToStaticMarkup } from 'react-dom/server';
import { describe, expect, it } from 'vitest';
import { getPokemon } from '../../src/data/pokedex.js';
import { createHunt } from '../../src/domain/hunt.js';
import HuntCard from '../../src/features/hunts/HuntCard.jsx';
import HuntStats from '../../src/features/hunts/HuntStats.jsx';
import OddsConfig from '../../src/features/hunts/OddsConfig.jsx';
import PhaseList from '../../src/features/hunts/PhaseList.jsx';
import QuickOptions from '../../src/features/hunts/QuickOptions.jsx';
import TonightSession from '../../src/features/hunts/TonightSession.jsx';
import { OptionRow } from '../../src/features/pokemon/OptionCard.jsx';
import { NavContext } from '../../src/state/nav.jsx';
import { StoreProvider } from '../../src/state/StoreProvider.jsx';
import { createAppStore } from '../../src/state/store.js';

/** Texte affiché, sans les balises ; espaces insécables lues comme des espaces. */
const text = node => renderToStaticMarkup(node).replace(/<[^>]*>/g, ' ').replace(/\s+/g, ' ');

/** Composant qui se sert des actions de l'app ou de sa navigation. */
const inApp = node => <NavContext.Provider value={/** @type {any} */ ({})}><StoreProvider store={createAppStore()}>{node}</StoreProvider></NavContext.Provider>;

/** Noms des boutons, tels que le lecteur d'écran les annonce. */
const buttonNames = node => [...renderToStaticMarkup(node).matchAll(/<button [^>]*aria-label="([^"]*)"/g)].map(m => m[1]);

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
    const list = (dynamic, n = 2) => text(inApp(<PhaseList huntId="h1" phases={phases.slice(0, n)} dynamic={dynamic} />));
    expect(list(false)).toMatch(/^ Phases \(2\).* Phase 1 .* Phase 2 /);
    expect(list(false, 1)).toMatch(/^ Phase \(1\)/);
    expect(list(true)).toMatch(/^ Chaînes \(2\).* Chaîne 1 .* Chaîne 2 /);
    expect(list(true)).not.toContain('hase');
  });

  it('lecteur d\'écran : chaque bouton des phases a son nom, et les puces de « ce soir » disent ce qu\'elles affichent', () => {
    const phases = [41, 12].map(count => ({ count, at: 1, key: '', note: '' }));
    const list = dynamic => buttonNames(inApp(<PhaseList huntId="h1" phases={phases} dynamic={dynamic} />));
    expect(list(false)).toEqual(['Supprimer la phase 1', 'Supprimer la phase 2']);
    expect(list(true)).toEqual(['Supprimer la chaîne 1', 'Supprimer la chaîne 2']);
    const option = { game: 'xy', cfg: { game: 'xy', method: 'radar', opts: {} }, odds: 100, label: '' };
    const items = [{ p: getPokemon('133'), option }, { p: getPokemon('229'), option: { ...option, via: '228', versions: ['X'] }, wished: true }];
    expect(buttonNames(<TonightSession session={{ best: { option, chance: 0.2, avgHours: 3, pace: 100, mine: false }, items }} hours={1} onHunt={() => {}} />))
      .toEqual(['Chasser Évoli', 'Chasser Malosse pour avoir Démolosse, version X, objectif']);
  });

  it('Légendes Arceus avec le Charme : « Incomplète » n\'est plus proposé, « Niveau 10 » est choisi', () => {
    const choices = value => [...renderToStaticMarkup(<OddsConfig value={{ game: 'pla', method: 'pla_wild', opts: {}, ...value }} onChange={() => {}} />)
      .matchAll(/<button type="button" aria-pressed="(true|false)"[^>]*>([^<]*)</g)].map(([, on, label]) => (on === 'true' ? `[${label}]` : label));
    expect(choices({ charm: false })).toEqual(['[Incomplète]', 'Niveau 10', 'Parfaite']);
    expect(choices({ charm: true })).toEqual(['[Niveau 10]', 'Parfaite']);
    expect(choices({ charm: true, opts: { research: 3 } })).toEqual(['Niveau 10', '[Parfaite]']);
  });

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

  it('forme tirée au hasard : la part des shiny qui l\'ont, sous la chance cumulée', () => {
    const hunt = { targetId: 'v-unown-b', game: 'pla', method: 'pla_mmo', opts: {}, charm: true, customOdds: null, count: 100, step: 1, phases: [] };
    const shown = extra => text(<HuntStats hunt={{ ...hunt, ...extra }} elapsed={0} />);
    expect(shown({})).toMatch(/Chance cumulée .* Un shiny sur 28 a cette forme\. /);
    expect(shown({ targetId: 'v-unown-d', game: 'frlg', method: 'wild' })).toContain('30 % des shiny ont cette forme.');
    expect(shown({ targetId: 'v-minior-blue', game: 'sv', method: 'sv_wild' })).toContain('Un shiny sur 7 a cette forme.');
    // Toute lettre convient, l'œuf suit son parent, une apparition massive n'a qu'une couleur, et cette lettre est seule dans sa salle.
    for (const extra of [
      { targetId: '201' }, { targetId: 'v-minior-blue', game: 'sv', method: 'masuda' }, { targetId: 'v-minior-blue', game: 'sv', method: 'sv_wild', opts: { outbreak: true } },
      { targetId: 'v-unown-f', game: 'bdsp', method: 'wild' }
    ]) {
      expect(shown(extra)).not.toContain('cette forme');
    }
  });

  it('option sur une ligne : quand une partie seulement des shiny convient, c\'est dit', () => {
    const wild = { game: 'sv', cfg: { game: 'sv', method: 'sv_wild', opts: {} }, odds: 512, label: 'Sauvage', locations: [], share: 7, note: 'Une couleur sur 7.' };
    const row = o => text(<OptionRow option={o} onHunt={() => {}} />);
    const quick = o => text(<QuickOptions choices={{ options: [o], mine: true }} value={{ game: 'xy', method: 'egg' }} onPick={() => {}} />);
    for (const shown of [row, quick]) {
      expect(shown(wild)).toContain('Sauvage · un shiny sur 7 convient 1/512');
      expect(shown({ ...wild, share: 10 / 3 })).toContain('Sauvage · 30 % des shiny conviennent');
      expect(shown({ ...wild, share: undefined })).not.toMatch(/convient|conviennent/);
    }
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
