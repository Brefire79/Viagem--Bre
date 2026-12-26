import { useState } from 'react';
import { UserPlus } from 'lucide-react';
import { db } from '../firebase';
import { useTrip } from '../contexts/TripContext';
import { approveLinkInvite, removeLinkInvite } from '../utils/convitesLink';

/**
 * Pedidos de entrada feitos pelos links que o usuário enviou. Fica no layout,
 * e não em Gerenciar, para aparecer em qualquer aba.
 */
const PedidosConvite = () => {
  const { linkInvites, trips } = useTrip();
  const [busy, setBusy] = useState(false);
  const [feedback, setFeedback] = useState(null);

  // Pedido de viagem na lixeira, ou de que o usuário saiu, não tem o que aprovar
  const requests = linkInvites.filter(invite =>
    invite.status === 'requested' && trips.some(trip => trip.id === invite.tripId));

  if (requests.length === 0 && !feedback) return null;

  const run = async (action, invite, successText) => {
    if (busy) return;
    setBusy(true);
    setFeedback(null);
    const result = await action(db, invite);
    setBusy(false);
    setFeedback(result.success ? { ok: true, text: successText } : { ok: false, text: result.error });
  };

  const handleRefuse = (invite) => {
    if (!window.confirm(`Recusar o pedido de ${invite.requesterName}? O link deixa de valer.`)) return;
    run(removeLinkInvite, invite, 'Pedido recusado.');
  };

  return (
    <section aria-label="Pedidos para participar" className="space-y-3 mb-4">
      {requests.map((invite) => (
        <div key={invite.id} className="card">
          <h2 className="text-lg font-bold text-dark mb-1 flex items-center gap-2">
            <UserPlus className="w-5 h-5 text-ocean flex-shrink-0" />
            Pedido para participar
          </h2>
          <p className="text-dark break-words">
            <strong>{invite.requesterName}</strong> ({invite.requesterEmail}) quer entrar
            em <strong>{invite.tripName}</strong>.
          </p>
          <p className="text-sm text-sand-500 mt-1">
            {!invite.requesterVerified && 'O e-mail ainda não foi confirmado. '}
            Aprove só se você reconhece a pessoa: ela vai ver o roteiro e as despesas.
          </p>
          <div className="flex gap-3 mt-4">
            <button
              type="button"
              className="btn-primary flex-1 sm:flex-none"
              disabled={busy}
              onClick={() => run(approveLinkInvite, invite, `${invite.requesterName} agora participa de "${invite.tripName}".`)}
            >
              Aprovar
            </button>
            <button
              type="button"
              className="btn-outline flex-1 sm:flex-none"
              disabled={busy}
              onClick={() => handleRefuse(invite)}
            >
              Recusar
            </button>
          </div>
        </div>
      ))}
      {feedback && (
        <div role="status" className={feedback.ok ? 'success-message' : 'error-message'}>
          <span className="flex-1">{feedback.text}</span>
          <button type="button" className="font-medium underline" onClick={() => setFeedback(null)}>Fechar</button>
        </div>
      )}
    </section>
  );
};

export default PedidosConvite;
