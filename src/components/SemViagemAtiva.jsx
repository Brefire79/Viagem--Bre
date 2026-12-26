import { useState } from 'react';
import { Link } from 'react-router-dom';
import { Plane, Plus } from 'lucide-react';
import { useTrip } from '../contexts/TripContext';
import ConfirmarEmail from './ConfirmarEmail';
import NovaViagemModal from './NovaViagemModal';

/**
 * Estado das páginas quando não há viagem aberta (o TripGate já descartou
 * "carregando" e "sem conexão").
 *
 * Quem encerrou a última viagem também cai aqui: nesse caso dizemos que as
 * viagens continuam salvas, em vez de "Nenhuma viagem encontrada".
 */
const SemViagemAtiva = () => {
  const { trips } = useTrip();
  const [showNovaViagem, setShowNovaViagem] = useState(false);
  const temViagens = trips.length > 0;

  return (
    <div className="max-w-4xl mx-auto">
      <div className="empty-state animate-fade-in">
        <div className="w-20 h-20 bg-ocean-50 rounded-full flex items-center justify-center mb-6 animate-bounce-subtle">
          <Plane className="w-10 h-10 text-ocean" />
        </div>
        <h2 className="text-2xl font-bold text-dark mb-3">
          {temViagens ? 'Nenhuma viagem ativa' : 'Nenhuma viagem encontrada'}
        </h2>
        <p className="text-sand-500 mb-8 max-w-md">
          {temViagens
            ? 'Suas viagens encerradas continuam salvas. Crie a próxima quando quiser.'
            : 'Crie sua primeira viagem para começar a planejar momentos inesquecíveis'}
        </p>
        <button type="button" className="btn-primary" onClick={() => setShowNovaViagem(true)}>
          <Plus className="w-5 h-5 inline mr-2" />
          {temViagens ? 'Nova viagem' : 'Criar primeira viagem'}
        </button>
        {temViagens && (
          <Link to="/gerenciar" className="mt-4 text-ocean font-medium underline">
            Ver viagens encerradas
          </Link>
        )}
      </div>

      <ConfirmarEmail />

      <NovaViagemModal open={showNovaViagem} onClose={() => setShowNovaViagem(false)} />
    </div>
  );
};

export default SemViagemAtiva;
