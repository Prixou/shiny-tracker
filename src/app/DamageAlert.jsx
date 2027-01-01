import { Download, History, Settings } from 'lucide-react';
import { useStore } from 'zustand';
import { useNav } from '../state/nav.jsx';
import { KEYS } from '../state/persistence.js';
import { useActions } from '../state/StoreProvider.jsx';
import { asideStore, forgetAside } from '../state/unreadable.js';
import { joinNames } from '../lib/format.js';
import { downloadFile } from '../lib/share.js';
import { useConfirm } from '../ui/index.js';
import AlertCard from './AlertCard.jsx';

const NAMES = { [KEYS.catches]: 'tes shiny', [KEYS.hunts]: 'tes chasses', [KEYS.wishlist]: 'tes objectifs', [KEYS.lists]: 'tes listes', [KEYS.settings]: 'tes réglages' };

/** Ce qui s'est passé, et comment s'en sortir. */
function explain(keys) {
  const settings = keys.includes(KEYS.settings);
  return [
    `Le stockage du téléphone est abîmé\u00a0: ${joinNames(keys.map(key => NAMES[key]))} n'étaient plus lisibles à l'ouverture.`,
    keys.length > Number(settings) && 'Reviens à un point de restauration ou importe une sauvegarde\u00a0; avec la synchro, tes données reviennent du cloud.',
    settings && '«\u00a0Mes jeux\u00a0», tes Charmes Chroma et tes autres réglages sont revenus à zéro\u00a0: refais-les, ou reprends-les d\'une sauvegarde.',
    'Le texte abîmé est gardé de côté.'
  ].filter(Boolean).join(' ');
}

/** Prévient quand des données n'ont pas pu être relues à l'ouverture : une collection vide ne doit pas passer pour normale. */
export default function DamageAlert() {
  const texts = useStore(asideStore);
  const { setUiValue } = useActions();
  const { goTo } = useNav();
  const confirm = useConfirm();
  const keys = Object.keys(texts);
  if (!keys.length) return null;

  const onlySettings = keys.every(key => key === KEYS.settings);
  const fix = () => { setUiValue('toolsSection', onlySettings ? 'settings' : 'data'); goTo('tools'); };
  const forget = async () => {
    const ok = await confirm({
      title: onlySettings ? 'Réglages refaits\u00a0?' : 'Données retrouvées\u00a0?', message: 'Le texte abîmé sera supprimé de cet appareil. Fais-le seulement quand tout est revenu.', confirmLabel: 'Supprimer', danger: true
    });
    if (ok) forgetAside();
  };

  return (
    <AlertCard title="Des données n'ont pas pu être lues" text={explain(keys)}>
      <button className="btn-primary w-full" onClick={fix}>
        {onlySettings ? <><Settings className="w-4 h-4" /> Ouvrir les réglages</> : <><History className="w-4 h-4" /> Retrouver mes données</>}
      </button>
      <button className="btn-secondary w-full" onClick={() => downloadFile('shiny-hunter-texte-abime.txt', Object.values(texts).join('\n\n'), 'text/plain')}><Download className="w-4 h-4" /> Enregistrer le texte abîmé</button>
      <button className="btn-ghost w-full" onClick={forget}>C'est réglé</button>
    </AlertCard>
  );
}
