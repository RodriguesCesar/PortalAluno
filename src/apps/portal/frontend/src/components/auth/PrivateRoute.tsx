import React from 'react';
import { Navigate, useLocation } from 'react-router-dom';
import { useAuth } from '../../contexts/AuthContext';
import { Perfil } from '../../services/auth';

type Props = {
  children: React.ReactElement;
  perfil?: Perfil;
};

function PrivateRoute({ children, perfil }: Props) {
  const { isAuthenticated, isLoading, perfil: userPerfil } = useAuth();
  const location = useLocation();

  if (isLoading) {
    return (
      <div className="container mx-auto px-4 p-5 text-center text-gray-500 mt-10">
        Validando sessão...
      </div>
    );
  }

  if (!isAuthenticated) {
    return <Navigate to="/login" state={{ from: location }} replace />;
  }

  if (perfil && userPerfil !== perfil) {
    return <Navigate to="/" replace />;
  }

  return children;
}

export default PrivateRoute;
