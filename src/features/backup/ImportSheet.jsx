import { useMemo } from 'react';
import { AlertTriangle, Download } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { useCloud } from '../../state/cloud.jsx';
import { isEmptyData } from '../../domain/appData.js';
import { parseImport } from '../../domain/backup.js';
import { settingNames, settingsToTake } from '../../domain/importSettings.js';
import { countOf, fmtNumber } from '../../lib/format.js';
import { Sheet } from '../../ui/index.js';
import { POINTS_PLACE, usePoints } from './usePoints.js';

const read = code => {
  if (!code) return {};
  try { return { data: parseImport(code) }; } catch (e) { return { error: e.message }; }
};
const joined = names => (names.length > 1 ? `${names.slice(0, -1).join(', ')} et ${names.at(-1)}` : names[0]);

// `code` : lien/QR (#import=…) ou JSON (collé, ou lu dans un fichier).
export default function ImportSheet({ code, onClose }) {
  const { importData } = useActions();
  const { catches, hunts, settings, isNew } = useAppState(s => ({ catches: s.catches.length, hunts: s.hunts.length, settings: s.settings, isNew: isEmptyData(s) }));
  const { user } = useCloud();
  const { data, error } = useMemo(() => read(code), [code]);
  const points = usePoints(!!code);
  const taken = data ? settingNames(settingsToTake(settings, data.settings, isNew)) : [];

  const apply = mode => {
    importData(data, mode);
    onClose();
  };

  return (
    <Sheet open={!!code} onClose={onClose} title="Importer une sauvegarde" icon={<Download className="w-5 h-5" />}
      footer={data ? (
        <div className="space-y-2">
          <button className="btn-primary w-full" onClick={() => apply('merge')}>Fusionner avec mes données</button>
          <button className="btn-secondary w-full text-rose-300" onClick={() => apply('replace')}>Remplacer toutes mes données</button>
        </div>
      ) : <button className="btn-secondary w-full" onClick={onClose}>Fermer</button>}>
      {error ? (
        <div className="flex gap-3 p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200">
          <AlertTriangle className="w-5 h-5 shrink-0" />
          <span className="min-w-0 break-words">Impossible de lire cette sauvegarde. {error}</span>
        </div>
      ) : data && (
        <div className="space-y-4">
          <div className="grid grid-cols-3 gap-2 text-center">
            {[
              { label: 'Shiny', value: data.catches.length },
              { label: 'Chasses', value: data.hunts.length },
              { label: 'Listes', value: data.lists.length + (Object.keys(data.wishlist).length ? 1 : 0) }
            ].map(s => (
              <div key={s.label} className="p-3 rounded-2xl bg-slate-950 border border-slate-800">
                <div className="text-2xl font-black font-mono text-amber-400">{fmtNumber(s.value)}</div>
                <div className="text-xs font-bold text-slate-400">{s.label}</div>
              </div>
            ))}
          </div>
          {data.skipped > 0 && (
            <Warning>{data.skipped > 1 ? `${fmtNumber(data.skipped)} fiches de ce fichier sont illisibles\u00a0: elles seront laissées de côté.` : 'Une fiche de ce fichier est illisible\u00a0: elle sera laissée de côté.'}</Warning>
          )}
          <div className="text-sm text-slate-300 leading-relaxed space-y-2">
            <p>Sur cet appareil&nbsp;: <strong>{fmtNumber(catches)}</strong> shiny et <strong>{countOf(hunts, 'chasses')}</strong>.</p>
            <p>
              La <strong>fusion</strong> garde tout et ajoute ce qui manque&nbsp;; une fiche présente des deux côtés garde sa version la plus récente.
              {taken.length > 0 && ` Elle reprend aussi ${joined(taken)}, encore à régler ici.`}
            </p>
            <p>
              Le <strong>remplacement</strong> efface les données actuelles{user ? ', ici, dans le cloud et sur tes autres appareils' : ''}. {points === null ? 'Tu pourras annuler juste après.' : `Une copie est gardée dans ${POINTS_PLACE}.`}
            </p>
          </div>
          {data.partial && <Warning>Un QR code ou un lien ne contient ni les chasses terminées, ni les notes, ni les détails (nature, talent, sexe, rangement HOME…). La fusion garde ceux de cet appareil, le remplacement les perd. Un fichier de sauvegarde, lui, contient tout.</Warning>}
        </div>
      )}
    </Sheet>
  );
}

const Warning = ({ children }) => <p className="text-xs text-amber-200 bg-amber-500/10 border border-amber-500/30 rounded-2xl p-3">{children}</p>;
