import { useState } from 'react';
import { MailCheck } from 'lucide-react';
import { useAuth } from '../contexts/AuthContext';

/**
 * Pede a confirmação do e-mail, exigida só para aceitar convites. Quem já
 * participa de uma viagem continua usando o app normalmente sem confirmar.
 */
const ConfirmarEmail = () => {
  const { user, emailVerified, sendVerification, checkInvites } = useAuth();
  const [loading, setLoading] = useState(false);
  const [message, setMessage] = useState('');

  if (!user || emailVerified) return null;

  const run = async (action) => {
    setLoading(true);
    setMessage('');
    setMessage(await action());
    setLoading(false);
  };

  const handleSend = () => run(async () => {
    const result = await sendVerification();
    return result.success
      ? `Link enviado para ${user.email}. Confira também o spam.`
      : result.error;
  });

  const handleCheck = () => run(async () => {
    const result = await checkInvites();
    if (!result.success) return result.error;
    return result.verified ? '' : 'Ainda não consta como confirmado. Abra o link que enviamos e tente de novo.';
  });

  return (
    <div className="card mb-8 text-left">
      <h2 className="text-lg font-bold text-dark mb-2 flex items-center gap-2">
        <MailCheck className="w-5 h-5 text-ocean flex-shrink-0" />
        Foi convidado para uma viagem?
      </h2>
      <p className="text-sand-500 mb-4">
        Confirme que <strong className="text-dark break-words">{user.email}</strong> é seu para entrar nela.
        As viagens de que você já participa não mudam.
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
