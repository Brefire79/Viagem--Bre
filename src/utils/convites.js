import { collection, getDocsFromServer, query, where, runTransaction, arrayUnion, arrayRemove, serverTimestamp } from 'firebase/firestore';

/**
 * Entra nas viagens em que o e-mail do usuário está como convite pendente.
 *
 * Só funciona com e-mail confirmado: é o que as regras do Firestore exigem, para
 * ninguém entrar criando conta com o e-mail de outra pessoa. As regras também só
 * aceitam estes três campos no update - não acrescente outros.
 *
 * Devolve quantas viagens foram aceitas.
 */
export const acceptPendingInvites = async (db, user) => {
  if (!user.emailVerified || !user.email) return 0;

  // O token em uso pode ser anterior à confirmação, e é dele que as regras leem
  const { claims } = await user.getIdTokenResult();
  if (!claims.email_verified) await user.getIdToken(true);

  const email = user.email.toLowerCase();
  // Do servidor: sem internet falha na hora, em vez de deixar o aceite na fila
  const invites = await getDocsFromServer(
    query(collection(db, 'trips'), where('pendingParticipants', 'array-contains', email))
  );

  // Transação, e não updateDoc: este aparece no cache antes de o servidor gravar,
  // a viagem abria cedo demais e a leitura de eventos e despesas era recusada.
  await Promise.all(invites.docs.map(trip => runTransaction(db, async (transaction) => {
    transaction.update(trip.ref, {
      participants: arrayUnion(user.uid),
      pendingParticipants: arrayRemove(email),
      updatedAt: serverTimestamp()
    });
  })));

  return invites.size;
};
