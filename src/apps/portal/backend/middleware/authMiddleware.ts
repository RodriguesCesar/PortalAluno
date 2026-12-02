import { Request, Response, NextFunction } from 'express';
import jwt from 'jsonwebtoken';
import { Perfil } from '../../../../Contexts/IdentidadeAcesso/domain/Usuario';
import { ACCESS_TOKEN_COOKIE_NAME, parseCookies } from '../auth/sessionCookies';

export type AuthPayload = {
  sub: string;
  perfil: Perfil;
  referenciaId: string;
};

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      auth?: AuthPayload;
    }
  }
}

function extractAccessToken(request: Request): string | null {
  const authHeader = request.headers.authorization;
  if (authHeader?.startsWith('Bearer ')) {
    return authHeader.slice(7);
  }

  const cookies = parseCookies(request.headers.cookie);
  return cookies[ACCESS_TOKEN_COOKIE_NAME] ?? null;
}

export function authMiddleware(jwtSecret: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    const token = extractAccessToken(request);

    if (!token) {
      response.status(401).json({ message: 'Token não fornecido.' });
      return;
    }

    try {
      const payload = jwt.verify(token, jwtSecret) as AuthPayload;
      request.auth = payload;
      next();
    } catch {
      response.status(401).json({ message: 'Token inválido ou expirado.' });
    }
  };
}

export function requirePerfil(perfil: Perfil) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (request.auth?.perfil !== perfil) {
      response.status(403).json({ message: 'Acesso negado.' });
      return;
    }
    next();
  };
}

export function requireOwnership(paramName: string) {
  return (request: Request, response: Response, next: NextFunction) => {
    if (!request.auth) {
      response.status(401).json({ message: 'Token não fornecido.' });
      return;
    }

    const resourceOwnerId = request.params[paramName];
    if (typeof resourceOwnerId !== 'string' || resourceOwnerId.length === 0) {
      response.status(400).json({ message: `Parâmetro inválido: ${paramName}` });
      return;
    }

    if (request.auth.referenciaId !== resourceOwnerId) {
      response.status(403).json({ message: 'Acesso negado ao recurso solicitado.' });
      return;
    }

    next();
  };
}
