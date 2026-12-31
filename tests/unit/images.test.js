import { describe, it, expect } from 'vitest';
import { imageSources } from '../../src/ui/useRemoteImage.js';
import { POKEDEX, animatedUrl, artworkUrl, getPokemon, normalSpriteUrl, spriteUrl } from '../../src/data/pokedex.js';
import { ballSprite } from '../../src/data/constants.js';

const short = url => url.replace(/^.*\/sprites\/pokemon\//, '');
const chain = url => imageSources(url).map(short);

describe('images de secours', () => {
  it('sprite animé, puis illustration, puis petit sprite', () => {
    const miraidon = getPokemon('1008');
    expect(chain(animatedUrl(miraidon))).toEqual(['other/showdown/shiny/1008.gif', 'other/official-artwork/shiny/1008.png', 'shiny/1008.png']);
    expect(chain(animatedUrl(miraidon, false))).toEqual(['other/showdown/1008.gif', 'other/official-artwork/1008.png', '1008.png']);
  });

  it('illustration absente (Méga-Carchacrok Z) : petit sprite', () => {
    const mega = POKEDEX.find(p => p.name === 'Méga-Carchacrok Z');
    expect(chain(artworkUrl(mega))).toEqual([short(artworkUrl(mega)), short(spriteUrl(mega))]);
    expect(chain(artworkUrl(mega, false)).at(-1)).toBe(short(normalSpriteUrl(mega)));
  });

  it('femelles sans petit sprite (Paragruel ♀, Fragroin ♀) : leur grande image, puis celle de l\'espèce', () => {
    for (const id of [902, 916]) {
      const female = getPokemon(`${id}-f`);
      expect(chain(spriteUrl(female))).toEqual([`shiny/female/${id}.png`, `other/home/shiny/female/${id}.png`, `shiny/${id}.png`]);
      expect(chain(artworkUrl(female))).toEqual([`other/home/shiny/female/${id}.png`, `shiny/female/${id}.png`, `other/official-artwork/shiny/${id}.png`, `shiny/${id}.png`]);
    }
  });

  it('un petit sprite ordinaire existe toujours : son échec vient du réseau, inutile de demander une image plus lourde', () => {
    expect(chain(spriteUrl(getPokemon('25')))).toEqual(['shiny/25.png']);
    expect(imageSources(ballSprite('luxeball'))).toEqual([ballSprite('luxeball')]);
  });

  it('jamais les couleurs normales à la place du shiny, ni l\'inverse ; l\'image demandée vient toujours en premier', () => {
    for (const p of POKEDEX) {
      for (const [url, shiny] of [[spriteUrl(p), true], [animatedUrl(p), true], [artworkUrl(p), true], [normalSpriteUrl(p), false], [animatedUrl(p, false), false], [artworkUrl(p, false), false]]) {
        const urls = imageSources(url);
        expect(urls[0]).toBe(url);
        expect(new Set(urls).size, url).toBe(urls.length);
        expect(urls.every(u => /\/shiny\//.test(u) === shiny), url).toBe(true);
      }
    }
  });
});
