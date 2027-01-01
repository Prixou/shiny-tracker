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
 * Place qui reste au gros bouton : l'écran, sans la rangée des chasses (`--chips`), la fiche (`--above`) ni la barre du bas, et sans
 * le reste, de hauteur fixe (en-tête, « Shiny trouvé ! », espaces).
 */
const ROOM = '[--room:calc(100dvh-var(--safe-top)-var(--safe-bottom)-var(--nav-h)-var(--chips)-var(--above)-11.75rem)]';
/** Hauteur de « Shiny trouvé ! » : un peu moindre quand le gros bouton, chiffre déjà réduit, manque encore de place. */
const ROW_HEIGHT = 'min-h-[clamp(3rem,var(--room)-2.5rem,4rem)]';

/**
 * « Shiny trouvé ! » et ses voisins, accrochés au-dessus de la barre du bas. Ils restent sous le compteur s'ils devaient le couvrir,
 * quand même le plus petit ne tient pas (petit écran et texte très agrandi), et en paysage, où ils cacheraient la fiche.
 */
const DOCKED = 'max-md:[@media(min-height:560px)]:sticky z-10 bottom-[calc(var(--nav-h)+var(--safe-bottom)+0.25rem+min(0px,(var(--room)-4rem)*999))]';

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
    <div className={`space-y-3 ${ROOM}`}>
      <div ref={above} className="space-y-3">
        <HuntCard hunt={hunt} elapsed={elapsed} wakeLocked={wakeLocked} onSettings={() => setSheet('edit')} />
        <IdleNotice hunt={hunt} />
      </div>

      <CountButton onCount={plus} onTakeBack={minus} label={`Ajouter ${countOf(hunt.step, unit)}, compteur à ${count}`}>
        {hunt.phases.length > 0 && <span className="text-xs font-black uppercase tracking-widest">{dynamic ? 'Chaîne n°' : 'Phase'} {hunt.phases.length + 1}</span>}
        {/* Un grand nombre s'écrit plus petit : il tient toujours dans le bouton, avec les lignes qui l'entourent. */}
        <span key={bump} style={{ '--chars': count.length }}
          className="text-[min(9rem,24vw,11dvh,130vw/var(--chars),max(2.25rem,var(--room)-4.25rem))] leading-none font-black font-mono tabular-nums animate-bump">{count}</span>
        <span className="text-sm font-black uppercase tracking-wider">{dynamic ? method.chainName : unit} · toucher pour +{hunt.step}</span>
        {/* Sur une même ligne : le compteur tient sur un petit écran, même avec un nom long. */}
        {(boxes || hunt.phases.length > 0) && (
          <span className="flex flex-wrap justify-center gap-x-3 text-xs font-bold">
            {boxes && <span>{boxes}</span>}
            {hunt.phases.length > 0 && <span>Total&nbsp;: {fmtNumber(total)}</span>}
          </span>
        )}
      </CountButton>

      {/* Question sur le chrono affichée : ils cacheraient le compteur, ils restent dessous. */}
      <div className={`${hunt.idleMs ? '' : DOCKED} grid grid-cols-4 gap-2`}>
        <button onClick={minus} disabled={hunt.count <= 0} className={`btn-secondary flex-col gap-0.5 px-1 ${ROW_HEIGHT}`} aria-label={`Retirer ${hunt.step}`}>
          <Minus className="w-5 h-5" /><span className="text-[11px]">−{hunt.step}</span>
        </button>
        <button onClick={() => setSheet('phase')} className={`btn-secondary flex-col gap-0.5 px-1 ${ROW_HEIGHT}`}>
          {dynamic ? <Link2 className="w-5 h-5" /> : <GitBranch className="w-5 h-5" />}
          <span className="text-[11px]">{dynamic ? 'Chaîne' : 'Phase'}</span>
        </button>
        <button onClick={() => setSheet('found')} className={`col-span-2 btn-primary bg-emerald-500 active:bg-emerald-400 shadow-emerald-500/20 ${ROW_HEIGHT}`}>
          <Sparkles className="w-5 h-5" /> Shiny trouvé&nbsp;!
        </button>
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
