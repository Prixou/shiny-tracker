import { useRef, useState } from 'react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { defaultMethodFor } from '../../domain/hunt.js';
import { unitOf } from '../../data/methods.js';
import { cumulativeChance, encountersFor, isDynamic, oddsAt, oddsContext } from '../../data/odds.js';
import { countOf, fmtNumber, fmtOdds, fmtPercent, fmtRatio, ofUnit } from '../../lib/format.js';
import { useHoldReload } from '../../lib/hooks.js';
import OddsConfig from '../hunts/OddsConfig.jsx';
import { hasCharm } from '../../domain/settings.js';
import { Field, NumberInput } from '../../ui/index.js';

const TARGETS = [0.5, 0.75, 0.9, 0.95, 0.99];

export default function OddsTool() {
  const settings = useAppState(s => s.settings);
  const [cfg, setCfg] = useState(() => {
    const game = settings.defaultGame || 'sv';
    return { game, method: defaultMethodFor(game), opts: {}, charm: hasCharm(settings, game), customOdds: null };
  });
  const [n, setN] = useState(1000);
  const [initial] = useState({ cfg, n });
  useHoldReload(cfg !== initial.cfg || n !== initial.n);
  const update = patch => setCfg(c => ({ ...c, ...patch }));

  const p = cumulativeChance(cfg, [n]);
  const odds = oddsAt(cfg, n);
  const unit = unitOf(cfg);
  const countLabel = `Nombre ${ofUnit(unit)}${isDynamic(oddsContext(cfg)) ? ' à la suite' : ''}`;
  const maxN = Math.max(encountersFor(cfg, 0.99), n, 10);
  // Poser le doigt déplace déjà le curseur : si le geste devient un défilement, on rend la valeur d'avant.
  const beforeTouch = useRef(n);

  return (
    <div className="space-y-4">
      <div className="card p-4 space-y-4">
        <OddsConfig value={cfg} onChange={update} charmFor={id => hasCharm(settings, id)} />
        <Field label={countLabel}>
          <NumberInput max={1_000_000} value={n} onChange={setN} />
        </Field>
        <input
          type="range" min="0" max={maxN} value={Math.min(n, maxN)}
          onChange={e => setN(Number(e.target.value))}
          onPointerDown={() => { beforeTouch.current = n; }}
          onPointerCancel={() => setN(beforeTouch.current)}
          className="w-full accent-amber-500 h-11" aria-label={countLabel}
        />
      </div>

      <div className="card p-5 text-center space-y-1 @container">
        <div className="label-caps">Chance d'avoir au moins 1 shiny</div>
        <div style={{ '--chars': fmtPercent(p, 2).length }} className="text-[min(3rem,160cqw/var(--chars))] leading-none font-black font-mono text-amber-400">{fmtPercent(p, 2)}</div>
        <div className="text-sm text-slate-400 text-balance">après {countOf(n, unit)} · taux actuel {fmtOdds(odds)} · {fmtRatio(-Math.log(1 - Math.min(p, 0.999999)))} le taux</div>
      </div>

      <Curve cfg={cfg} n={n} maxN={maxN} unit={unit} onPick={setN} />

      <div className="card p-4 space-y-2">
        <div className="label-caps">Il en faut, pour atteindre…</div>
        <div className="grid grid-cols-[repeat(auto-fit,minmax(3.75rem,1fr))] gap-1.5 text-center">
          {TARGETS.map(t => (
            <button key={t} onClick={() => setN(encountersFor(cfg, t))} className="px-0.5 py-2 rounded-2xl bg-slate-950 border border-slate-800 active:bg-slate-800">
              <div className="text-xs font-bold text-slate-400">{fmtPercent(t)}</div>
              <div className="text-[0.8125rem] font-black font-mono tracking-tight text-slate-100">{fmtNumber(encountersFor(cfg, t))}</div>
            </button>
          ))}
        </div>
        <p className="text-xs text-slate-400 pt-1">
          Chaque essai est indépendant&nbsp;: les essais ratés n'augmentent pas la chance du suivant. Seule une méthode à chaîne améliore le taux.
        </p>
      </div>
    </div>
  );
}

