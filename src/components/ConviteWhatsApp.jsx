import { useState } from 'react';
import { Copy, MessageCircle, X } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useTrip } from '../contexts/TripContext';
import {
  createLinkInvite, inviteExpiresAt, inviteUrl, isInviteOpen, removeLinkInvite, whatsappUrl
} from '../utils/convitesLink';

const formatExpiry = (invite) => inviteExpiresAt(invite).toLocaleString('pt-BR', {
  day: '2-digit', month: '2-digit', hour: '2-digit', minute: '2-digit'
});

/**
 * Convida para a viagem aberta por um link enviado no WhatsApp.
 *
 * Criar o link e abrir o WhatsApp são dois toques de propósito: o link precisa
 * estar salvo no servidor antes de ser enviado, e o Safari bloqueia uma janela
 * aberta depois dessa espera.
 */
const ConviteWhatsApp = () => {
  const { user } = useAuth();
  const { currentTrip, linkInvites, linkInvitesAvailable } = useTrip();
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState('');

  // Fica escondido enquanto as regras do Firestore com `invites` não estão no ar
  if (!linkInvitesAvailable) return null;

  const openInvites = linkInvites.filter(invite =>
    invite.tripId === currentTrip.id && isInviteOpen(invite));

  const run = async (action, successText) => {
    if (busy) return;
    setBusy(true);
    setMessage('');
    const result = await action();
    setBusy(false);
    setMessage(result.success ? successText : result.error);
  };

  const handleCopy = async (invite) => {
    try {
      await navigator.clipboard.writeText(inviteUrl(invite.id));
      setMessage('Link copiado.');
    } catch {
      setMessage(`Copie o link: ${inviteUrl(invite.id)}`);
    }
  };

  return (
    <div className="mb-6 p-4 bg-ocean-700 rounded-lg">
      <button
        type="button"
        onClick={() => run(
          () => createLinkInvite(db, user, currentTrip),
          'Link criado. Agora toque em "Abrir WhatsApp" e escolha o contato.'
        )}
        disabled={busy}
        className="w-full sm:w-auto px-4 py-3 bg-aqua-600 text-white rounded-lg hover:bg-aqua-700 font-semibold flex items-center justify-center gap-2 disabled:opacity-50"
      >
        <MessageCircle size={18} />
        {busy ? 'Aguarde...' : 'Convidar pelo WhatsApp'}
      </button>
      <p className="text-sm text-sand-300 mt-2">
        Cada link vale para uma pessoa, por 48 horas. Ela só vê a viagem depois que você aprovar.
      </p>
      {message && <p role="status" className="text-sm text-white mt-3 break-all sm:break-words">{message}</p>}

      {openInvites.length > 0 && (
        <ul className="space-y-3 mt-4">
          {openInvites.map((invite) => (
            <li key={invite.id} className="p-3 bg-ocean-800 border border-ocean-600 rounded-lg">
              <p className="text-sm text-sand-300 mb-3">Link ainda não usado, vale até {formatExpiry(invite)}</p>
              <div className="flex flex-wrap gap-2">
                <a
                  href={whatsappUrl(invite)}
                  target="_blank"
                  rel="noopener noreferrer"
                  className="px-4 py-2 bg-aqua-600 text-white rounded-lg hover:bg-aqua-700 flex items-center gap-2"
                >
                  <MessageCircle size={16} />
                  Abrir WhatsApp
                </a>
                <button
                  type="button"
                  onClick={() => handleCopy(invite)}
                  className="px-4 py-2 bg-ocean-600 text-white rounded-lg hover:bg-ocean-700 flex items-center gap-2"
                >
                  <Copy size={16} />
                  Copiar link
                </button>
                <button
                  type="button"
                  onClick={() => run(() => removeLinkInvite(db, invite), 'Link cancelado.')}
                  disabled={busy}
                  className="px-4 py-2 text-red-400 hover:text-red-300 flex items-center gap-2 disabled:opacity-50"
                >
                  <X size={16} />
                  Cancelar link
                </button>
              </div>
            </li>
          ))}
        </ul>
      )}
    </div>
  );
};

export default ConviteWhatsApp;
