// Options de chasse des jeux Switch, avec les bonus propres à chaque jeu.
/** @import { OptionContext } from './context.js' */
import { oddsAt } from '../../data/odds.js';
import { fmtOdds } from '../../lib/format.js';
import { knowsPlaces, versionNames, versionsOf } from '../places.js';
import { modes } from './context.js';
import { radarPlaces } from './radar.js';

// Légendaires et Ultra-Chimères au bout des Expéditions Dynamax (Épée / Bouclier, Terres Enneigées).
const LAIR_LEGENDS = new Set([144, 145, 146, 150, 243, 244, 245, 249, 250, 380, 381, 382, 383, 384, 480, 481, 482, 483, 484, 485, 487, 488,
  641, 642, 643, 644, 645, 646, 716, 717, 718, 785, 786, 787, 788, 791, 792, 793, 794, 795, 796, 797, 798, 799, 800, 805, 806]);
const LAIR = 'Grand Antre (Terres Enneigées)';
const AREA_ZERO = /^Zone Zéro/;
// Espèces sauvages d'ÉV absentes de la liste publiée des apparitions massives, qui confirme toutes les autres, forme par forme :
// Tournegrin, Corvaillus et Gigansel.
const NEVER_OUTBREAK = new Set([191, 823, 934]);

/** @param {OptionContext} ctx */
function scarletViolet({ p, key, data, at, add }) {
  const wild = at('sv', modes('sv-wild'));
  const outside = wild.filter(x => !AREA_ZERO.test(x.name));
  if (outside.length && !p.isLegendary && !p.isMythical && !NEVER_OUTBREAK.has(p.baseId)) {
    add('sv', { method: 'sv_wild', opts: { outbreak: true, sparkling: 3 } }, { label: 'Apparition massive (60 KO) + sandwich Brillance Nv. 3', places: outside });
  } else if (wild.length) {
    add('sv', { method: 'sv_wild', opts: { sparkling: 3 } }, { label: 'Sandwich Brillance Nv. 3', places: wild });
  }
  // Une forme dont on connaît les lieux a aussi ses propres raids, ou aucun.
  const raids = data.svRaids?.[p.key] ?? (knowsPlaces(data, p, 'sv') ? 0 : data.svRaids?.[key]);
  if (raids) {
    add('sv', { method: 'raid' }, {
      label: 'Raid Téracristal', versions: versionNames('sv', raids),
      note: 'Taux fixe, fixé à l\'apparition du cristal : le Charme n\'y change rien et recommencer le raid non plus.'
    });
  }
}

/** @param {OptionContext} ctx */
function legendsArceus({ at, add }) {
  const outbreak = at('pla', modes('pla-mo'));
  const massive = at('pla', modes('pla-mmo'));
  const wild = at('pla', modes('pla-wild', 'pla-landmark', 'pla-distortion'));
  if (outbreak.length) add('pla', { method: 'pla_mo', opts: { research: 3 } }, { label: 'Apparition massive + recherche parfaite', places: outbreak });
  if (massive.length) add('pla', { method: 'pla_mmo', opts: { research: 3 } }, { label: 'Mégapparition + recherche parfaite', places: massive });
  if (wild.length) add('pla', { method: 'pla_wild', opts: { research: 3 } }, { label: 'Sauvage + recherche parfaite', places: wild });
}

