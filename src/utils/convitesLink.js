import { arrayUnion, collection, doc, runTransaction, serverTimestamp } from 'firebase/firestore';
import { toDate } from './dateUtils';

/**
 * Convite por link (WhatsApp).
 *
 * O link só dá direito de PEDIR para entrar: `invites/{id}` nasce `open`, vira
 * `requested` quando a pessoa pede e `approved` quando quem convidou aceita. É a
 * aprovação que põe a pessoa em `participants`, na mesma transação.
 *
 * O id do documento é o segredo do link. Prazo, uso único e quem pode aprovar
 * são garantidos pelo firestore.rules, que só aceita os campos gravados aqui.
 *
 * Tudo usa transação: sem internet ela falha, em vez de ficar na fila e deixar a
 * tela dizer que um convite existe quando o servidor ainda não o conhece.
 */

// Igual ao prazo do firestore.rules. Serve só para a tela.
const VALIDITY_MS = 48 * 60 * 60 * 1000;
const MAX_NAME = 100;

const INVITE_PATH = '/convite/';

export const inviteUrl = (inviteId) => `${window.location.origin}${INVITE_PATH}${inviteId}`;

/** Estado da rota de login que devolve a pessoa ao convite depois de entrar. */
export const loginState = (pathname) =>
  pathname.startsWith(INVITE_PATH) ? { from: pathname } : undefined;

export const inviteExpiresAt = (invite) => {
  const createdAt = toDate(invite.createdAt);
  return createdAt ? new Date(createdAt.getTime() + VALIDITY_MS) : null;
};

export const isInviteOpen = (invite) => {
  const expiresAt = inviteExpiresAt(invite);
  return invite.status === 'open' && expiresAt !== null && expiresAt.getTime() > Date.now();
};

export const whatsappUrl = (invite) => {
  const text = `Oi! Quero te convidar para a viagem "${invite.tripName}" no app Plano de Viagem. `
    + 'Abra o link, entre com a sua conta e peça para participar. '
    + `O link vale por 48 horas e só para uma pessoa: ${inviteUrl(invite.id)}`;
  return `https://wa.me/?text=${encodeURIComponent(text)}`;
};

const nameOf = (user) => (user.displayName || user.email.split('@')[0]).slice(0, MAX_NAME);

// `prepare` roda antes da transação, com os erros tratados aqui também
const run = async (db, deniedMessage, action, prepare) => {
  const offline = 'Sem conexão. Nada foi alterado; tente de novo com internet.';
  if (navigator.onLine === false) return { success: false, error: offline };

  try {
    const prepared = await prepare?.();
    return { success: true, value: await runTransaction(db, (transaction) => action(transaction, prepared)) };
  } catch (error) {
    console.error('[ERROR] Convite por link:', error.code || error.message);
    if (error.code === 'permission-denied') return { success: false, error: deniedMessage };
    if (['unavailable', 'auth/network-request-failed'].includes(error.code)) return { success: false, error: offline };
    return { success: false, error: 'Não foi possível concluir. Tente de novo.' };
  }
};

export const createLinkInvite = (db, user, trip) => {
  const inviteRef = doc(collection(db, 'invites'));
  const tripName = trip.name || 'Viagem sem nome';

  return run(db, 'Você não tem permissão para convidar para esta viagem.', async (transaction) => {
    transaction.set(inviteRef, {
      tripId: trip.id,
      tripName,
      inviterName: nameOf(user),
      createdBy: user.uid,
      createdAt: serverTimestamp(),
      status: 'open'
    });
    return { id: inviteRef.id, tripName };
  });
};

export const requestToJoin = (db, user, inviteId) =>
  run(db, 'Este link não vale mais, ou você já participa desta viagem.', async (transaction, { claims }) => {
    transaction.update(doc(db, 'invites', inviteId), {
      status: 'requested',
      requestedBy: user.uid,
      requestedAt: serverTimestamp(),
      requesterName: nameOf(user),
      requesterEmail: claims.email,
      requesterVerified: claims.email_verified === true
    });
  }, () => user.getIdTokenResult()); // as regras comparam com o token em uso, que pode ser anterior à confirmação

export const approveLinkInvite = (db, invite) =>
  run(db, 'Não foi possível aprovar. O pedido pode ter sido cancelado, ou você não participa mais desta viagem.', async (transaction) => {
    transaction.update(doc(db, 'invites', invite.id), {
      status: 'approved',
      approvedAt: serverTimestamp()
    });
    transaction.update(doc(db, 'trips', invite.tripId), {
      participants: arrayUnion(invite.requestedBy),
      lastInviteId: invite.id, // é por aqui que as regras acham o pedido
      updatedAt: serverTimestamp()
    });
  });

/** Cancela um link não usado ou recusa um pedido: nos dois casos o convite some. */
export const removeLinkInvite = (db, invite) =>
  run(db, 'Não foi possível cancelar este convite.', async (transaction) => {
    transaction.delete(doc(db, 'invites', invite.id));
  });
