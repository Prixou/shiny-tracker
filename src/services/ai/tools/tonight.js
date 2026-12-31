// « Que chasser ce soir ? » : le classement de l'app, pour un temps de jeu et des consoles.
/** @import { Tool } from './types.js' */
import { GAME_BY_ID } from '../../../data/games.js';
import { METHOD_BY_ID, activeOptions, unitOf } from '../../../data/methods.js';
import { bankOpen } from '../../../domain/bank.js';
import { personalPace } from '../../../domain/pace.js';
import { bestOptionsPrefs } from '../../../domain/settings.js';
import { defaultPlatforms, rankTonight, tonightSessions, tonightSteps } from '../../../domain/tonight.js';
import { countOf, fmtPercent, formatDuration } from '../../../lib/format.js';
import { spreadSteps } from '../../../lib/steps.js';
import { loadEncounters } from '../../encounters.js';
import { preEvolution, ratesOf } from './options.js';
import { resolvePlatform } from './resolve.js';
import { clampInt } from './validate.js';

const HOUR = 3600000;
const POKEMON_PER_SESSION = 6;

/** @type {Tool} */
export const ceSoir = {
  name: 'ce_soir',
  description: 'Classement « Que chasser ce soir ? » de l\'app : pour un temps de jeu et des consoles, les sessions (jeu + méthode) où l\'utilisateur a le plus de chances de trouver un shiny qui lui manque, avec ses jeux, son rythme, ses objectifs, les évènements en cours et la fermeture de la Banque. À appeler dès qu\'il demande quoi chasser maintenant, ce soir ou en un temps donné.',
  schema: {
    type: 'object',
    properties: {
      minutes: { type: 'integer', description: 'Temps disponible en minutes (sinon : son dernier choix dans l\'app, ou 60)' },
      consoles: { type: 'array', items: { type: 'string' }, description: 'Consoles à portée de main : switch, 3ds, ds, gba (sinon : son dernier choix, ou celles de ses jeux)' },
      limite: { type: 'integer', description: 'Nombre de sessions (4 par défaut, 10 au plus)' }
    }
  },
  async run(args, { s }) {
    const saved = s.ui?.tonight;
    const hours = args.minutes ? clampInt(args.minutes, 60, 1440) / 60 : saved?.hours || 1;
    const asked = args.consoles?.length ? args.consoles : saved?.platforms?.length ? saved.platforms : defaultPlatforms(s.settings.myGames);
    const platforms = [...new Map(asked.map(q => resolvePlatform(String(q))).map(pl => [pl.id, pl])).values()];
    const data = await loadEncounters();
    // Calcul long, réparti pour que l'écran ne se fige pas pendant la réponse.
    const candidates = await spreadSteps(tonightSteps(data, { shinies: s.shinies, prefs: bestOptionsPrefs(s.settings) }));
    const sessions = tonightSessions(rankTonight(candidates, {
      hours, platforms: platforms.map(pl => pl.id), personal: personalPace(s.hunts), wishlist: s.wishlist, bankTime: bankOpen()
    }));
    return {
      temps: formatDuration(hours * HOUR, { short: true }),
      consoles: platforms.map(pl => pl.label),
      sessions: sessions.slice(0, clampInt(args.limite, 4, 10)).map(({ best, items, event, bank }) => {
        const { cfg, game, label } = best.option;
        return {
          jeu: GAME_BY_ID[game]?.short || game,
          jeu_id: game,
          methode: METHOD_BY_ID[cfg.method]?.name || cfg.method,
          methode_id: cfg.method,
          comment: label,
          reglages: activeOptions(cfg).join(', ') || undefined,
          ...ratesOf(best.option),
          chance: fmtPercent(best.chance),
          espece_au_hasard: best.option.useful != null || undefined,
          duree_moyenne: formatDuration(best.avgHours * HOUR, { short: true }),
          rythme: `${countOf(best.pace, unitOf(cfg))} par heure (${best.mine ? 'le sien' : 'estimation'})`,
          evenement_en_cours: event || undefined,
          avant_fermeture_banque: bank || undefined,
          pokemon: items.slice(0, POKEMON_PER_SESSION).map(o => ({ cle: o.p.key, nom: o.p.name, a_chasser: preEvolution(o.option)?.name, versions: o.option.versions || undefined, objectif: o.wished || undefined })),
          autres_pokemon: Math.max(0, items.length - POKEMON_PER_SESSION) || undefined
        };
      }),
      a_savoir: sessions.length
        ? '« chance » : probabilité de trouver le shiny du premier Pokémon de la session dans ce temps (« espece_au_hasard » : lui, ou un autre qui lui manque). « a_chasser » : pré-évolution à chasser, puis à faire évoluer. « versions » : les seules versions du jeu où il se trouve. L\'écran « Que chasser ce soir ? » (onglet Chasses) montre la suite.'
        : 'Rien à chasser sur ces consoles dans ses jeux : propose d\'autres consoles, ou de compléter « Mes jeux » dans les Réglages.'
    };
  }
};
