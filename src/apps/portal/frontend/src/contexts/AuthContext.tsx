import React, { createContext, useCallback, useContext, useEffect, useMemo, useState, ReactNode } from 'react';
import { login as loginService, logout as logoutService, me, Perfil, refreshSession } from '../services/auth';

type AuthState = {
  isAuthenticated: boolean;
  isLoading: boolean;
  perfil: Perfil | null;
  referenciaId: string | null;
};

type AuthContextValue = AuthState & {
  signIn: (token: string, perfil: Perfil, referenciaId: string) => void;
  signOut: () => void;
  authHeader: () => Record<string, never>;
  syncSession: () => Promise<void>;
};

const AuthContext = createContext<AuthContextValue | null>(null);

function unauthenticatedState(): AuthState {
  return {
    isAuthenticated: false,
    isLoading: false,
    perfil: null,
    referenciaId: null,
  };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [state, setState] = useState<AuthState>({
    isAuthenticated: false,
    isLoading: true,
    perfil: null,
    referenciaId: null,
  });

  const syncSession = useCallback(async () => {
    try {
      const session = await me();
      setState({
        isAuthenticated: true,
        isLoading: false,
        perfil: session.perfil,
        referenciaId: session.referenciaId,
      });
      return;
    } catch {
      // tenta renovar sessão automaticamente
    }

    try {
      const renewed = await refreshSession();
      setState({
        isAuthenticated: true,
        isLoading: false,
        perfil: renewed.perfil,
        referenciaId: renewed.referenciaId,
      });
    } catch {
      setState(unauthenticatedState());
    }
  }, []);

  useEffect(() => {
    void syncSession();
  }, [syncSession]);

  const signIn = useCallback((_: string, perfil: Perfil, referenciaId: string) => {
    setState({
      isAuthenticated: true,
      isLoading: false,
      perfil,
      referenciaId,
    });
  }, []);

  const signOut = useCallback(() => {
    void logoutService().finally(() => {
      setState(unauthenticatedState());
    });
  }, []);

  const authHeader = useCallback((): Record<string, never> => ({}), []);

  const value = useMemo<AuthContextValue>(
    () => ({ ...state, signIn, signOut, authHeader, syncSession }),
    [state, signIn, signOut, authHeader, syncSession]
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider');
  return ctx;
}
