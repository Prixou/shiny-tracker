import { useState } from 'react';
import { ListPlus } from 'lucide-react';
import { useActions, useAppState } from '../../state/StoreProvider.jsx';
import { LIST_EMOJIS } from '../../domain/lists.js';
import { Sheet } from '../../ui/index.js';
import ListRow from './ListRow.jsx';

function NewListForm() {
  const { createList } = useActions();
  const [name, setName] = useState('');
  const [emoji, setEmoji] = useState('📌');
  const submit = e => {
    e.preventDefault();
    if (!name.trim()) return;
    createList({ name, emoji });
    setName('');
  };
  return (
    <form onSubmit={submit} className="space-y-2">
      <div className="flex gap-2">
        <input className="input flex-1 min-w-0" value={name} onChange={e => setName(e.target.value)} placeholder="Nom de la liste…" aria-label="Nom de la nouvelle liste" maxLength={40} enterKeyHint="done" />
        <button type="submit" className="btn-primary px-4" disabled={!name.trim()} aria-label="Créer la liste"><ListPlus className="w-5 h-5" /></button>
      </div>
      <div className="flex gap-1 overflow-x-auto no-scrollbar -mx-5 px-5">
        {LIST_EMOJIS.map(e => (
          <button key={e} type="button" onClick={() => setEmoji(e)} aria-pressed={emoji === e}
            className={`shrink-0 w-11 h-11 rounded-xl text-lg border ${emoji === e ? 'bg-amber-500/20 border-amber-500' : 'bg-slate-950 border-slate-800'}`}>{e}</button>
        ))}
      </div>
    </form>
  );
}

/** « Mes listes » : créer, renommer, supprimer. */
export default function ListsSheet({ open, onClose }) {
  const { lists, wishCount } = useAppState(s => ({ lists: s.lists, wishCount: Object.keys(s.wishlist).length }));
  return (
    <Sheet open={open} onClose={onClose} title="Mes listes" subtitle="Regroupe tes Pokémon comme tu veux" icon={<ListPlus className="w-5 h-5" />}>
      <div className="space-y-5">
        <NewListForm />
        <div className="space-y-2">
          <div className="flex items-center gap-3 p-3 rounded-2xl bg-slate-950 border border-slate-800">
            <span className="text-xl">⭐</span>
            <span className="flex-1 text-sm font-bold text-slate-100">Objectifs</span>
            <span className="text-xs font-mono text-slate-400">{wishCount}</span>
          </div>
          {lists.map(l => <ListRow key={l.id} list={l} />)}
          {lists.length === 0 && <p className="text-sm text-slate-400 text-center py-4">Aucune liste perso pour l'instant.</p>}
        </div>
      </div>
    </Sheet>
  );
}
