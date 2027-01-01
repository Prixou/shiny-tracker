import { Hourglass, Lightbulb } from 'lucide-react';
import { BANK_DEADLINE, BANK_NAME, bankDaysLeft } from '../../domain/bank.js';
import { oddsAt } from '../../data/odds.js';
import { dateText, fmtOdds, fmtPercent, formatTime, plural } from '../../lib/format.js';
import { Sheet } from '../../ui/index.js';
import BankChecklist from './BankChecklist.jsx';
import BankPriorities from './BankPriorities.jsx';
import BankTransfers from './BankTransfers.jsx';

const DEADLINE = `${dateText(BANK_DEADLINE, { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} à ${formatTime(BANK_DEADLINE)}`;

const WORMHOLE = fmtPercent(1 / oddsAt({ game: 'usum', method: 'wormhole', opts: { ring: 4, distance: 5000 }, charm: false }), 0);
const MASUDA = fmtOdds(oddsAt({ game: 'usum', method: 'masuda', opts: {}, charm: true }));
const TIPS = [
  `Ultra-Soleil / Ultra-Lune\u00a0: dans les Ultra-Brèches les plus rares, après 5\u00a0000 années-lumière, les Pokémon non légendaires ont jusqu'à ${WORMHOLE} de chances d'être shiny (tuto dans Outils → Tutos).`,
  `X / Y, Rubis Oméga / Saphir Alpha, Soleil / Lune\u00a0: la Masuda avec Charme Chroma donne ${MASUDA}, comme sur Switch, pour toutes les espèces qui pondent.`,
  'Après la fermeture, tu pourras continuer à chasser sur 3DS pour le plaisir\u00a0: tes shiny resteront dans tes jeux et tes sauvegardes.'
];

/** Plan « Avant la fermeture de la Banque Pokémon » : compte à rebours, transferts, check-list et priorités. */
export default function BankPlanSheet({ open, onClose }) {
  const days = bankDaysLeft();
  return (
    <Sheet open={open} onClose={onClose} full title={`Plan ${BANK_NAME}`} subtitle="Avant la fin des transferts vers HOME" icon={<Hourglass className="w-5 h-5" />}>
      <div className="space-y-5">
        <section className="p-4 rounded-3xl bg-gradient-to-br from-amber-500/20 via-slate-950 to-slate-950 border border-amber-500/40 space-y-2">
          <div className="flex items-end gap-2">
            <span className="text-5xl font-black font-mono text-amber-400 leading-none">{days}</span>
            <span className="text-sm font-bold text-slate-300 mb-1">{plural(days, 'jour restant', 'jours restants')}</span>
          </div>
          <p className="text-sm text-slate-300 leading-relaxed">
            Derniers transferts de la {BANK_NAME} vers HOME&nbsp;: <strong className="text-white">{DEADLINE}</strong> (25 février, 19&nbsp;h heure du Pacifique). Après, les Pokémon des jeux DS, 3DS et Console virtuelle ne pourront plus aller dans HOME.
          </p>
        </section>
        <BankTransfers />
        <BankChecklist />
        <BankPriorities open={open} />
        <section className="space-y-2">
          <h3 className="label-caps flex items-center gap-1.5"><Lightbulb className="w-4 h-4" /> Conseils</h3>
          <ul className="space-y-2">
            {TIPS.map(t => <li key={t} className="text-sm text-slate-300 leading-relaxed p-3 rounded-2xl bg-slate-950 border border-slate-800">{t}</li>)}
          </ul>
        </section>
      </div>
    </Sheet>
  );
}