/**
 * Courbe de probabilité cumulée. Un toucher ou un glissement horizontal y lit une valeur ; un glissement
 * vertical fait défiler la page (le navigateur annule alors le geste, et la valeur ne change pas).
 */
function Curve({ cfg, n, maxN, unit, onPick }) {
  const ref = useRef(null);
  const [hover, setHover] = useState(null);
  const W = 320, H = 150, pad = { l: 38, r: 10, t: 10, b: 22 };
  const x = v => pad.l + (v / maxN) * (W - pad.l - pad.r);
  const y = pr => pad.t + (1 - pr) * (H - pad.t - pad.b);
  const pts = Array.from({ length: 61 }, (_, i) => {
    const v = Math.round((i / 60) * maxN);
    return `${x(v).toFixed(1)},${y(cumulativeChance(cfg, [v])).toFixed(1)}`;
  });
  const valueAt = e => {
    const r = ref.current.getBoundingClientRect();
    const px = ((e.clientX - r.left) / r.width) * W;
    return Math.round(Math.min(1, Math.max(0, (px - pad.l) / (W - pad.l - pad.r))) * maxN);
  };
  const shown = hover ?? n;
  const pr = cumulativeChance(cfg, [shown]);
  const baseOdds = oddsAt(cfg, 0);
  return (
    <div className="card p-4 space-y-2">
      <div className="flex justify-between text-xs">
        <span className="label-caps">Probabilité cumulée</span>
        <span className="font-mono text-slate-300">{fmtNumber(shown)} → <strong className="text-slate-100">{fmtPercent(pr)}</strong></span>
      </div>
      <svg
        ref={ref}
        viewBox={`0 0 ${W} ${H}`}
        className="w-full touch-pan-y select-none"
        onPointerDown={e => { e.currentTarget.setPointerCapture(e.pointerId); setHover(valueAt(e)); }}
        onPointerMove={e => { if (e.buttons || e.pointerType === 'mouse') setHover(valueAt(e)); }}
        onPointerUp={e => { onPick(valueAt(e)); setHover(null); }}
        onPointerCancel={() => setHover(null)}
        onPointerLeave={() => setHover(null)}
        role="img"
        aria-label={`Courbe de probabilité cumulée selon le nombre ${ofUnit(unit)}`}
      >
        {[0, 0.5, 0.9, 1].map(t => (
          <g key={t}>
            <line x1={pad.l} x2={W - pad.r} y1={y(t)} y2={y(t)} stroke="#1e293b" strokeWidth="1" />
            <text x={pad.l - 6} y={y(t) + 3} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">{fmtPercent(t)}</text>
          </g>
        ))}
        {baseOdds <= maxN && (
          <>
            <line x1={x(baseOdds)} x2={x(baseOdds)} y1={pad.t} y2={H - pad.b} stroke="#64748b" strokeDasharray="3 3" />
            <text x={x(baseOdds)} y={H - 8} textAnchor="middle" className="fill-slate-400 text-[10px] font-mono">{fmtOdds(baseOdds)}</text>
          </>
        )}
        <text x={pad.l} y={H - 8} textAnchor="start" className="fill-slate-400 text-[10px] font-mono">0</text>
        <text x={W - pad.r} y={H - 8} textAnchor="end" className="fill-slate-400 text-[10px] font-mono">{fmtNumber(maxN)}</text>
        <polyline points={pts.join(' ')} fill="none" stroke="#f59e0b" strokeWidth="2" strokeLinejoin="round" />
        <line x1={x(shown)} x2={x(shown)} y1={pad.t} y2={H - pad.b} stroke="#fde68a" strokeWidth="1" />
        <circle cx={x(shown)} cy={y(pr)} r="5" fill="#f59e0b" stroke="#0f172a" strokeWidth="2" />
      </svg>
    </div>
  );
}
