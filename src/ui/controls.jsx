// Contrôles de formulaire et états vides.

/**
 * Choix entre quelques options côte à côte. Le segment choisi est dessiné un peu plus petit que sa zone de toucher
 * (44 px au moins) : la barre reste fine sans devenir difficile à viser. Largeurs égales, sauf si un mot n'y tient pas
 * (texte agrandi) ; au pire, la barre défile.
 */
export function Segmented({ options, value, onChange, size = 'md', className = '' }) {
  return (
    <div className={`flex bg-slate-950/80 border border-slate-800 rounded-2xl px-1 gap-1 overflow-x-auto no-scrollbar ${className}`} role="tablist">
      {options.map(o => {
        const active = o.id === value;
        return (
          <button
            key={o.id}
            role="tab"
            aria-selected={active}
            onClick={() => onChange(o.id)}
            className={`flex-1 min-w-min flex items-center justify-center gap-1.5 px-1 border-y-4 border-transparent bg-clip-padding rounded-2xl -outline-offset-2! font-bold transition-colors ${size === 'sm' ? 'min-h-11 text-xs' : 'min-h-12 text-sm'} ${
              active ? 'bg-amber-500 text-slate-950' : 'text-slate-400 active:bg-slate-800'
            }`}
          >
            {o.icon}
            <span className="leading-tight">{o.label}</span>
            {o.badge != null && <span className={`text-[10px] font-mono ${active ? 'text-slate-950' : 'text-slate-400'}`}>{o.badge}</span>}
          </button>
        );
      })}
    </div>
  );
}

export function Toggle({ checked, onChange, label, desc, icon }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => onChange(!checked)}
      className="w-full flex items-center gap-3 py-3 text-left"
    >
      {icon && <span className="shrink-0 text-slate-400">{icon}</span>}
      <span className="flex-1 min-w-0">
        <span className="block text-sm font-bold text-slate-100">{label}</span>
        {desc && <span className="block text-xs text-slate-400 mt-0.5">{desc}</span>}
      </span>
      <span className={`shrink-0 w-12 h-7 rounded-full p-1 transition-colors ${checked ? 'bg-amber-500' : 'bg-slate-700'}`}>
        <span className={`block w-5 h-5 rounded-full bg-white shadow transition-transform ${checked ? 'translate-x-5' : ''}`} />
      </span>
    </button>
  );
}

/**
 * Libellé d'un champ. `group` pour une rangée de boutons : un <label> les engloberait (un toucher
 * sur le texte activerait le premier bouton, qui prendrait aussi le libellé pour nom).
 */
export const Field = ({ label, children, hint, className = '', group = false }) => {
  const Tag = group ? 'div' : 'label';
  return (
    <Tag className={`block ${className}`} {...(group ? { role: 'group', 'aria-label': label } : {})}>
      <span className="block text-xs font-bold text-slate-400 mb-1.5">{label}</span>
      {children}
      {hint && <span className="block text-[11px] text-slate-400 mt-1">{hint}</span>}
    </Tag>
  );
};

export const EmptyState = ({ icon, title, children, action }) => (
  <div className="flex flex-col items-center text-center py-14 px-6 gap-3">
    <div className="w-16 h-16 rounded-3xl bg-slate-900 border border-slate-800 flex items-center justify-center text-slate-400">{icon}</div>
    <h2 className="text-base font-black text-slate-200">{title}</h2>
    {children && <p className="text-sm text-slate-400 max-w-xs">{children}</p>}
    {action}
  </div>
);
