import React from 'react';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { AuthProvider, useAuth } from './AuthContext';
import { me, refreshSession, logout as logoutService } from '../services/auth';

jest.mock('../services/auth', () => ({
  me: jest.fn(),
  refreshSession: jest.fn(),
  logout: jest.fn(),
}));

const mockedMe = me as jest.MockedFunction<typeof me>;
const mockedRefreshSession = refreshSession as jest.MockedFunction<typeof refreshSession>;
const mockedLogoutService = logoutService as jest.MockedFunction<typeof logoutService>;

function AuthConsumer() {
  const auth = useAuth();

  return (
    <div>
      <span data-testid="authenticated">{String(auth.isAuthenticated)}</span>
      <span data-testid="loading">{String(auth.isLoading)}</span>
      <span data-testid="perfil">{auth.perfil ?? 'null'}</span>
      <span data-testid="referencia">{auth.referenciaId ?? 'null'}</span>
      <button onClick={() => auth.signIn('', 'ALUNO', 'aluno-1')}>login</button>
      <button onClick={() => auth.signOut()}>logout</button>
    </div>
  );
}

function renderAuthProvider() {
  return render(
    <AuthProvider>
      <AuthConsumer />
    </AuthProvider>
  );
}

describe('AuthContext', () => {
  beforeEach(() => {
    mockedMe.mockReset();
    mockedRefreshSession.mockReset();
    mockedLogoutService.mockReset();
    mockedLogoutService.mockResolvedValue();
  });

  it('sincroniza sessão a partir de /auth/me', async () => {
    mockedMe.mockResolvedValue({ perfil: 'ALUNO', referenciaId: 'aluno-1' });

    renderAuthProvider();

    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('true'));
    expect(screen.getByTestId('loading')).toHaveTextContent('false');
    expect(screen.getByTestId('perfil')).toHaveTextContent('ALUNO');
    expect(screen.getByTestId('referencia')).toHaveTextContent('aluno-1');
    expect(mockedRefreshSession).not.toHaveBeenCalled();
  });

  it('tenta refresh quando /auth/me falha', async () => {
    mockedMe.mockRejectedValue(new Error('não autenticado'));
    mockedRefreshSession.mockResolvedValue({ perfil: 'PROFESSOR', referenciaId: 'prof-1' });

    renderAuthProvider();

    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('true'));
    expect(screen.getByTestId('perfil')).toHaveTextContent('PROFESSOR');
    expect(screen.getByTestId('referencia')).toHaveTextContent('prof-1');
  });

  it('fica desautenticado quando me e refresh falham', async () => {
    mockedMe.mockRejectedValue(new Error('não autenticado'));
    mockedRefreshSession.mockRejectedValue(new Error('sessão expirada'));

    renderAuthProvider();

    await waitFor(() => expect(screen.getByTestId('loading')).toHaveTextContent('false'));
    expect(screen.getByTestId('authenticated')).toHaveTextContent('false');
    expect(screen.getByTestId('perfil')).toHaveTextContent('null');
  });

  it('executa logout remoto e limpa estado local', async () => {
    mockedMe.mockResolvedValue({ perfil: 'ALUNO', referenciaId: 'aluno-1' });

    renderAuthProvider();

    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('true'));

    fireEvent.click(screen.getByText('logout'));

    await waitFor(() => expect(mockedLogoutService).toHaveBeenCalledTimes(1));
    await waitFor(() => expect(screen.getByTestId('authenticated')).toHaveTextContent('false'));
    expect(screen.getByTestId('perfil')).toHaveTextContent('null');
    expect(screen.getByTestId('referencia')).toHaveTextContent('null');
  });
});
