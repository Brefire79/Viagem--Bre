import React, { createContext, useContext, useState, useEffect, useRef, useCallback } from 'react';
import {
  collection,
  doc,
  onSnapshot,
  addDoc,
  updateDoc,
  deleteDoc,
  getDoc,
  getDocFromServer,
  getDocsFromServer,
  setDoc,
  query,
  where,
  serverTimestamp,
  runTransaction,
  deleteField,
  arrayUnion,
  arrayRemove,
  disableNetwork,
  enableNetwork,
  waitForPendingWrites
} from 'firebase/firestore';
import { db } from '../firebase';
import { useAuth } from './AuthContext';
import { settleWrite } from '../utils/offlineWrite';

// Contexto da viagem
const TripContext = createContext({});

// Hook customizado
export const useTrip = () => {
  const context = useContext(TripContext);
  if (!context) {
    throw new Error('useTrip deve ser usado dentro de um TripProvider');
  }
  return context;
};

// Provider da viagem
// Chave usada para lembrar a viagem escolhida entre reinicializações do app.
// No celular o sistema descarta a webview em segundo plano: sem isso, ao voltar
// o app cai na primeira viagem ativa em vez da que o usuário estava vendo.
const SELECTED_TRIP_STORAGE_KEY = 'viagem-colaborativa:selectedTripId';

// Viagem encerrada que o usuário abriu de propósito pelo Histórico. Sem essa
// marca, uma viagem encerrada nunca é reaberta sozinha ao iniciar o app - era o
// que prendia o usuário nela, sem caminho para criar a próxima.
const OPENED_ARCHIVED_STORAGE_KEY = 'viagem-colaborativa:openedArchivedTripId';

// Tempo máximo para o servidor corrigir a viagem aberta a partir do cache
const STARTUP_MS = 5000;

const readStored = (key) => {
  try {
    return window.localStorage.getItem(key);
  } catch {
    return null;
  }
};

const writeStored = (key, value) => {
  try {
    if (value) {
      window.localStorage.setItem(key, value);
    } else {
      window.localStorage.removeItem(key);
    }
  } catch {
    // localStorage indisponível (modo privado): a seleção só não sobrevive ao restart
  }
};

