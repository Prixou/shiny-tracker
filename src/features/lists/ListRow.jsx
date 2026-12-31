import { useEffect, useRef, useState } from 'react';
import { Check, Trash2 } from 'lucide-react';
import { useActions } from '../../state/StoreProvider.jsx';

/**
 * Nouveau nom d'une liste, enregistré quand le champ disparaît : validé au clavier, quitté, ou panneau fermé par le
 * bouton retour. Un nom vide est ignoré.
 */
function NameField({ id, before, onDone }) {
  const { updateList } = useActions();
  const typed = useRef(before);
  useEffect(() => () => {
    const name = typed.current.trim();
    if (name && name !== before) updateList(id, { name });
  }, [id, before, updateList]);
  return (
    <input className="input flex-1 min-w-0" defaultValue={before} aria-label={`Nouveau nom de ${before}`} autoFocus maxLength={40} enterKeyHint="done"
      onChange={e => { typed.current = e.target.value; }} onBlur={onDone} onKeyDown={e => { if (e.key === 'Enter') onDone(); }} />
  );
}

/** Une liste : toucher son nom pour la renommer. */
export default function ListRow({ list }) {
  const { deleteList } = useActions();
  const [editing, setEditing] = useState(false);
  const count = Object.keys(list.keys).length;
  const stop = () => setEditing(false);
  return (
    <div className="flex items-center gap-2 p-2 pl-3 rounded-2xl bg-slate-950 border border-slate-800">
      <span className="text-xl">{list.emoji}</span>
      {editing ? (
        <>
          <NameField id={list.id} before={list.name} onDone={stop} />
          {/* mousedown bloqué : le champ garde le focus, sinon « Supprimer » prendrait la place du bouton sous le doigt. */}
          <button key="done" className="icon-btn text-emerald-400" aria-label="Valider le nom" onMouseDown={e => e.preventDefault()} onClick={stop}><Check className="w-5 h-5" /></button>
        </>
      ) : (
        <>
          <button className="flex-1 min-w-0 min-h-11 text-left text-sm font-bold text-slate-100 truncate" aria-label={`Renommer ${list.name}`} onClick={() => setEditing(true)}>{list.name}</button>
          <span className="text-xs font-mono text-slate-400">{count}</span>
          <button key="delete" className="icon-btn text-slate-400" aria-label={`Supprimer ${list.name}`} onClick={() => deleteList(list.id)}><Trash2 className="w-4 h-4" /></button>
        </>
      )}
    </div>
  );
}
