// Options de chasse des jeux 3DS et DS : chaînes, hordes, Navi-Dex, Ultra-Brèches.
/** @import { OptionContext } from './context.js' */
import { wormholeColor } from '../../data/fixed.js';
import { modes } from './context.js';
import { radarPlaces } from './radar.js';

const RODS = modes('old-rod', 'good-rod', 'super-rod');
/** Rencontre d'Ultra-Brèche au taux propre à la brèche (sinon : Soft Reset ordinaire). */
export const isWormhole = (key, place) => !!wormholeColor(key) && place.name.startsWith('Ultra-Dimension');

/** @param {OptionContext} ctx */
function alola({ key, at, add }) {
  for (const g of ['usum', 'sm']) {
    const calls = at(g, modes('sos'));
    const allies = at(g, modes('sos-ally'));
    if (calls.length) add(g, { method: 'sos' }, { label: 'Appels à l\'aide (chaîne 31+)', places: calls });
    else if (allies.length) {
      add(g, { method: 'sos' }, {
        label: 'Allié appelé par un autre Pokémon (chaîne 31+)', places: allies, aside: true,
        note: 'Il ne vient qu\'à l\'appel d\'un autre Pokémon, souvent rarement ou seulement par un certain temps.'
      });
    }
  }
  const wormhole = at('usum', modes('static')).filter(x => isWormhole(key, x));
  if (wormhole.length) {
    add('usum', { method: 'wormhole', opts: { ring: 4, distance: 5000 } }, {
      label: `Ultra-Brèche ${wormholeColor(key)} lointaine (5 000 années-lumière, motif vif)`, places: wormhole,
      note: `Une brèche ${wormholeColor(key)} mène à l'un de cinq Pokémon, au hasard. Il est déjà shiny ou non à ton arrivée : inutile de sauvegarder devant.`
    });
  }
}

/** Hordes : 5 Pokémon par rencontre. */
function horde({ at, add }, game) {
  const places = at(game, modes('horde'));
  if (!places.length) return;
  add(game, { method: 'horde' }, { label: 'Hordes avec Doux Parfum', places, note: 'Cinq Pokémon à la fois : cinq chances à chaque horde.' });
}

/** @param {OptionContext} ctx */
function hoenn(ctx) {
  const { at, add } = ctx;
  const fishing = at('oras', RODS);
  const search = at('oras', m => m === 'walk' || m === 'surf' || m === 'dexnav' || RODS(m));
  if (fishing.length) add('oras', { method: 'chain_fishing' }, { label: 'Pêche à la chaîne (20+)', places: fishing });
  horde(ctx, 'oras');
  if (search.length) {
    add('oras', { method: 'dexnav', opts: { level: 100 } }, {
      label: 'Navi-Dex (niveau de recherche 100)', places: search,
      note: 'Le taux monte avec le niveau de recherche : règle-le dans la chasse.'
    });
  }
}

/** @param {OptionContext} ctx */
function kalos(ctx) {
  const { at, add } = ctx;
  const fishing = at('xy', RODS);
  const radar = radarPlaces('xy', at('xy'));
  const safari = at('xy', modes('walk')).filter(x => x.name.startsWith('Safari des Amis'));
  if (fishing.length) add('xy', { method: 'chain_fishing' }, { label: 'Pêche à la chaîne (20+)', places: fishing });
  if (radar.length) add('xy', { method: 'radar' }, { label: 'Poké Radar (chaîne 40)', places: radar });
  if (safari.length) add('xy', { method: 'friend_safari' }, { label: 'Safari des Amis', places: safari, note: 'Il doit figurer dans le Safari d\'un ami déjà enregistré sur ta 3DS.' });
  horde(ctx, 'xy');
}

/** @param {OptionContext} ctx */
export function classicOptions(ctx) {
  alola(ctx);
  hoenn(ctx);
  kalos(ctx);
  const radar = radarPlaces('dpp', ctx.at('dpp'));
  if (radar.length) ctx.add('dpp', { method: 'radar' }, { label: 'Poké Radar (chaîne 40)', places: radar });
}
