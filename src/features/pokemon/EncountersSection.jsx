import { useMemo, useState } from 'react';
import { MapPin, ChevronDown, ChevronRight } from 'lucide-react';
import { encounterMethodName } from '../../data/encounterMethods.js';
import { alwaysShiny, isOthersGift, oldGift } from '../../data/fixed.js';
import { GAME_BY_ID } from '../../data/games.js';
import { canShine, placeKey, placesOf, versionNames } from '../../domain/places.js';
import { fmtLevels } from '../../lib/format.js';
import { collator } from '../../lib/text.js';
import { useEncounters } from '../../state/encounters.js';
import { RetryNotice } from '../../ui/index.js';
import ZoneSheet from '../map/ZoneSheet.jsx';

/** « Surf · Nv. 20–30 · Épée » */
const describe = (game, r) => [
  encounterMethodName(r.mode), fmtLevels(r.min, r.max), versionNames(game, r.versions)?.join(', ')
].filter(Boolean).join(' · ');

/** Pourquoi cette rencontre ne donnera pas un shiny à soi. */
function never(game, mode, key) {
  const gift = oldGift(game, mode, key);
  if (gift) return `${gift} plus distribué`;
  return isOthersGift(game, mode, key) ? 'à l\'ID d\'un autre Dresseur' : 'jamais shiny';
}

/** « Où le trouver » : lieux de capture du Pokémon, jeu par jeu (le plus récent d'abord). */
export default function EncountersSection({ pokemon }) {
  const data = useEncounters();
  const [openGame, setOpenGame] = useState(null);
  const [zone, setZone] = useState(null);
  const byGame = useMemo(() => (data && !data.error ? placesOf(data, pokemon) : {}), [data, pokemon]);
  const games = Object.keys(byGame).sort((a, b) => (GAME_BY_ID[b]?.gen || 0) - (GAME_BY_ID[a]?.gen || 0));

  if (!data) return <div className="h-16 rounded-2xl bg-slate-950 border border-slate-800 animate-pulse" />;
  return (
    <section className="space-y-2">
      <h3 className="label-caps flex items-center gap-1.5"><MapPin className="w-3.5 h-3.5" /> Où le trouver</h3>
      {data.error ? <RetryNotice onRetry={data.retry} /> : games.length === 0 ? (
        <p className="text-sm text-slate-400 p-3 rounded-2xl bg-slate-950 border border-slate-800">
          Aucun lieu de rencontre connu&nbsp;: évolution, œuf, raid, échange ou évènement.
        </p>
      ) : games.map(g => {
        const list = [...byGame[g]].sort((a, b) => b.chance - a.chance || collator.compare(a.name, b.name));
        const open = openGame === g;
        return (
          <div key={g} className="rounded-2xl bg-slate-950 border border-slate-800 overflow-hidden">
            <button onClick={() => setOpenGame(open ? null : g)} className="w-full flex items-center justify-between gap-2 px-3 py-2 min-h-11 text-sm font-bold leading-snug text-left text-slate-200" aria-expanded={open}>
              <span>{GAME_BY_ID[g]?.icon} {GAME_BY_ID[g]?.name}</span>
              <span className="flex items-center gap-1 text-xs text-slate-400 shrink-0">{list.length} lieu{list.length > 1 ? 'x' : ''}<ChevronDown className={`w-4 h-4 transition-transform ${open ? 'rotate-180' : ''}`} /></span>
            </button>
            {open && list[0].chance > 0 && (
              <p className="px-3 pb-2 text-[11px] text-slate-400">%&nbsp;: chance d'apparition au meilleur moment.</p>
            )}
            {open && (
              <ul className="border-t border-slate-800 divide-y divide-slate-800/70">
                {list.map((r, i) => (
                  <li key={i}>
                    {/* Touche un lieu : tous les Pokémon de cette zone. */}
                    <button onClick={() => setZone({ game: g, name: r.name })} className="w-full min-h-12 px-3 py-2 text-xs flex items-center justify-between gap-3 text-left active:bg-slate-800/60">
                      <span className="min-w-0">
                        <span className="block font-semibold text-slate-200">{r.name}</span>
                        <span className="text-slate-400">{describe(g, r)}</span>
                        {!canShine(g, r.mode, placeKey(pokemon)) && <span className="ml-1.5 text-rose-300">{never(g, r.mode, placeKey(pokemon))}</span>}
                        {alwaysShiny(g, r.mode, placeKey(pokemon), r.name) && <span className="ml-1.5 text-amber-300">toujours shiny</span>}
                      </span>
                      <span className="shrink-0 flex items-center gap-1 text-slate-400">
                        <span className="max-w-28 text-right text-[11px] leading-snug">
                          {r.chance > 0 && <span className="block font-mono text-xs">{r.chance}&nbsp;%</span>}
                          {r.when}
                        </span>
                        <ChevronRight className="w-4 h-4" />
                      </span>
                    </button>
                  </li>
                ))}
              </ul>
            )}
          </div>
        );
      })}
      {zone && <ZoneSheet gameId={zone.game} zoneName={zone.name} onClose={() => setZone(null)} />}
    </section>
  );
}