export const TripProvider = ({ children }) => {
  const { user } = useAuth();
  const [currentTrip, setCurrentTrip] = useState(null);
  const [trips, setTrips] = useState([]); // Viagens do usuário, fora as da lixeira
  const [trashedTrips, setTrashedTrips] = useState([]); // Na lixeira, só as que o usuário criou
  const [events, setEvents] = useState([]);
  const [expenses, setExpenses] = useState([]);
  const [participants, setParticipants] = useState([]);
  const [participantsData, setParticipantsData] = useState({});
  const [loading, setLoading] = useState(true);
  // Guarda a falha do listener para que a tela mostre "erro + tentar de novo"
  // em vez de "Nenhuma viagem encontrada", que faz o usuário achar que perdeu tudo.
  const [error, setError] = useState(null);
  // Incrementado para forçar a reassinatura de todos os listeners do Firestore.
  const [reconnectToken, setReconnectToken] = useState(0);
  // Alterações guardadas só neste aparelho, à espera do servidor
  const [hasPendingWrites, setHasPendingWrites] = useState(false);
  // Alterações que a tela deu como salvas e o servidor recusou depois. Lista,
  // porque várias podem ser recusadas na mesma reconexão.
  const [syncErrors, setSyncErrors] = useState([]);
  const pendingCheckRef = useRef(0);
  // Convites por link criados pelo usuário, de todas as viagens (utils/convitesLink.js)
  const [linkInvites, setLinkInvites] = useState([]);
  // Só vira true quando o servidor aceita a leitura: com as regras antigas no
  // ar a coleção é recusada, e a tela esconde o convite por link.
  const [linkInvitesAvailable, setLinkInvitesAvailable] = useState(false);

  // Guarda a viagem escolhida pelo usuário. Sem isso, qualquer atualização
  // vinda do Firestore voltava para a primeira viagem ativa e descartava a
  // seleção - com mais de uma viagem salva, o app parecia mostrar dados velhos.
  const selectedTripIdRef = useRef(readStored(SELECTED_TRIP_STORAGE_KEY));

  // Última lista recebida do Firestore, para ler fora do snapshot sem closure velha.
  const tripsRef = useRef([]);

  // A escolha guardada só é validada na abertura do app. Se outra pessoa
  // encerrar a viagem com o app em uso, ela continua na tela: trocar de viagem
  // sozinho faria um formulário aberto salvar o evento ou a despesa na errada.
  //
  // O primeiro snapshot vem do cache e pode estar velho, então a abertura só
  // termina quando o servidor confirma - ou após STARTUP_MS, para quem abriu sem
  // internet e já está usando o app quando a conexão volta.
  const startupRef = useRef({ startedAt: null, done: false });

  const rememberTrip = (trip) => {
    selectedTripIdRef.current = trip?.id || null;
    writeStored(SELECTED_TRIP_STORAGE_KEY, trip?.id);
  };

  // Abre a viagem (ou nenhuma, com null) sem deixar dados da anterior na tela
  const openTrip = (trip) => {
    rememberTrip(trip);
    writeStored(OPENED_ARCHIVED_STORAGE_KEY, trip?.status === 'archived' ? trip.id : null);
    setCurrentTrip(trip);
    setParticipants(trip?.participants || []);
    // Se ela já estava aberta, os listeners não refazem a leitura e a tela
    // ficaria vazia
    if (trip?.id !== currentTrip?.id) {
      setEvents([]);
      setExpenses([]);
    }
  };

  // Reabre as conexões do Firestore e reassina os listeners.
  //
  // Ao abrir um PDF, o app vai para segundo plano e o sistema congela (ou
  // descarta) a webview. Os streams do Firestore morrem e os onSnapshot param de
  // entregar: a viagem some da tela e só volta quando o app é fechado e reaberto.
  // Derrubar e subir a rede força o SDK a reconstruir os streams.
  const reconnect = useCallback(async () => {
    setError(null);
    setReconnectToken((token) => token + 1);

    if (!db) return;

    try {
      await disableNetwork(db);
      await enableNetwork(db);
    } catch (networkError) {
      console.error('Erro ao reconectar ao Firestore:', networkError.message);
    }
  }, []);

  // Mostra o aviso de pendência até a fila do Firestore esvaziar. Só a checagem
  // mais recente pode apagar o aviso: a anterior não conhece as escritas novas.
  const trackPendingWrites = useCallback(async () => {
    const check = ++pendingCheckRef.current;
    const isLatest = () => pendingCheckRef.current === check;

    try {
      const drained = waitForPendingWrites(db);
      const confirmed = await settleWrite(drained);
      if (confirmed) {
        if (isLatest()) setHasPendingWrites(false);
        return;
      }
      if (isLatest()) setHasPendingWrites(true);
      await drained;
    } catch {
      // O SDK rejeita a espera quando o usuário muda; o aviso era do anterior
    }
    if (isLatest()) setHasPendingWrites(false);
  }, []);

  // Grava sem prender a tela quando não há conexão (ver utils/offlineWrite.js).
  // `lostMessage` é o que o usuário lê se o servidor recusar mais tarde.
  const commitWrite = async (write, lostMessage) => {
    const confirmed = await settleWrite(write);
    if (confirmed) return;

    write.catch((lateError) => {
      console.error('Escrita recusada após a reconexão:', lateError.message);
      setSyncErrors((atuais) => atuais.includes(lostMessage) ? atuais : [...atuais, lostMessage]);
    });
    setHasPendingWrites(true);
    trackPendingWrites();
  };

  // Ao abrir o app, pode haver alterações na fila de um uso anterior
  useEffect(() => {
    if (!user || !db) return;
    setSyncErrors([]);
    trackPendingWrites();
  }, [user, trackPendingWrites]);

  // Detecta a volta do segundo plano e reconecta.
  useEffect(() => {
    if (!user) return;

    // Só reconecta depois de um tempo real em segundo plano. Alternar de aba por
    // um instante não derruba nada e não vale o ciclo de rede.
    const MIN_HIDDEN_MS = 2000;
    let hiddenSince = document.visibilityState === 'hidden' ? Date.now() : null;

    const handleVisibilityChange = () => {
      if (document.visibilityState === 'hidden') {
        hiddenSince = Date.now();
        return;
      }

      if (hiddenSince !== null && Date.now() - hiddenSince >= MIN_HIDDEN_MS) {
        reconnect();
      }
      hiddenSince = null;
    };

    // bfcache: a página volta viva, mas com as conexões de rede já cortadas
    const handlePageShow = (event) => {
      if (event.persisted) reconnect();
    };

    document.addEventListener('visibilitychange', handleVisibilityChange);
    window.addEventListener('pageshow', handlePageShow);
    window.addEventListener('online', reconnect);

    return () => {
      document.removeEventListener('visibilitychange', handleVisibilityChange);
      window.removeEventListener('pageshow', handlePageShow);
      window.removeEventListener('online', reconnect);
    };
  }, [user, reconnect]);

  // Monitora a viagem atual do usuário (apenas viagens ativas)
  useEffect(() => {
    if (!user) {
      setLoading(false);
      return;
    }

    if (!db) {
      setLoading(false);
      return;
    }

    const q = query(
      collection(db, 'trips'),
      where('participants', 'array-contains', user.uid)
    );

    let firstSnapshot = true;

    // includeMetadataChanges avisa quando o servidor confirma o que veio do cache
    const unsubscribe = onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      const startup = startupRef.current;
      if (startup.startedAt === null) startup.startedAt = Date.now();
      const startingUp = !startup.done && Date.now() - startup.startedAt < STARTUP_MS;
      if (!snapshot.metadata.fromCache) startup.done = true;

      // Só metadados mudaram: não há dado novo para renderizar
      if (!firstSnapshot && snapshot.docChanges().length === 0) return;
      firstSnapshot = false;

      const userTrips = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      // Viagem na lixeira some para todos. O filtro fica aqui, na origem, para
      // nenhuma tela precisar lembrar dele.
      const allTrips = userTrips.filter(trip => !trip.deletedAt);
      tripsRef.current = allTrips;
      setTrips(allTrips);
      setTrashedTrips(userTrips.filter(trip => trip.deletedAt && trip.createdBy === user.uid));

      // Mantém a viagem que o usuário escolheu (se ela ainda existir).
      // Só cai para a primeira viagem ativa quando não há escolha válida.
      let selectedTrip = selectedTripIdRef.current
        ? allTrips.find(trip => trip.id === selectedTripIdRef.current)
        : null;

      if (
        startingUp &&
        selectedTrip?.status === 'archived' &&
        readStored(OPENED_ARCHIVED_STORAGE_KEY) !== selectedTrip.id
      ) {
        selectedTrip = null;
      }

      const activeTrip = selectedTrip || allTrips.find(trip => trip.status !== 'archived');

      if (activeTrip) {
        rememberTrip(activeTrip);
        setCurrentTrip(activeTrip);
        setParticipants(activeTrip.participants || []);
      } else {
        rememberTrip(null);
        setCurrentTrip(null);
        setParticipants([]);
      }
      setError(null);
      setLoading(false);
    }, (snapshotError) => {
      console.error('Erro ao carregar viagem:', snapshotError.message);
      setError(snapshotError.message || 'Não foi possível carregar a viagem');
      setLoading(false);
    });

    return unsubscribe;
  }, [user, reconnectToken]);

  // Só ao trocar de conta. Numa reconexão os convites ficam na tela: voltar do
  // WhatsApp já reconecta, e o botão sumiria e voltaria.
  useEffect(() => {
    setLinkInvites([]);
    setLinkInvitesAvailable(false);
  }, [user]);

  // Monitora os convites por link do usuário
  useEffect(() => {
    if (!user || !db) return;

    const q = query(collection(db, 'invites'), where('createdBy', '==', user.uid));

    return onSnapshot(q, { includeMetadataChanges: true }, (snapshot) => {
      setLinkInvites(snapshot.docs.map(doc => ({ id: doc.id, ...doc.data() })));
      if (!snapshot.metadata.fromCache) setLinkInvitesAvailable(true);
    }, (error) => {
      console.warn('[WARN] Convite por link indisponível:', error.code);
      setLinkInvites([]);
      setLinkInvitesAvailable(false);
    });
  }, [user, reconnectToken]);

  // Monitora eventos da viagem
  useEffect(() => {
    if (!currentTrip || !db) return;

    const eventsRef = collection(db, 'events');
    const q = query(
      eventsRef,
      where('tripId', '==', currentTrip.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const eventsData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setEvents(eventsData);
    }, (error) => {
      console.error('Erro ao carregar eventos:', error.message);
    });

    return unsubscribe;
  }, [currentTrip?.id, reconnectToken]);

  // Monitora despesas da viagem
  useEffect(() => {
    if (!currentTrip || !db) return;

    const expensesRef = collection(db, 'expenses');
    const q = query(
      expensesRef,
      where('tripId', '==', currentTrip.id)
    );

    const unsubscribe = onSnapshot(q, (snapshot) => {
      const expensesData = snapshot.docs.map(doc => ({
        id: doc.id,
        ...doc.data()
      }));
      setExpenses(expensesData);
    }, (error) => {
      console.error('Erro ao carregar despesas:', error.message);
    });

    return unsubscribe;
  }, [currentTrip?.id, reconnectToken]);

  // Busca dados dos participantes
  useEffect(() => {
    if (!currentTrip || !db) return;
    
    const fetchParticipants = async () => {
      const data = {};
      for (const uid of currentTrip.participants) {
        try {
          const userDoc = await getDoc(doc(db, 'users', uid));
          if (userDoc.exists()) {
            const userData = userDoc.data();
            data[uid] = userData;
          } else {
            console.warn('Usuário não encontrado no Firestore');
            const displayName = uid.substring(0, 8) + '...';
            data[uid] = {
              displayName,
              email: 'Usuário'
            };
            // Cada um só pode gravar o próprio perfil
            if (uid === user.uid) {
              data[uid] = { displayName: user.displayName || displayName, email: user.email };
              try {
                await setDoc(doc(db, 'users', uid), {
                  uid,
                  ...data[uid],
                  createdAt: serverTimestamp()
                });
              } catch (createError) {
                console.error('[ERROR] Erro ao criar o próprio perfil:', createError);
              }
            }
          }
        } catch (error) {
          console.error(`[ERROR] Erro ao buscar participante ${uid}:`, error);
          data[uid] = {
            displayName: uid.substring(0, 8) + '...',
            email: 'Usuário'
          };
        }
      }
      setParticipantsData(data);
    };
    
    fetchParticipants();
  }, [currentTrip]);

  // ========== SELECIONAR VIAGEM ==========

  // Troca a viagem ativa. A escolha fica registrada e sobrevive às
  // atualizações em tempo real do Firestore.
  const selectTrip = (tripId) => {
    const trip = tripsRef.current.find(item => item.id === tripId);

    if (!trip) {
      return { success: false, error: 'Viagem não encontrada' };
    }

    openTrip(trip);

    return { success: true };
  };

  // ========== ENCERRAR VIAGEM ==========

  // Só muda o status: eventos e despesas ficam intactos. Em seguida abre outra
  // viagem ativa ou, se não houver, deixa nenhuma aberta (tela de criar).
  const endTrip = async (tripId) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      await updateDoc(doc(db, 'trips', tripId), {
        status: 'archived',
        endedAt: new Date(),
        updatedAt: new Date()
      });
    } catch (error) {
      return { success: false, error: error.message };
    }

    if (selectedTripIdRef.current === tripId) {
      const nextTrip = tripsRef.current.find(trip => trip.id !== tripId && trip.status !== 'archived');
      openTrip(nextTrip || null);
    }
    return { success: true };
  };

  // ========== CRIAR VIAGEM ==========

  const createTrip = async (tripData) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      const docRef = await addDoc(collection(db, 'trips'), {
        ...tripData,
        participants: [user.uid],
        createdBy: user.uid,
        createdAt: serverTimestamp()
      });

      // Já abre a viagem criada. Se o snapshot ainda não a trouxe, basta deixar
      // a escolha registrada: o próximo snapshot a abre.
      const newTrip = tripsRef.current.find(trip => trip.id === docRef.id);
      if (newTrip) {
        openTrip(newTrip);
      } else {
        rememberTrip({ id: docRef.id });
      }

      return { success: true, tripId: docRef.id };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ========== ATUALIZAR VIAGEM ==========

  const updateTrip = async (tripId, tripData) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      const tripRef = doc(db, 'trips', tripId);
      await commitWrite(updateDoc(tripRef, {
        ...tripData,
        updatedAt: serverTimestamp()
      }), 'Uma alteração na viagem não foi aceita pelo servidor e foi desfeita. Confira e salve de novo.');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ========== ADICIONAR PARTICIPANTE ==========

  const addParticipant = async (tripId, participantEmail) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      
      // Validação de entrada
      const cleanEmail = participantEmail.toLowerCase().trim();
      if (!cleanEmail || !cleanEmail.includes('@')) {
        throw new Error('E-mail inválido');
      }

      // Verificar se o usuário atual é participante da viagem
      const tripRef = doc(db, 'trips', tripId);
      const tripDoc = await getDoc(tripRef);
      
      if (!tripDoc.exists()) {
        throw new Error('Viagem não encontrada');
      }

      const tripData = tripDoc.data();
      
      if (!tripData.participants.includes(user.uid)) {
        throw new Error('Você não tem permissão para adicionar participantes');
      }

      // Verificar se o email já está na lista de pendentes
      const pendingParticipants = tripData.pendingParticipants || [];
      if (pendingParticipants.includes(cleanEmail)) {
        throw new Error('Este e-mail já foi convidado');
      }

      const isCurrentMember = tripData.participants.some(
        uid => participantsData[uid]?.email?.toLowerCase() === cleanEmail
      );
      if (isCurrentMember || user.email?.toLowerCase() === cleanEmail) {
        throw new Error('Este usuário já é participante da viagem');
      }

      // Sempre como convite pendente, mesmo que a pessoa já tenha conta: quem
      // entra na viagem é ela, com o e-mail confirmado (ver utils/convites.js).
      // Procurar a conta pelo e-mail do perfil deixava passar um perfil falso.
      await updateDoc(tripRef, {
        pendingParticipants: arrayUnion(cleanEmail),
        updatedAt: serverTimestamp()
      });

      return { success: true };
    } catch (error) {
      console.error('[ERROR] Erro ao adicionar participante:', error.message);
      return { success: false, error: error.message };
    }
  };

  // ========== REMOVER PARTICIPANTE ==========

  const removeParticipant = async (tripId, participantId) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      // Verificar permissões
      const tripRef = doc(db, 'trips', tripId);
      const tripDoc = await getDoc(tripRef);
      
      if (!tripDoc.exists()) {
        throw new Error('Viagem não encontrada');
      }

      const tripData = tripDoc.data();
      
      // Verificar se o usuário atual é participante
      if (!tripData.participants.includes(user.uid)) {
        throw new Error('Você não tem permissão para remover participantes');
      }

      // Não permitir remover o criador da viagem
      if (participantId === tripData.createdBy) {
        throw new Error('Não é possível remover o criador da viagem');
      }

      // Remover participante
      await updateDoc(tripRef, {
        participants: arrayRemove(participantId),
        updatedAt: serverTimestamp()
      });
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ========== OPERAÇÕES COM EVENTOS ==========

  const addEvent = async (eventData) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      const eventsRef = collection(db, 'events');
      await commitWrite(addDoc(eventsRef, {
        ...eventData,
        tripId: currentTrip.id,
        createdBy: user.uid,
        createdAt: serverTimestamp()
      }), `O evento "${eventData.title}" não foi aceito pelo servidor e saiu do roteiro. Adicione de novo.`);
      return { success: true };
    } catch (error) {
      console.error('Erro ao adicionar evento:', error.message);
      return { success: false, error: error.message };
    }
  };

  const updateEvent = async (eventId, eventData) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      const eventRef = doc(db, 'events', eventId);
      await commitWrite(updateDoc(eventRef, {
        ...eventData,
        updatedAt: serverTimestamp()
      }), 'A alteração de um evento não foi aceita pelo servidor e foi desfeita. Confira o roteiro.');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const deleteEvent = async (eventId) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      const eventRef = doc(db, 'events', eventId);
      await commitWrite(deleteDoc(eventRef), 'O servidor não aceitou excluir um evento. Ele voltou para o roteiro.');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ========== CAIXAS (reservas de dinheiro da viagem) ==========
  // As caixas moram no documento da viagem: `trips/{id}.caixas` é um array de
  // { id, name, amount }. Substitui o array inteiro - quem chama já monta a
  // lista final (criar, renomear, apagar), o que evita dois updates parciais
  // se disputarem no Firestore.
  //
  // Caixa em dólar: + { currency: 'USD', foreignAmount (US$ levados), rate
  // (R$ pagos por US$ 1) }. `amount` continua em R$ (= foreignAmount × rate)
  // para que totais, História e PDFs sigam lendo só `amount`.
  const saveCaixas = async (caixas) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    const limpas = (Array.isArray(caixas) ? caixas : [])
      .map(caixa => {
        const base = {
          id: String(caixa.id),
          name: String(caixa.name || '').trim(),
          amount: Number(caixa.amount) || 0
        };
        if (caixa.currency !== 'USD') return base;
        const foreignAmount = Number(caixa.foreignAmount) || 0;
        const rate = Number(caixa.rate) || 0;
        return {
          ...base,
          currency: 'USD',
          foreignAmount,
          rate,
          amount: Math.round(foreignAmount * rate * 100) / 100
        };
      })
      .filter(caixa => caixa.id && caixa.name);

    return updateTrip(currentTrip.id, { caixas: limpas });
  };

  // ========== CATEGORIAS EXTRAS DE DESPESA ==========
  // Além das seis fixas (aereo, transfer, ...), a viagem pode ter categorias
  // próprias em `trips/{id}.customCategories` = [{ id, name }]. A despesa
  // guarda o `id` em `category`, como já faz com as fixas.
  const saveCustomCategories = async (categoriesList) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    const limpas = (Array.isArray(categoriesList) ? categoriesList : [])
      .map(item => ({
        id: String(item.id),
        name: String(item.name || '').trim(),
        // Arquivada: some do formulário, mas continua rotulando as despesas
        // antigas (apagar não pode mexer no que já foi lançado)
        archived: Boolean(item.archived)
      }))
      .filter(item => item.id && item.name);

    return updateTrip(currentTrip.id, { customCategories: limpas });
  };

  // ========== OPERAÇÕES COM DESPESAS ==========

  const addExpense = async (expenseData) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      // Validações de segurança
      if (!expenseData.amount || expenseData.amount <= 0) {
        throw new Error('Valor da despesa deve ser maior que zero');
      }

      if (!expenseData.paidBy || !participants.includes(expenseData.paidBy)) {
        throw new Error('Pagador inválido ou não é participante da viagem');
      }

      if (!expenseData.splitBetween || expenseData.splitBetween.length === 0) {
        throw new Error('Selecione pelo menos um participante para dividir a despesa');
      }

      // Validar que todos em splitBetween são participantes válidos
      const invalidParticipants = expenseData.splitBetween.filter(
        id => !participants.includes(id)
      );
      if (invalidParticipants.length > 0) {
        throw new Error('Um ou mais participantes selecionados são inválidos');
      }

      const expensesRef = collection(db, 'expenses');
      await commitWrite(addDoc(expensesRef, {
        ...expenseData,
        amount: Number(expenseData.amount),
        tripId: currentTrip.id,
        createdAt: serverTimestamp()
      }), `A despesa "${expenseData.description}" não foi aceita pelo servidor e saiu da lista. Adicione de novo.`);
      return { success: true };
    } catch (error) {
      console.error('Erro ao adicionar despesa:', error.message);
      return { success: false, error: error.message };
    }
  };

  const updateExpense = async (expenseId, expenseData) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      const expenseRef = doc(db, 'expenses', expenseId);
      await commitWrite(updateDoc(expenseRef, {
        ...expenseData,
        amount: Number(expenseData.amount),
        updatedAt: serverTimestamp()
      }), 'A alteração de uma despesa não foi aceita pelo servidor e foi desfeita. Confira o Financeiro.');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  const deleteExpense = async (expenseId) => {
    if (!currentTrip || !db) return { success: false, error: 'Nenhuma viagem selecionada' };

    try {
      const expenseRef = doc(db, 'expenses', expenseId);
      await commitWrite(deleteDoc(expenseRef), 'O servidor não aceitou excluir uma despesa. Ela voltou para o Financeiro.');
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // ========== EXCLUIR VIAGEM ==========
  // "Excluir" só marca `deletedAt` no documento da viagem: nada é apagado e dá
  // para restaurar. A remoção definitiva é `purgeTrip`, a partir da lixeira.
  //
  // As três operações leem do servidor primeiro. Sem internet elas falham na
  // hora, em vez de ficarem na fila do Firestore para rodar mais tarde.

  // Limite de escritas que o Firestore garante numa transação
  const MAX_TRANSACTION_WRITES = 500;

  const tripActionError = (error) => {
    if (error.code === 'unavailable') return 'Sem conexão. Nada foi alterado; tente de novo com internet.';
    if (error.code === 'permission-denied') return 'Sem permissão para isso. Nada foi alterado.';
    return error.message;
  };

  const assertTripOwner = (tripDoc) => {
    if (!tripDoc.exists()) throw new Error('Viagem não encontrada');
    if (tripDoc.data().createdBy !== user.uid) {
      throw new Error('Apenas o criador pode excluir ou restaurar a viagem');
    }
  };

  const setTripTrashed = async (tripId, trashed) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      const tripRef = doc(db, 'trips', tripId);
      assertTripOwner(await getDocFromServer(tripRef));
      // Date, e não serverTimestamp(): este chega nulo no primeiro snapshot
      // local e a viagem apareceria como não excluída.
      await updateDoc(tripRef, { deletedAt: trashed ? new Date() : deleteField() });
      return { success: true };
    } catch (error) {
      console.error('[ERROR] Erro ao mover viagem na lixeira:', error);
      return { success: false, error: tripActionError(error) };
    }
  };

  const deleteTrip = (tripId) => setTripTrashed(tripId, true);
  const restoreTrip = (tripId) => setTripTrashed(tripId, false);

  // Apaga viagem, eventos e despesas numa transação: ou sai tudo, ou nada.
  const purgeTrip = async (tripId) => {
    if (!user || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      const tripRef = doc(db, 'trips', tripId);
      const readByTrip = (name) =>
        getDocsFromServer(query(collection(db, name), where('tripId', '==', tripId)));
      const [eventsSnapshot, expensesSnapshot] = await Promise.all([
        readByTrip('events'),
        readByTrip('expenses')
      ]);
      const children = [...eventsSnapshot.docs, ...expensesSnapshot.docs];

      if (children.length + 1 > MAX_TRANSACTION_WRITES) {
        throw new Error('Esta viagem tem itens demais para apagar de uma vez. Nada foi apagado.');
      }

      await runTransaction(db, async (transaction) => {
        const tripDoc = await transaction.get(tripRef);
        assertTripOwner(tripDoc);
        if (!tripDoc.data().deletedAt) {
          throw new Error('Esta viagem não está mais na lixeira. Nada foi apagado.');
        }
        children.forEach(child => transaction.delete(child.ref));
        transaction.delete(tripRef);
      });

      return { success: true };
    } catch (error) {
      console.error('[ERROR] Erro ao apagar viagem de vez:', error);
      return { success: false, error: tripActionError(error) };
    }
  };

  const value = {
    currentTrip,
    trips, // Viagens ativas e arquivadas (sem as da lixeira)
    trashedTrips, // Viagens na lixeira criadas pelo usuário
    selectTrip, // Troca a viagem ativa preservando a escolha do usuário
    setCurrentTrip, // Uso legado; prefira selectTrip
    events,
    expenses,
    participants,
    participantsData,
    loading,
    error, // Falha ao carregar a viagem (listener do Firestore caiu)
    hasPendingWrites, // Há alterações salvas só neste aparelho
    syncErrors, // Alterações recusadas pelo servidor depois de dadas como salvas
    clearSyncErrors: () => setSyncErrors([]),
    reconnect, // Refaz as conexões do Firestore e reassina os listeners
    reconnectToken, // Muda a cada reconexão; dependência de listener fora daqui
    linkInvites, // Convites por link criados pelo usuário
    linkInvitesAvailable, // As regras no ar já aceitam convite por link
    createTrip, // Cria e já abre a viagem nova
    endTrip, // Arquiva a viagem e abre outra ativa, se houver
    updateTrip,
    deleteTrip, // Move para a lixeira
    restoreTrip,
    purgeTrip, // Apaga de vez, só o que está na lixeira
    addParticipant,
    removeParticipant,
    addEvent,
    updateEvent,
    deleteEvent,
    addExpense,
    updateExpense,
    deleteExpense,
    saveCaixas, // Substitui a lista de caixas (reservas) da viagem atual
    saveCustomCategories // Substitui a lista de categorias extras da viagem atual
  };

  return (
    <TripContext.Provider value={value}>
      {children}
    </TripContext.Provider>
  );
};
