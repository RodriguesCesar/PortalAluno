import { request, requestJson } from './http';

export type Perfil = 'ALUNO' | 'PROFESSOR';

export type SessionUser = {
  perfil: Perfil;
  referenciaId: string;
};

export type LoginResult = SessionUser & {
  token: string;
};

const API_URL = process.env.REACT_APP_API_URL ?? 'http://localhost:3000';

export const login = async (email: string, senha: string): Promise<LoginResult> =>
  requestJson<LoginResult>(
    `${API_URL}/auth/login`,
    {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ email, senha }),
    },
    'Credenciais inválidas.'
  );

export const me = async (): Promise<SessionUser> =>
  requestJson<SessionUser>(
    `${API_URL}/auth/me`,
    {
      method: 'GET',
    },
    'Não autenticado.'
  );

export const refreshSession = async (): Promise<SessionUser> =>
  requestJson<SessionUser>(
    `${API_URL}/auth/refresh`,
    {
      method: 'POST',
    },
    'Sessão expirada. Faça login novamente.'
  );

export const logout = async (): Promise<void> => {
  await request(
    `${API_URL}/auth/logout`,
    {
      method: 'POST',
    },
    'Não foi possível encerrar a sessão.'
  );
};
