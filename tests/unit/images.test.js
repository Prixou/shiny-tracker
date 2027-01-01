import { describe, it, expect } from 'vitest';
import { imageSources } from '../../src/ui/useRemoteImage.js';
import { POKEDEX, animatedUrl, artworkUrl, getPokemon, spriteUrl } from '../../src/data/pokedex.js';
import { ballSprite } from '../../src/data/constants.js';

const short = url => url.replace(/^.*\/sprites\/pokemon\//, '');
const chain = url => imageSources(url).map(short);

describe('images de secours', () => {
  it('sprite animé, puis illustration, puis image de Pokémon HOME, puis petit sprite', () => {
    const miraidon = getPokemon('1008');
    expect(chain(animatedUrl(miraidon))).toEqual(['other/showdown/shiny/1008.gif', 'other/official-artwork/shiny/1008.png', 'other/home/shiny/1008.png', 'shiny/1008.png']);
    expect(chain(animatedUrl(miraidon, false))).toEqual(['other/showdown/1008.gif', 'other/official-artwork/1008.png', 'other/home/1008.png', '1008.png']);
  });

  it('illustration shiny absente (Méga-Carchacrok Z) : celle de Pokémon HOME, puis le petit sprite', () => {
    const mega = POKEDEX.find(p => p.name === 'Méga-Carchacrok Z');
    expect(chain(artworkUrl(mega))).toEqual([`other/home/shiny/${mega.pokeId}.png`, short(spriteUrl(mega))]);
    expect(chain(artworkUrl(mega, false))).toEqual([`other/home/${mega.pokeId}.png`, `${mega.pokeId}.png`]);
  });

  it('illustrations officielles fausses : celle de Pokémon HOME, et jamais la fausse en secours', () => {
    const replaced = POKEDEX.filter(p => (!p.isVariant || p.hasArtwork) && short(artworkUrl(p)).startsWith('other/home/'));
    expect(replaced.map(p => p.name).sort((a, b) => a.localeCompare(b, 'fr'))).toEqual([
      'Méga-Absol Z', 'Méga-Brutapode', 'Méga-Carchacrok Z', 'Méga-Éoko', 'Méga-Floréclat', 'Méga-Glaivodo', 'Méga-Goupelin', 'Méga-Lucario Z',
      'Méga-Magearna Couleur du Passé', 'Méga-Nigirigon Forme Affalée', 'Méga-Nigirigon Forme Courbée', 'Méga-Raichu X', 'Méga-Raichu Y', 'Méga-Staross', 'Méga-Zeraora',
      'Météno', 'Météno Forme Météore Noyau Bleu', 'Météno Forme Météore Noyau Indigo', 'Météno Forme Météore Noyau Jaune', 'Météno Forme Météore Noyau Orange',
      'Météno Forme Météore Noyau Vert', 'Météno Forme Météore Noyau Violet', 'Zarbi'
    ]);
    for (const p of replaced) for (const shiny of [true, false]) {
      // En normal aussi : les deux images se comparent.
      expect(short(artworkUrl(p, shiny))).toBe(`other/home/${shiny ? 'shiny/' : ''}${p.pokeId}.png`);
      expect([artworkUrl(p, shiny), animatedUrl(p, shiny)].flatMap(chain).filter(u => u.includes('official-artwork')), p.name).toEqual([]);
    }
    expect(short(artworkUrl(getPokemon('25')))).toBe('other/official-artwork/shiny/25.png');
    expect(short(artworkUrl(POKEDEX.find(p => p.name === 'Méga-Dracolosse')))).toBe('other/official-artwork/shiny/10281.png');
  });

  it('formes : leur image de Pokémon HOME et leur propre animation, jamais celles de l\'espèce', () => {
    const letter = getPokemon('v-unown-b');
    expect(chain(artworkUrl(letter))).toEqual(['other/home/shiny/201-b.png', 'other/official-artwork/shiny/201-b.png', 'shiny/201-b.png']);
    expect(chain(animatedUrl(letter, false))).toEqual(['other/showdown/201-b.gif', 'other/home/201-b.png', 'other/official-artwork/201-b.png', '201-b.png']);
    expect(chain(animatedUrl(getPokemon('v-charizard-mega-x')))[0]).toBe('other/showdown/shiny/10034.gif');
  });

  it('cinq formes absentes de Pokémon HOME : leur illustration officielle, pas un petit sprite agrandi', () => {
    const official = POKEDEX.filter(p => p.isVariant && !p.hasArtwork && !short(artworkUrl(p)).startsWith('other/home/'));
    expect(official.map(p => short(artworkUrl(p))).sort()).toEqual([
      'other/official-artwork/shiny/1012-artisan.png', 'other/official-artwork/shiny/1013-masterpiece.png', 'other/official-artwork/shiny/172-spiky-eared.png',
      'other/official-artwork/shiny/854-antique.png', 'other/official-artwork/shiny/855-antique.png'
    ]);
    expect(short(artworkUrl(getPokemon('v-pichu-spiky-eared'), false))).toBe('other/official-artwork/172-spiky-eared.png');
    expect(chain(animatedUrl(getPokemon('v-sinistea-antique')))).toContain('other/official-artwork/shiny/854-antique.png');
  });

  it('femelles : leur image, leur animation, et l\'espèce en dernier recours', () => {
    const female = getPokemon('25-f');
    expect(chain(spriteUrl(female))).toEqual(['shiny/female/25.png', 'other/home/shiny/female/25.png', 'shiny/25.png']);
    expect(chain(artworkUrl(female))).toEqual(['other/home/shiny/female/25.png', 'shiny/female/25.png', 'other/official-artwork/shiny/25.png', 'shiny/25.png']);
    expect(chain(animatedUrl(female)).slice(0, 2)).toEqual(['other/showdown/shiny/female/25.gif', 'other/home/shiny/female/25.png']);
    // Mistigrix, Wimessir, Paragruel et Fragroin : des images à leur propre numéro.
    expect(['678-f', '876-f', '902-f', '916-f'].map(key => short(spriteUrl(getPokemon(key))))).toEqual(['shiny/10025.png', 'shiny/10186.png', 'shiny/10248.png', 'shiny/10254.png']);
    expect(short(artworkUrl(getPokemon('902-f')))).toBe('other/official-artwork/shiny/10248.png');
  });

  it('animations restées dans les couleurs normales : jamais montrées pour un shiny', () => {
    const wrong = POKEDEX.filter(p => !animatedUrl(p)).map(p => p.key);
    expect(wrong).toContain('734');
    expect(wrong.filter(key => key !== '734').every(key => key.startsWith('v-arceus-'))).toBe(true);
    expect(wrong).toHaveLength(19);
    expect(short(animatedUrl(getPokemon('734'), false))).toBe('other/showdown/734.gif');
    expect(short(animatedUrl(getPokemon('493')))).toBe('other/showdown/shiny/493.gif');
  });

  it('un petit sprite ordinaire existe toujours : son échec vient du réseau, inutile de demander une image plus lourde', () => {
    expect(chain(spriteUrl(getPokemon('25')))).toEqual(['shiny/25.png']);
    expect(imageSources(ballSprite('luxeball'))).toEqual([ballSprite('luxeball')]);
  });

  it('jamais les couleurs normales à la place du shiny, ni l\'inverse ; l\'image demandée vient toujours en premier', () => {
    for (const p of POKEDEX) {
      const wanted = [[spriteUrl(p), true], [animatedUrl(p), true], [artworkUrl(p), true], [spriteUrl(p).replace('/shiny/', '/'), false], [animatedUrl(p, false), false], [artworkUrl(p, false), false]];
      for (const [url, shiny] of wanted.filter(w => w[0])) {
        const urls = imageSources(url);
        expect(urls[0]).toBe(url);
        expect(new Set(urls).size, url).toBe(urls.length);
        expect(urls.every(u => /\/shiny\//.test(u) === shiny), url).toBe(true);
      }
    }
  });
});
