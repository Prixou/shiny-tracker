import { useState } from 'react';
import { normalize } from '../../lib/text.js';
import { SearchField, Segmented } from '../../ui/index.js';
import SparklingTab from './recipes/SparklingTab.jsx';
import NoSpiceTab from './recipes/NoSpiceTab.jsx';
import DonutsTab from './recipes/DonutsTab.jsx';

/** Recettes : sandwichs d'Écarlate / Violet (avec ou sans Épice secrète) et donuts de Z-A. */
export default function RecipesTool() {
  const [tab, setTab] = useState('sparkling');
  const [q, setQ] = useState('');
  const query = normalize(q);
  return (
    <div className="space-y-4">
      <Segmented size="sm" value={tab} onChange={setTab}
        options={[{ id: 'sparkling', label: '✨ Brillance' }, { id: 'nospice', label: '🥪 Sans Épice secrète' }, { id: 'donuts', label: '🍩 Z-A' }]} />
      {tab !== 'donuts' && <SearchField value={q} onChange={setQ} label="Chercher une recette" placeholder="Type ou ingrédient…" />}
      {tab === 'sparkling' && <SparklingTab query={query} />}
      {tab === 'nospice' && <NoSpiceTab query={query} />}
      {tab === 'donuts' && <DonutsTab />}
    </div>
  );
}
