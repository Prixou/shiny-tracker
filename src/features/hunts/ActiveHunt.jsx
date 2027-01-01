import { useCallback, useEffect, useState } from 'react';
import { Minus, Sparkles, GitBranch, Clock, Egg, Link2, BookOpen } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';
import { useNav } from '../../state/nav.jsx';
import { guideForMethod } from '../../data/guides.js';
import { METHOD_BY_ID, unitOf } from '../../data/methods.js';
import { isDynamic, nextTier, oddsContext } from '../../data/odds.js';
import { huntElapsed, huntTotal } from '../../domain/hunt.js';
import { countOf, fmtNumber } from '../../lib/format.js';
import { feedback } from '../../lib/feedback.js';
import { useHeightVar } from '../../lib/hooks.js';
import { keyboardTarget } from '../../lib/keyboard.js';
import PhaseList from './PhaseList.jsx';
import FoundSheet from './FoundSheet.jsx';
import PhaseSheet from './PhaseSheet.jsx';
import EditHuntSheet from './EditHuntSheet.jsx';
import HeadsetToggle from './HeadsetToggle.jsx';
import HuntStats from './HuntStats.jsx';
import AddTimeSheet from './AddTimeSheet.jsx';
import GuideSheet from '../tools/GuideSheet.jsx';
import CountButton from './CountButton.jsx';
import HuntCard from './HuntCard.jsx';
import IdleNotice from './IdleNotice.jsx';

export const EGGS_PER_BOX = 30;

/**
 * Partage de l'écran entre le gros bouton et « Shiny trouvé ! ». `--room` : la place qui leur reste, sans les alertes (`--alerts`, App),
 * la rangée des chasses (`--chips`), la fiche (`--above`), la barre du bas ni le reste, de hauteur fixe (en-tête, espaces). `--row` : la
 * hauteur de « Shiny trouvé ! », un peu moindre quand le gros bouton manque de place. `--count` : ce qui revient au gros bouton.
 * Sur un écran large, la barre du bas n'existe pas.
 */
const SHARE = [
  'md:[--nav-h:0px]',
  '[--room:calc(100dvh-var(--safe-top)-var(--safe-bottom)-var(--nav-h)-var(--alerts)-var(--chips)-var(--above)_-_--spacing(31))]',
  '[--row:clamp(--spacing(11),var(--room)-6.5rem,--spacing(16))]',
  '[--count:calc(var(--room)-var(--row))]'
].join(' ');

/** « 2 boîtes + 14 œufs » */
const boxesText = n => {
  const boxes = Math.floor(n / EGGS_PER_BOX);
  const rest = n % EGGS_PER_BOX;
  return `${countOf(boxes, 'boîtes')}${rest ? ` + ${countOf(rest, 'œufs')}` : ''}`;
};

