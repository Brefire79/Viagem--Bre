import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/**
 * Confirmação do e-mail, exigida só para aceitar convite feito por e-mail. Fica
 * recolhida numa linha: quem já está numa viagem, ou entra pelo link do
 * WhatsApp, não precisa dela, e o cartão aberto parecia obrigatório.
 */
const ConfirmarEmail = () => {
  const { user, emailVerified, sendVerification, checkInvites } = useAuth();
  const [open, setOpen] = useState(false);
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  if (!user || emailVerified) return null;

  if (!open) {
    return (
      <p className="mt-8 text-center">
        <button type="button" className="text-ocean font-medium underline" onClick={() => setOpen(true)}>
          Recebeu um convite por e-mail?
        </button>
      </p>
    );
  }

  const run = async (action) => {
    setLoading(true);
    setMessage('');
    setMessage(await action());
    setLoading(false);
  };

  const handleSend = () => run(async () => {
    const result = await sendVerification();
    return result.success
      ? `Enviamos um e-mail para ${user.email}. Ele costuma cair no spam: procure lá, abra o link e volte para o app.`
      : result.error;
  });

  const handleCheck = () => run(async () => {
    const result = await checkInvites();
    if (!result.success) return result.error;
    return result.verified ? '' : 'Ainda não consta como confirmado. Abra o link que enviamos e tente de novo.';
  });

  return (
    <div className="card mt-8 text-left">
      <h2 className="text-lg font-bold text-dark mb-2 flex items-center gap-2">
        <MailCheck className="w-5 h-5 text-ocean flex-shrink-0" />
        Convite por e-mail
      </h2>
      <p className="text-sand-500 mb-4">
        Para entrar na viagem, confirme que <strong className="text-dark break-words">{user.email}</strong> é seu.
        Quem recebeu o link pelo WhatsApp não precisa disto.
      </p>
      <div className="flex flex-col sm:flex-row gap-3">
        <button type="button" className="btn-primary" onClick={handleSend} disabled={loading}>
          Enviar link de confirmação
        </button>
        <button type="button" className="btn-outline" onClick={handleCheck} disabled={loading}>
          Já confirmei
        </button>
      </div>
      {message && <p role="status" className="mt-4 text-sm text-dark">{message}</p>}
    </div>
  );
};

export default ConfirmarEmail;
