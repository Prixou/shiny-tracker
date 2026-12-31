import { useState } from 'react';
import { Gift } from 'lucide-react';
import { useActions } from '../../../state/StoreProvider.jsx';
import { getPokemon } from '../../../data/pokedex.js';
import { giftCatch } from '../../../domain/agenda.js';
import { feedback } from '../../../lib/feedback.js';
import { Sheet } from '../../../ui/index.js';
import CaptureForm from '../../pokemon/CaptureForm.jsx';

/** « Je l'ai reçu » : capture pré-remplie d'un Pokémon offert, à vérifier puis enregistrer. */
export default function GiftSheet({ gift, onClose }) {
  const { addCatch } = useActions();
  const [details, setDetails] = useState(() => ({ nickname: '', gender: '', notes: '', ...giftCatch(gift) }));
  const p = getPokemon(gift.key);
  const save = () => {
    addCatch(p.key, details, `${p.name} ajouté`);
    feedback.success();
    onClose();
  };
  return (
    <Sheet open onClose={onClose} title={`${p.name} reçu`} subtitle="Vérifie les détails, puis enregistre." icon={<Gift className="w-5 h-5" />}
      footer={<button className="btn-primary w-full" onClick={save}><Gift className="w-4 h-4" /> Enregistrer la capture</button>}>
      <CaptureForm value={details} onChange={patch => setDetails(d => ({ ...d, ...patch }))} showCounts={false} />
    </Sheet>
  );
}
