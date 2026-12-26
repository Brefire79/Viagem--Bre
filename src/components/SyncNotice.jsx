import React from 'react';
import { AlertCircle, CloudOff, X } from 'lucide-react';
import { useTrip } from '../contexts/TripContext';

/**
 * Avisa quando há alterações guardadas só neste aparelho, e quando o servidor
 * recusou uma delas depois que a tela já tinha seguido em frente.
 */
const SyncNotice = () => {
  const { hasPendingWrites, syncErrors, clearSyncErrors } = useTrip();

  if (!hasPendingWrites && syncErrors.length === 0) return null;

  return (
    <div className="sticky top-20 z-30 space-y-2 mb-4">
      {syncErrors.length > 0 && (
        <div role="alert" className="flex items-start gap-3 bg-red-50 border border-red-200 text-red-700 px-4 py-3 rounded-xl text-sm shadow-sm">
          <AlertCircle className="w-5 h-5 flex-shrink-0" />
          <ul className="flex-1 space-y-1 max-h-40 overflow-y-auto">
            {syncErrors.map((message) => <li key={message}>{message}</li>)}
          </ul>
          <button type="button" onClick={clearSyncErrors} aria-label="Fechar aviso">
            <X className="w-5 h-5" />
          </button>
        </div>
      )}
      {hasPendingWrites && (
        <div role="status" className="flex items-start gap-3 bg-ocean-50 border border-ocean-200 text-ocean-700 px-4 py-3 rounded-xl text-sm shadow-sm">
          <CloudOff className="w-5 h-5 flex-shrink-0" />
          <p className="flex-1">
            Salvo neste aparelho. Vai para os outros participantes quando a conexão voltar, não precisa salvar de novo.
          </p>
        </div>
      )}
    </div>
  );
};

export default SyncNotice;
