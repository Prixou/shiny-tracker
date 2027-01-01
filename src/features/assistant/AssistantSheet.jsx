import { useRef, useState } from 'react';
import { Sparkles, Settings2, SquarePen } from 'lucide-react';
import { isConfigured, modelName, PROVIDERS } from '../../services/ai/config.js';
import { useHoldReload, useOnline } from '../../lib/hooks.js';
import { feedback } from '../../lib/feedback.js';
import { Sheet, useConfirm } from '../../ui/index.js';
import AiSettingsSheet from './AiSettingsSheet.jsx';
import Composer from './Composer.jsx';
import Message from './Message.jsx';
import { Setup, Suggestions } from './Welcome.jsx';
import { useAiConfig } from './useAiConfig.js';
import { useChat } from './useChat.js';
import { useFollowBottom } from './useFollowBottom.js';

/** Assistant de chasse (Gemini ou Claude) : conversation, cartes d'action et réglages. */
export default function AssistantSheet({ open, onClose }) {
  const online = useOnline();
  const confirm = useConfirm();
  const [cfg, updateCfg] = useAiConfig();
  const [input, setInput] = useState('');
  const [showSettings, setShowSettings] = useState(false);
  const { items, busy, canRetry, send, stop, retry, goOn, newChat, setAction } = useChat(cfg, open);
  const bodyRef = useRef(null);
  const followBottom = useFollowBottom(bodyRef, open, items);
  const configured = isConfigured(cfg);
  useHoldReload(busy || !!input.trim()); // panneau fermé, la réponse continue et la question commencée reste

  /** Une réponse va arriver : la conversation revient en bas pour la suivre. */
  const follow = action => {
    feedback.tap();
    followBottom();
    action();
  };
  const ask = text => follow(() => send(text));
  const submit = raw => {
    const text = raw.trim();
    if (!text || busy || !online || !configured) return;
    setInput('');
    ask(text);
  };
  const startOver = async () => {
    const ok = await confirm({
      title: 'Nouvelle conversation\u00a0?',
      message: 'Les messages affichés seront effacés de ce téléphone. Ta collection et tes chasses ne changent pas.',
      confirmLabel: 'Effacer', cancelLabel: 'Garder', danger: true
    });
    if (ok) newChat();
  };

  return (
    <>
      <Sheet
        open={open}
        onClose={onClose}
        full
        bodyRef={bodyRef}
        title="Assistant"
        subtitle={configured ? `${PROVIDERS[cfg.provider].name} · ${modelName(cfg)}` : 'À configurer'}
        icon={<Sparkles className="w-5 h-5" />}
        actions={(
          <>
            {items.length > 0 && <button onClick={startOver} className="icon-btn" aria-label="Nouvelle conversation"><SquarePen className="w-5 h-5" /></button>}
            <button onClick={() => setShowSettings(true)} className="icon-btn" aria-label="Réglages de l'assistant"><Settings2 className="w-5 h-5" /></button>
          </>
        )}
        footer={<Composer value={input} onChange={setInput} onSubmit={submit} onStop={stop} busy={busy} online={online} configured={configured} />}
      >
        {!configured ? <Setup onConfigure={() => setShowSettings(true)} />
          : !items.length ? <Suggestions onAsk={ask} online={online} />
            : (
              <div className="space-y-5 pb-2">
                {items.map((item, i) => {
                  const last = i === items.length - 1;
                  return <Message key={item.id || i} item={item} index={i} last={last} online={online} onCard={setAction} onRetry={last && canRetry ? () => follow(retry) : null} onContinue={last ? () => follow(goOn) : null} />;
                })}
              </div>
            )}
      </Sheet>
      <AiSettingsSheet open={showSettings} onClose={() => setShowSettings(false)} cfg={cfg} onChange={updateCfg} />
    </>
  );
}
