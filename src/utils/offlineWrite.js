/**
 * Espera por escritas do Firestore sem travar a tela.
 *
 * `addDoc`/`updateDoc`/`deleteDoc` aplicam a mudança no cache do aparelho na
 * hora, mas a promise só resolve quando o SERVIDOR confirma. Sem internet ela
 * fica pendente até a conexão voltar - e quem dava `await` nela deixava o
 * formulário aberto, convidando a tocar de novo e duplicar o registro.
 */

// Conexão ruim com `navigator.onLine === true`: tempo de espera pelo servidor
// antes de seguir, com a mudança já guardada na fila do Firestore.
const SERVER_WAIT_MS = 4000;

/**
 * @param {Promise} write promise devolvida pelo Firestore
 * @returns {Promise<boolean>} true se o servidor confirmou; false se ficou na fila
 * @throws o erro do servidor, quando a recusa chega dentro do tempo de espera
 */
export const settleWrite = (write) => {
  let timer;
  const queued = new Promise((resolve) => {
    timer = setTimeout(() => resolve(false), navigator.onLine === false ? 0 : SERVER_WAIT_MS);
  });

  return Promise.race([write.then(() => true), queued]).finally(() => clearTimeout(timer));
};
