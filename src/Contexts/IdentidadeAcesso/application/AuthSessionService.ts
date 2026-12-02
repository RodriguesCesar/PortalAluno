import { createHash, randomUUID } from 'node:crypto';
import jwt from 'jsonwebtoken';
import { IRefreshTokensRepository } from '../domain/IRefreshTokensRepository';
import { Perfil } from '../domain/Usuario';

const ACCESS_TOKEN_TTL_SECONDS = 15 * 60;
const REFRESH_TOKEN_TTL_SECONDS = 7 * 24 * 60 * 60;

type AccessTokenPayload = {
  sub: string;
  perfil: Perfil;
  referenciaId: string;
};

type RefreshTokenPayload = AccessTokenPayload & {
  jti: string;
  typ: 'refresh';
};

export type AuthenticatedUser = {
  userId: string;
  perfil: Perfil;
  referenciaId: string;
};

export type SessionTokens = {
  accessToken: string;
  refreshToken: string;
};

export class AuthSessionService {
  constructor(
    private readonly refreshTokensRepository: IRefreshTokensRepository,
    private readonly accessTokenSecret: string,
    private readonly refreshTokenSecret: string
  ) {}

  async issueForUser(user: AuthenticatedUser): Promise<SessionTokens> {
    const refreshTokenId = randomUUID();
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user, refreshTokenId);

    await this.refreshTokensRepository.save({
      id: refreshTokenId,
      userId: user.userId,
      perfil: user.perfil,
      referenciaId: user.referenciaId,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
      createdAt: new Date()
    });

    return { accessToken, refreshToken };
  }

  async refreshSession(rawRefreshToken: string): Promise<{ user: AuthenticatedUser; tokens: SessionTokens }> {
    const payload = this.verifyRefreshToken(rawRefreshToken);
    const record = await this.refreshTokensRepository.findById(payload.jti);

    if (!record) {
      throw new Error('Sessão inválida.');
    }

    const now = new Date();

    if (record.revokedAt || record.expiresAt.getTime() <= now.getTime()) {
      throw new Error('Sessão expirada.');
    }

    if (record.tokenHash !== this.hashToken(rawRefreshToken)) {
      await this.refreshTokensRepository.revoke(record.id, now);
      throw new Error('Sessão inválida.');
    }

    await this.refreshTokensRepository.touch(record.id, now);

    const user: AuthenticatedUser = {
      userId: record.userId,
      perfil: record.perfil,
      referenciaId: record.referenciaId
    };

    const nextRefreshTokenId = randomUUID();
    const accessToken = this.signAccessToken(user);
    const refreshToken = this.signRefreshToken(user, nextRefreshTokenId);

    await this.refreshTokensRepository.save({
      id: nextRefreshTokenId,
      userId: user.userId,
      perfil: user.perfil,
      referenciaId: user.referenciaId,
      tokenHash: this.hashToken(refreshToken),
      expiresAt: new Date(Date.now() + REFRESH_TOKEN_TTL_SECONDS * 1000),
      createdAt: now
    });

    await this.refreshTokensRepository.revoke(record.id, now, nextRefreshTokenId);

    return {
      user,
      tokens: { accessToken, refreshToken }
    };
  }

  async revokeRefreshToken(rawRefreshToken: string): Promise<void> {
    const payload = this.verifyRefreshToken(rawRefreshToken);
    await this.refreshTokensRepository.revoke(payload.jti, new Date());
  }

  private signAccessToken(user: AuthenticatedUser): string {
    return jwt.sign(
      {
        sub: user.userId,
        perfil: user.perfil,
        referenciaId: user.referenciaId
      },
      this.accessTokenSecret,
      { expiresIn: ACCESS_TOKEN_TTL_SECONDS }
    );
  }

  private signRefreshToken(user: AuthenticatedUser, refreshTokenId: string): string {
    return jwt.sign(
      {
        sub: user.userId,
        perfil: user.perfil,
        referenciaId: user.referenciaId,
        jti: refreshTokenId,
        typ: 'refresh'
      },
      this.refreshTokenSecret,
      { expiresIn: REFRESH_TOKEN_TTL_SECONDS }
    );
  }

  private verifyRefreshToken(rawRefreshToken: string): RefreshTokenPayload {
    const payload = jwt.verify(rawRefreshToken, this.refreshTokenSecret) as RefreshTokenPayload;

    if (payload.typ !== 'refresh' || !payload.jti || !payload.sub || !payload.referenciaId || !payload.perfil) {
      throw new Error('Token de refresh inválido.');
    }

    return payload;
  }

  private hashToken(token: string): string {
    return createHash('sha256').update(token).digest('hex');
  }
}
