import { useEffect, useState } from 'react';
import { Link2, QrCode } from 'lucide-react';
import { useAppState } from '../../state/StoreProvider.jsx';
import { importLink } from '../../domain/backup.js';
import { copyText } from '../../lib/share.js';
import { Sheet, useToast } from '../../ui/index.js';

/** QR code (et lien) à ouvrir sur l'autre appareil pour y importer ses données. */
export default function QrSheet({ open, onClose }) {
  const { catches, hunts, wishlist, lists } = useAppState(s => ({ catches: s.catches, hunts: s.hunts, wishlist: s.wishlist, lists: s.lists }));
  const toast = useToast();
  const [state, setState] = useState(null);
  useEffect(() => {
    if (!open) return;
    let alive = true;
    const show = next => { if (alive) setState(next); };
    const link = importLink({ catches, hunts, wishlist, lists }, window.location.origin + window.location.pathname);
    // Bibliothèque QR chargée seulement à l'ouverture du panneau.
    import('qrcode')
      .then(({ default: QRCode }) => QRCode.toDataURL(link, { errorCorrectionLevel: 'L', margin: 2, width: 720, color: { dark: '#020617', light: '#ffffff' } }))
      .then(url => show({ url, link }))
      .catch(() => show({ error: true, link }));
    return () => { alive = false; };
  }, [open, catches, hunts, wishlist, lists]);
  const copyLink = async () => (await copyText(state.link) ? toast('Lien copié') : toast('Copie impossible', { type: 'error' }));
  return (
    <Sheet open={open} onClose={onClose} title="QR code de transfert" subtitle="Captures, chasses en cours et listes" icon={<QrCode className="w-5 h-5" />}>
      {!state ? null : state.error ? (
        <div className="space-y-4 text-sm text-slate-300">
          <p className="p-4 rounded-2xl bg-amber-500/10 border border-amber-500/30 text-amber-200">
            Ta collection est trop grande pour tenir dans un seul QR code. Utilise plutôt le lien ci-dessous (à t'envoyer par message) ou un fichier de sauvegarde.
          </p>
          <button className="btn-secondary w-full" onClick={copyLink}><Link2 className="w-4 h-4" /> Copier le lien d'import</button>
          <LeftOut />
        </div>
      ) : (
        <div className="space-y-4 text-center">
          <img src={state.url} alt="QR code de transfert" className="w-full max-w-xs mx-auto rounded-2xl bg-white p-2" />
          <p className="text-xs text-slate-400">Scanne-le avec l'appareil photo de ton téléphone ou avec le bouton «&nbsp;Scanner&nbsp;» de l'app.</p>
          <button className="btn-secondary w-full" onClick={copyLink}><Link2 className="w-4 h-4" /> Copier le lien</button>
          <LeftOut />
        </div>
      )}
    </Sheet>
  );
}

const LeftOut = () => <p className="text-xs text-slate-400 text-left">Faute de place, les chasses terminées, les notes et les détails (nature, talent, sexe, rangement HOME…) n'y sont pas. Un fichier de sauvegarde, lui, contient tout.</p>;
