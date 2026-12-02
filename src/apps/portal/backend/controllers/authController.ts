import { Request, Response } from 'express';
import { AuthSessionService } from '../../../../Contexts/IdentidadeAcesso/application/AuthSessionService';
import { LoginCommandHandler } from '../../../../Contexts/IdentidadeAcesso/application/LoginCommandHandler';
import { ACCESS_TOKEN_COOKIE_NAME, parseCookies, REFRESH_TOKEN_COOKIE_NAME } from '../auth/sessionCookies';

const ACCESS_TOKEN_MAX_AGE_MS = 15 * 60 * 1000;
const REFRESH_TOKEN_MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000;

export class AuthController {
  constructor(
    private readonly loginHandler: LoginCommandHandler,
    private readonly authSessionService: AuthSessionService
  ) {}

  login = async (request: Request, response: Response) => {
    const { email, senha } = request.body as { email?: string; senha?: string };

    if (!email || !senha) {
      response.status(400).json({ message: 'Email e senha são obrigatórios.' });
      return;
    }

    try {
      const user = await this.loginHandler.executar({ email, senha });
      const session = await this.authSessionService.issueForUser(user);
      this.applySessionCookies(response, session.accessToken, session.refreshToken);

      response.json({
        token: session.accessToken,
        perfil: user.perfil,
        referenciaId: user.referenciaId
      });
    } catch {
      response.status(401).json({ message: 'Credenciais inválidas.' });
    }
  };

  refresh = async (request: Request, response: Response) => {
    const refreshToken = this.getRefreshTokenFromCookies(request);
    if (!refreshToken) {
      response.status(401).json({ message: 'Sessão inválida.' });
      return;
    }

    try {
      const refreshed = await this.authSessionService.refreshSession(refreshToken);
      this.applySessionCookies(response, refreshed.tokens.accessToken, refreshed.tokens.refreshToken);

      response.json({
        token: refreshed.tokens.accessToken,
        perfil: refreshed.user.perfil,
        referenciaId: refreshed.user.referenciaId
      });
    } catch {
      this.clearSessionCookies(response);
      response.status(401).json({ message: 'Sessão expirada. Faça login novamente.' });
    }
  };

  logout = async (request: Request, response: Response) => {
    const refreshToken = this.getRefreshTokenFromCookies(request);

    if (refreshToken) {
      try {
        await this.authSessionService.revokeRefreshToken(refreshToken);
      } catch {
        // logout deve limpar cookies mesmo em caso de token inválido
      }
    }

    this.clearSessionCookies(response);
    response.status(204).send();
  };

  me = async (request: Request, response: Response) => {
    if (!request.auth) {
      response.status(401).json({ message: 'Não autenticado.' });
      return;
    }

    response.json({
      perfil: request.auth.perfil,
      referenciaId: request.auth.referenciaId
    });
  };

  private applySessionCookies(response: Response, accessToken: string, refreshToken: string): void {
    const secure = process.env.NODE_ENV === 'production';

    response.cookie(ACCESS_TOKEN_COOKIE_NAME, accessToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: ACCESS_TOKEN_MAX_AGE_MS
    });

    response.cookie(REFRESH_TOKEN_COOKIE_NAME, refreshToken, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/',
      maxAge: REFRESH_TOKEN_MAX_AGE_MS
    });
  }

  private clearSessionCookies(response: Response): void {
    const secure = process.env.NODE_ENV === 'production';

    response.clearCookie(ACCESS_TOKEN_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/'
    });

    response.clearCookie(REFRESH_TOKEN_COOKIE_NAME, {
      httpOnly: true,
      secure,
      sameSite: 'lax',
      path: '/'
    });
  }

  private getRefreshTokenFromCookies(request: Request): string | null {
    const cookies = parseCookies(request.headers.cookie);
    return cookies[REFRESH_TOKEN_COOKIE_NAME] ?? null;
  }
}
