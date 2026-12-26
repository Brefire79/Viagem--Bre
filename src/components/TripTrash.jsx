import { useState } from 'react';
import { RotateCcw, Trash2 } from 'lucide-react';
import { useTrip } from '../contexts/TripContext';
import { toDate } from '../utils/dateUtils';

/**
 * Lixeira de viagens. Só aparece para quem criou a viagem excluída.
 *
 * Fica fora do bloco que depende de `currentTrip`: quem exclui a única viagem
 * que tem fica sem viagem atual e ainda precisa conseguir restaurar.
 */
const TripTrash = () => {
  const { trashedTrips, restoreTrip, purgeTrip } = useTrip();
  const [busyId, setBusyId] = useState(null);
  const [feedback, setFeedback] = useState(null);

  if (trashedTrips.length === 0 && !feedback) return null;

  const run = async (trip, action, successText) => {
    setBusyId(trip.id);
    setFeedback(null);
    const result = await action(trip.id);
    setBusyId(null);
    setFeedback(result.success
      ? { ok: true, text: successText }
      : { ok: false, text: result.error || 'Não foi possível concluir. Tente de novo.' });
  };

  const handlePurge = (trip) => {
    if (!window.confirm(
      `Apagar de vez a viagem "${trip.name}", com todos os eventos e despesas de todos os participantes? Esta ação não pode ser desfeita.`
    )) return;
    run(trip, purgeTrip, `"${trip.name}" foi apagada de vez.`);
  };

  return (
    <div className="bg-ocean-800 rounded-xl p-6 shadow-lg mb-8">
      <h2 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
        <Trash2 className="w-6 h-6 text-aqua-400" />
        Lixeira
      </h2>
      <p className="text-sand-300 text-sm mb-4">
        As viagens ficam aqui até você restaurar ou apagar de vez. Só quem criou a viagem vê isto.
      </p>

      {feedback && (
        <p role="status" className={`mb-4 text-sm ${feedback.ok ? 'text-green-400' : 'text-red-400'}`}>
          {feedback.text}
        </p>
      )}

      <div className="space-y-4">
        {trashedTrips.map((trip) => {
          const deletedAt = toDate(trip.deletedAt);
          return (
            <div
              key={trip.id}
              className="bg-ocean-700/50 rounded-lg p-4 border border-ocean-600 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
              <div>
                <h3 className="text-lg font-semibold text-white">{trip.name}</h3>
                {/* deletedAt é instante real, não data de calendário: fuso local é o certo */}
                {deletedAt && (
                  <p className="text-sm text-sand-400">Excluída em {deletedAt.toLocaleDateString('pt-BR')}</p>
                )}
              </div>
              <div className="flex flex-wrap gap-2">
                <button
                  onClick={() => run(trip, restoreTrip, `"${trip.name}" foi restaurada.`)}
                  disabled={busyId !== null}
                  className="px-4 py-2 bg-aqua-600 text-white rounded-lg hover:bg-aqua-700 transition-all flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                >
                  <RotateCcw className="w-4 h-4" />
                  Restaurar
                </button>
                <button
                  onClick={() => handlePurge(trip)}
                  disabled={busyId !== null}
                  className="px-4 py-2 bg-red-600 text-white rounded-lg hover:bg-red-700 transition-all flex items-center gap-2 whitespace-nowrap disabled:opacity-50"
                >
                  <Trash2 className="w-4 h-4" />
                  Apagar de vez
                </button>
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
};

export default TripTrash;
