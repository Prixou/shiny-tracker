import { useState } from 'react';

/**
 * Champ de nombre entier, pensé pour le téléphone : le toucher sélectionne la valeur (on tape directement la
 * nouvelle) et il peut rester vide pendant la saisie. `value` reste toujours valide pour le parent ; le texte est
 * remis en forme en quittant le champ. `blankZero` : 0 s'affiche vide (le texte d'exemple prend la place).
 */
export default function NumberInput({ value, onChange, min = 0, max = Number.MAX_SAFE_INTEGER, blankZero = false, className = '', ...props }) {
  const [text, setText] = useState(/** @type {string | null} */ (null));
  const type = e => {
    const digits = e.target.value.replace(/\D/g, '').replace(/^0+(?=\d)/, '');
    const n = Math.min(max, Number(digits) || 0);
    setText(digits && String(n));
    onChange(Math.max(min, n));
  };
  return (
    <input {...props} type="text" inputMode="numeric" autoComplete="off" className={`input font-mono ${className}`}
      value={text ?? (value || !blankZero ? String(value ?? '') : '')}
      onChange={type} onFocus={e => e.target.select()} onBlur={() => setText(null)} />
  );
}
