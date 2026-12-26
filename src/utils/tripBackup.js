/**
 * Backup das viagens em JSON. Só lê o Firestore, nunca grava.
 *
 * Lê direto do servidor (não do cache): sem internet a exportação falha em vez
 * de gerar um arquivo incompleto que parece bom. Pelo mesmo motivo, qualquer
 * leitura que falhe derruba o backup inteiro.
 */
import { collection, doc, getDocFromServer, getDocsFromServer, query, where } from 'firebase/firestore';
import { format } from 'date-fns';

export const BACKUP_FORMAT_VERSION = 1;

// Timestamp vira { __type, iso, seconds, nanoseconds }: o `iso` é para ler, os
// outros dois permitem recriar o valor exato numa restauração.
const serialize = (value) => {
  if (value === null || typeof value !== 'object') return value;
  if (typeof value.toDate === 'function') {
    return {
      __type: 'timestamp',
      iso: value.toDate().toISOString(),
      seconds: value.seconds,
      nanoseconds: value.nanoseconds
    };
  }
  if (Array.isArray(value)) return value.map(serialize);
  return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, serialize(item)]));
};

const toPlainDoc = (snapshot) => ({ id: snapshot.id, data: serialize(snapshot.data()) });

/**
 * Monta o backup de todas as viagens de que o usuário participa, incluindo
 * arquivadas e as que estão na lixeira.
 */
export const buildTripsBackup = async (db, uid) => {
  const tripsSnapshot = await getDocsFromServer(
    query(collection(db, 'trips'), where('participants', 'array-contains', uid))
  );

  const readByTrip = (name, tripId) =>
    getDocsFromServer(query(collection(db, name), where('tripId', '==', tripId)));

  const trips = await Promise.all(tripsSnapshot.docs.map(async (tripDoc) => {
    const [events, expenses] = await Promise.all([
      readByTrip('events', tripDoc.id),
      readByTrip('expenses', tripDoc.id)
    ]);
    return {
      ...toPlainDoc(tripDoc),
      events: events.docs.map(toPlainDoc),
      expenses: expenses.docs.map(toPlainDoc)
    };
  }));

  // Só o nome: os documentos guardam apenas o uid, e sem isso o arquivo não
  // diz quem pagou o quê.
  const uids = [...new Set(trips.flatMap(trip => trip.data.participants || []))];
  const people = await Promise.all(uids.map(async (id) => {
    const userDoc = await getDocFromServer(doc(db, 'users', id));
    return { uid: id, displayName: userDoc.exists() ? userDoc.data().displayName || '' : '' };
  }));

  return {
    app: 'viagem-colaborativa',
    formatVersion: BACKUP_FORMAT_VERSION,
    exportedAt: new Date().toISOString(),
    people,
    trips
  };
};

export const downloadBackup = (backup) => {
  const blob = new Blob([JSON.stringify(backup, null, 2)], { type: 'application/json' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `backup-viagens-${format(new Date(), "yyyy-MM-dd_HH'h'mm")}.json`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
};