/** Chasse affichée : gros bouton +1, chrono, chance cumulée et réglages. */
export default function ActiveHunt({ hunt, now, wakeLocked, onFound }) {
  const { increment, setUiValue } = useActions();
  const { goTo } = useNav();
  const guide = guideForMethod(hunt.method);
  const [sheet, setSheet] = useState(null);
  const [bump, setBump] = useState(0);
  const above = useHeightVar('--above');
  const method = METHOD_BY_ID[hunt.method] || METHOD_BY_ID.other;
  const dynamic = isDynamic(oddsContext(hunt));
  const unit = unitOf(hunt);
  const total = huntTotal(hunt);
  const elapsed = huntElapsed(hunt, now);
  const quickSteps = method.eggs ? [5, EGGS_PER_BOX] : [5, 10];
  const tier = nextTier(hunt, hunt.count);
  const count = fmtNumber(hunt.count);
  const boxes = method.eggs && hunt.count >= EGGS_PER_BOX ? boxesText(hunt.count) : '';

  const add = useCallback((n, label = null) => {
    increment(hunt.id, n, label);
    setBump(b => b + 1);
    // Palier de la chaîne franchi : vibration différente, sans quitter la console des yeux.
    if (tier && method.tiers && hunt.count + n >= tier) feedback.success();
    else feedback.tap();
  }, [increment, hunt.id, hunt.count, tier, method.tiers]);
  const plus = useCallback(() => add(hunt.step), [add, hunt.step]);
  const minus = useCallback(() => {
    if (hunt.count <= 0) return;
    increment(hunt.id, -hunt.step);
    feedback.undo();
  }, [increment, hunt.id, hunt.step, hunt.count]);

  // Raccourcis clavier (ordinateur / clavier Bluetooth) : Espace, Entrée, ↑, + / ↓, -
  useEffect(() => {
    const onKey = e => {
      if (sheet || document.documentElement.classList.contains('sheet-open')) return;
      if (['INPUT', 'TEXTAREA', 'SELECT'].includes(document.activeElement?.tagName)) return;
      if (e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.repeat && e.key !== 'ArrowUp') return;
      // Entrée et Espace activent le bouton visé au clavier ; ailleurs (et sur le grand compteur), elles comptent.
      if ([' ', 'Enter'].includes(e.key) && keyboardTarget()?.matches(':not([data-counter])')) return;
      if ([' ', 'Enter', 'ArrowUp', '+', '='].includes(e.key)) { e.preventDefault(); plus(); }
      if (['ArrowDown', '-', 'Backspace'].includes(e.key)) { e.preventDefault(); minus(); }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [plus, minus, sheet]);

  return (
    <div className={`space-y-3 ${SHARE}`}>
      <div ref={above} className="space-y-3">
        <HuntCard hunt={hunt} elapsed={elapsed} wakeLocked={wakeLocked} onSettings={() => setSheet('edit')} />
        <IdleNotice hunt={hunt} />
      </div>

      <CountButton onCount={plus} onTakeBack={minus} label={`Ajouter ${countOf(hunt.step, unit)}, compteur à ${count}`}>
        {hunt.phases.length > 0 && <span className="text-xs font-black uppercase tracking-widest">{dynamic ? 'Chaîne n°' : 'Phase'} {hunt.phases.length + 1}</span>}
        {/* Le chiffre prend la hauteur que les autres lignes lui laissent, sans dépasser `--full` (un grand nombre s'écrit plus petit). */}
        <span style={{ '--chars': count.length }}
          className="[--full:min(9rem,24vw,11dvh,130vw/var(--chars))] min-h-[min(2.25rem,var(--full))] max-h-(--full) w-full grow basis-0 [container-type:size] flex justify-center">
          <span key={bump} className="text-[100cqh] leading-none font-black font-mono tabular-nums animate-bump">{count}</span>
        </span>
        <span className="text-sm font-black uppercase tracking-wider">{dynamic ? method.chainName : unit} · toucher pour +{hunt.step}</span>
        {/* Sur une même ligne : le compteur tient sur un petit écran, même avec un nom long. */}
        {(boxes || hunt.phases.length > 0) && (
          <span className="flex flex-wrap justify-center gap-x-3 text-xs font-bold">
            {boxes && <span>{boxes}</span>}
            {hunt.phases.length > 0 && <span>Total&nbsp;: {fmtNumber(total)}</span>}
          </span>
        )}
      </CountButton>

      {/* La rangée ne sort pas de son bloc : pour rester au-dessus de la barre du bas, elle peut prendre l'espace qui la précède, pas plus. */}
      <div>
        <div className="h-3" />
        <div className="sticky bottom-[calc(var(--nav-h)+var(--safe-bottom)+--spacing(1))] grid grid-cols-4 gap-2">
          <button onClick={minus} disabled={hunt.count <= 0} className="btn-secondary flex-col gap-0.5 px-1 min-h-(--row)" aria-label={`Retirer ${hunt.step}`}>
            <Minus className="w-5 h-5" /><span className="text-[11px]">−{hunt.step}</span>
          </button>
          <button onClick={() => setSheet('phase')} className="btn-secondary flex-col gap-0.5 px-1 min-h-(--row)">
            {dynamic ? <Link2 className="w-5 h-5" /> : <GitBranch className="w-5 h-5" />}
            <span className="text-[11px]">{dynamic ? 'Chaîne' : 'Phase'}</span>
          </button>
          <button onClick={() => setSheet('found')} className="col-span-2 btn-primary bg-emerald-500 active:bg-emerald-400 shadow-emerald-500/20 min-h-(--row)">
            <Sparkles className="w-5 h-5" /> Shiny trouvé&nbsp;!
          </button>
        </div>
      </div>

      <div className="grid grid-cols-2 gap-2">
        {quickSteps.map(n => (
          <button key={n} onClick={() => add(n, `+${countOf(n, unit)}`)} className="btn-secondary min-h-11 text-sm">
            {method.eggs && n === EGGS_PER_BOX ? <><Egg className="w-4 h-4" /> +1 boîte (30)</> : <>+{n}</>}
          </button>
        ))}
        {!dynamic && (
          <button onClick={() => setSheet('time')} className="col-span-2 btn-secondary min-h-11 text-sm">
            <Clock className="w-4 h-4" /> Ajouter des {unit} par durée
          </button>
        )}
      </div>

      <HeadsetToggle hunt={hunt} />
      {guide && (
        <button onClick={() => setSheet('guide')} className="btn-secondary w-full min-h-11 text-sm">
          <BookOpen className="w-4 h-4" /> Tuto&nbsp;: {guide.title}
        </button>
      )}

      <HuntStats hunt={hunt} elapsed={elapsed} />

      {hunt.phases.length > 0 && <PhaseList huntId={hunt.id} phases={hunt.phases} dynamic={dynamic} />}

      <FoundSheet open={sheet === 'found'} onClose={() => setSheet(null)} hunt={hunt} onFound={onFound} />
      <PhaseSheet open={sheet === 'phase'} onClose={() => setSheet(null)} hunt={hunt} dynamic={dynamic} />
      <EditHuntSheet open={sheet === 'edit'} onClose={() => setSheet(null)} hunt={hunt} elapsed={elapsed} />
      <AddTimeSheet open={sheet === 'time'} onClose={() => setSheet(null)} hunt={hunt} />
      {sheet === 'guide' && (
        <GuideSheet guide={guide} onClose={() => setSheet(null)} onRecipes={() => { setSheet(null); setUiValue('toolsSection', 'recipes'); goTo('tools'); }} />
      )}
    </div>
  );
}
