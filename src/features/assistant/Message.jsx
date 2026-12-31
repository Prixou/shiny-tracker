import { memo } from 'react';
import { Sparkles, AlertTriangle, Globe, ExternalLink, RotateCcw, ArrowDown } from 'lucide-react';
import { frSpaces } from '../../lib/format.js';
import { describeUsage } from '../../services/ai/usage.js';
import RichText from './RichText.jsx';
import CaptureCard from './CaptureCard.jsx';
import { ChangeCard, HuntCard } from './cards.jsx';
import { safeUrl } from './markdown.js';

// Ce qu'affiche la réponse pendant qu'un outil travaille.
const TOOL_LABELS = {
  chercher_pokemon: 'Recherche du Pokémon…',
  meilleures_options: 'Consultation des meilleures options…',
  pokemon_manquants: 'Lecture de tes shiny manquants…',
  mes_chasses: 'Lecture de tes chasses…',
  captures_recentes: 'Lecture de tes captures…',
  infos_jeu: 'Consultation du jeu…',
  ce_soir: 'Calcul des chasses possibles…',
  recettes: 'Lecture des recettes…',
  tutoriel: 'Lecture du tutoriel…',
  proposer_chasse: 'Préparation de la chasse…',
  proposer_action: 'Préparation de la modification…',
  proposer_capture: 'Préparation de la capture…',
  priorites_banque: 'Calcul des priorités avant la Banque…',
  web_search: 'Recherche sur le web…',
  web_fetch: 'Lecture d\'une page web…'
};

const CARDS = { hunt: HuntCard, change: ChangeCard, capture: CaptureCard };

// Réponse qui ne s'est pas terminée normalement.
const ENDINGS = {
  truncated: 'Réponse coupée\u00a0: demande la suite.',
  empty: 'Pas de réponse\u00a0: réessaie.',
  stopped: 'Réponse arrêtée.',
  closed: 'Réponse interrompue\u00a0: l\'app a été fermée.'
};

function Sources({ sources }) {
  return (
    <div className="mt-3 space-y-1.5">
      <div className="flex items-center gap-1.5 label-caps"><Globe className="w-3.5 h-3.5" /> Sources</div>
      <div className="flex flex-wrap gap-1.5">
        {sources.slice(0, 6).map(src => {
          const url = safeUrl(src.url);
          return url && (
            <a key={src.url} href={url.href} target="_blank" rel="noopener noreferrer"
              className="inline-flex items-center gap-1.5 max-w-full min-h-11 px-3 rounded-2xl bg-slate-950 border border-slate-800 text-xs text-slate-300 active:bg-slate-800">
              <span className="truncate max-w-[14rem]">{src.title || url.hostname}</span> <ExternalLink className="w-3 h-3 shrink-0 text-slate-400" />
            </a>
          );
        })}
      </div>
    </div>
  );
}

/** Sous la dernière réponse : la reposer si elle a échoué, ou demander la suite. */
function Resume({ item, online, onRetry, onContinue }) {
  const goOn = item.text && !item.error && ['truncated', 'stopped', 'closed'].includes(item.end);
  if (goOn) return <button className="btn-secondary min-h-11 mt-2" onClick={onContinue} disabled={!online}><ArrowDown className="w-4 h-4" /> Continuer la réponse</button>;
  return onRetry && (item.error || (item.end && item.end !== 'refused'))
    ? <button className="btn-secondary min-h-11 mt-2" onClick={onRetry} disabled={!online}><RotateCcw className="w-4 h-4" /> Réessayer</button>
    : null;
}

function Answer({ item, index, last, online, onCard, onRetry, onContinue }) {
  const usage = item.pending ? null : describeUsage(item.usage);
  return (
    <div className="min-w-0 flex-1 text-slate-200 break-words">
      {item.text ? <RichText text={item.text} /> : item.pending && !item.tool && (
        <div className="flex gap-1 py-3" aria-label="Réflexion en cours">
          {[0, 1, 2].map(i => <span key={i} className="w-2 h-2 rounded-full bg-slate-500 animate-pulse" style={{ animationDelay: `${i * 150}ms` }} />)}
        </div>
      )}
      {item.pending && item.tool && (
        <div className="mt-1 text-xs font-bold text-amber-300/90 flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 animate-spin" /> {TOOL_LABELS[item.tool] || 'Consultation de l\'app…'}
        </div>
      )}
      {item.actions?.map((action, i) => {
        const Card = CARDS[action.type];
        return Card && <Card key={i} action={action} onChange={patch => onCard(index, i, patch)} />;
      })}
      {item.sources?.length > 0 && <Sources sources={item.sources} />}
      {ENDINGS[item.end] && <p className="mt-2 text-sm font-semibold text-slate-400">{ENDINGS[item.end]}</p>}
      {item.error && (
        <div className="mt-2 p-3 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-sm text-rose-200 flex gap-2">
          <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" /> <span className="min-w-0 break-words">{frSpaces(item.error)}</span>
        </div>
      )}
      {last && !item.pending && <Resume item={item} online={online} onRetry={onRetry} onContinue={onContinue} />}
      {usage && (
        <p className="mt-2 text-[11px] text-slate-400">
          {usage.text}{last && usage.long && ' · conversation longue\u00a0: une nouvelle consommera moins'}
        </p>
      )}
    </div>
  );
}

/** Un message de la conversation : question, réponse (cartes, sources, fin, consommation) ou repère. */
export default memo(function Message(props) {
  const { role, text } = props.item;
  if (role === 'note') return <div className="text-center label-caps">{frSpaces(text)}</div>;
  if (role === 'user') {
    return (
      <div className="flex justify-end">
        <div className="max-w-[85%] px-4 py-2.5 rounded-3xl rounded-br-lg bg-amber-500 text-slate-950 text-[15px] font-semibold whitespace-pre-wrap break-words">{text}</div>
      </div>
    );
  }
  return (
    <div className="flex gap-2.5">
      <div className="shrink-0 w-8 h-8 rounded-xl bg-gradient-to-tr from-amber-500 to-yellow-300 text-slate-950 flex items-center justify-center mt-0.5">
        <Sparkles className="w-4 h-4" />
      </div>
      <Answer {...props} />
    </div>
  );
});
