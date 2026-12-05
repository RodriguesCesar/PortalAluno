import React from 'react';
import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import PrivateRoute from './PrivateRoute';
import { useAuth } from '../../contexts/AuthContext';

jest.mock('../../contexts/AuthContext', () => ({
  useAuth: jest.fn(),
}));

const mockedUseAuth = useAuth as jest.MockedFunction<typeof useAuth>;

function renderPrivateRoute(perfil?: 'ALUNO' | 'PROFESSOR') {
  return render(
    <MemoryRouter initialEntries={['/privado']}>
      <Routes>
        <Route
          path="/privado"
          element={
            <PrivateRoute perfil={perfil}>
              <div>Conteúdo protegido</div>
            </PrivateRoute>
          }
        />
        <Route path="/login" element={<div>Tela de login</div>} />
        <Route path="/" element={<div>Página inicial</div>} />
      </Routes>
    </MemoryRouter>
  );
}

describe('PrivateRoute', () => {
  beforeEach(() => {
    mockedUseAuth.mockReset();
  });

  it('exibe loading enquanto sessão está sendo validada', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: true,
      perfil: null,
      referenciaId: null,
      signIn: jest.fn(),
      signOut: jest.fn(),
      authHeader: jest.fn(() => ({})),
      syncSession: jest.fn(),
    });

    renderPrivateRoute();

    expect(screen.getByText('Validando sessão...')).toBeInTheDocument();
  });

  it('redireciona para login quando não autenticado', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: false,
      isLoading: false,
      perfil: null,
      referenciaId: null,
      signIn: jest.fn(),
      signOut: jest.fn(),
      authHeader: jest.fn(() => ({})),
      syncSession: jest.fn(),
    });

    renderPrivateRoute();

    expect(screen.getByText('Tela de login')).toBeInTheDocument();
  });

  it('redireciona para home quando perfil não autorizado', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      perfil: 'ALUNO',
      referenciaId: 'aluno-1',
      signIn: jest.fn(),
      signOut: jest.fn(),
      authHeader: jest.fn(() => ({})),
      syncSession: jest.fn(),
    });

    renderPrivateRoute('PROFESSOR');

    expect(screen.getByText('Página inicial')).toBeInTheDocument();
  });

  it('renderiza children quando autenticado e autorizado', () => {
    mockedUseAuth.mockReturnValue({
      isAuthenticated: true,
      isLoading: false,
      perfil: 'PROFESSOR',
      referenciaId: 'prof-1',
      signIn: jest.fn(),
      signOut: jest.fn(),
      authHeader: jest.fn(() => ({})),
      syncSession: jest.fn(),
    });

    renderPrivateRoute('PROFESSOR');

    expect(screen.getByText('Conteúdo protegido')).toBeInTheDocument();
  });
});