/** @param {OptionContext} ctx */
function legendsZA({ p, at, add }) {
  const hyperspace = at('za', modes('za-hyperspace'));
  const city = at('za', modes('za-wild'));
  const fossil = at('za', modes('fossil'));
  if (hyperspace.length) {
    add('za', { method: 'za_wild', opts: { sparkling: 3 } }, {
      label: 'Extra Illumis + donut Brillance Nv. 3', places: hyperspace,
      note: p.isLegendary
        ? 'Le donut doit être de son type (ou « tous les types »). Extension Méga-Dimension.'
        : 'Donut de son type : le premier Pokémon de ce type qui apparaît dans la dimension sauvage est forcément shiny. Recommence jusqu\'à ce que ce soit lui. Extension Méga-Dimension.'
    });
  }
  if (city.length) {
    add('za', { method: 'za_fasttravel', opts: { spawns: 1 } }, { label: 'Téléportation en boucle', places: city });
    add('za', { method: 'za_bench', opts: { spawns: 1 } }, { label: 'Banc jour / nuit', places: city });
    const stairs = city.filter(x => /nº 3$/.test(x.name));
    if (stairs.length) add('za', { method: 'za_stairs', opts: { spawns: 1 } }, { label: 'Escalier de la Zone sauvage nº 3', places: stairs });
    if (!hyperspace.length) add('za', { method: 'za_wild' }, { label: 'Rencontre sauvage', places: city });
  }
  if (fossil.length) add('za', { method: 'za_fossil' }, { label: 'Fossile ranimé', places: fossil, note: 'Sauvegarde avant de le faire ranimer. Le Charme n\'agit pas.' });
}

/** @param {OptionContext} ctx */
function brilliantShining({ at, add }) {
  const radar = radarPlaces('bdsp', at('bdsp'), at('dpp'));
  const caves = at('bdsp', modes('underground'));
  if (radar.length) add('bdsp', { method: 'radar' }, { label: 'Poké Radar (chaîne 40)', places: radar, note: 'Uniquement dans les hautes herbes.' });
  if (caves.length) {
    add('bdsp', { method: 'underground', opts: { diglett: true } }, {
      label: 'Grands Souterrains + bonus Taupiqueur', places: caves,
      note: `Bonus de 4 minutes après 40 Taupiqueur ramassés (un Triopikeur en vaut 3). Sans lui : ${fmtOdds(oddsAt({ game: 'bdsp', method: 'underground' }))}.`
    });
  }
}

/** @param {OptionContext} ctx */
function swordShield({ p, at, add }) {
  const lair = at('swsh', modes('dynamax-adventure'));
  if (LAIR_LEGENDS.has(p.baseId) && !p.isForm) {
    add('swsh', { method: 'dynamax' }, {
      label: 'Expédition Dynamax', places: lair, locations: [LAIR],
      note: versionsOf('swsh', lair) ? 'En ligne, un joueur de l\'autre version permet aussi de le rencontrer.' : null
    });
  } else if (lair.length) {
    add('swsh', { method: 'dynamax' }, {
      label: 'Expédition Dynamax (rencontre en chemin)', locations: [LAIR], aside: true,
      note: 'Les Pokémon croisés avant le légendaire sont tirés au hasard : impossible d\'en viser un.'
    });
  }
  const raids = at('swsh', modes('max-raid'));
  if (raids.length) add('swsh', { method: 'raid' }, { label: 'Raid Dynamax', places: raids, note: 'Taux fixe : le Charme n\'y change rien.' });
}

/** @param {OptionContext} ctx */
function letsGo({ p, at, add }) {
  const wild = at('letsgo', m => m.startsWith('overworld'));
  if (!wild.length) return;
  // Artikodin, Électhor et Sulfura passent en vol, rarement : le combo se fait sur une autre espèce, seul le Parfum les aide.
  if (p.isLegendary) add('letsgo', { method: 'wild', opts: { lure: true } }, { label: 'En vol, avec Parfum', places: wild, note: 'Un combo de 31 (d\'une autre espèce) les fait apparaître plus souvent, sans changer leur taux shiny.' });
  else add('letsgo', { method: 'catch_combo', opts: { lure: true } }, { label: 'Combo Capture 31+ avec Parfum', places: wild });
}

/** @param {OptionContext} ctx */
export function switchOptions(ctx) {
  scarletViolet(ctx);
  legendsArceus(ctx);
  legendsZA(ctx);
  brilliantShining(ctx);
  swordShield(ctx);
  letsGo(ctx);
}
