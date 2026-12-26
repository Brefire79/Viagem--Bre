import { useState } from 'react';
import { Download } from 'lucide-react';
import { db } from '../firebase';
import { useAuth } from '../contexts/AuthContext';
import { buildTripsBackup, downloadBackup } from '../utils/tripBackup';

const plural = (count, one, many) => `${count} ${count === 1 ? one : many}`;

const TripBackup = () => {
  const { user } = useAuth();
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  // Contagem por viagem, para conferir o arquivo contra o que o app mostra
  const [summary, setSummary] = useState(null);

  const handleBackup = async () => {
    setLoading(true);
    setError('');
    setSummary(null);
    try {
      const backup = await buildTripsBackup(db, user.uid);
      downloadBackup(backup);
      setSummary(backup.trips.map(trip => ({
        id: trip.id,
        name: trip.data.name || 'Viagem sem nome',
        events: trip.events.length,
        expenses: trip.expenses.length
      })));
    } catch (err) {
      console.error('[ERROR] Erro ao gerar backup:', err);
      setError('Não foi possível gerar o backup, e nenhum arquivo foi salvo. Confira a internet e tente de novo.');
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="bg-ocean-800 rounded-xl p-6 shadow-lg mb-8">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
        <div>
          <h2 className="text-2xl font-bold text-white mb-2 flex items-center gap-2">
            <Download className="w-6 h-6 text-aqua-400" />
            Backup
          </h2>
          <p className="text-sand-300 text-sm">
            Salva um arquivo com todas as suas viagens, eventos e despesas. Nada é alterado no app.
          </p>
        </div>
        <button
          onClick={handleBackup}
          disabled={loading}
          className="px-4 py-3 bg-aqua-600 text-white rounded-lg hover:bg-aqua-700 transition-all flex items-center justify-center gap-2 whitespace-nowrap disabled:opacity-50"
        >
          <Download className="w-5 h-5" />
          {loading ? 'Gerando...' : 'Baixar backup'}
        </button>
      </div>

      {error && <p role="alert" className="mt-4 text-red-400 text-sm">{error}</p>}

      {summary && (
        <div role="status" className="mt-4 text-sm text-sand-300">
          <p className="text-green-400 font-semibold mb-2">
            Backup gerado com {plural(summary.length, 'viagem', 'viagens')}. Confira se bate com o app:
          </p>
          <ul className="space-y-1">
            {summary.map(trip => (
              <li key={trip.id}>
                <strong className="text-white">{trip.name}</strong>:{' '}
                {plural(trip.events, 'evento', 'eventos')} e {plural(trip.expenses, 'despesa', 'despesas')}
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  );
};

export default TripBackup;
