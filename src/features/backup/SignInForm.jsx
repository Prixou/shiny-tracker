import { useState } from 'react';
import { KeyRound, Mail } from 'lucide-react';
import { useCloud } from '../../state/cloud.jsx';
import { useHoldReload } from '../../lib/hooks.js';
import { useToast } from '../../ui/index.js';

/** Connexion au cloud par e-mail : un code à saisir (ou un lien à ouvrir) arrive dans la boîte. */
export default function SignInForm() {
  const cloud = useCloud();
  const toast = useToast();
  const [email, setEmail] = useState('');
  const [code, setCode] = useState('');
  const [step, setStep] = useState('email');
  const [busy, setBusy] = useState(false);
  useHoldReload(!!email); // le code se lit dans l'app e-mail

  const submit = work => async e => {
    e.preventDefault();
    setBusy(true);
    try { await work(); } catch (err) { toast(err.message || 'Erreur', { type: 'error', duration: 5000 }); } finally { setBusy(false); }
  };
  const send = submit(async () => {
    await cloud.sendCode(email.trim());
    setStep('code');
    toast('Code envoyé par e-mail');
  });
  const verify = submit(async () => {
    await cloud.verifyCode(email.trim(), code.trim());
    setStep('email');
    setCode('');
  });

  return step === 'email' ? (
    <form className="space-y-2" onSubmit={send}>
      <p className="text-sm text-slate-400">Connecte-toi avec ton e-mail&nbsp;: tu recevras un code à 6 chiffres (ou un lien).</p>
      <input type="email" required autoComplete="email" aria-label="Adresse e-mail" className="input" value={email} onChange={e => setEmail(e.target.value)} placeholder="ton@email.fr" />
      <button className="btn-primary w-full" disabled={busy || !email.includes('@')}><Mail className="w-4 h-4" /> Recevoir le code</button>
    </form>
  ) : (
    <form className="space-y-2" onSubmit={verify}>
      <p className="text-sm text-slate-400">Saisis le code reçu à <strong className="text-slate-200 break-words">{email}</strong>, ou ouvre le lien de l'e-mail.</p>
      <input inputMode="numeric" autoComplete="one-time-code" aria-label="Code reçu par e-mail" className="input font-mono tracking-[0.4em] text-center text-xl" maxLength={10} value={code} onChange={e => setCode(e.target.value.replace(/\D/g, ''))} placeholder="000000" />
      <div className="grid grid-cols-2 gap-2">
        <button type="button" className="btn-secondary" onClick={() => setStep('email')}>Changer d'e-mail</button>
        <button className="btn-primary" disabled={busy || code.length < 6}><KeyRound className="w-4 h-4" /> Valider</button>
      </div>
    </form>
  );
}
