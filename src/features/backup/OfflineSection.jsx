import { useEffect, useMemo, useState } from 'react';
import { AlertTriangle, Check, CloudOff, HardDrive, ImageDown, RotateCcw, Smartphone } from 'lucide-react';
import { downloadImages, missingImages, offlineImages } from '../../services/offlineImages.js';
import { holdReload } from '../../lib/appUpdate.js';
import { fmtNumber } from '../../lib/format.js';
import { useInstallPrompt } from '../../lib/hooks.js';
import { useToast } from '../../ui/index.js';

/** Installation de l'app, images gardées pour le mode hors ligne, place occupée. */
export default function OfflineSection() {
  const { canInstall, installed, prompt } = useInstallPrompt();
  const isIos = /iphone|ipad|ipod/i.test(navigator.userAgent);
  return (
    <section className="card p-4 space-y-3">
      <h3 className="label-caps flex items-center gap-2"><CloudOff className="w-4 h-4" /> Application et mode hors ligne</h3>
      {!installed && (canInstall ? (
        <button className="btn-primary w-full" onClick={prompt}><Smartphone className="w-4 h-4" /> Installer l'application</button>
      ) : (
        <p className="text-sm text-slate-400">
          {isIos ? 'Pour installer l\'app\u00a0: bouton Partager de Safari → «\u00a0Sur l\'écran d\'accueil\u00a0».' : 'Pour installer l\'app\u00a0: menu du navigateur → «\u00a0Installer l\'application\u00a0» ou «\u00a0Ajouter à l\'écran d\'accueil\u00a0».'}
        </p>
      ))}
      {installed && <p className="text-sm text-emerald-300">✓ Application installée</p>}
      {'caches' in window && <OfflineImages />}
    </section>
  );
}

function OfflineImages() {
  const toast = useToast();
  const all = useMemo(offlineImages, []);
  const [missing, setMissing] = useState(/** @type {string[] | null} */ (null));
  const [progress, setProgress] = useState(/** @type {number | null} */ (null));
  const [problem, setProblem] = useState('');
  const isBusy = progress != null;

  useEffect(() => { missingImages(all).then(setMissing).catch(() => setMissing(all)); }, [all]);

  const download = async () => {
    if (!navigator.onLine) {
      setProblem('Tu es hors ligne\u00a0: il faut une connexion pour télécharger les images.');
      return;
    }
    setProblem('');
    setProgress(0);
    const release = holdReload(); // jusqu'au bout, même depuis un autre onglet
    const left = await downloadImages(missing, done => { if (done % 20 === 0) setProgress(done / missing.length); }).catch(() => missing);
    release();
    setMissing(left);
    setProgress(null);
    if (!left.length) toast('Toutes les images sont prêtes hors ligne');
    else setProblem(`${fmtNumber(left.length)} image${left.length > 1 ? 's n\'ont' : ' n\'a'} pas pu être téléchargée${left.length > 1 ? 's' : ''}\u00a0: réseau trop faible, serveur d'images chargé ou téléphone plein.`);
  };

  if (!missing) return null;
  const ready = all.length - missing.length;
  return (
    <div className="space-y-3">
      {missing.length ? (
        <p className="text-sm text-slate-400">
          Images prêtes hors ligne&nbsp;: <strong className="text-slate-200">{fmtNumber(ready)} sur {fmtNumber(all.length)}</strong> (Pokémon, variantes, Balls et types).
        </p>
      ) : (
        <p className="flex gap-2 text-sm text-emerald-300"><Check className="w-4 h-4 shrink-0 mt-0.5" /> Les {fmtNumber(all.length)} images sont prêtes hors ligne.</p>
      )}
      {problem && <p role="status" className="flex gap-2 text-sm text-amber-200"><AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> {problem}</p>}
      {missing.length > 0 && (
        <button className="btn-secondary w-full" onClick={download} disabled={isBusy}>
          {problem && !isBusy ? <RotateCcw className="w-4 h-4" /> : <ImageDown className="w-4 h-4" />}
          {isBusy ? `Téléchargement… ${Math.round(progress * 100)}\u00a0%` : problem ? 'Réessayer les manquantes' : ready ? 'Télécharger les manquantes' : 'Télécharger toutes les images'}
        </button>
      )}
      {isBusy && <div className="h-2 bg-slate-800 rounded-full overflow-hidden"><div className="h-full bg-amber-500 transition-all" style={{ width: `${progress * 100}%` }} /></div>}
      <StorageUsed isBusy={isBusy} />
    </div>
  );
}

/** Chrome recompte la place quelques secondes après un gros changement. */
const RECOUNT = [2000, 8000];

function StorageUsed({ isBusy }) {
  const [used, setUsed] = useState(/** @type {number | null} */ (null));
  useEffect(() => {
    if (isBusy) return;
    const read = () => { navigator.storage?.estimate?.().then(e => setUsed(e.usage ?? null)).catch(() => {}); };
    read();
    const timers = RECOUNT.map(delay => setTimeout(read, delay));
    return () => timers.forEach(clearTimeout);
  }, [isBusy]);
  if (used == null) return null;
  return <p className="text-xs text-slate-400 flex items-center gap-1.5"><HardDrive className="w-3.5 h-3.5" /> Espace utilisé&nbsp;: {(used / 1048576).toFixed(1).replace('.', ',')}&nbsp;Mo</p>;
}
