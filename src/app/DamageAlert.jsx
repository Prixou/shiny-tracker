import { useState } from 'react';
import { Download, History } from 'lucide-react';
import { useNav } from '../state/nav.jsx';
import { KEYS } from '../state/persistence.js';
import { useActions } from '../state/StoreProvider.jsx';
import { forgetAside, textsAside } from '../state/unreadable.js';
import { joinNames } from '../lib/format.js';
import { downloadFile } from '../lib/share.js';
import { useConfirm } from '../ui/index.js';
import AlertCard from './AlertCard.jsx';

const NAMES = { [KEYS.catches]: 'tes shiny', [KEYS.hunts]: 'tes chasses', [KEYS.wishlist]: 'tes objectifs', [KEYS.lists]: 'tes listes' };

/** Prévient quand des données n'ont pas pu être relues à l'ouverture : une collection vide ne doit pas passer pour normale. */
export default function DamageAlert() {
  const [texts, setTexts] = useState(textsAside);
  const { setUiValue } = useActions();
  const { goTo } = useNav();
  const confirm = useConfirm();
  const names = Object.keys(texts).map(key => NAMES[key]);
  if (!names.length) return null;

  const showData = () => { setUiValue('toolsSection', 'data'); goTo('tools'); };
  const forget = async () => {
    const ok = await confirm({
      title: 'Données retrouvées\u00a0?', message: 'Le texte abîmé sera supprimé de cet appareil. Fais-le seulement quand tout est revenu.', confirmLabel: 'Supprimer', danger: true
    });
    if (!ok) return;
    forgetAside();
    setTexts({});
  };

  return (
    <AlertCard title="Des données n'ont pas pu être lues"
      text={`Le stockage du téléphone est abîmé\u00a0: ${joinNames(names)} n'étaient plus lisibles à l'ouverture. Reviens à un point de restauration ou importe une sauvegarde\u00a0; avec la synchro, tout revient du cloud. Le texte abîmé est gardé de côté.`}>
      <button className="btn-primary w-full" onClick={showData}><History className="w-4 h-4" /> Retrouver mes données</button>
      <button className="btn-secondary w-full" onClick={() => downloadFile('shiny-hunter-texte-abime.txt', Object.values(texts).join('\n\n'), 'text/plain')}><Download className="w-4 h-4" /> Enregistrer le texte abîmé</button>
      <button className="btn-ghost w-full" onClick={forget}>C'est réglé</button>
    </AlertCard>
  );
}
