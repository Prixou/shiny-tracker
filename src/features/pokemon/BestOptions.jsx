import { useMemo, useState } from 'react';
import { Info, ShieldAlert, Sparkles, Trophy } from 'lucide-react';
import { GAME_BY_ID } from '../../data/games.js';
import { METHOD_BY_ID } from '../../data/methods.js';
import { getPokemon } from '../../data/pokedex.js';
import { bestOptions, huntOptions } from '../../domain/bestOptions.js';
import { optionPlaces } from '../../domain/options/places.js';
import { bestOptionsPrefs, hasCharm, myGamesSet } from '../../domain/settings.js';
import { formCaution, whyNoHunt } from '../../domain/tips.js';
import { useAppState } from '../../state/StoreProvider.jsx';
import { useEncounters } from '../../state/encounters.js';
import { RetryNotice } from '../../ui/index.js';
import OptionCard, { OptionRow } from './OptionCard.jsx';

const SHOWN = 3;

/** Rien à proposer : un réglage le masque-t-il, ou l'app ne connaît-elle aucune chasse ? */
const noneText = (p, data) => `Aucune chasse connue pour ce Pokémon${huntOptions(p, data).length ? ' avec tes réglages' : ''}.`;

/** Shinies assurés du jeu : un seul par partie, rien à chasser. */
function SureShiny({ option }) {
  const game = GAME_BY_ID[option.game];
  return (
    <div className="rounded-2xl border border-emerald-500/40 bg-emerald-500/10 p-3 space-y-1">
      <div className="flex items-center gap-2 text-sm font-black text-emerald-200"><Sparkles className="w-4 h-4 shrink-0" /> Shiny assuré · {game?.name}{option.versions ? ` (${option.versions.join(', ')})` : ''}</div>
      <p className="text-xs text-slate-200">📍 {option.locations.join(' · ')}</p>
      <p className="text-xs text-slate-300">{option.note} Un seul par partie, à ton ID.</p>
    </div>
  );
}

/**
 * Carte « Meilleures options shiny » de la fiche Pokémon.
 * `onHunt(réglages, clé)` : clé du Pokémon à chasser (celui de la fiche, ou sa pré-évolution).
 */
export default function BestOptions({ pokemon, onHunt, provisional = false }) {
  const data = useEncounters();
  const [showAll, setShowAll] = useState(false);
  const [showOthers, setShowOthers] = useState(false);
  const settings = useAppState(s => s.settings);
  const result = useMemo(() => (data && !data.error ? bestOptions(pokemon, data, bestOptionsPrefs(settings)) : null), [pokemon, data, settings]);

  if (!data) return <div className="h-40 rounded-3xl bg-slate-950 border border-slate-800 animate-pulse" />;
  if (!result) return <RetryNotice onRetry={data.retry}>Meilleures options indisponibles&nbsp;: les lieux n'ont pas pu se charger.</RetryNotice>;
  const { main, extra, others, sure } = result;
  const filtered = !!myGamesSet(settings);
  // Les taux maximaux comptent le Charme ; la chasse part avec celui que l'utilisateur a vraiment.
  const hunt = ({ cfg, via }) => onHunt({ ...cfg, charm: hasCharm(settings, cfg.game) }, via || pokemon.key);
  const rest = main.length - SHOWN;
  const caution = formCaution(pokemon, data, showOthers ? [...main, ...others] : main);

  return (
    <section className="p-4 rounded-3xl bg-slate-950 border border-amber-500/25 space-y-3">
      <h3 className="flex items-center gap-2 label-caps text-amber-400"><Trophy className="w-4 h-4" /> Meilleures options shiny</h3>
      {provisional && main.length > 0 && (
        <p className="text-xs text-sky-200 bg-sky-500/10 border border-sky-500/30 rounded-2xl p-3">
          Ton exemplaire est provisoire&nbsp;: chasse-le avec l'une de ces options pour avoir le tien, à ton ID.
        </p>
      )}
      {/* Une forme : seulement avec une chasse à lancer. Une espèce : la forme que ses jeux ont à la place, toujours utile. */}
      {caution && (main.length > 0 || showOthers || !pokemon.isVariant) && <p className="text-xs text-slate-300 bg-slate-900 border border-slate-800 rounded-2xl p-3">{caution}</p>}

      {sure.map(o => <SureShiny key={o.game} option={o} />)}

      {main.length === 0 ? (
        <p className="flex gap-2 text-sm text-slate-300 leading-relaxed">
          {pokemon.isShinyLocked ? <ShieldAlert className="w-4 h-4 shrink-0 mt-0.5 text-rose-400" /> : <Info className="w-4 h-4 shrink-0 mt-0.5 text-slate-400" />}
          {others.length ? 'Aucune option dans tes jeux.' : whyNoHunt(pokemon) || noneText(pokemon, data)}
        </p>
      ) : main.slice(0, showAll ? main.length : SHOWN).map((o, i) => (
        <OptionCard key={o.game} option={o} places={optionPlaces(o, o.via ? getPokemon(o.via) : pokemon, data)} rank={i} onHunt={hunt} />
      ))}

      {rest > 0 && (
        <button onClick={() => setShowAll(v => !v)} aria-expanded={showAll} className="btn-ghost w-full min-h-11 text-xs">
          {showAll ? 'Afficher moins' : rest === 1 ? 'Voir l\'autre jeu' : `Voir les ${rest} autres jeux`}
        </button>
      )}

      {others.length > 0 && (
        <div className="space-y-1.5">
          <button onClick={() => setShowOthers(v => !v)} aria-expanded={showOthers} className="btn-ghost w-full min-h-11 text-xs">
            {showOthers ? 'Masquer les jeux que tu n\'as pas' : `${others.length} option${others.length > 1 ? 's' : ''} dans des jeux que tu n'as pas`}
          </button>
          {showOthers && others.map(o => <OptionRow key={o.game} option={o} onHunt={hunt} title={`${GAME_BY_ID[o.game]?.icon} ${GAME_BY_ID[o.game]?.short}`} />)}
        </div>
      )}

      {extra.map(o => <OptionRow key={o.game} option={o} onHunt={hunt} title="📱 Pokémon GO" />)}
      <p className="text-[11px] text-slate-400">{filtered ? 'Selon tes jeux et tes Charmes Chroma (Réglages → Mes jeux).' : 'Taux maximaux (Charme Chroma et bonus inclus).'} Lieux&nbsp;: PokéAPI et PKHeX.</p>
      {settings.hiddenMethods?.length > 0 && (
        <p className="text-[11px] text-slate-400">
          Masquées dans les Réglages&nbsp;: {settings.hiddenMethods.map(id => METHOD_BY_ID[id]?.name).filter(Boolean).join(', ')}.
        </p>
      )}
    </section>
  );
}
