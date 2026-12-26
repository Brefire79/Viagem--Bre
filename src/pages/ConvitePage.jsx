import { useEffect, useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { doc, onSnapshot } from 'firebase/firestore';
import { Plane } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { useTrip } from '../contexts/TripContext';
import { requestToJoin } from '../utils/convitesLink';

/** Tela aberta pelo link de convite: a pessoa pede para entrar e espera a aprovação. */
const ConvitePage = () => {
  const { inviteId } = useParams();
  const navigate = useNavigate();
  const { user } = useAuth();
  const { trips, selectTrip, reconnect, reconnectToken } = useTrip();
  const [invite, setInvite] = useState(null);
  const [state, setState] = useState('loading'); // loading | ready | invalid | offline
  const [sending, setSending] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    if (!db) return;
    return onSnapshot(doc(db, 'invites', inviteId), { includeMetadataChanges: true }, (snapshot) => {
      // Sem internet o Firestore responde pelo cache, onde o convite não existe
      if (!snapshot.exists()) {
        setState(snapshot.metadata.fromCache ? 'offline' : 'invalid');
        return;
      }
      setInvite(snapshot.data());
      setState('ready');
    }, (snapshotError) => {
      // Convite usado por outra pessoa, vencido, cancelado ou inexistente: as
      // regras recusam a leitura do mesmo jeito, para não revelar qual é o caso
      setState(snapshotError.code === 'permission-denied' ? 'invalid' : 'offline');
    });
  }, [inviteId, reconnectToken]);

  const handleRequest = async () => {
    if (sending) return;
    setSending(true);
    setError('');
    const result = await requestToJoin(db, user, inviteId);
    setSending(false);
    if (!result.success) setError(result.error);
  };

  const openTrip = () => {
    selectTrip(invite.tripId);
    navigate('/roteiro');
  };

  const goHome = (
    <button type="button" className="btn-outline" onClick={() => navigate('/roteiro')}>Ir para o app</button>
  );

  const render = () => {
    if (state === 'loading') return <p className="text-sand-500">Abrindo o convite...</p>;

    if (state === 'offline') {
      return (
        <>
          <h1 className="text-2xl font-bold text-dark mb-3">Sem conexão</h1>
          <p className="text-sand-500 mb-8">Não foi possível abrir o convite. Confira a internet e tente de novo.</p>
          <button type="button" className="btn-primary" onClick={reconnect}>Tentar de novo</button>
        </>
      );
    }

    if (state === 'invalid') {
      return (
        <>
          <h1 className="text-2xl font-bold text-dark mb-3">Este convite não vale mais</h1>
          <p className="text-sand-500 mb-8">
            O link pode ter vencido, já ter sido usado ou ter sido cancelado. Peça um novo a quem convidou você.
          </p>
          {goHome}
        </>
      );
    }

    if (invite.createdBy === user.uid) {
      return (
        <>
          <h1 className="text-2xl font-bold text-dark mb-3">Este link é para quem você convidar</h1>
          <p className="text-sand-500 mb-8">
            Envie para a pessoa que vai participar de <strong className="text-dark">{invite.tripName}</strong>.
            O pedido dela aparece aqui no app para você aprovar.
          </p>
          {goHome}
        </>
      );
    }

    if (trips.some(trip => trip.id === invite.tripId)) {
      return (
        <>
          <h1 className="text-2xl font-bold text-dark mb-3">Você participa desta viagem</h1>
          <p className="text-sand-500 mb-8 break-words">{invite.tripName}</p>
          <button type="button" className="btn-primary" onClick={openTrip}>Abrir viagem</button>
        </>
      );
    }

    if (invite.status === 'open') {
      return (
        <>
          <h1 className="text-2xl font-bold text-dark mb-3 break-words">{invite.tripName}</h1>
          <p className="text-sand-500 mb-2">
            <strong className="text-dark">{invite.inviterName}</strong> convidou você para esta viagem.
          </p>
          <p className="text-sand-500 mb-8 break-words">
            Seu pedido vai com o nome e o e-mail da sua conta ({user.email}).
          </p>
          {error && <p role="alert" className="error-message mb-4">{error}</p>}
          <button type="button" className="btn-primary" onClick={handleRequest} disabled={sending}>
            {sending ? 'Enviando...' : 'Pedir para participar'}
          </button>
        </>
      );
    }

    return (
      <>
        <h1 className="text-2xl font-bold text-dark mb-3">
          {invite.status === 'approved' ? 'Pedido aprovado' : 'Pedido enviado'}
        </h1>
        <p className="text-sand-500 mb-8" role="status">
          {invite.status === 'approved'
            ? 'Se a viagem não aparecer em instantes, você pode ter sido removido dela.'
            : `Falta ${invite.inviterName} aprovar. Pode fechar esta tela: a viagem aparece no app quando isso acontecer.`}
        </p>
        {goHome}
      </>
    );
  };

  return (
    <div className="empty-state max-w-md mx-auto">
      <div className="w-20 h-20 bg-ocean-50 rounded-full flex items-center justify-center mb-6">
        <Plane className="w-10 h-10 text-ocean" />
      </div>
      {render()}
    </div>
  );
};

export default ConvitePage;
