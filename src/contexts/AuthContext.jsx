import React, { createContext, useContext, useState, useEffect, useCallback } from 'react';
import { 
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut as firebaseSignOut,
  onAuthStateChanged,
  updateProfile,
  sendEmailVerification
} from 'firebase/auth';
import { doc, setDoc, serverTimestamp } from 'firebase/firestore';
import { auth, db } from '../firebase';
import { acceptPendingInvites } from '../utils/convites';

// Traduz os códigos de erro do Firebase Auth para mensagens claras em português.
const authErrorMessages = {
  'auth/invalid-credential': 'E-mail ou senha incorretos.',
  'auth/invalid-email': 'Esse e-mail não parece válido.',
  'auth/user-disabled': 'Esta conta foi desativada.',
  'auth/user-not-found': 'Não encontramos uma conta com esse e-mail.',
  'auth/wrong-password': 'E-mail ou senha incorretos.',
  'auth/email-already-in-use': 'Este e-mail já está cadastrado.',
  'auth/weak-password': 'A senha precisa ter ao menos 6 caracteres.',
  'auth/missing-password': 'Digite sua senha.',
  'auth/too-many-requests': 'Muitas tentativas seguidas. Espere um pouco e tente de novo.',
  'auth/network-request-failed': 'Sem conexão. Verifique sua internet e tente de novo.',
  'auth/operation-not-allowed': 'Esse método de login está desativado.'
};

const getAuthErrorMessage = (error) =>
  authErrorMessages[error?.code] || 'Não foi possível concluir. Tente de novo em instantes.';

// Contexto de autenticação
const AuthContext = createContext({});

// Hook customizado
export const useAuth = () => {
  const context = useContext(AuthContext);
  if (!context) {
    throw new Error('useAuth deve ser usado dentro de um AuthProvider');
  }
  return context;
};

// Provider de autenticação
export const AuthProvider = ({ children }) => {
  const [user, setUser] = useState(null);
  const [loading, setLoading] = useState(true);
  // Em estado próprio porque `user.reload()` altera o objeto sem renderizar
  const [emailVerified, setEmailVerified] = useState(false);

  // Monitora mudanças no estado de autenticação
  useEffect(() => {
    if (!auth) {
      setLoading(false);
      return;
    }

    const unsubscribe = onAuthStateChanged(auth, (user) => {
      setUser(user);
      setEmailVerified(Boolean(user?.emailVerified));
      setLoading(false);
    });

    return unsubscribe;
  }, []);

  // Confere se o e-mail já foi confirmado e, se foi, entra nas viagens para as
  // quais a pessoa foi convidada.
  const checkInvites = useCallback(async () => {
    const current = auth?.currentUser;
    if (!current || !db) return { success: false, error: 'Usuário não autenticado' };

    try {
      if (!current.emailVerified) await current.reload();
      setEmailVerified(current.emailVerified);
      await acceptPendingInvites(db, current);
      return { success: true, verified: current.emailVerified };
    } catch (error) {
      console.warn('[WARN] Não foi possível verificar convites:', error.message);
      return { success: false, error: 'Não foi possível verificar agora. Confira a internet e tente de novo.' };
    }
  }, []);

  // Ao abrir o app e ao voltar para ele - por exemplo, depois de abrir o link de
  // confirmação no e-mail.
  useEffect(() => {
    if (!user) return;

    const handleVisible = () => {
      if (document.visibilityState === 'visible') checkInvites();
    };

    checkInvites();
    document.addEventListener('visibilitychange', handleVisible);
    return () => document.removeEventListener('visibilitychange', handleVisible);
  }, [user, checkInvites]);

  const sendVerification = async () => {
    if (!auth?.currentUser) return { success: false, error: 'Usuário não autenticado' };

    try {
      auth.languageCode = 'pt-BR';
      await sendEmailVerification(auth.currentUser);
      return { success: true };
    } catch (error) {
      console.warn('[WARN] Erro ao enviar confirmação de e-mail:', error.message);
      return { success: false, error: getAuthErrorMessage(error) };
    }
  };

  // Função de login
  const login = async (email, password) => {
    if (!auth) {
      return { success: false, error: 'Firebase não configurado' };
    }

    try {
      const result = await signInWithEmailAndPassword(auth, email, password);
      
      // Atualizar dados do usuário no Firestore
      try {
        await setDoc(doc(db, 'users', result.user.uid), {
          uid: result.user.uid,
          displayName: result.user.displayName || '',
          email: result.user.email,
          photoURL: result.user.photoURL || null,
          updatedAt: serverTimestamp()
        }, { merge: true });
      } catch (firestoreError) {
        console.warn('[WARN] Erro ao atualizar perfil no login:', firestoreError);
      }

      return { success: true, user: result.user };
    } catch (error) {
      console.error('[ERROR] Erro no login:', error);
      return { success: false, error: getAuthErrorMessage(error) };
    }
  };

  // Função de registro
  const register = async (email, password, displayName) => {
    if (!auth || !db) {
      return { success: false, error: 'Firebase não configurado' };
    }

    try {
      const result = await createUserWithEmailAndPassword(auth, email, password);
      
      // Atualiza o nome do usuário no Auth
      if (displayName) {
        await updateProfile(result.user, { displayName });
      }
      
      // Salva o usuário no Firestore
      await setDoc(doc(db, 'users', result.user.uid), {
        uid: result.user.uid,
        displayName: displayName || '',
        email: result.user.email,
        photoURL: null,
        createdAt: serverTimestamp(),
        trips: []
      });

      // Sem isto a pessoa não consegue aceitar convites. Falhar aqui não desfaz
      // o cadastro: dá para reenviar pelo app.
      await sendVerification();

      return { success: true, user: result.user };
    } catch (error) {
      console.error('[ERROR] Erro no registro:', error);
      return { success: false, error: getAuthErrorMessage(error) };
    }
  };

  // Função de logout
  const logout = async () => {
    if (!auth) {
      return { success: false, error: 'Firebase não configurado' };
    }

    try {
      await firebaseSignOut(auth);
      return { success: true };
    } catch (error) {
      return { success: false, error: error.message };
    }
  };

  // Função para atualizar o nome de exibição
  const updateDisplayName = async (newDisplayName) => {
    if (!auth || !user) {
      return { success: false, error: 'Usuário não autenticado' };
    }

    try {
      // Atualiza no Firebase Auth
      await updateProfile(auth.currentUser, {
        displayName: newDisplayName
      });

      // Atualiza no Firestore
      await setDoc(doc(db, 'users', user.uid), {
        displayName: newDisplayName
      }, { merge: true });

      return { success: true };
    } catch (error) {
      console.error('[ERROR] Erro ao atualizar nome:', error);
      return { success: false, error: getAuthErrorMessage(error) };
    }
  };

  const value = {
    user,
    emailVerified,
    sendVerification,
    checkInvites, // Confere a confirmação do e-mail e aceita convites pendentes
    loading,
    login,
    register,
    logout,
    updateDisplayName
  };

  return (
    <AuthContext.Provider value={value}>
      {!loading && children}
    </AuthContext.Provider>
  );
};
