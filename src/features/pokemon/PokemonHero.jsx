import { useState } from 'react';
import { Film, Sparkles } from 'lucide-react';
import { REGION_BY_ID } from '../../data/constants.js';
import { animatedUrl, artworkUrl } from '../../data/pokedex.js';
import { padId } from '../../lib/format.js';
import { Sprite } from '../../ui/index.js';

/** Grande image de la fiche : shiny ou normal, illustration ou sprite animé, avec le numéro, la région et la génération. */
export default function PokemonHero({ p, startAnimated }) {
  const [shiny, setShiny] = useState(true);
  const [animated, setAnimated] = useState(startAnimated);
  // Une forme régionale est apparue avec les jeux de sa région : Goupix d'Alola est de la 7e génération.
  const region = REGION_BY_ID[p.region];
  const animation = animated && animatedUrl(p, shiny);
  const illustration = `w-52 h-52 sm:w-60 sm:h-60 animate-float ${shiny ? 'drop-shadow-[0_0_24px_rgba(245,158,11,0.35)]' : ''}`;
  return (
    <div className="relative rounded-3xl bg-gradient-to-b from-amber-500/10 via-slate-950 to-slate-950 border border-slate-800 overflow-hidden">
      {/* À droite, la place de la croix de la fiche. Les boutons passent sous le numéro quand le texte agrandi ne leur en laisse plus. */}
      <div className="relative z-10 flex flex-wrap items-start gap-x-1.5 gap-y-4 min-h-14 pt-2 pl-3 pr-14">
        {/* `-mb-4` : une deuxième ligne de texte ne fait pas descendre l'illustration. */}
        <div className="flex-1 min-w-min pt-1.5 -mb-4">
          <div className="text-xs font-mono font-black text-amber-400">{padId(p.id)}</div>
          <div className="text-[11px] text-slate-400">{region?.name} · Gen&nbsp;{region?.gen ?? p.gen}</div>
        </div>
        <div className="ml-auto flex items-center gap-1.5 shrink-0">
          <button onClick={() => setAnimated(a => !a)} aria-pressed={animated} aria-label="Sprite animé"
            className={`w-11 h-11 flex items-center justify-center rounded-xl border ${animated ? 'bg-amber-500 border-amber-400 text-slate-950' : 'bg-slate-900/90 border-slate-800 text-slate-300'}`}>
            <Film className="w-4 h-4" />
          </button>
          <div className="flex bg-slate-900/90 border border-slate-800 rounded-xl text-[11px] font-bold" role="group" aria-label="Couleurs">
            <button onClick={() => setShiny(false)} aria-pressed={!shiny} className={`min-h-11 px-2.5 rounded-xl ${shiny ? 'text-slate-300' : 'bg-slate-700 text-white'}`}>Normal</button>
            <button onClick={() => setShiny(true)} aria-pressed={shiny} className={`min-h-11 px-2.5 rounded-xl flex items-center gap-1 ${shiny ? 'bg-amber-500 text-slate-950' : 'text-slate-300'}`}><Sparkles className="w-3 h-3" />Shiny</button>
          </div>
        </div>
      </div>
      {/* Hauteur de l'illustration, même pour un sprite : la fiche ne bouge pas quand l'un remplace l'autre. */}
      <div className="flex items-center justify-center h-70 sm:h-78 -mt-14 pt-14 pb-4">
        {animation ? (
          // Quelques Pokémon n'ont pas d'animation : leur illustration la remplace, à sa taille habituelle.
          <Sprite key={`a${shiny}`} src={animation} pixel alt={p.name} loading="eager" className={small => (small ? 'w-40 h-40 sm:w-48 sm:h-48' : illustration)} />
        ) : (
          <Sprite key={`s${shiny}`} src={artworkUrl(p, shiny)} alt={p.name} pixel={false} loading="eager" className={illustration} />
        )}
      </div>
    </div>
  );
}
