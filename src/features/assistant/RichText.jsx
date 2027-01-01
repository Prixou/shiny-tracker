import { memo } from 'react';
import { parseMarkdown } from './markdown.js';

// Lien au milieu d'une phrase : la zone à toucher dépasse la ligne (44 px), sans l'écarter des autres.
const LINK = 'py-[13px] font-semibold text-sky-300 underline underline-offset-2 break-words';

function Parts({ parts }) {
  return parts.map((p, i) => {
    switch (p.type) {
      case 'bold': return <strong key={i} className="font-black text-white"><Parts parts={p.parts} /></strong>;
      case 'italic': return <em key={i}><Parts parts={p.parts} /></em>;
      case 'code': return <code key={i} className="px-1 py-0.5 rounded bg-slate-950 font-mono text-[13px] text-amber-200">{p.text}</code>;
      case 'link': return <a key={i} href={p.url} target="_blank" rel="noopener noreferrer" className={LINK}><Parts parts={p.parts} /></a>;
      default: return p.text;
    }
  });
}

function List({ list }) {
  const items = list.items.map((item, i) => (
    <li key={i} value={item.value ?? undefined} className="space-y-1"><Blocks blocks={item.blocks} /></li>
  ));
  return list.ordered
    ? <ol className="list-decimal pl-6 space-y-1">{items}</ol>
    : <ul className="list-disc pl-5 space-y-1 marker:text-amber-400">{items}</ul>;
}

// Plus large que l'écran, un tableau défile dans son cadre, sans élargir la page.
function Table({ table }) {
  return (
    <div className="overflow-x-auto rounded-xl border border-slate-800">
      <table className="min-w-full text-sm">
        <thead className="bg-slate-950">
          <tr>{table.head.map((c, i) => <th key={i} className="px-3 py-2 text-left font-black text-white"><Parts parts={c} /></th>)}</tr>
        </thead>
        <tbody>
          {table.rows.map((row, i) => (
            <tr key={i} className="border-t border-slate-800">{row.map((c, j) => <td key={j} className="px-3 py-2 align-top"><Parts parts={c} /></td>)}</tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

function Blocks({ blocks }) {
  return blocks.map((b, i) => {
    switch (b.type) {
      case 'title': return <p key={i} className="font-black text-white"><Parts parts={b.parts} /></p>;
      case 'list': return <List key={i} list={b} />;
      case 'table': return <Table key={i} table={b} />;
      case 'quote': return <blockquote key={i} className="pl-3 border-l-2 border-amber-500/50 space-y-1"><Blocks blocks={b.blocks} /></blockquote>;
      case 'code': return <pre key={i} className="overflow-x-auto p-3 rounded-xl bg-slate-950 border border-slate-800 font-mono text-xs leading-relaxed"><code>{b.text}</code></pre>;
      case 'rule': return <hr key={i} className="border-slate-800" />;
      default: return <p key={i}><Parts parts={b.parts} /></p>;
    }
  });
}

/** Réponse de l'assistant mise en forme (listes, gras, liens…), sans jamais interpréter de HTML. */
export default memo(function RichText({ text }) {
  return <div className="space-y-2 text-[15px] leading-relaxed"><Blocks blocks={parseMarkdown(text)} /></div>;
});
